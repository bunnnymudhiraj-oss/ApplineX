import datetime
from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from apps.appliances.models import Appliance, Category, ApplianceUnit
from apps.rentals.models import (
    Rental, MonthlyInvoice, LateFeePolicy, PaymentReminderLog,
    FeeAdjustmentLog, RecoveryContactLog
)
from apps.payments.models import Payment
from apps.support.models import SupportTicket
from apps.maintenance.models import AppNotification
from apps.rentals.recovery_service import (
    sync_rental_monthly_invoices,
    evaluate_and_apply_late_fees,
    dispatch_invoice_reminders,
    process_all_overdue_rentals,
    waive_or_adjust_late_fee,
    process_invoice_payment,
    raise_billing_dispute
)

User = get_user_model()


class OverdueRecoveryLifecycleTests(TestCase):
    """
    Complete Active Rental Payment, Overdue Reminder, and Recovery Management Test Suite
    Covers all 15 required lifecycle scenarios from Section I.
    """

    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username='john_customer',
            email='john@example.com',
            password='Password123!',
            role='customer'
        )
        self.admin = User.objects.create_user(
            username='sarah_admin',
            email='admin@example.com',
            password='AdminPassword123!',
            role='admin'
        )
        self.category = Category.objects.create(name='Smart Washers', slug='smart-washers')
        self.appliance = Appliance.objects.create(
            name='AI Front Load Washer 8kg',
            category=self.category,
            brand='Bosch',
            monthly_price=1200.00,
            security_deposit=2000.00,
            status='available'
        )
        self.unit = ApplianceUnit.objects.create(
            appliance=self.appliance,
            serial_number='SN-TEST-BOSCH-001',
            status='available'
        )

        # Standard Policy: 3-day grace period, 5% fee, max cap 500
        LateFeePolicy.objects.all().delete()
        self.policy = LateFeePolicy.objects.create(
            name='Standard Rental Late Fee Policy',
            grace_period_days=3,
            fee_type='percentage',
            fee_rate=Decimal('5.00'),
            fixed_amount=Decimal('150.00'),
            max_cap=Decimal('500.00'),
            reminder_cadence_days=7,
            max_reminders=10,
            is_active=True
        )

    def _create_test_rental(self, duration_months=3, start_date=None, monthly_rate=Decimal('1200.00')):
        if start_date is None:
            start_date = timezone.localdate()
        end_date = start_date + datetime.timedelta(days=duration_months * 30)

        rental = Rental.objects.create(
            customer=self.customer,
            appliance=self.appliance,
            assigned_unit=self.unit,
            duration_months=duration_months,
            start_date=start_date,
            end_date=end_date,
            monthly_rate=monthly_rate,
            first_month_rent=monthly_rate,
            security_deposit=Decimal('2000.00'),
            delivery_fee=Decimal('199.00'),
            damage_protection_opt_in=False,
            damage_protection_fee=Decimal('0.00'),
            upfront_total_paid=monthly_rate + Decimal('2000.00') + Decimal('199.00'),
            subtotal=monthly_rate + Decimal('2000.00') + Decimal('199.00'),
            total_amount=(monthly_rate * duration_months) + Decimal('2000.00') + Decimal('199.00'),
            delivery_address='42 Horizon View, Sector 5, Bengaluru',
            delivery_phone='9876543210',
            status='active'
        )
        sync_rental_monthly_invoices(rental)
        return rental

    # -------------------------------------------------------------------------
    # Scenario 1: Upcoming payment reminder (3 days before due date)
    # -------------------------------------------------------------------------
    def test_01_upcoming_payment_reminder_3_days_before(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()
        invoice.due_date = today + datetime.timedelta(days=3)
        invoice.status = 'unpaid'
        invoice.save()

        # Dispatch reminders
        log = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNotNone(log)
        self.assertEqual(log.reminder_stage, 'upcoming_3d')

        # Check idempotent log and customer notification
        notif = AppNotification.objects.filter(recipient=self.customer, title__icontains='Upcoming').first()
        self.assertIsNotNone(notif)
        self.assertIn(str(invoice.invoice_number), notif.message)

    # -------------------------------------------------------------------------
    # Scenario 2: Payment on the due date
    # -------------------------------------------------------------------------
    def test_02_payment_on_due_date(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()
        invoice.due_date = today
        invoice.status = 'unpaid'
        invoice.save()

        # Reminder on due date
        log = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNotNone(log)
        self.assertEqual(log.reminder_stage, 'due_date')

        # Customer pays full balance on due date
        self.client.force_authenticate(user=self.customer)
        pay_res = self.client.post(f'/api/rentals/invoices/{invoice.id}/pay/', {
            'amount': str(invoice.balance_due),
            'payment_method': 'upi'
        })
        self.assertEqual(pay_res.status_code, status.HTTP_200_OK)
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'paid')
        self.assertEqual(invoice.balance_due, Decimal('0.00'))

    # -------------------------------------------------------------------------
    # Scenario 3: Payment during grace period (no late fee applied)
    # -------------------------------------------------------------------------
    def test_03_payment_during_grace_period_no_late_fee(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()
        # 2 days overdue is within the 3-day grace period
        invoice.due_date = today - datetime.timedelta(days=2)
        invoice.status = 'unpaid'
        invoice.save()

        self.assertTrue(invoice.is_in_grace_period)
        fee_applied = evaluate_and_apply_late_fees(invoice, self.policy)
        self.assertEqual(fee_applied, Decimal('0.00'))
        invoice.refresh_from_db()
        self.assertEqual(invoice.late_fee_amount, Decimal('0.00'))

        # Pay during grace period
        self.client.force_authenticate(user=self.customer)
        res = self.client.post(f'/api/rentals/invoices/{invoice.id}/pay/', {})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'paid')
        self.assertEqual(invoice.late_fee_amount, Decimal('0.00'))

    # -------------------------------------------------------------------------
    # Scenario 4: Unpaid invoice after grace period (late fee applied)
    # -------------------------------------------------------------------------
    def test_04_unpaid_invoice_after_grace_period_calculates_late_fee(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()
        # 4 days past due date > 3 days grace period
        invoice.due_date = today - datetime.timedelta(days=4)
        invoice.status = 'unpaid'
        invoice.save()

        self.assertFalse(invoice.is_in_grace_period)
        fee_applied = evaluate_and_apply_late_fees(invoice, self.policy)
        # 5% of 1200 is 60.00
        self.assertEqual(fee_applied, Decimal('60.00'))
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'overdue')
        self.assertEqual(invoice.late_fee_amount, Decimal('60.00'))

    # -------------------------------------------------------------------------
    # Scenario 5: Overdue reminders on configured days (1d, 3d, 7d)
    # -------------------------------------------------------------------------
    def test_05_overdue_reminders_on_configured_cadence(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()

        # Day 1 overdue (within grace period reminder)
        invoice.due_date = today - datetime.timedelta(days=1)
        invoice.save()
        log_1d = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNotNone(log_1d)
        self.assertEqual(log_1d.reminder_stage, 'overdue_1d')

        # Day 3 overdue (last day of grace period)
        invoice.due_date = today - datetime.timedelta(days=3)
        invoice.save()
        log_3d = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNotNone(log_3d)
        self.assertEqual(log_3d.reminder_stage, 'overdue_3d')

        # Day 7 overdue (escalation)
        invoice.due_date = today - datetime.timedelta(days=7)
        invoice.save()
        log_7d = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNotNone(log_7d)
        self.assertEqual(log_7d.reminder_stage, 'escalation_7d')

    # -------------------------------------------------------------------------
    # Scenario 6: Persistent non-payment and admin escalation (7+ days)
    # -------------------------------------------------------------------------
    def test_06_persistent_non_payment_admin_escalation(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        today = timezone.localdate()
        invoice.due_date = today - datetime.timedelta(days=8)
        invoice.status = 'unpaid'
        invoice.save()

        evaluate_and_apply_late_fees(invoice, self.policy)
        dispatch_invoice_reminders(invoice, self.policy, force_stage='escalation_7d')
        invoice.refresh_from_db()

        self.assertTrue(invoice.is_escalated)
        self.assertIsNotNone(invoice.escalated_at)
        self.assertIn('Persistent non-payment', invoice.escalation_reason)

        # Verify admin received notification
        admin_notif = AppNotification.objects.filter(recipient=self.admin, title__icontains='Escalat').first()
        self.assertIsNotNone(admin_notif)

    # -------------------------------------------------------------------------
    # Scenario 7: Fixed and percentage-based late fees and fee caps
    # -------------------------------------------------------------------------
    def test_07_fixed_and_percentage_fees_with_cap(self):
        # 1. Percentage with cap test
        self.policy.fee_type = 'percentage'
        self.policy.fee_rate = Decimal('50.00')  # 50% of 1200 is 600
        self.policy.max_cap = Decimal('250.00')
        self.policy.save()

        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        invoice.due_date = timezone.localdate() - datetime.timedelta(days=5)
        invoice.save()

        fee = evaluate_and_apply_late_fees(invoice, self.policy)
        invoice.refresh_from_db()
        # Should be capped at 250 instead of 600
        self.assertEqual(fee, Decimal('250.00'))
        self.assertEqual(invoice.late_fee_amount, Decimal('250.00'))

        # 2. Fixed fee test
        self.policy.fee_type = 'fixed'
        self.policy.fixed_amount = Decimal('175.00')
        self.policy.max_cap = Decimal('500.00')
        self.policy.save()

        invoice2 = rental.invoices.filter(billing_month_number=3).first()
        invoice2.due_date = timezone.localdate() - datetime.timedelta(days=5)
        invoice2.save()

        fee2 = evaluate_and_apply_late_fees(invoice2, self.policy)
        invoice2.refresh_from_db()
        self.assertEqual(fee2, Decimal('175.00'))
        self.assertEqual(invoice2.late_fee_amount, Decimal('175.00'))

    # -------------------------------------------------------------------------
    # Scenario 8: Partial payment and remaining balance
    # -------------------------------------------------------------------------
    def test_08_partial_payment_and_remaining_balance(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        invoice.balance_due = Decimal('1200.00')
        invoice.save()

        # Pay partial amount 500
        payment, updated_inv = process_invoice_payment(
            invoice=invoice,
            amount=Decimal('500.00'),
            payment_method='card',
            customer=self.customer
        )

        updated_inv.refresh_from_db()
        self.assertEqual(updated_inv.status, 'partially_paid')
        self.assertEqual(updated_inv.amount_paid, Decimal('500.00'))
        self.assertEqual(updated_inv.balance_due, Decimal('700.00'))
        self.assertTrue(payment.is_partial)

        # Pay remainder 700
        payment2, fully_paid_inv = process_invoice_payment(
            invoice=updated_inv,
            amount=Decimal('700.00'),
            payment_method='upi',
            customer=self.customer
        )
        fully_paid_inv.refresh_from_db()
        self.assertEqual(fully_paid_inv.status, 'paid')
        self.assertEqual(fully_paid_inv.amount_paid, Decimal('1200.00'))
        self.assertEqual(fully_paid_inv.balance_due, Decimal('0.00'))
        self.assertFalse(payment2.is_partial)

    # -------------------------------------------------------------------------
    # Scenario 9: Successful payment and automatic reminder cancellation
    # -------------------------------------------------------------------------
    def test_09_successful_payment_stops_further_reminders(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        invoice.due_date = timezone.localdate() - datetime.timedelta(days=4)
        invoice.status = 'paid'
        invoice.balance_due = Decimal('0.00')
        invoice.save()

        initial_count = PaymentReminderLog.objects.filter(invoice=invoice).count()
        result = dispatch_invoice_reminders(invoice, self.policy)
        self.assertIsNone(result)
        self.assertEqual(PaymentReminderLog.objects.filter(invoice=invoice).count(), initial_count)

    # -------------------------------------------------------------------------
    # Scenario 10: Failed payment and retry
    # -------------------------------------------------------------------------
    def test_10_failed_payment_and_retry(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()

        # Customer attempts payment which fails at gateway
        failed_payment = Payment.objects.create(
            customer=self.customer,
            rental=rental,
            invoice=invoice,
            amount=Decimal('1200.00'),
            payment_method='netbanking',
            status='failed',
            error_message='Bank server timeout. Gateway declined authorization.'
        )

        self.client.force_authenticate(user=self.customer)
        # Call retry endpoint
        retry_res = self.client.post(f'/api/payments/{failed_payment.id}/retry/', {
            'payment_method': 'upi'
        })
        self.assertEqual(retry_res.status_code, status.HTTP_200_OK)
        self.assertIn('successful', retry_res.data['message'].lower())
        self.assertEqual(retry_res.data['invoice_status'], 'paid')
        self.assertEqual(retry_res.data['balance_due'], 0.0)

        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'paid')

    # -------------------------------------------------------------------------
    # Scenario 11: Duplicate webhooks and duplicate scheduled-job execution
    # -------------------------------------------------------------------------
    def test_11_duplicate_webhooks_and_idempotent_scheduled_jobs(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()

        webhook_data = {
            'event': 'payment.captured',
            'transaction_reference': 'TXN_IDEMP_998877',
            'invoice_id': invoice.id,
            'amount': '1200.00',
            'currency': 'INR',
            'status': 'captured'
        }

        # 1. First webhook delivery
        res1 = self.client.post('/api/payments/webhook/', webhook_data, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['message'], 'Payment recorded and invoice reconciled')

        # 2. Duplicate webhook delivery
        res2 = self.client.post('/api/payments/webhook/', webhook_data, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertTrue(res2.data['already_processed'])
        # Ensure only 1 payment was created
        self.assertEqual(Payment.objects.filter(transaction_reference='TXN_IDEMP_998877').count(), 1)

        # 3. Scheduled Job idempotency
        # Running evaluate_and_apply_late_fees multiple times must not multiply late fees
        invoice.due_date = timezone.localdate() - datetime.timedelta(days=10)
        invoice.status = 'overdue'
        invoice.balance_due = Decimal('1200.00')
        invoice.late_fee_amount = Decimal('60.00')
        invoice.save()

        evaluate_and_apply_late_fees(invoice, self.policy)
        first_fee = invoice.late_fee_amount
        evaluate_and_apply_late_fees(invoice, self.policy)
        invoice.refresh_from_db()
        self.assertEqual(invoice.late_fee_amount, first_fee)

    # -------------------------------------------------------------------------
    # Scenario 12: Admin fee waiver with audit history
    # -------------------------------------------------------------------------
    def test_12_admin_fee_waiver_with_audit_history(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        invoice.due_date = timezone.localdate() - datetime.timedelta(days=6)
        evaluate_and_apply_late_fees(invoice, self.policy)
        invoice.refresh_from_db()
        self.assertEqual(invoice.late_fee_amount, Decimal('60.00'))
        balance_before = invoice.balance_due

        # Admin waives late fee
        self.client.force_authenticate(user=self.admin)
        waiver_res = self.client.post(f'/api/rentals/invoices/{invoice.id}/waive-fee/', {
            'new_late_fee': '0.00',
            'reason': 'Customer experienced verified medical emergency. Courtesy 1-time waiver.'
        })
        self.assertEqual(waiver_res.status_code, status.HTTP_200_OK)

        invoice.refresh_from_db()
        self.assertTrue(invoice.late_fee_waived)
        self.assertEqual(invoice.balance_due, balance_before - Decimal('60.00'))

        # Check audit log
        log = FeeAdjustmentLog.objects.filter(invoice=invoice).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.adjusted_by, self.admin)
        self.assertEqual(log.previous_late_fee, Decimal('60.00'))
        self.assertEqual(log.new_late_fee, Decimal('0.00'))
        self.assertIn('medical emergency', log.reason)

    # -------------------------------------------------------------------------
    # Scenario 13: Billing disputes and support-ticket escalation
    # -------------------------------------------------------------------------
    def test_13_billing_dispute_creates_support_ticket_and_freezes_fee(self):
        rental = self._create_test_rental()
        invoice = rental.invoices.filter(billing_month_number=2).first()
        invoice.due_date = timezone.localdate() - datetime.timedelta(days=5)
        evaluate_and_apply_late_fees(invoice, self.policy)

        self.client.force_authenticate(user=self.customer)
        res = self.client.post(f'/api/rentals/invoices/{invoice.id}/dispute/', {
            'reason': 'billing_calculation_error',
            'dispute_details': 'I was charged twice for Month 2 due to duplicate standing instruction.'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'disputed')
        self.assertIsNotNone(invoice.support_ticket)
        self.assertIn('Month 2 due', invoice.dispute_reason)

        ticket = invoice.support_ticket
        self.assertIn(invoice.invoice_number, ticket.subject)

    # -------------------------------------------------------------------------
    # Scenario 14: Rental closure and final settlement where authorized
    # -------------------------------------------------------------------------
    def test_14_rental_closure_and_final_settlement(self):
        rental = self._create_test_rental(duration_months=3)
        # Month 1 paid. Month 2 and 3 invoices exist.
        self.assertEqual(rental.invoices.count(), 3)

        # Customer requests return, appliance returned
        rental.status = 'returned'
        rental.save()

        # Admin settles deposit
        self.client.force_authenticate(user=self.admin)
        settle_res = self.client.post(f'/api/rentals/{rental.id}/settle-deposit/', {
            'deduction_amount': '0.00',
            'deduction_reason': 'Appliance returned in immaculate condition.'
        })
        self.assertEqual(settle_res.status_code, status.HTTP_200_OK)
        rental.refresh_from_db()
        self.assertTrue(rental.deposit_refunded)
        self.assertEqual(rental.deposit_refund_amount, Decimal('2000.00'))

    # -------------------------------------------------------------------------
    # Scenario 15: Correct invoice and balance calculations across multiple active rentals
    # -------------------------------------------------------------------------
    def test_15_multiple_active_rentals_have_independent_invoices_and_totals(self):
        rental_a = self._create_test_rental(duration_months=3, monthly_rate=Decimal('1000.00'))
        rental_b = self._create_test_rental(duration_months=2, monthly_rate=Decimal('1500.00'))

        inv_a = rental_a.invoices.filter(billing_month_number=2).first()
        inv_b = rental_b.invoices.filter(billing_month_number=2).first()

        today = timezone.localdate()
        inv_a.due_date = today - datetime.timedelta(days=5)
        inv_a.save()
        evaluate_and_apply_late_fees(inv_a, self.policy)

        inv_b.due_date = today - datetime.timedelta(days=2)
        inv_b.save()
        evaluate_and_apply_late_fees(inv_b, self.policy)

        inv_a.refresh_from_db()
        inv_b.refresh_from_db()

        self.assertEqual(inv_a.status, 'overdue')
        # 5% of 1000 is 50.00
        self.assertEqual(inv_a.late_fee_amount, Decimal('50.00'))
        self.assertEqual(inv_b.late_fee_amount, Decimal('0.00'))  # in grace period

        # Query Customer Overdue Overview API
        self.client.force_authenticate(user=self.customer)
        overview_res = self.client.get('/api/rentals/invoices/my-overdue/')
        self.assertEqual(overview_res.status_code, status.HTTP_200_OK)

        data = overview_res.data
        self.assertTrue(data['has_overdue'])
        self.assertEqual(data['overdue_count'], 1)
        self.assertEqual(Decimal(str(data['total_late_fees'])), Decimal('50.00'))
