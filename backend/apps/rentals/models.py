from django.db import models
from django.conf import settings
from django.utils import timezone
from apps.appliances.models import Appliance, ApplianceUnit
from decimal import Decimal
import datetime
import random

class Rental(models.Model):
    STATUS_CHOICES = (
        ('pending', 'Booking Requested'),
        ('approved', 'Booking Approved'),
        ('payment_completed', '1st Month Paid & Confirmed'),
        ('dispatched', 'Dispatched for Delivery'),
        ('active', 'Rental Active (In Use)'),
        ('relocation_requested', 'Relocation Requested'),
        ('return_requested', 'Return Requested'),
        ('returned', 'Returned (QC Pending)'),
        ('completed', 'Completed & Deposit Settled'),
        ('cancelled', 'Booking Cancelled'),
        ('rejected', 'Rejected'),
    )

    BILLING_FREQUENCY_CHOICES = (
        ('monthly', 'Monthly'),
        ('quarterly', 'Quarterly'),
        ('annual', 'Annual'),
    )

    PRORATION_RULE_CHOICES = (
        ('daily_30_basis', 'Daily Prorated (30-day Month Basis)'),
        ('daily_actual_calendar', 'Daily Prorated (Actual Days in Month)'),
        ('full_period', 'Full Period / Month Billing'),
    )

    QC_STATUS_CHOICES = (
        ('pending', 'QC Inspection Pending'),
        ('passed', 'QC Passed - Pristine'),
        ('minor_damage', 'Minor Wear & Tear / Scratch'),
        ('major_damage', 'Major Damage / Missing Parts'),
        ('failed', 'Total Loss / QC Failed'),
    )

    rental_id = models.CharField(max_length=50, unique=True, blank=True)
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='rentals')
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='rentals')
    assigned_unit = models.ForeignKey(ApplianceUnit, on_delete=models.SET_NULL, null=True, blank=True, related_name='rentals')
    
    # Tenure & Timeline
    duration_months = models.PositiveIntegerField(default=3)
    start_date = models.DateField(default=datetime.date.today)
    end_date = models.DateField()
    
    # Rentomojo-style Financials
    monthly_rate = models.DecimalField(max_digits=10, decimal_places=2)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    
    # Upfront Due at Checkout (Month 1 + Deposit + Delivery + Damage Waiver)
    first_month_rent = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    security_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=1000.00)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    
    damage_protection_opt_in = models.BooleanField(default=True)
    damage_protection_fee = models.DecimalField(max_digits=10, decimal_places=2, default=99.00)
    
    upfront_total_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0.00) # Contract subtotal
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00) # Total contract value
    
    # Delivery & Logistics
    delivery_address = models.TextField()
    delivery_phone = models.CharField(max_length=20)
    delivery_city = models.CharField(max_length=100, blank=True, default='Bangalore')
    delivery_pincode = models.CharField(max_length=10, blank=True, default='560001')
    delivery_date_slot = models.CharField(max_length=60, blank=True, default='Tomorrow, 9 AM - 1 PM')
    installation_required = models.BooleanField(default=True)
    
    # KYC & Security
    kyc_status = models.CharField(max_length=30, default='not_started')
    
    # Contractual Billing & Cancellation Terms
    billing_frequency = models.CharField(max_length=20, choices=BILLING_FREQUENCY_CHOICES, default='monthly')
    proration_rule = models.CharField(max_length=30, choices=PRORATION_RULE_CHOICES, default='daily_30_basis')
    minimum_commitment_months = models.PositiveIntegerField(default=1)
    notice_period_days = models.PositiveIntegerField(default=7)
    early_cancellation_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    prepaid_refund_allowed = models.BooleanField(default=True)
    cancellation_requested_at = models.DateTimeField(null=True, blank=True)
    actual_return_date = models.DateField(null=True, blank=True)
    qc_inspection_status = models.CharField(max_length=30, choices=QC_STATUS_CHOICES, default='pending')

    # Deposit Settlement on Return
    deposit_refunded = models.BooleanField(default=False)
    deposit_refund_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    deposit_deduction_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    deposit_deduction_reason = models.TextField(blank=True, default='')
    refund_transaction_ref = models.CharField(max_length=100, blank=True, default='')
    
    # Relocation Request
    relocation_requested = models.BooleanField(default=False)
    relocation_address = models.TextField(blank=True, default='')
    
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='pending')
    timeline_events = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True, default='')
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.rental_id:
            year = datetime.datetime.now().year
            rand_num = random.randint(100000, 999999)
            self.rental_id = f"RN-{year}-{rand_num}"
        
        # Calculate upfront total if not set
        if not self.upfront_total_paid:
            damage_charge = self.damage_protection_fee if self.damage_protection_opt_in else 0
            self.first_month_rent = self.monthly_rate
            self.upfront_total_paid = float(self.first_month_rent) + float(self.security_deposit) + float(self.delivery_fee) + float(damage_charge)

        if not self.timeline_events:
            self.timeline_events = [
                {
                    'status': 'Booking Requested',
                    'timestamp': timezone.now().strftime('%d %b %Y, %I:%M %p'),
                    'description': f'Rental booking requested for {self.duration_months} month(s). Delivery scheduled for {self.delivery_date_slot}.'
                }
            ]
        super().save(*args, **kwargs)

    def add_timeline_event(self, status_label, description):
        if not isinstance(self.timeline_events, list):
            self.timeline_events = []
        self.timeline_events.append({
            'status': status_label,
            'timestamp': timezone.now().strftime('%d %b %Y, %I:%M %p'),
            'description': description
        })
        self.save(update_fields=['timeline_events', 'updated_at'])

    def __str__(self):
        return f"{self.rental_id} - {self.appliance.name} ({self.customer.get_full_name() or self.customer.email})"


