from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
import datetime

User = get_user_model()

class CancellationAndRefundPolicyTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username='rental_tester',
            email='tester@applinex.com',
            password='Password123!',
            role='customer'
        )
        self.admin = User.objects.create_user(
            username='admin_tester',
            email='admintester@applinex.com',
            password='AdminPassword123!',
            role='admin'
        )
        self.category = Category.objects.create(name='Smart Refrigerators', slug='smart-fridges')
        self.appliance = Appliance.objects.create(
            name='Test Refrigerator 300L',
            category=self.category,
            brand='Samsung',
            monthly_price=1000.00,
            security_deposit=1500.00,
            status='available'
        )

    def _create_rental(self, initial_status='payment_completed'):
        return Rental.objects.create(
            customer=self.customer,
            appliance=self.appliance,
            duration_months=3,
            start_date=datetime.date.today(),
            end_date=datetime.date.today() + datetime.timedelta(days=90),
            monthly_rate=1000.00,
            first_month_rent=1000.00,
            security_deposit=1500.00,
            delivery_fee=199.00,
            upfront_total_paid=2699.00,
            subtotal=2699.00,
            total_amount=4699.00,
            delivery_address='123 Test St',
            delivery_phone='9876543210',
            status=initial_status
        )

    def test_pre_dispatch_cancellation_gives_full_refund(self):
        """Free Pre-Dispatch Cancellation: 100% full refund with 0 deduction."""
        rental = self._create_rental(initial_status='payment_completed')
        self.client.force_authenticate(user=self.customer)

        response = self.client.post(f'/api/rentals/{rental.id}/cancel/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['refund_amount'], 2699.00)
        self.assertEqual(response.data['deduction_amount'], 0.00)
        self.assertFalse(response.data['is_post_dispatch'])

        rental.refresh_from_db()
        self.assertEqual(rental.status, 'cancelled')
        self.assertTrue(rental.deposit_refunded)
        self.assertEqual(float(rental.deposit_refund_amount), 2699.00)
        self.assertEqual(float(rental.deposit_deduction_amount), 0.00)

    def test_post_dispatch_cancellation_deducts_199_transit_fee(self):
        """Post-Dispatch Cancellation: deducts nominal disclosed ₹199 transit fee."""
        rental = self._create_rental(initial_status='dispatched')
        self.client.force_authenticate(user=self.customer)

        response = self.client.post(f'/api/rentals/{rental.id}/cancel/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['deduction_amount'], 199.00)
        self.assertEqual(response.data['refund_amount'], 2500.00)
        self.assertTrue(response.data['is_post_dispatch'])

        rental.refresh_from_db()
        self.assertEqual(rental.status, 'cancelled')
        self.assertTrue(rental.deposit_refunded)
        self.assertEqual(float(rental.deposit_refund_amount), 2500.00)
        self.assertEqual(float(rental.deposit_deduction_amount), 199.00)

    def test_duplicate_cancellation_is_prevented(self):
        """Duplicate cancellation attempts are blocked."""
        rental = self._create_rental(initial_status='payment_completed')
        self.client.force_authenticate(user=self.customer)

        first_res = self.client.post(f'/api/rentals/{rental.id}/cancel/')
        self.assertEqual(first_res.status_code, status.HTTP_200_OK)

        second_res = self.client.post(f'/api/rentals/{rental.id}/cancel/')
        self.assertEqual(second_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already been cancelled', second_res.data['error'])

    def test_active_rentals_cannot_be_cancelled_via_pre_delivery_api(self):
        """Active rentals must use return process and cannot be cancelled via cancel endpoint."""
        rental = self._create_rental(initial_status='active')
        self.client.force_authenticate(user=self.customer)

        response = self.client.post(f'/api/rentals/{rental.id}/cancel/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Early Return', response.data['error'])

    def test_deposit_settlement_prevents_duplicate_settlement(self):
        """Security deposit settlement requires admin and prevents double refunds."""
        rental = self._create_rental(initial_status='returned')
        self.client.force_authenticate(user=self.admin)

        response = self.client.post(f'/api/rentals/{rental.id}/settle-deposit/', {
            'deduction_amount': 0.0,
            'deduction_reason': 'Normal wear & tear - 100% refund approved.'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['refund_amount'], 1500.00)

        # Second settlement must be rejected
        dup_res = self.client.post(f'/api/rentals/{rental.id}/settle-deposit/', {
            'deduction_amount': 0.0
        })
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already been settled', dup_res.data['error'])

    def test_cannot_settle_deposit_on_active_rental(self):
        """Deposits cannot be settled or refunded while rental is still active."""
        rental = self._create_rental(initial_status='active')
        self.client.force_authenticate(user=self.admin)

        response = self.client.post(f'/api/rentals/{rental.id}/settle-deposit/', {
            'deduction_amount': 0.0
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('return or inspection status', response.data['error'])

    def test_cannot_rent_out_of_stock_appliance(self):
        """Booking an out-of-stock appliance must return 400 Bad Request."""
        self.appliance.status = 'out_of_stock'
        self.appliance.save()
        self.client.force_authenticate(user=self.customer)

        response = self.client.post('/api/rentals/', {
            'appliance_id': self.appliance.id,
            'duration_months': 3,
            'start_date': str(datetime.date.today()),
            'delivery_address': '456 Test Ave',
            'delivery_phone': '9876543210'
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_rent_with_past_start_date(self):
        """Booking with a past start date must be rejected."""
        from apps.appliances.models import ApplianceUnit
        ApplianceUnit.objects.create(
            appliance=self.appliance,
            serial_number='SN-TEST-12345',
            status='available'
        )
        self.appliance.status = 'available'
        self.appliance.save()
        self.client.force_authenticate(user=self.customer)

        past_date = datetime.date.today() - datetime.timedelta(days=5)
        response = self.client.post('/api/rentals/', {
            'appliance_id': self.appliance.id,
            'duration_months': 3,
            'start_date': str(past_date),
            'delivery_address': '456 Test Ave',
            'delivery_phone': '9876543210'
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
