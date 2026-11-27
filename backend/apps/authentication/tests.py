from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.authentication.serializers import UserSerializer

User = get_user_model()

class KYCSecurityAndVerificationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username='fresh_customer',
            email='fresh@applinex.com',
            password='Password123!',
            first_name='Fresh',
            last_name='Customer',
            role='customer'
        )
        self.admin = User.objects.create_user(
            username='admin_user',
            email='admin@applinex.com',
            password='AdminPassword123!',
            first_name='Admin',
            last_name='User',
            role='admin'
        )

    def test_new_customer_defaults_to_not_started_and_no_fake_aadhaar(self):
        """Verify new customer has not_started KYC and no fabricated Aadhaar number."""
        self.assertEqual(self.customer.kyc_status, 'not_started')
        self.assertEqual(self.customer.kyc_document_type, '')
        self.assertEqual(self.customer.kyc_document_number, '')
        self.assertIsNone(self.customer.kyc_verified_at)

        serialized = UserSerializer(self.customer).data
        self.assertEqual(serialized['kyc_status'], 'not_started')
        self.assertEqual(serialized['kyc_document_type'], '')
        self.assertEqual(serialized['kyc_document_number'], '')
        self.assertNotIn('8899', serialized['kyc_document_number'])

    def test_registration_does_not_auto_verify(self):
        """Verify that registering via API starts with not_started KYC."""
        response = self.client.post('/api/auth/register/', {
            'first_name': 'New',
            'last_name': 'User',
            'email': 'newcustomer@applinex.com',
            'phone': '9876543210',
            'password': 'Password123!',
            'confirm_password': 'Password123!'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user_data = response.data['user']
        self.assertEqual(user_data['kyc_status'], 'not_started')
        self.assertEqual(user_data['kyc_document_number'], '')
        self.assertNotEqual(user_data['kyc_status'], 'verified')

    def test_customer_cannot_modify_kyc_via_profile_update(self):
        """Ensure customers cannot tamper with KYC status through profile updates."""
        self.client.force_authenticate(user=self.customer)
        response = self.client.put('/api/auth/profile/', {
            'first_name': 'Updated',
            'kyc_status': 'verified',
            'kyc_document_number': '123456789012'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.kyc_status, 'not_started')
        self.assertEqual(self.customer.kyc_document_number, '')

    def test_kyc_submission_enters_pending_never_auto_verified(self):
        """When user submits KYC document, it enters pending verification."""
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/auth/kyc/submit/', {
            'document_type': 'Aadhaar Card',
            'document_number': '543212345678'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.kyc_status, 'pending')
        self.assertEqual(self.customer.kyc_document_type, 'Aadhaar Card')
        self.assertIsNone(self.customer.kyc_verified_at)

        # Ensure serializer masks Aadhaar number
        serialized = UserSerializer(self.customer).data
        self.assertEqual(serialized['kyc_status'], 'pending')
        self.assertTrue('5678' in serialized['kyc_document_number'])
        self.assertTrue('•' in serialized['kyc_document_number'])
        self.assertNotIn('54321234', serialized['kyc_document_number'])

    def test_only_admin_can_approve_kyc(self):
        """Verify only administrators can mark a user's KYC as verified."""
        # Customer attempt should fail
        self.client.force_authenticate(user=self.customer)
        cust_attempt = self.client.put(f'/api/auth/admin/users/{self.customer.id}/kyc/', {
            'kyc_status': 'verified'
        })
        self.assertEqual(cust_attempt.status_code, status.HTTP_403_FORBIDDEN)

        # Admin attempt succeeds
        self.client.force_authenticate(user=self.admin)
        admin_response = self.client.put(f'/api/auth/admin/users/{self.customer.id}/kyc/', {
            'kyc_status': 'verified'
        })
        self.assertEqual(admin_response.status_code, status.HTTP_200_OK)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.kyc_status, 'verified')
        self.assertIsNotNone(self.customer.kyc_verified_at)

    def test_aadhaar_hyphen_and_space_sanitization(self):
        """Verify that Aadhaar with spaces or dashes is correctly sanitized and accepted."""
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/auth/kyc/submit/', {
            'document_type': 'Aadhaar Card',
            'document_number': '1234-5678-9012'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.kyc_document_number, '123456789012')
        # Masked serialized representation
        serialized = UserSerializer(self.customer).data
        self.assertEqual(serialized['kyc_document_number'], '•••• •••• 9012')

    def test_email_normalization_and_case_insensitive_auth_flows(self):
        """Verify registration normalizes/deduplicates emails case-insensitively and login/reset work."""
        reg1 = self.client.post('/api/auth/register/', {
            'first_name': 'Case',
            'last_name': 'Tester',
            'email': '  CaseUser@Example.COM  ',
            'phone': '9876543210',
            'password': 'Password123!',
            'confirm_password': 'Password123!'
        })
        self.assertEqual(reg1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reg1.data['user']['email'], 'caseuser@example.com')

        # Duplicate with different case must fail
        reg2 = self.client.post('/api/auth/register/', {
            'first_name': 'Dup',
            'last_name': 'Tester',
            'email': 'caseuser@example.com',
            'phone': '9876543210',
            'password': 'Password123!',
            'confirm_password': 'Password123!'
        })
        self.assertEqual(reg2.status_code, status.HTTP_400_BAD_REQUEST)

        # Login with whitespace and uppercase email must succeed
        login_res = self.client.post('/api/auth/login/', {
            'email': '  CASEUSER@EXAMPLE.COM ',
            'password': 'Password123!'
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Reset password rejects short password & supports case-insensitive lookup
        short_reset = self.client.post('/api/auth/reset-password/', {
            'email': 'CASEUSER@EXAMPLE.COM',
            'new_password': '123',
            'confirm_password': '123'
        })
        self.assertEqual(short_reset.status_code, status.HTTP_400_BAD_REQUEST)

        ok_reset = self.client.post('/api/auth/reset-password/', {
            'email': '  CASEUSER@EXAMPLE.COM ',
            'new_password': 'NewPassword@123',
            'confirm_password': 'NewPassword@123'
        })
        self.assertEqual(ok_reset.status_code, status.HTTP_200_OK)
        login_after = self.client.post('/api/auth/login/', {
            'email': 'caseuser@example.com',
            'password': 'NewPassword@123'
        })
        self.assertEqual(login_after.status_code, status.HTTP_200_OK)