class MonthlyInvoice(models.Model):
    INVOICE_STATUS_CHOICES = (
        ('paid', 'Paid'),
        ('unpaid', 'Payment Due'),
        ('due_soon', 'Due Soon'),
        ('in_grace_period', 'In Grace Period'),
        ('overdue', 'Overdue'),
        ('partially_paid', 'Partially Paid'),
        ('disputed', 'Disputed'),
        ('cancelled', 'Cancelled / Waived'),
    )

    rental = models.ForeignKey(Rental, on_delete=models.CASCADE, related_name='invoices')
    invoice_number = models.CharField(max_length=60, unique=True)
    billing_month_number = models.PositiveIntegerField(default=1) # Month 1, Month 2...
    billing_cycle_start = models.DateField()
    billing_cycle_end = models.DateField()
    due_date = models.DateField()
    
    # Financial breakdown components (separate accounting entries)
    rent_amount = models.DecimalField(max_digits=10, decimal_places=2)
    damage_protection_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00) # GST 18%
    security_deposit_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    advance_rent_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    delivery_fee_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    
    # Late fee tracking
    late_fee_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    late_fee_waived = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    late_fee_applied_at = models.DateTimeField(null=True, blank=True)
    
    # Total Due & Balance
    total_due = models.DecimalField(max_digits=10, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    balance_due = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    
    status = models.CharField(max_length=20, choices=INVOICE_STATUS_CHOICES, default='unpaid')
    paid_at = models.DateTimeField(null=True, blank=True)
    transaction_reference = models.CharField(max_length=100, blank=True, default='')
    
    # Overdue Escalation & Recovery
    is_escalated = models.BooleanField(default=False)
    escalated_at = models.DateTimeField(null=True, blank=True)
    escalation_reason = models.TextField(blank=True, default='')
    
    # Dispute Tracking
    dispute_reason = models.TextField(blank=True, default='')
    disputed_at = models.DateTimeField(null=True, blank=True)
    support_ticket = models.ForeignKey(
        'support.SupportTicket', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='invoices'
    )
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['billing_month_number']

    @property
    def net_late_fee(self):
        return max(Decimal('0.00'), Decimal(str(self.late_fee_amount or 0)) - Decimal(str(self.late_fee_waived or 0)))

    @property
    def days_overdue(self):
        today = timezone.localdate()
        if self.due_date and today > self.due_date and self.status not in ['paid', 'cancelled']:
            return (today - self.due_date).days
        return 0

    @property
    def is_in_grace_period(self):
        policy = LateFeePolicy.get_active_policy()
        return 0 < self.days_overdue <= policy.grace_period_days

    def recalculate_balance(self):
        base = (
            Decimal(str(self.rent_amount or 0)) +
            Decimal(str(self.damage_protection_amount or 0)) +
            Decimal(str(self.tax_amount or 0)) +
            Decimal(str(self.security_deposit_amount or 0)) +
            Decimal(str(self.delivery_fee_amount or 0)) +
            Decimal(str(self.late_fee_amount or 0)) -
            Decimal(str(self.late_fee_waived or 0))
        )
        self.total_due = max(Decimal('0.00'), base)
        paid = Decimal(str(self.amount_paid or 0))
        rem = max(Decimal('0.00'), self.total_due - paid)
        self.balance_due = rem

        if rem <= Decimal('0.00') and (paid > 0 or self.total_due == 0):
            self.status = 'paid'
        elif paid > 0 and rem > 0:
            self.status = 'partially_paid'
        elif self.status not in ['cancelled', 'disputed']:
            policy = LateFeePolicy.get_active_policy()
            days = self.days_overdue
            today = timezone.localdate()
            if days > policy.grace_period_days:
                self.status = 'overdue'
            elif 0 < days <= policy.grace_period_days:
                self.status = 'in_grace_period'
            elif -3 <= (self.due_date - today).days <= 0:
                self.status = 'due_soon'
            else:
                self.status = 'unpaid'
        return self.balance_due

    def save(self, *args, **kwargs):
        if self.total_due is not None and not self.balance_due and self.status != 'paid':
            self.balance_due = max(Decimal('0.00'), Decimal(str(self.total_due)) - Decimal(str(self.amount_paid or 0)))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Invoice {self.invoice_number} (Month {self.billing_month_number}) - ₹{self.total_due} [{self.status.upper()}]"


class LateFeePolicy(models.Model):
    FEE_TYPE_CHOICES = (
        ('percentage', 'Percentage of Monthly Rent'),
        ('fixed', 'Fixed Flat Fee'),
    )

    name = models.CharField(max_length=120, default='Default ApplineX Late Fee Policy')
    grace_period_days = models.PositiveIntegerField(default=3) # Configurable: default 3 days
    fee_type = models.CharField(max_length=20, choices=FEE_TYPE_CHOICES, default='percentage')
    fee_rate = models.DecimalField(max_digits=5, decimal_places=2, default=5.00) # e.g. 5%
    fixed_amount = models.DecimalField(max_digits=10, decimal_places=2, default=150.00) # e.g. ₹150 flat
    max_cap = models.DecimalField(max_digits=10, decimal_places=2, default=500.00) # e.g. ₹500 cap
    reminder_cadence_days = models.PositiveIntegerField(default=7) # Remind every 7 days after escalation
    max_reminders = models.PositiveIntegerField(default=10)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_active_policy(cls):
        policy = cls.objects.filter(is_active=True).first()
        if not policy:
            policy = cls.objects.create(
                name='Default ApplineX Late Fee Policy',
                grace_period_days=3,
                fee_type='percentage',
                fee_rate=5.00,
                fixed_amount=150.00,
                max_cap=500.00,
                reminder_cadence_days=7,
                max_reminders=10,
                is_active=True
            )
        return policy

    def calculate_fee(self, rent_amount):
        rent = Decimal(str(rent_amount or 0))
        if self.fee_type == 'percentage':
            fee = round(rent * (Decimal(str(self.fee_rate)) / Decimal('100.00')), 2)
        else:
            fee = Decimal(str(self.fixed_amount))
        cap = Decimal(str(self.max_cap))
        return min(fee, cap)

    def __str__(self):
        return f"{self.name} ({self.grace_period_days} days grace, {self.fee_type}: {self.fee_rate if self.fee_type == 'percentage' else self.fixed_amount})"


class PaymentReminderLog(models.Model):
    STAGE_CHOICES = (
        ('upcoming_3d', 'Upcoming Payment (3 Days Before)'),
        ('due_date', 'Payment Due Today'),
        ('overdue_1d', 'Gentle Reminder (1 Day Overdue)'),
        ('overdue_3d', 'Grace Period Ending / Strong Reminder (3 Days Overdue)'),
        ('escalation_7d', 'Escalation Notice (7 Days Overdue)'),
        ('overdue_continued', 'Controlled Periodic Reminder (>7 Days Overdue)'),
        ('custom_manual', 'Manual Staff Dispatch'),
    )

    STATUS_CHOICES = (
        ('delivered', 'Delivered'),
        ('failed', 'Failed'),
    )

    invoice = models.ForeignKey(MonthlyInvoice, on_delete=models.CASCADE, related_name='reminder_logs')
    rental = models.ForeignKey(Rental, on_delete=models.CASCADE, related_name='payment_reminder_logs')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='payment_reminder_logs')
    
    reminder_stage = models.CharField(max_length=50, choices=STAGE_CHOICES)
    due_date = models.DateField()
    days_overdue = models.IntegerField(default=0)
    amount_due = models.DecimalField(max_digits=10, decimal_places=2)
    channel = models.CharField(max_length=30, default='in_app')
    title = models.CharField(max_length=255)
    message = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='delivered')
    metadata = models.JSONField(default=dict, blank=True)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-sent_at']

    def __str__(self):
        return f"Reminder [{self.reminder_stage}] for {self.invoice.invoice_number} ({self.customer.email})"


