"""
ApplineX Overdue Payment, Reminder, and Recovery Service
Automates:
- Monthly rental invoice generation and reconciliation
- Grace period (default 3-day) and late fee calculation
- Idempotent reminder dispatch across configured lifecycle stages
- Administrative fee adjustments and waivers with full audit trail
- Customer billing disputes and support ticket integration
- Partial and full payment recovery and gateway webhook reconciliation
"""
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from dateutil.relativedelta import relativedelta
import datetime
import random
import logging

from apps.rentals.models import (
    Rental, 
    MonthlyInvoice, 
    LateFeePolicy, 
    PaymentReminderLog, 
    FeeAdjustmentLog, 
    RecoveryContactLog
)
from apps.payments.models import Payment
from apps.maintenance.models import AppNotification, create_service_notification
from apps.support.models import SupportTicket
from apps.authentication.models import User

logger = logging.getLogger(__name__)


def sync_rental_monthly_invoices(rental):
    """
    Ensure all monthly invoices for an active or completed rental agreement
    exist with separate accounting entries and unique invoice numbers.
    Idempotent: will never duplicate existing invoices.
    """
    if not rental.duration_months:
        return []

    created_invoices = []
    pricing_monthly = Decimal(str(rental.monthly_rate or 0))
    damage_fee = Decimal(str(rental.damage_protection_fee if rental.damage_protection_opt_in else 0))
    tax_rate = Decimal('0.18')
    tax_amount = round(pricing_monthly * tax_rate, 2)
    recurring_total = pricing_monthly + damage_fee

    start_date = rental.start_date or timezone.localdate()

    for m in range(1, rental.duration_months + 1):
        cycle_start = start_date + relativedelta(months=m - 1)
        cycle_end = start_date + relativedelta(months=m)
        due_d = cycle_start
        is_first_month = (m == 1)
        inv_number = f"INV-{rental.rental_id}-M{m:02d}"

        invoice, created = MonthlyInvoice.objects.get_or_create(
            rental=rental,
            billing_month_number=m,
            defaults={
                'invoice_number': inv_number,
                'billing_cycle_start': cycle_start,
                'billing_cycle_end': cycle_end,
                'due_date': due_d,
                'rent_amount': pricing_monthly,
                'damage_protection_amount': damage_fee,
                'tax_amount': tax_amount,
                'security_deposit_amount': Decimal(str(rental.security_deposit or 0)) if is_first_month else Decimal('0.00'),
                'delivery_fee_amount': Decimal(str(rental.delivery_fee or 0)) if is_first_month else Decimal('0.00'),
                'total_due': Decimal(str(rental.upfront_total_paid or recurring_total)) if is_first_month else recurring_total,
                'balance_due': Decimal(str(rental.upfront_total_paid or recurring_total)) if is_first_month else recurring_total,
                'status': 'unpaid'
            }
        )

        if not created:
            # Sync accounting fields if missing
            updated_fields = []
            if is_first_month and invoice.security_deposit_amount == 0 and rental.security_deposit:
                invoice.security_deposit_amount = Decimal(str(rental.security_deposit))
                updated_fields.append('security_deposit_amount')
            if not invoice.balance_due and invoice.status != 'paid':
                invoice.balance_due = max(Decimal('0.00'), invoice.total_due - (invoice.amount_paid or 0))
                updated_fields.append('balance_due')
            if updated_fields:
                invoice.save(update_fields=updated_fields)

        created_invoices.append(invoice)

    return created_invoices


