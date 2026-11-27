from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.authentication.permissions import (
    IsAdminUserRole,
    IsSupportUserRole,
    IsTechnicianUserRole,
    IsCustomerUserRole,
    IsOwnerOrAdmin
)

User = get_user_model()

class RoleBasedAccessControlTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.admin_user = User.objects.create_user(
            username='admin_test',
            email='admin@test.com',
            password='Password@123',
            role='admin'
        )
        self.support_user = User.objects.create_user(
            username='support_test',
            email='support@test.com',
            password='Password@123',
            role='support'
        )
        self.technician_user = User.objects.create_user(
            username='tech_test',
            email='tech@test.com',
            password='Password@123',
            role='technician'
        )
        self.customer_user = User.objects.create_user(
            username='cust_test',
            email='cust@test.com',
            password='Password@123',
            role='customer'
        )

    def test_permission_classes_logic(self):
        """Verify role predicates evaluate correctly across roles."""
        class MockRequest:
            def __init__(self, user):
                self.user = user

        # Admin
        perm_admin = IsAdminUserRole()
        self.assertTrue(perm_admin.has_permission(MockRequest(self.admin_user), None))
        self.assertFalse(perm_admin.has_permission(MockRequest(self.customer_user), None))
        self.assertFalse(perm_admin.has_permission(MockRequest(self.support_user), None))

        # Support
        perm_support = IsSupportUserRole()
        self.assertTrue(perm_support.has_permission(MockRequest(self.admin_user), None))
        self.assertTrue(perm_support.has_permission(MockRequest(self.support_user), None))
        self.assertFalse(perm_support.has_permission(MockRequest(self.customer_user), None))

        # Technician
        perm_tech = IsTechnicianUserRole()
        self.assertTrue(perm_tech.has_permission(MockRequest(self.admin_user), None))
        self.assertTrue(perm_tech.has_permission(MockRequest(self.technician_user), None))
        self.assertFalse(perm_tech.has_permission(MockRequest(self.customer_user), None))

        # Customer
        perm_cust = IsCustomerUserRole()
        self.assertTrue(perm_cust.has_permission(MockRequest(self.customer_user), None))
        self.assertFalse(perm_cust.has_permission(MockRequest(self.admin_user), None))

    def test_reports_views_rbac_protection(self):
        """Verify that administrative report views reject unauthenticated and customer requests."""
        # 1. Unauthenticated request to Analytics -> 401 or 403
        res = self.client.get('/api/reports/analytics/')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

        # 2. Customer requesting Admin Analytics -> 403 Forbidden
        self.client.force_authenticate(user=self.customer_user)
        res = self.client.get('/api/reports/analytics/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Support staff requesting Admin Analytics -> 200 OK
        self.client.force_authenticate(user=self.support_user)
        res = self.client.get('/api/reports/analytics/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        # 4. Confidential Monthly Rentals PDF -> Customer rejected
        self.client.force_authenticate(user=self.customer_user)
        res = self.client.get('/api/reports/pdf/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