class FeeAdjustmentLog(models.Model):
    invoice = models.ForeignKey(MonthlyInvoice, on_delete=models.CASCADE, related_name='fee_adjustments')
    adjusted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='fee_adjustments_granted'
    )
    previous_late_fee = models.DecimalField(max_digits=10, decimal_places=2)
    new_late_fee = models.DecimalField(max_digits=10, decimal_places=2)
    waived_amount = models.DecimalField(max_digits=10, decimal_places=2)
    reason = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Fee Adj on {self.invoice.invoice_number}: -₹{self.waived_amount} ({self.reason[:30]})"


class RecoveryContactLog(models.Model):
    OUTCOME_CHOICES = (
        ('contacted', 'Contacted Customer'),
        ('promised_to_pay', 'Promised to Pay by Date'),
        ('disputed_charge', 'Disputed Billing / Charges'),
        ('hardship_reported', 'Financial Hardship Reported'),
        ('payment_arrangement_agreed', 'Payment Arrangement Agreed'),
        ('unreachable', 'Customer Unreachable'),
        ('resolved', 'Resolved & Paid'),
    )

    CHANNEL_CHOICES = (
        ('phone', 'Phone Call'),
        ('email', 'Email'),
        ('whatsapp', 'WhatsApp / SMS'),
        ('in_person', 'In-Person Visit'),
        ('ticket', 'Support Ticket Chat'),
    )

    invoice = models.ForeignKey(MonthlyInvoice, on_delete=models.CASCADE, related_name='recovery_contacts')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='recovery_contacts')
    contacted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='recovery_contacts_logged'
    )
    contact_channel = models.CharField(max_length=30, choices=CHANNEL_CHOICES, default='phone')
    contact_outcome = models.CharField(max_length=50, choices=OUTCOME_CHOICES, default='contacted')
    promised_payment_date = models.DateField(null=True, blank=True)
    notes = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Contact {self.customer.email} on {self.invoice.invoice_number}: {self.contact_outcome}"