def evaluate_and_apply_late_fees(invoice, policy=None):
    """
    Evaluates whether an invoice qualifies for a late fee.
    - Grace period (default 3 days): NO late fee is charged.
    - After grace period (> 3 days past due date): applies authorized policy fee.
    - Idempotent: Never double charges if already applied or if waived by admin.
    """
    if invoice.status in ['paid', 'cancelled']:
        return Decimal('0.00')

    policy = policy or LateFeePolicy.get_active_policy()
    days_overdue = invoice.days_overdue

    # 1. Grace Period check
    if days_overdue <= policy.grace_period_days:
        # Inside grace period or not yet due
        if invoice.late_fee_amount == Decimal('0.00'):
            if 0 < days_overdue <= policy.grace_period_days and invoice.status != 'partially_paid':
                invoice.status = 'in_grace_period'
                invoice.save(update_fields=['status'])
        return Decimal('0.00')

    # 2. Past Grace Period -> Overdue
    # Check if late fee was already applied
    if invoice.late_fee_amount > Decimal('0.00') or invoice.late_fee_waived > Decimal('0.00'):
        # Already applied or waived; don't re-apply
        if invoice.status not in ['overdue', 'partially_paid', 'disputed']:
            invoice.status = 'overdue'
            invoice.save(update_fields=['status'])
        return invoice.net_late_fee

    # Calculate fee from policy
    calculated_fee = policy.calculate_fee(invoice.rent_amount)
    invoice.late_fee_amount = calculated_fee
    invoice.late_fee_applied_at = timezone.now()
    
    if invoice.status not in ['partially_paid', 'disputed']:
        invoice.status = 'overdue'

    invoice.recalculate_balance()
    invoice.save(update_fields=['late_fee_amount', 'late_fee_applied_at', 'total_due', 'balance_due', 'status'])

    # Add timeline event to rental
    invoice.rental.add_timeline_event(
        f'Late Fee Applied (Invoice {invoice.invoice_number})',
        f'Grace period ({policy.grace_period_days} days) elapsed. Authorized late fee of ₹{calculated_fee} applied to Month {invoice.billing_month_number} rent as per contract policy.'
    )

    return calculated_fee


