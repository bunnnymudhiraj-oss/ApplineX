import datetime
import calendar
from decimal import Decimal, ROUND_HALF_UP
from dateutil.relativedelta import relativedelta

from django.utils import timezone
from django.db.models import Sum
from apps.rentals.models import Rental, MonthlyInvoice, RentalSettlement
from apps.payments.models import Payment
from apps.maintenance.models import AppNotification


def quantize_inr(val):
    if val is None:
        return Decimal('0.00')
    return Decimal(str(val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def calculate_rental_settlement(
    rental,
    cancellation_date=None,
    actual_return_date=None,
    notice_days_override=None,
    damage_deduction=Decimal('0.00'),
    damage_reason='',
    logistics_deduction=Decimal('0.00'),
    as_estimate=True,
    requested_by=None
):
    """
    Pure dynamic calculation engine for rental cancellation and final settlement.
    Supports:
    - Pre-delivery cancellation (free pre-dispatch vs nominal post-dispatch transit)
    - Daily prorated billing (30-day basis or actual calendar month days)
    - Full monthly billing periods
    - Calendar-month billing
    - Minimum rental duration commitments & early exit fees
    - Notice periods (e.g. 7, 14, 30 days)
    - Verified payment reconciliation & prepaid unused period refunds
    - Unpaid invoices & authorized late fees
    - Security deposit & damage QC deductions
    - Clear itemized accounting breakdown without double counting
    """
    damage_deduction = quantize_inr(damage_deduction)
    logistics_deduction = quantize_inr(logistics_deduction)

    start_date = rental.start_date
    if not start_date:
        start_date = timezone.localdate()

    if cancellation_date is None:
        if rental.cancellation_requested_at:
            cancellation_date = rental.cancellation_requested_at.date()
        else:
            cancellation_date = timezone.localdate()
    elif isinstance(cancellation_date, str):
        cancellation_date = datetime.datetime.strptime(cancellation_date, '%Y-%m-%d').date()

    if actual_return_date is None:
        actual_return_date = rental.actual_return_date or cancellation_date
    elif isinstance(actual_return_date, str):
        actual_return_date = datetime.datetime.strptime(actual_return_date, '%Y-%m-%d').date()

    monthly_rate = quantize_inr(rental.monthly_rate)
    security_deposit = quantize_inr(rental.security_deposit)
    delivery_fee = quantize_inr(rental.delivery_fee)
    notice_days = notice_days_override if notice_days_override is not None else (rental.notice_period_days or 0)
    proration_rule = rental.proration_rule or 'daily_30_basis'
    billing_freq = rental.billing_frequency or 'monthly'
    min_commitment = rental.minimum_commitment_months or 1
    prepaid_refund_allowed = rental.prepaid_refund_allowed

    line_items = []

    # -------------------------------------------------------------------------
    # CASE 1: Pre-Delivery / Pre-Handover Cancellation
    # -------------------------------------------------------------------------
    is_pre_delivery = rental.status in ['pending', 'approved', 'payment_completed', 'dispatched'] or (cancellation_date <= start_date and rental.status not in ['active', 'return_requested', 'returned', 'completed'])

    if is_pre_delivery:
        upfront_paid = quantize_inr(rental.upfront_total_paid or 0)
        is_post_dispatch = (rental.status == 'dispatched')

        transit_fee = Decimal('0.00')
        if is_post_dispatch:
            transit_fee = min(Decimal('199.00'), upfront_paid)
            line_items.append({
                'code': 'TRANSIT_DEDUCTION',
                'description': 'Disclosed nominal transit fee (Cancellation after dispatch)',
                'amount': float(transit_fee),
                'direction': 'deduction'
            })

        deposit_refund = security_deposit
        prepaid_refund = max(Decimal('0.00'), upfront_paid - transit_fee - security_deposit)

        line_items.append({
            'code': 'PREPAID_RENT_REFUND',
            'description': '100% Full Refund of 1st Month Rent & Fees',
            'amount': float(prepaid_refund),
            'direction': 'refund'
        })
        line_items.append({
            'code': 'SECURITY_DEPOSIT_REFUND',
            'description': '100% Full Refund of Security Deposit',
            'amount': float(deposit_refund),
            'direction': 'refund'
        })

        total_refund = prepaid_refund + deposit_refund
        net_settlement = total_refund

        summary_text = (
            f"Pre-Delivery Cancellation: Total upfront paid of INR {upfront_paid} settled. "
            f"{'Nominal transit fee of INR 199.00 deducted post-dispatch. ' if is_post_dispatch else 'Zero deductions (100% full refund). '}"
            f"Total refund payable to customer: INR {total_refund}."
        )

        return {
            'settlement_type': 'estimate' if as_estimate else 'final_settlement',
            'is_pre_delivery': True,
            'start_date': str(start_date),
            'cancellation_date': str(cancellation_date),
            'effective_cutoff_date': str(cancellation_date),
            'total_active_days': 0,
            'billable_full_months': 0,
            'billable_prorated_days': 0,
            'notice_days_applied': 0,
            'billing_frequency': billing_freq,
            'proration_rule_applied': proration_rule,
            'monthly_rental_rate': float(monthly_rate),
            'gross_rental_charges': 0.0,
            'payments_already_received': float(upfront_paid),
            'remaining_rent_payable': 0.0,
            'prepaid_rent_refund': float(prepaid_refund),
            'outstanding_late_fees': 0.0,
            'early_cancellation_charge': 0.0,
            'transit_pickup_fee': float(transit_fee),
            'security_deposit_held': float(security_deposit),
            'damage_qc_deduction': 0.0,
            'damage_deduction_reason': '',
            'net_deposit_refund': float(deposit_refund),
            'total_dues_payable_by_customer': float(transit_fee),
            'total_refund_payable_to_customer': float(total_refund),
            'net_settlement_balance': float(net_settlement),
            'itemized_breakdown': line_items,
            'calculation_summary_text': summary_text
        }

    # -------------------------------------------------------------------------
    # CASE 2: Active Rental Billing Duration & Cutoff Date
    # -------------------------------------------------------------------------
    # Apply contractual notice period
    effective_cutoff_date = cancellation_date + datetime.timedelta(days=notice_days)
    if rental.end_date and effective_cutoff_date > rental.end_date:
        effective_cutoff_date = rental.end_date

    if effective_cutoff_date < start_date:
        effective_cutoff_date = start_date

    total_active_days = max(0, (effective_cutoff_date - start_date).days)

    # Calculate full calendar months and remainder days
    curr = start_date
    full_months = 0
    while True:
        next_month = curr + relativedelta(months=1)
        if next_month <= effective_cutoff_date:
            full_months += 1
            curr = next_month
        else:
            break

    remainder_days = max(0, (effective_cutoff_date - curr).days)

    # -------------------------------------------------------------------------
    # Calculate Gross Rental Charges according to proration rule
    # -------------------------------------------------------------------------
    full_months_cost = quantize_inr(Decimal(full_months) * monthly_rate)
    remainder_cost = Decimal('0.00')
    daily_rate_used = Decimal('0.00')

    if remainder_days > 0:
        if proration_rule == 'daily_30_basis':
            # Indian standard 30-day billing basis: monthly_rate ÷ 30 × days
            daily_rate_used = quantize_inr(monthly_rate / Decimal('30.00'))
            remainder_cost = quantize_inr((monthly_rate * Decimal(remainder_days)) / Decimal('30.00'))
        elif proration_rule == 'daily_actual_calendar':
            # Actual days in the specific month (handles 28, 29, 30, 31 days)
            days_in_month = (curr + relativedelta(months=1) - curr).days
            daily_rate_used = quantize_inr(monthly_rate / Decimal(str(days_in_month)))
            remainder_cost = quantize_inr((monthly_rate * Decimal(remainder_days)) / Decimal(str(days_in_month)))
        elif proration_rule == 'full_period':
            # Full month charge if used for any part of the month
            remainder_cost = monthly_rate
            daily_rate_used = monthly_rate
        else:
            # Fallback 30-day basis
            daily_rate_used = quantize_inr(monthly_rate / Decimal('30.00'))
            remainder_cost = quantize_inr((monthly_rate * Decimal(remainder_days)) / Decimal('30.00'))

    gross_rental_charges = quantize_inr(full_months_cost + remainder_cost)

    if full_months > 0:
        line_items.append({
            'code': 'FULL_MONTHS_RENT',
            'description': f"Completed Months Subscription ({full_months} mo @ INR {monthly_rate}/mo)",
            'amount': float(full_months_cost),
            'direction': 'charge'
        })
    if remainder_days > 0:
        rule_label = "30-day commercial basis" if proration_rule == 'daily_30_basis' else ("Actual calendar month days" if proration_rule == 'daily_actual_calendar' else "Full month cycle policy")
        line_items.append({
            'code': 'PRORATED_DAYS_RENT',
            'description': f"Prorated Days Rent ({remainder_days} days @ INR {daily_rate_used}/day, {rule_label})",
            'amount': float(remainder_cost),
            'direction': 'charge'
        })

    # -------------------------------------------------------------------------
    # Minimum Commitment & Early Exit Fee
    # -------------------------------------------------------------------------
    early_exit_charge = Decimal('0.00')
    months_equivalent = full_months + (1 if remainder_days > 0 else 0)
    if min_commitment > 1 and months_equivalent < min_commitment:
        if rental.early_cancellation_fee > 0:
            early_exit_charge = quantize_inr(rental.early_cancellation_fee)
        else:
            # Tenure discount clawback or nominal exit charge
            early_exit_charge = quantize_inr(min(monthly_rate, Decimal('500.00')))

        line_items.append({
            'code': 'EARLY_TERMINATION_FEE',
            'description': f"Early Termination Charge (Cancelled in Month {months_equivalent} of {min_commitment}-Month Commitment)",
            'amount': float(early_exit_charge),
            'direction': 'charge'
        })

    # -------------------------------------------------------------------------
    # Reconcile Verified Payments Received
    # -------------------------------------------------------------------------
    # Check verified payments on rental
    successful_payments = Payment.objects.filter(rental=rental, status='successful')
    total_verified_payments = quantize_inr(successful_payments.aggregate(total=Sum('amount'))['total'] or Decimal('0.00'))

    # Separate upfront deposit from rental payments
    # In ApplineX, upfront_total_paid includes 1st month rent + deposit + delivery
    rental_payments_received = Decimal('0.00')
    if total_verified_payments >= (security_deposit + delivery_fee):
        rental_payments_received = quantize_inr(total_verified_payments - security_deposit - delivery_fee)
    else:
        # Fallback to paid amount on invoices
        invoiced_paid = quantize_inr(rental.invoices.aggregate(total=Sum('amount_paid'))['total'] or Decimal('0.00'))
        rental_payments_received = invoiced_paid

    # Reconcile rent dues vs prepaid refunds
    remaining_rent_payable = Decimal('0.00')
    prepaid_rent_refund = Decimal('0.00')

    if rental_payments_received >= gross_rental_charges:
        if prepaid_refund_allowed:
            prepaid_rent_refund = quantize_inr(rental_payments_received - gross_rental_charges)
            if prepaid_rent_refund > 0:
                line_items.append({
                    'code': 'PREPAID_RENT_CREDIT',
                    'description': f"Refund for Prepaid Unused Rental Period (Paid: INR {rental_payments_received}, Incurred: INR {gross_rental_charges})",
                    'amount': float(prepaid_rent_refund),
                    'direction': 'refund'
                })
    else:
        remaining_rent_payable = quantize_inr(gross_rental_charges - rental_payments_received)
        line_items.append({
            'code': 'REMAINING_RENT_PAYABLE',
            'description': f"Outstanding Rent Payable (Incurred: INR {gross_rental_charges} - Paid: INR {rental_payments_received})",
            'amount': float(remaining_rent_payable),
            'direction': 'charge'
        })

    # -------------------------------------------------------------------------
    # Outstanding Late Fees from Invoices
    # -------------------------------------------------------------------------
    outstanding_late_fees = quantize_inr(
        sum(i.net_late_fee for i in rental.invoices.exclude(status__in=['paid', 'cancelled']))
    )
    if outstanding_late_fees > 0:
        line_items.append({
            'code': 'OUTSTANDING_LATE_FEES',
            'description': f"Accumulated Authorized Late Fees on Overdue Invoices",
            'amount': float(outstanding_late_fees),
            'direction': 'charge'
        })

    # -------------------------------------------------------------------------
    # Security Deposit & Damage QC Deductions
    # -------------------------------------------------------------------------
    line_items.append({
        'code': 'SECURITY_DEPOSIT_HELD',
        'description': f"Refundable Security Deposit on Record",
        'amount': float(security_deposit),
        'direction': 'deposit'
    })

    if damage_deduction > 0:
        line_items.append({
            'code': 'DAMAGE_QC_DEDUCTION',
            'description': f"QC Inspection Damage Deduction: {damage_reason or 'Physical wear/damage'}",
            'amount': float(damage_deduction),
            'direction': 'deduction'
        })

    if logistics_deduction > 0:
        line_items.append({
            'code': 'LOGISTICS_DEDUCTION',
            'description': 'Reverse Logistics & Doorstep Pickup Surcharge',
            'amount': float(logistics_deduction),
            'direction': 'deduction'
        })

    net_deposit_refund = max(Decimal('0.00'), security_deposit - damage_deduction - logistics_deduction)

    # -------------------------------------------------------------------------
    # Final Balances
    # -------------------------------------------------------------------------
    # Total dues customer must pay
    total_dues_payable_by_customer = quantize_inr(remaining_rent_payable + outstanding_late_fees + early_exit_charge)

    # Total refund customer receives
    total_refund_payable_to_customer = quantize_inr(prepaid_rent_refund + net_deposit_refund)

    # Net settlement (positive = customer gets refund, negative = customer owes)
    net_settlement_balance = quantize_inr(total_refund_payable_to_customer - total_dues_payable_by_customer)

    # Build human-readable summary
    summary_text = (
        f"Rental #{rental.rental_id} ({rental.appliance.name}): Active for {full_months} month(s) and {remainder_days} day(s) "
        f"(Total: {total_active_days} days up to cutoff {effective_cutoff_date}). "
        f"Gross Rental Charges: INR {gross_rental_charges:,.2f}. Rent Paid: INR {rental_payments_received:,.2f}. "
        f"{'Remaining rent payable: INR ' + str(remaining_rent_payable) + '. ' if remaining_rent_payable > 0 else ''}"
        f"{'Prepaid unused rent refund: INR ' + str(prepaid_rent_refund) + '. ' if prepaid_rent_refund > 0 else ''}"
        f"Security Deposit Held: INR {security_deposit:,.2f} (Deductions: INR {damage_deduction + logistics_deduction:,.2f}). "
        f"Eligible Deposit Refund: INR {net_deposit_refund:,.2f}. "
        f"NET FINAL SETTLEMENT: {'Customer Refund: INR ' + str(net_settlement_balance) if net_settlement_balance >= 0 else 'Customer Balance Due: INR ' + str(abs(net_settlement_balance))}."
    )

    return {
        'settlement_type': 'estimate' if as_estimate else 'final_settlement',
        'is_pre_delivery': False,
        'start_date': str(start_date),
        'cancellation_date': str(cancellation_date),
        'effective_cutoff_date': str(effective_cutoff_date),
        'total_active_days': total_active_days,
        'billable_full_months': full_months,
        'billable_prorated_days': remainder_days,
        'notice_days_applied': notice_days,
        'billing_frequency': billing_freq,
        'proration_rule_applied': proration_rule,
        'monthly_rental_rate': float(monthly_rate),
        'gross_rental_charges': float(gross_rental_charges),
        'payments_already_received': float(rental_payments_received),
        'remaining_rent_payable': float(remaining_rent_payable),
        'prepaid_rent_refund': float(prepaid_rent_refund),
        'outstanding_late_fees': float(outstanding_late_fees),
        'early_cancellation_charge': float(early_exit_charge),
        'transit_pickup_fee': float(logistics_deduction),
        'security_deposit_held': float(security_deposit),
        'damage_qc_deduction': float(damage_deduction),
        'damage_deduction_reason': damage_reason,
        'net_deposit_refund': float(net_deposit_refund),
        'total_dues_payable_by_customer': float(total_dues_payable_by_customer),
        'total_refund_payable_to_customer': float(total_refund_payable_to_customer),
        'net_settlement_balance': float(net_settlement_balance),
        'itemized_breakdown': line_items,
        'calculation_summary_text': summary_text
    }


def execute_final_rental_settlement(
    rental,
    staff_user,
    cancellation_date=None,
    damage_deduction=Decimal('0.00'),
    damage_reason='',
    logistics_deduction=Decimal('0.00'),
    refund_payment_method='bank_transfer',
    notes=''
):
    """
    Executes the finalized settlement, records audit records, reconciles transactions,
    settles deposits, cancels future invoices, and dispatches customer notifications.
    """
    if rental.deposit_refunded:
        raise ValueError("This rental's security deposit and final settlement have already been completed.")

    calc = calculate_rental_settlement(
        rental=rental,
        cancellation_date=cancellation_date,
        damage_deduction=damage_deduction,
        damage_reason=damage_reason,
        logistics_deduction=logistics_deduction,
        as_estimate=False,
        requested_by=staff_user
    )

    # Create immutable audit record
    settlement = RentalSettlement.objects.create(
        rental=rental,
        settlement_type='final_settlement',
        status='settled',
        start_date=rental.start_date,
        cancellation_date=datetime.datetime.strptime(calc['cancellation_date'], '%Y-%m-%d').date(),
        effective_cutoff_date=datetime.datetime.strptime(calc['effective_cutoff_date'], '%Y-%m-%d').date(),
        total_active_days=calc['total_active_days'],
        billable_full_months=calc['billable_full_months'],
        billable_prorated_days=calc['billable_prorated_days'],
        notice_days_applied=calc['notice_days_applied'],
        billing_frequency=calc['billing_frequency'],
        proration_rule_applied=calc['proration_rule_applied'],
        monthly_rental_rate=Decimal(str(calc['monthly_rental_rate'])),
        gross_rental_charges=Decimal(str(calc['gross_rental_charges'])),
        payments_already_received=Decimal(str(calc['payments_already_received'])),
        remaining_rent_payable=Decimal(str(calc['remaining_rent_payable'])),
        prepaid_rent_refund=Decimal(str(calc['prepaid_rent_refund'])),
        outstanding_late_fees=Decimal(str(calc['outstanding_late_fees'])),
        early_cancellation_charge=Decimal(str(calc['early_cancellation_charge'])),
        transit_pickup_fee=Decimal(str(calc['transit_pickup_fee'])),
        security_deposit_held=Decimal(str(calc['security_deposit_held'])),
        damage_qc_deduction=Decimal(str(calc['damage_qc_deduction'])),
        damage_deduction_reason=damage_reason,
        net_deposit_refund=Decimal(str(calc['net_deposit_refund'])),
        total_dues_payable_by_customer=Decimal(str(calc['total_dues_payable_by_customer'])),
        total_refund_payable_to_customer=Decimal(str(calc['total_refund_payable_to_customer'])),
        net_settlement_balance=Decimal(str(calc['net_settlement_balance'])),
        itemized_breakdown=calc['itemized_breakdown'],
        calculation_summary_text=calc['calculation_summary_text'],
        created_by=staff_user,
        approved_by=staff_user,
        notes=notes
    )

    # Reconcile refund transaction
    refund_amount = Decimal(str(calc['total_refund_payable_to_customer']))
    net_payout = Decimal(str(calc['net_settlement_balance']))

    refund_ref = f"REF-{timezone.now().strftime('%Y%m%d')}-{settlement.settlement_id[-5:]}"

    refund_payment = None
    if refund_amount > 0:
        refund_payment = Payment.objects.create(
            customer=rental.customer,
            rental=rental,
            amount=refund_amount if net_payout >= refund_amount else max(Decimal('0.00'), net_payout),
            payment_method=refund_payment_method,
            status='refunded',
            transaction_reference=refund_ref
        )
        settlement.refund_payment = refund_payment
        settlement.refund_transaction_ref = refund_ref
        settlement.save(update_fields=['refund_payment', 'refund_transaction_ref'])

    # Update rental state
    rental.deposit_refunded = True
    rental.deposit_refund_amount = Decimal(str(calc['net_deposit_refund']))
    rental.deposit_deduction_amount = Decimal(str(calc['damage_qc_deduction'] + calc['transit_pickup_fee']))
    rental.deposit_deduction_reason = damage_reason or ('Settled in full' if calc['damage_qc_deduction'] == 0 else 'QC deductions applied')
    rental.refund_transaction_ref = refund_ref
    rental.status = 'completed'

    # Cancel future unpaid invoices beyond effective cutoff
    effective_cutoff = datetime.datetime.strptime(calc['effective_cutoff_date'], '%Y-%m-%d').date()
    future_invoices = rental.invoices.filter(due_date__gt=effective_cutoff, status__in=['unpaid', 'due_soon', 'in_grace_period'])
    for fi in future_invoices:
        fi.status = 'cancelled'
        fi.balance_due = Decimal('0.00')
        fi.save(update_fields=['status', 'balance_due'])

    # Timeline event
    rental.add_timeline_event(
        'Final Rental Settlement Completed',
        f'Settlement #{settlement.settlement_id} finalized by {staff_user.get_full_name() or staff_user.username}. '
        f'Net Payout: INR {calc["net_settlement_balance"]:,.2f}. Refund Ref: {refund_ref}.'
    )
    rental.save()

    # Customer notification
    payout_msg = f"Net refund of INR {net_payout:,.2f} processed (Ref: {refund_ref})." if net_payout > 0 else f"Settlement complete. Remaining balance due: INR {abs(net_payout):,.2f}."
    AppNotification.objects.create(
        recipient=rental.customer,
        title=f"Final Settlement Approved: #{settlement.settlement_id} 📋",
        message=f"Your rental contract for {rental.appliance.name} has been settled. {payout_msg} View itemized statement in your dashboard.",
        event_type="settlement_completed",
        link=f"/dashboard/rentals/{rental.id}"
    )

    return settlement