class RentalSettlement(models.Model):
    SETTLEMENT_TYPE_CHOICES = (
        ('estimate', 'Estimate / Pre-Cancellation Quote'),
        ('final_settlement', 'Final Verified Settlement'),
    )

    STATUS_CHOICES = (
        ('draft', 'Draft / In Review'),
        ('quoted', 'Quoted to Customer'),
        ('approved', 'Approved by Staff'),
        ('settled', 'Settled & Paid Out'),
        ('disputed', 'Disputed by Customer'),
    )

    settlement_id = models.CharField(max_length=50, unique=True, blank=True)
    rental = models.ForeignKey(Rental, on_delete=models.CASCADE, related_name='settlements')
    settlement_type = models.CharField(max_length=20, choices=SETTLEMENT_TYPE_CHOICES, default='final_settlement')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft')

    # Dates
    calculation_date = models.DateTimeField(default=timezone.now)
    start_date = models.DateField()
    cancellation_date = models.DateField()
    effective_cutoff_date = models.DateField()
    actual_return_date = models.DateField(null=True, blank=True)

    # Durations
    total_active_days = models.PositiveIntegerField(default=0)
    billable_full_months = models.PositiveIntegerField(default=0)
    billable_prorated_days = models.PositiveIntegerField(default=0)
    notice_days_applied = models.PositiveIntegerField(default=0)

    # Applied Policy
    billing_frequency = models.CharField(max_length=20, default='monthly')
    proration_rule_applied = models.CharField(max_length=30, default='daily_30_basis')
    monthly_rental_rate = models.DecimalField(max_digits=10, decimal_places=2)

    # Financial Line Items
    gross_rental_charges = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    payments_already_received = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    remaining_rent_payable = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    prepaid_rent_refund = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    outstanding_late_fees = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    early_cancellation_charge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    transit_pickup_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    # Security Deposit & Deductions
    security_deposit_held = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    damage_qc_deduction = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    damage_deduction_reason = models.TextField(blank=True, default='')
    net_deposit_refund = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    # Final Summary Balances
    total_dues_payable_by_customer = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    total_refund_payable_to_customer = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    net_settlement_balance = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    # Line Items Audit
    itemized_breakdown = models.JSONField(default=list, blank=True)
    calculation_summary_text = models.TextField(blank=True, default='')

    # Transaction Audit
    refund_transaction_ref = models.CharField(max_length=100, blank=True, default='')
    refund_payment = models.ForeignKey('payments.Payment', on_delete=models.SET_NULL, null=True, blank=True, related_name='settlements')

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_settlements')
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_settlements')
    notes = models.TextField(blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.settlement_id:
            year = timezone.now().year
            rand_code = random.randint(10000, 99999)
            prefix = "EST" if self.settlement_type == 'estimate' else "SET"
            self.settlement_id = f"{prefix}-{year}-{rand_code}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.settlement_id} ({self.settlement_type}) - Rental {self.rental.rental_id} [Net: INR {self.net_settlement_balance}]"