def dispatch_invoice_reminders(invoice, policy=None, force_stage=None):
    """
    Evaluates and dispatches payment reminders according to the ApplineX schedule:
    - 3 days before due date: Friendly upcoming reminder
    - On due date: Payment due today with direct link
    - 1 day overdue: Gentle overdue reminder (grace period active)
    - 3 days overdue: Stronger reminder explaining balance & late fee policy
    - 7 days overdue: Escalation notice & flags account for admin review
    - > 7 days: Continued periodic reminders (every cadence days) until settled
    
    Idempotent: Uses PaymentReminderLog to prevent duplicate notifications.
    """
    if invoice.status in ['paid', 'cancelled']:
        return None

    if invoice.balance_due <= Decimal('0.00'):
        return None

    policy = policy or LateFeePolicy.get_active_policy()
    customer = invoice.rental.customer
    appliance_name = invoice.rental.appliance.name
    due_date_str = invoice.due_date.strftime('%d %b %Y')
    amt_due_str = f"₹{invoice.balance_due:,.2f}"
    inv_link = f"/dashboard/rentals/{invoice.rental.id}?invoice={invoice.id}"
    
    days_overdue = invoice.days_overdue
    days_until_due = (invoice.due_date - timezone.localdate()).days

    target_stage = None
    title = ""
    message = ""

    if force_stage:
        target_stage = force_stage
        title = f"Payment Reminder: {invoice.invoice_number}"
        message = f"Reminder regarding your outstanding balance of {amt_due_str} for {appliance_name} (Invoice {invoice.invoice_number}). Due date: {due_date_str}."
    elif days_until_due == 3:
        target_stage = 'upcoming_3d'
        title = f"Upcoming Payment Reminder: {appliance_name} 📅"
        message = (
            f"Hello {customer.first_name or customer.username}! Your monthly rental payment of {amt_due_str} "
            f"for {appliance_name} (Invoice {invoice.invoice_number}) is due in 3 days on {due_date_str}. "
            f"Click to review and pay securely."
        )
    elif days_overdue == 0 and days_until_due == 0:
        target_stage = 'due_date'
        title = f"Payment Due Today: {appliance_name} 🔔"
        message = (
            f"Your rental invoice {invoice.invoice_number} of {amt_due_str} for {appliance_name} is due today, {due_date_str}. "
            f"Please click to pay now and maintain uninterrupted subscription benefits."
        )
    elif days_overdue == 1:
        target_stage = 'overdue_1d'
        title = f"Payment Reminder: {appliance_name} (Grace Period Active) ⏳"
        message = (
            f"Your rental payment of {amt_due_str} for {appliance_name} (Invoice {invoice.invoice_number}) was due yesterday. "
            f"A {policy.grace_period_days}-day complimentary grace period is currently active with zero late fees. Please complete your payment."
        )
    elif days_overdue == 3:
        target_stage = 'overdue_3d'
        title = f"Grace Period Ending: {appliance_name} Overdue Notice ⚠️"
        message = (
            f"Important Notice: Your payment of {amt_due_str} for {appliance_name} is 3 days past due. "
            f"The grace period expires today. An authorized late fee of ₹{policy.calculate_fee(invoice.rent_amount)} "
            f"will be applied if payment is not received today."
        )
    elif days_overdue == 7:
        target_stage = 'escalation_7d'
        title = f"Escalation Notice: 7 Days Overdue ({appliance_name}) 🚨"
        message = (
            f"Account Escalation: Invoice {invoice.invoice_number} for {appliance_name} is now 7 days overdue with an outstanding balance of {amt_due_str} "
            f"(including authorized late fees). Your account has been flagged for administrator review. Please settle immediately or contact customer support."
        )
    elif days_overdue > 7:
        # Periodic continued reminder
        reminders_sent_count = PaymentReminderLog.objects.filter(
            invoice=invoice, 
            reminder_stage__in=['escalation_7d', 'overdue_continued']
        ).count()

        if reminders_sent_count < policy.max_reminders:
            # Check cadence
            cadence = policy.reminder_cadence_days or 7
            if (days_overdue - 7) % cadence == 0:
                target_stage = 'overdue_continued'
                title = f"Overdue Recovery Reminder ({days_overdue} Days): {appliance_name} ⚠️"
                message = (
                    f"Reminder: Outstanding balance of {amt_due_str} remains unpaid for {appliance_name} (Invoice {invoice.invoice_number}, {days_overdue} days overdue). "
                    f"Please settle the invoice or contact our support team if you require a payment arrangement."
                )

    if not target_stage:
        return None

    # Idempotency Check: Don't send the exact same stage notification more than once for this invoice
    if target_stage != 'overdue_continued':
        if PaymentReminderLog.objects.filter(invoice=invoice, reminder_stage=target_stage).exists():
            return None
    else:
        # For overdue_continued, prevent duplicate dispatch on the same day
        today = timezone.localdate()
        if PaymentReminderLog.objects.filter(
            invoice=invoice, 
            reminder_stage='overdue_continued',
            sent_at__date=today
        ).exists():
            return None

    # Handle Stage 7 Escalation Flagging
    if target_stage == 'escalation_7d':
        invoice.is_escalated = True
        invoice.escalated_at = timezone.now()
        invoice.escalation_reason = f'Persistent non-payment (7 days overdue). Total balance due: {amt_due_str}'
        invoice.save(update_fields=['is_escalated', 'escalated_at', 'escalation_reason'])

        # Notify Admin & Support staff
        admin_users = User.objects.filter(role__in=['admin', 'support'], is_active=True)
        for staff in admin_users:
            AppNotification.objects.create(
                recipient=staff,
                title=f"Overdue Account Escalated: {customer.email} 🚩",
                message=f"Rental #{invoice.rental.rental_id} ({appliance_name}) has reached 7 days overdue on Invoice {invoice.invoice_number}. Total outstanding: {amt_due_str}. Customer contact required.",
                event_type="payment_escalation",
                link=f"/admin/overdue"
            )

    # 1. Send in-app notification to customer
    notif = AppNotification.objects.create(
        recipient=customer,
        title=title,
        message=message,
        event_type=f"payment_{target_stage}",
        link=inv_link
    )

    # 2. Record idempotent delivery log
    log_entry = PaymentReminderLog.objects.create(
        invoice=invoice,
        rental=invoice.rental,
        customer=customer,
        reminder_stage=target_stage,
        due_date=invoice.due_date,
        days_overdue=days_overdue,
        amount_due=invoice.balance_due,
        channel='in_app',
        title=title,
        message=message,
        status='delivered',
        metadata={
            'notification_id': notif.id,
            'invoice_number': invoice.invoice_number,
            'appliance_name': appliance_name,
            'days_overdue': days_overdue
        }
    )

    return log_entry


