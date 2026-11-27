import datetime
from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from apps.appliances.models import Appliance, Category, ApplianceUnit
from apps.rentals.models import Rental, MonthlyInvoice, RentalSettlement
from apps.payments.models import Payment
from apps.rentals.settlement_calculator import (
    calculate_rental_settlement,
    execute_final_rental_settlement,
    quantize_inr
)
from apps.ai_engine.intent_router import classify_and_route_intent

User = get_user_model()


class RentalSettlementCalculatorTests(TestCase):
    """
    Automated Test Suite for Requirement 15:
    Accurate Rental Billing, Cancellation, and Final Settlement Calculator
    """

    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username='settle_customer',
            email='settle_customer@example.com',
            password='Password123!',
            role='customer'
        )
        self.admin = User.objects.create_user(
            username='settle_admin',
            email='settle_admin@example.com',
            password='AdminPassword123!',
            role='admin'
        )
        self.category = Category.objects.create(name='Smart Refrigerators', slug='smart-refrigerators')
        self.appliance = Appliance.objects.create(
            name='Frost Free Smart Refrigerator 340L',
            category=self.category,
            brand='LG',
            monthly_price=1200.00,
            security_deposit=2000.00,
            status='available'
        )
        self.unit = ApplianceUnit.objects.create(
            appliance=self.appliance,
            serial_number='SN-SETTLE-LG-101',
            status='available'
        )

    def _create_rental(
        self,
        duration_months=6,
        start_date=None,
        monthly_rate=Decimal('1200.00'),
        security_deposit=Decimal('2000.00'),
        proration_rule='daily_30_basis',
        notice_period_days=0,
        min_commitment=1,
        early_cancellation_fee=Decimal('0.00'),
        initial_status='active',
        months_prepaid=1
    ):
        if start_date is None:
            start_date = datetime.date(2026, 1, 1)
        end_date = start_date + datetime.timedelta(days=duration_months * 30)

        rent_paid_upfront = monthly_rate * Decimal(months_prepaid)
        upfront_total = rent_paid_upfront + security_deposit + Decimal('0.00')

        rental = Rental.objects.create(
            customer=self.customer,
            appliance=self.appliance,
            assigned_unit=self.unit,
            duration_months=duration_months,
            start_date=start_date,
            end_date=end_date,
            monthly_rate=monthly_rate,
            first_month_rent=monthly_rate,
            security_deposit=security_deposit,
            delivery_fee=Decimal('0.00'),
            damage_protection_opt_in=False,
            damage_protection_fee=Decimal('0.00'),
            upfront_total_paid=upfront_total,
            subtotal=upfront_total,
            total_amount=(monthly_rate * duration_months) + security_deposit,
            delivery_address='100 MG Road, Bengaluru',
            delivery_phone='9876543210',
            status=initial_status,
            proration_rule=proration_rule,
            notice_period_days=notice_period_days,
            minimum_commitment_months=min_commitment,
            early_cancellation_fee=early_cancellation_fee
        )

        # Record payment for upfront amount
        Payment.objects.create(
            customer=self.customer,
            rental=rental,
            amount=upfront_total,
            payment_method='upi',
            status='successful',
            transaction_reference=f"TXN-UPFRONT-{rental.rental_id}"
        )

        return rental

    # -------------------------------------------------------------------------
    # Scenario 1: Cancellation Before First Billing Date (Pre-Delivery)
    # -------------------------------------------------------------------------
    def test_01_cancellation_pre_delivery_full_refund(self):
        """Pre-dispatch cancellation gives 100% full refund, 0 active days, 0 rental charge."""
        rental = self._create_rental(initial_status='payment_completed')
        calc = calculate_rental_settlement(rental, cancellation_date=rental.start_date, as_estimate=True)

        self.assertTrue(calc['is_pre_delivery'])
        self.assertEqual(calc['total_active_days'], 0)
        self.assertEqual(calc['gross_rental_charges'], 0.0)
        self.assertEqual(calc['transit_pickup_fee'], 0.0)
        self.assertEqual(calc['total_refund_payable_to_customer'], 3200.00) # 1200 rent + 2000 deposit
        self.assertEqual(calc['net_settlement_balance'], 3200.00)

    def test_01b_cancellation_post_dispatch_deducts_199_transit(self):
        """Post-dispatch cancellation deducts disclosed nominal transit fee."""
        rental = self._create_rental(initial_status='dispatched')
        calc = calculate_rental_settlement(rental, cancellation_date=rental.start_date, as_estimate=True)

        self.assertTrue(calc['is_pre_delivery'])
        self.assertEqual(calc['transit_pickup_fee'], 199.00)
        self.assertEqual(calc['net_settlement_balance'], 3200.00 - 199.00)

    # -------------------------------------------------------------------------
    # Scenario 2: Cancellation Exactly at Billing Boundary (1 Month)
    # -------------------------------------------------------------------------
    def test_02_cancellation_exactly_at_billing_boundary(self):
        """Cancellation exactly at 1-month boundary charges exactly 1 full month and 0 prorated days."""
        # 2026-01-01 to 2026-02-01 = exactly 1 month
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)
        calc = calculate_rental_settlement(rental, cancellation_date=datetime.date(2026, 2, 1), as_estimate=True)

        self.assertEqual(calc['billable_full_months'], 1)
        self.assertEqual(calc['billable_prorated_days'], 0)
        self.assertEqual(calc['gross_rental_charges'], 1200.00)
        self.assertEqual(calc['remaining_rent_payable'], 0.0) # 1st month rent of 1200 was paid upfront
        self.assertEqual(calc['net_deposit_refund'], 2000.00)
        self.assertEqual(calc['net_settlement_balance'], 2000.00)

    # -------------------------------------------------------------------------
    # Scenario 3: Cancellation After 1 Month and 4 Days (Specification Example)
    # -------------------------------------------------------------------------
    def test_03_cancellation_after_1_month_and_4_days(self):
        """
        Matches exact prompt illustrative example:
        Monthly rent: ₹1,200. 1st month paid. Duration: 1 month and 4 days.
        Deposit: ₹2,000. 30-day billing basis.
        Additional 4 days: 1200 / 30 * 4 = ₹160.
        Gross rent: ₹1,360. Rent paid: ₹1,200. Remaining rent due: ₹160.
        Deposit refund: ₹2,000.
        Net settlement: ₹1,840 refund payout to customer.
        """
        rental = self._create_rental(
            start_date=datetime.date(2026, 1, 1),
            monthly_rate=Decimal('1200.00'),
            security_deposit=Decimal('2000.00'),
            proration_rule='daily_30_basis',
            notice_period_days=0
        )
        cancellation_date = datetime.date(2026, 2, 5) # 1 month (Feb 1) + 4 days (Feb 5)
        calc = calculate_rental_settlement(rental, cancellation_date=cancellation_date, as_estimate=True)

        self.assertEqual(calc['billable_full_months'], 1)
        self.assertEqual(calc['billable_prorated_days'], 4)
        self.assertEqual(calc['gross_rental_charges'], 1360.00) # 1200 + 160
        self.assertEqual(calc['payments_already_received'], 1200.00)
        self.assertEqual(calc['remaining_rent_payable'], 160.00)
        self.assertEqual(calc['security_deposit_held'], 2000.00)
        self.assertEqual(calc['damage_qc_deduction'], 0.0)
        self.assertEqual(calc['net_deposit_refund'], 2000.00)
        # Net payout: Deposit refund (2000) - Remaining rent (160) = 1840
        self.assertEqual(calc['net_settlement_balance'], 1840.00)

    # -------------------------------------------------------------------------
    # Scenario 4: Cancellation After Several Additional Days or Months
    # -------------------------------------------------------------------------
    def test_04_cancellation_after_multiple_months_and_days(self):
        """2 months and 10 days on 30-day basis."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)
        cancellation_date = datetime.date(2026, 3, 11) # 2 months (March 1) + 10 days
        calc = calculate_rental_settlement(rental, cancellation_date=cancellation_date, as_estimate=True)

        self.assertEqual(calc['billable_full_months'], 2)
        self.assertEqual(calc['billable_prorated_days'], 10)
        # 2 * 1200 + (1200 / 30 * 10) = 2400 + 400 = 2800.00
        self.assertEqual(calc['gross_rental_charges'], 2800.00)
        # 1 month (1200) was paid upfront, remaining rent payable is 1600
        self.assertEqual(calc['remaining_rent_payable'], 1600.00)
        self.assertEqual(calc['net_settlement_balance'], 2000.00 - 1600.00) # 400 net refund

    # -------------------------------------------------------------------------
    # Scenario 5: Leap-Year and Different-Length Calendar Months
    # -------------------------------------------------------------------------
    def test_05_leap_year_february_actual_calendar_proration(self):
        """
        In daily_actual_calendar:
        February 2024 (leap year) has 29 days.
        4 days prorated = 1200 / 29 * 4 = 165.52.
        Whereas in February 2025 (non-leap year) with 28 days:
        4 days prorated = 1200 / 28 * 4 = 171.43.
        """
        # Leap year 2024
        rental_leap = self._create_rental(
            start_date=datetime.date(2024, 2, 1),
            proration_rule='daily_actual_calendar',
            notice_period_days=0
        )
        calc_leap = calculate_rental_settlement(rental_leap, cancellation_date=datetime.date(2024, 2, 5), as_estimate=True)
        # 4 days in Feb 2024 (29 days)
        expected_leap = quantize_inr((Decimal('1200.00') * Decimal('4')) / Decimal('29'))
        self.assertEqual(Decimal(str(calc_leap['gross_rental_charges'])), expected_leap)

        # Non-leap year 2025
        rental_non_leap = self._create_rental(
            start_date=datetime.date(2025, 2, 1),
            proration_rule='daily_actual_calendar',
            notice_period_days=0
        )
        calc_non_leap = calculate_rental_settlement(rental_non_leap, cancellation_date=datetime.date(2025, 2, 5), as_estimate=True)
        # 4 days in Feb 2025 (28 days)
        expected_non_leap = quantize_inr((Decimal('1200.00') * Decimal('4')) / Decimal('28'))
        self.assertEqual(Decimal(str(calc_non_leap['gross_rental_charges'])), expected_non_leap)

    # -------------------------------------------------------------------------
    # Scenario 6: Daily Prorating vs. Full-Period Billing
    # -------------------------------------------------------------------------
    def test_06_daily_proration_vs_full_period_billing(self):
        """In full_period billing, any remainder days within a month bill for the full month."""
        rental_daily = self._create_rental(start_date=datetime.date(2026, 1, 1), proration_rule='daily_30_basis', notice_period_days=0)
        calc_daily = calculate_rental_settlement(rental_daily, cancellation_date=datetime.date(2026, 2, 5), as_estimate=True)
        self.assertEqual(calc_daily['gross_rental_charges'], 1360.00)

        rental_full = self._create_rental(start_date=datetime.date(2026, 1, 1), proration_rule='full_period', notice_period_days=0)
        calc_full = calculate_rental_settlement(rental_full, cancellation_date=datetime.date(2026, 2, 5), as_estimate=True)
        # 1 month and 4 days bills for 2 full months (2 * 1200 = 2400.00)
        self.assertEqual(calc_full['gross_rental_charges'], 2400.00)
        self.assertEqual(calc_full['remaining_rent_payable'], 1200.00)

    # -------------------------------------------------------------------------
    # Scenario 7: Minimum Rental Commitments and Notice Periods
    # -------------------------------------------------------------------------
    def test_07_notice_period_and_minimum_commitment(self):
        """Notice period extends billable cutoff by contractual days; minimum commitment applies early exit charge."""
        # 7-day notice period on Day 20 extends cutoff to Day 27
        rental = self._create_rental(
            start_date=datetime.date(2026, 1, 1),
            notice_period_days=7,
            min_commitment=3,
            early_cancellation_fee=Decimal('350.00')
        )
        cancellation_date = datetime.date(2026, 1, 20)
        calc = calculate_rental_settlement(rental, cancellation_date=cancellation_date, as_estimate=True)

        self.assertEqual(calc['notice_days_applied'], 7)
        self.assertEqual(calc['effective_cutoff_date'], '2026-01-27')
        self.assertEqual(calc['early_cancellation_charge'], 350.00)
        self.assertIn('EARLY_TERMINATION_FEE', [item['code'] for item in calc['itemized_breakdown']])

    # -------------------------------------------------------------------------
    # Scenario 8: Unpaid Invoices and Authorized Late Fees Included
    # -------------------------------------------------------------------------
    def test_08_unpaid_invoices_and_late_fees_in_settlement(self):
        """Outstanding late fees from overdue monthly invoices are included in final balance dues."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)
        # Add an overdue invoice with late fee
        MonthlyInvoice.objects.create(
            rental=rental,
            invoice_number='INV-TEST-SETTLE-M02',
            billing_month_number=2,
            billing_cycle_start=datetime.date(2026, 2, 1),
            billing_cycle_end=datetime.date(2026, 3, 1),
            due_date=datetime.date(2026, 2, 1),
            rent_amount=Decimal('1200.00'),
            total_due=Decimal('1260.00'),
            late_fee_amount=Decimal('60.00'),
            late_fee_waived=Decimal('0.00'),
            amount_paid=Decimal('0.00'),
            balance_due=Decimal('1260.00'),
            status='overdue'
        )

        calc = calculate_rental_settlement(rental, cancellation_date=datetime.date(2026, 2, 10), as_estimate=True)
        self.assertEqual(calc['outstanding_late_fees'], 60.00)
        self.assertEqual(calc['total_dues_payable_by_customer'], calc['remaining_rent_payable'] + 60.00)

    # -------------------------------------------------------------------------
    # Scenario 9: Security Deposit Deductions (Damage QC & Logistics)
    # -------------------------------------------------------------------------
    def test_09_security_deposit_deductions_qc_damage(self):
        """QC physical damages and logistics deduct from deposit without double deducting."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)
        calc = calculate_rental_settlement(
            rental,
            cancellation_date=datetime.date(2026, 2, 1),
            damage_deduction=Decimal('500.00'),
            damage_reason='Broken vegetable crisper drawer',
            logistics_deduction=Decimal('100.00'),
            as_estimate=True
        )

        self.assertEqual(calc['security_deposit_held'], 2000.00)
        self.assertEqual(calc['damage_qc_deduction'], 500.00)
        self.assertEqual(calc['transit_pickup_fee'], 100.00)
        # Net deposit refund: 2000 - 500 - 100 = 1400.00
        self.assertEqual(calc['net_deposit_refund'], 1400.00)
        self.assertEqual(calc['net_settlement_balance'], 1400.00)

    # -------------------------------------------------------------------------
    # Scenario 10: Prepaid Unused Period Refund
    # -------------------------------------------------------------------------
    def test_10_prepaid_unused_period_refund(self):
        """Customer prepaid 3 months upfront (3600), cancels after 1 month. 2 unused months (2400) refunded."""
        rental = self._create_rental(
            start_date=datetime.date(2026, 1, 1),
            months_prepaid=3,
            notice_period_days=0
        )
        calc = calculate_rental_settlement(rental, cancellation_date=datetime.date(2026, 2, 1), as_estimate=True)

        self.assertEqual(calc['billable_full_months'], 1)
        self.assertEqual(calc['gross_rental_charges'], 1200.00)
        self.assertEqual(calc['payments_already_received'], 3600.00)
        self.assertEqual(calc['prepaid_rent_refund'], 2400.00)
        self.assertEqual(calc['net_deposit_refund'], 2000.00)
        # Net payout = 2400 prepaid refund + 2000 deposit = 4400.00
        self.assertEqual(calc['net_settlement_balance'], 4400.00)

    # -------------------------------------------------------------------------
    # Scenario 11: Final Settlement Execution & Audit Persistence
    # -------------------------------------------------------------------------
    def test_11_execute_final_rental_settlement(self):
        """Executing final settlement creates RentalSettlement audit, completes rental, and issues refund."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)
        settlement = execute_final_rental_settlement(
            rental=rental,
            staff_user=self.admin,
            cancellation_date=datetime.date(2026, 2, 5),
            damage_deduction=Decimal('200.00'),
            damage_reason='Minor door scratch',
            notes='Final QC completed by logistics hub.'
        )

        self.assertIsNotNone(settlement)
        self.assertEqual(settlement.settlement_type, 'final_settlement')
        self.assertEqual(settlement.status, 'settled')
        self.assertEqual(settlement.approved_by, self.admin)
        self.assertTrue(settlement.settlement_id.startswith('SET-'))
        self.assertEqual(settlement.damage_qc_deduction, Decimal('200.00'))

        rental.refresh_from_db()
        self.assertEqual(rental.status, 'completed')
        self.assertTrue(rental.deposit_refunded)
        self.assertEqual(rental.deposit_deduction_amount, Decimal('200.00'))

        # Check refund payment was recorded
        refund_pmt = Payment.objects.filter(rental=rental, status='refunded').first()
        self.assertIsNotNone(refund_pmt)

        # Duplicate settlement execution must be rejected
        with self.assertRaises(ValueError):
            execute_final_rental_settlement(rental, self.admin)

    # -------------------------------------------------------------------------
    # Scenario 12: REST API Endpoints Verification
    # -------------------------------------------------------------------------
    def test_12_api_settlement_estimate_and_confirm(self):
        """Customer can request settlement estimate via API; Admin can confirm final settlement."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)

        # 1. Customer GET estimate
        self.client.force_authenticate(user=self.customer)
        res_get = self.client.get(f'/api/rentals/{rental.id}/settlement-estimate/?cancellation_date=2026-02-05')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data['billable_full_months'], 1)
        self.assertEqual(res_get.data['billable_prorated_days'], 4)
        self.assertEqual(res_get.data['remaining_rent_payable'], 160.00)

        # 2. Customer POST request quote & return
        res_quote = self.client.post(f'/api/rentals/{rental.id}/settlement-estimate/', {
            'cancellation_date': '2026-02-05',
            'reason': 'Moving to a new apartment'
        })
        self.assertEqual(res_quote.status_code, status.HTTP_200_OK)
        self.assertTrue(res_quote.data['quote_id'].startswith('EST-'))

        # 3. Admin POST confirm final settlement
        self.client.force_authenticate(user=self.admin)
        res_confirm = self.client.post(f'/api/rentals/{rental.id}/settlement-confirm/', {
            'cancellation_date': '2026-02-05',
            'damage_deduction': '100.00',
            'damage_reason': 'Sticker residue cleaned'
        })
        self.assertEqual(res_confirm.status_code, status.HTTP_200_OK)
        self.assertTrue(res_confirm.data['settlement']['settlement_id'].startswith('SET-'))
        self.assertEqual(res_confirm.data['rental']['status'], 'completed')

    # -------------------------------------------------------------------------
    # Scenario 13: AI Chat Integration Scenario Verification
    # -------------------------------------------------------------------------
    def test_13_ai_chat_settlement_inquiries(self):
        """AI Concierge correctly routes and explains settlement calculation with transparent breakdown."""
        rental = self._create_rental(start_date=datetime.date(2026, 1, 1), notice_period_days=0)

        queries = [
            "How much do I need to pay if I return after 1 month and 4 days?",
            "How much will I get back if I cancel today?",
            "What is my final settlement calculation breakdown?"
        ]

        for q in queries:
            res = classify_and_route_intent(user=self.customer, message=q)
            text = res.get('text') or res.get('message') or ''
            self.assertIn('Rental Settlement', text)
            self.assertIn('Base Monthly Rent', text)
            self.assertIn('Security Deposit', text)
            self.assertIn('estimate', text.lower())

