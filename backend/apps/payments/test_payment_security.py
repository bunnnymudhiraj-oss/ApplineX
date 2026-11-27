import hmac
import hashlib
import json
import datetime
from decimal import Decimal
from django.utils import timezone
from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.payments.models import Payment

User = get_user_model()

class PaymentSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.customer = User.objects.create_user(
            username='pay_cust',
            email='pay_cust@test.com',
            password='Password@123',
            role='customer'
        )

        self.category = Category.objects.create(name='ACs', slug='air-conditioners')
        self.appliance = Appliance.objects.create(
            name='Test Inverter AC',
            appliance_code='APP-TEST-AC',
            category=self.category,
            monthly_price=Decimal('1000.00'),
            security_deposit=Decimal('2000.00')
        )

        now = timezone.now().date()
        self.rental = Rental.objects.create(
            customer=self.customer,
            appliance=self.appliance,
            duration_months=3,
            start_date=now,
            end_date=now + datetime.timedelta(days=90),
            monthly_rate=Decimal('1000.00'),
            security_deposit=Decimal('2000.00'),
            total_amount=Decimal('3000.00'),
            upfront_total_paid=Decimal('3000.00'),
            status='pending'
        )

    def test_simulated_payment_sets_flag(self):
        """Verify simulated checkout sets is_simulated=True and returns audit notice."""
        self.client.force_authenticate(user=self.customer)
        res = self.client.post('/api/payments/', {
            'rental_id': self.rental.id,
            'amount': 3000.00,
            'payment_method': 'card'
        }, format='json')

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data.get('is_simulated'))
        self.assertIn('simulation_notice', res.data)

        # Check DB Payment record
        pmt = Payment.objects.filter(rental=self.rental).first()
        self.assertIsNotNone(pmt)
        self.assertTrue(pmt.is_simulated)

    @override_settings(ENFORCE_WEBHOOK_SIGNATURE_IN_TEST=True, RAZORPAY_WEBHOOK_SECRET='test_secret_12345')
    def test_razorpay_webhook_signature_verification(self):
        """Verify webhook rejects requests with invalid or missing HMAC signatures."""
        payload = {
            'event': 'payment.captured',
            'transaction_reference': 'TXN_TEST_WEBHOOK_001',
            'amount': 3000.00,
            'rental_id': self.rental.rental_id
        }
        raw_body = json.dumps(payload).encode('utf-8')

        # 1. Missing signature -> 401 Unauthorized
        res_no_sig = self.client.post(
            '/api/payments/webhook/',
            data=raw_body,
            content_type='application/json'
        )
        self.assertEqual(res_no_sig.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Tampered / Invalid signature -> 401 Unauthorized
        res_bad_sig = self.client.post(
            '/api/payments/webhook/',
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE='forged_invalid_signature_hex'
        )
        self.assertEqual(res_bad_sig.status_code, status.HTTP_401_UNAUTHORIZED)

        # 3. Valid HMAC-SHA256 signature -> 200 OK
        valid_sig = hmac.new(b'test_secret_12345', raw_body, hashlib.sha256).hexdigest()
        res_valid = self.client.post(
            '/api/payments/webhook/',
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig
        )
        self.assertEqual(res_valid.status_code, status.HTTP_200_OK)
        self.assertTrue(res_valid.data.get('verified_gateway_processing'))

        # Check DB payment record is marked as verified (is_simulated=False)
        verified_pmt = Payment.objects.get(transaction_reference='TXN_TEST_WEBHOOK_001')
        self.assertFalse(verified_pmt.is_simulated)

        # 4. Idempotency test: Re-submitting the exact same webhook payload
        res_duplicate = self.client.post(
            '/api/payments/webhook/',
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig
        )
        self.assertEqual(res_duplicate.status_code, status.HTTP_200_OK)
        self.assertTrue(res_duplicate.data.get('already_processed'))

    @override_settings(RAZORPAY_WEBHOOK_SECRET='test_secret_12345')
    def test_webhook_event_and_amount_validation(self):
        """Verify webhook rejects unauthorized events and severe underpayments."""
        # A. Unsupported event
        payload_invalid_event = {
            'event': 'user.unauthorized_injection',
            'transaction_reference': 'TXN_EVENT_BAD',
            'amount': 3000.00,
            'rental_id': self.rental.rental_id
        }
        body_a = json.dumps(payload_invalid_event).encode('utf-8')
        sig_a = hmac.new(b'test_secret_12345', body_a, hashlib.sha256).hexdigest()
        res_a = self.client.post(
            '/api/payments/webhook/',
            data=body_a,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=sig_a
        )
        self.assertEqual(res_a.status_code, status.HTTP_400_BAD_REQUEST)

        # B. Severe underpayment (sending ₹50 for a ₹3,000 obligation)
        payload_underpaid = {
            'event': 'payment.captured',
            'transaction_reference': 'TXN_UNDERPAID',
            'amount': 50.00,
            'rental_id': self.rental.rental_id
        }
        body_b = json.dumps(payload_underpaid).encode('utf-8')
        sig_b = hmac.new(b'test_secret_12345', body_b, hashlib.sha256).hexdigest()
        res_b = self.client.post(
            '/api/payments/webhook/',
            data=body_b,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=sig_b
        )
        self.assertEqual(res_b.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('underpaid', res_b.data.get('error', '').lower())