def process_all_overdue_rentals():
    """
    Main automated engine run periodically (via cron/scheduler or admin trigger).
    Iterates through all active/deployed rentals and ensures:
    1. Monthly invoices exist for all due periods
    2. Overdue statuses are updated
    3. Late fees are applied after grace period
    4. Scheduled reminders are dispatched idempotently
    5. Escalation flags are raised for persistent non-payment (>7 days)
    Returns summary metrics.
    """
    active_rentals = Rental.objects.filter(
        status__in=['active', 'payment_completed', 'approved', 'dispatched']
    ).select_related('customer', 'appliance')

    policy = LateFeePolicy.get_active_policy()

    invoices_synced = 0
    late_fees_applied_count = 0
    total_late_fees_amount = Decimal('0.00')
    reminders_sent_count = 0
    escalations_raised_count = 0

    for rental in active_rentals:
        invoices = sync_rental_monthly_invoices(rental)
        invoices_synced += len(invoices)

        for inv in rental.invoices.filter(status__in=['unpaid', 'in_grace_period', 'due_soon', 'overdue', 'partially_paid']):
            # Apply late fees if eligible
            prev_fee = inv.late_fee_amount
            applied_fee = evaluate_and_apply_late_fees(inv, policy)
            if applied_fee > Decimal('0.00') and prev_fee == Decimal('0.00'):
                late_fees_applied_count += 1
                total_late_fees_amount += applied_fee

            # Check and dispatch reminders
            reminder = dispatch_invoice_reminders(inv, policy)
            if reminder:
                reminders_sent_count += 1
                if reminder.reminder_stage == 'escalation_7d':
                    escalations_raised_count += 1

    return {
        'active_rentals_checked': active_rentals.count(),
        'invoices_synced': invoices_synced,
        'late_fees_applied': late_fees_applied_count,
        'total_late_fees_amount': float(total_late_fees_amount),
        'reminders_dispatched': reminders_sent_count,
        'escalations_raised': escalations_raised_count,
        'timestamp': timezone.now().isoformat()
    }


def waive_or_adjust_late_fee(invoice, staff_user, new_late_fee=Decimal('0.00'), reason=''):
    """
    Authorized administrator action to waive or adjust late fees with audit history.
    """
    if invoice.status == 'cancelled':
        raise ValueError("Cannot adjust fee on cancelled invoice.")

    new_late_fee = Decimal(str(new_late_fee))
    prev_fee = invoice.late_fee_amount
    waived = max(Decimal('0.00'), prev_fee - new_late_fee)

    invoice.late_fee_waived = waived
    invoice.recalculate_balance()
    invoice.save()

    # Log audit trail
    FeeAdjustmentLog.objects.create(
        invoice=invoice,
        adjusted_by=staff_user,
        previous_late_fee=prev_fee,
        new_late_fee=new_late_fee,
        waived_amount=waived,
        reason=reason or 'Administrative customer courtesy waiver.'
    )

    # Timeline event
    invoice.rental.add_timeline_event(
        f'Late Fee Waived (Invoice {invoice.invoice_number})',
        f'Late fee adjusted from ₹{prev_fee} to ₹{new_late_fee} (Waived: ₹{waived}) by {staff_user.get_full_name() or staff_user.username}. Reason: {reason}'
    )

    # Customer notification
    AppNotification.objects.create(
        recipient=invoice.rental.customer,
        title=f"Late Fee Waived: {invoice.invoice_number} ✨",
        message=f"Good news! Late fee of ₹{waived} on your invoice {invoice.invoice_number} has been waived. Updated balance due: ₹{invoice.balance_due:,.2f}.",
        event_type="fee_waiver",
        link=f"/dashboard/rentals/{invoice.rental.id}"
    )

    return {
        'invoice_id': invoice.id,
        'previous_fee': float(prev_fee),
        'new_fee': float(new_late_fee),
        'waived_amount': float(waived),
        'updated_balance_due': float(invoice.balance_due)
    }


@transaction.atomic
def process_invoice_payment(invoice, amount, payment_method='card', customer=None, transaction_ref='', is_partial=False, is_simulated=False):
    """
    Process full or partial payment for a specific monthly invoice.
    Updates balance, changes status to partially_paid or paid, records Payment entry,
    and stops reminders for settled invoices.
    Safe against concurrent requests.
    """
    invoice = MonthlyInvoice.objects.select_for_update().get(pk=invoice.pk)
    
    amount = Decimal(str(amount))
    if amount <= Decimal('0.00'):
        raise ValueError("Payment amount must be greater than zero.")

    customer = customer or invoice.rental.customer
    tx_ref = transaction_ref or f"TXN-APX-INV-{random.randint(100000, 999999)}"

    # Check for duplicate transaction reference
    existing = Payment.objects.filter(transaction_reference=tx_ref).first()
    if existing and existing.status == 'successful':
        return existing, invoice

    # Update invoice financials
    prev_balance = invoice.balance_due
    invoice.amount_paid = (invoice.amount_paid or Decimal('0.00')) + amount
    invoice.transaction_reference = tx_ref

    if amount >= prev_balance:
        # Full payment
        invoice.balance_due = Decimal('0.00')
        invoice.status = 'paid'
        invoice.paid_at = timezone.now()
        is_fully_paid = True
    else:
        # Partial payment
        invoice.balance_due = max(Decimal('0.00'), prev_balance - amount)
        invoice.status = 'partially_paid'
        is_fully_paid = False

    invoice.save()

    # Record Payment
    payment = Payment.objects.create(
        rental=invoice.rental,
        invoice=invoice,
        customer=customer,
        amount=amount,
        payment_method=payment_method,
        status='successful',
        transaction_reference=tx_ref,
        is_partial=(not is_fully_paid),
        is_simulated=is_simulated
    )

    # Timeline event
    if is_fully_paid:
        timeline_title = f'Month {invoice.billing_month_number} Rent Paid in Full'
        timeline_desc = f'Invoice {invoice.invoice_number} settled in full (Paid: ₹{amount}, Txn: {tx_ref}).'
    else:
        timeline_title = f'Partial Payment Received (Month {invoice.billing_month_number})'
        timeline_desc = f'Partial payment of ₹{amount} received for Invoice {invoice.invoice_number}. Remaining balance: ₹{invoice.balance_due}. (Txn: {tx_ref}).'

    invoice.rental.add_timeline_event(timeline_title, timeline_desc)

    # Send receipt notification to customer
    AppNotification.objects.create(
        recipient=customer,
        title="Payment Confirmation Receipt 💳" if is_fully_paid else "Partial Payment Received 💳",
        message=(
            f"Payment of ₹{amount:,.2f} confirmed for {invoice.rental.appliance.name} (Invoice {invoice.invoice_number}, Txn: {tx_ref}). "
            f"{'Your invoice is settled in full!' if is_fully_paid else f'Remaining balance due: ₹{invoice.balance_due:,.2f}.'}"
        ),
        event_type="payment_success",
        link=f"/dashboard/payments"
    )

    return payment, invoice


def raise_billing_dispute(invoice, customer, reason, dispute_details=''):
    """
    Allows a customer or support agent to raise a billing dispute on an invoice.
    Automatically creates a linked SupportTicket and pauses overdue escalation.
    """
    invoice.status = 'disputed'
    invoice.dispute_reason = f"{reason}: {dispute_details}" if dispute_details else reason
    invoice.disputed_at = timezone.now()

    # Create linked SupportTicket
    ticket = SupportTicket.objects.create(
        customer=customer,
        appliance=invoice.rental.appliance,
        rental=invoice.rental,
        category='payment',
        subject=f"Billing Dispute: Invoice {invoice.invoice_number} ({invoice.rental.appliance.name})",
        description=f"Disputed Invoice: {invoice.invoice_number}\nAmount in Dispute: ₹{invoice.balance_due}\nReason: {reason}\nDetails: {dispute_details}",
        priority='high',
        status='open',
        assigned_team='Billing & Accounts Support'
    )

    invoice.support_ticket = ticket
    invoice.save(update_fields=['status', 'dispute_reason', 'disputed_at', 'support_ticket'])

    invoice.rental.add_timeline_event(
        f'Billing Dispute Raised (Invoice {invoice.invoice_number})',
        f'Customer disputed invoice charges. Support ticket #{ticket.ticket_id} opened for review by Billing & Accounts team.'
    )

    # Notification to Customer
    AppNotification.objects.create(
        recipient=customer,
        title=f"Dispute Ticket Opened: #{ticket.ticket_id} 📋",
        message=f"We have registered your dispute for Invoice {invoice.invoice_number}. Support ticket #{ticket.ticket_id} has been assigned to Billing & Accounts for review.",
        event_type="ticket_created",
        link=f"/dashboard/support"
    )

    # Notification to Support Staff
    support_staff = User.objects.filter(role__in=['admin', 'support'], is_active=True)
    for staff in support_staff:
        AppNotification.objects.create(
            recipient=staff,
            title=f"New Billing Dispute: #{ticket.ticket_id} ⚠️",
            message=f"Customer {customer.email} disputed Invoice {invoice.invoice_number} (₹{invoice.balance_due}). Review ticket #{ticket.ticket_id}.",
            event_type="dispute_alert",
            link="/support/tickets"
        )

    return ticket

