"""
ApplineX AI Concierge - Backend Tools Architecture
Defines secure, permission-enforced tools that interface with real ApplineX database models:
- Customer Payment History & Refund Summary (enforcing JWT authentication & user ownership)
- Customer Rental Orders & Delivery Tracking
- Customer Maintenance & Support Requests
- Overdue Reminders, Invoices, Late Fees & Recovery Management
- Real Appliance Catalogue Search
- Product Comparison
- Tenure Pricing Calculations (via calculate_rental_pricing)
- Verified ApplineX Policies & FAQs
"""
import re
from decimal import Decimal
from django.db.models import Q, Sum
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental, MonthlyInvoice, LateFeePolicy
from apps.payments.models import Payment
from apps.maintenance.models import MaintenanceLog
from apps.support.models import SupportTicket
from apps.rentals.views import calculate_rental_pricing
from django.utils import timezone


def serialize_appliance_card(appliance):
    """Serialize an Appliance instance into a frontend card payload."""
    if not appliance:
        return None
    return {
        'id': appliance.id,
        'name': appliance.name,
        'brand': appliance.brand,
        'category': appliance.category.name if appliance.category else 'Appliance',
        'monthly_price': int(appliance.monthly_price),
        'security_deposit': int(appliance.security_deposit),
        'image_url': appliance.display_image,
        'rating': float(appliance.rating or 4.8),
        'capacity': appliance.capacity or 'Standard',
        'energy_rating': appliance.energy_rating or '5 Star',
        'status': appliance.status,
        'is_available': appliance.status == 'available',
    }


# =====================================================================
# TOOL 1: Customer Payment & Refund History
# =====================================================================
def tool_customer_payments(user, context=None, refund_focus=False):
    """
    Retrieve and calculate the authenticated customer's payment and refund history.
    Strictly verifies authentication and filters by request.user.
    Never trusts client-supplied user IDs.
    """
    if not user or not user.is_authenticated:
        return {
            'text': (
                "🔐 **Authentication Required**\n\n"
                "To view your payment history, receipts, or refund details, please sign in to your ApplineX account. "
                "Your financial information is strictly private and protected."
            ),
            'cards': [],
            'action': {'type': 'login', 'url': '/login', 'label': 'Sign In to View Payments'},
            'suggested_prompts': ['Log In to My Account', 'How does security deposit refund work?', 'Browse Appliances']
        }

    user_payments = Payment.objects.filter(customer=user).select_related('rental', 'rental__appliance').order_by('-payment_date')
    
    successful_payments = user_payments.filter(status='successful')
    total_successful_val = successful_payments.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
    successful_count = successful_payments.count()

    distinct_rental_ids = set(successful_payments.values_list('rental__rental_id', flat=True))
    rentals_count = len(distinct_rental_ids)

    payment_refunds = user_payments.filter(status='refunded')
    payment_refunds_val = payment_refunds.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
    
    rental_deposit_refunds = Rental.objects.filter(
        customer=user,
        deposit_refunded=True
    ).aggregate(Sum('deposit_refund_amount'))['deposit_refund_amount__sum'] or Decimal('0.00')
    
    total_refunds_val = payment_refunds_val + rental_deposit_refunds
    net_expenditure_val = max(Decimal('0.00'), total_successful_val - total_refunds_val)

    pending_payments = user_payments.filter(status='pending')
    pending_val = pending_payments.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
    pending_count = pending_payments.count()

    name = user.first_name or user.username or "Customer"

    if successful_count == 0 and total_refunds_val == 0:
        return {
            'text': (
                f"👋 Hello **{name}**, no completed rental payments were found in your ApplineX account history.\n\n"
                "Once you book an appliance rental, your transaction records, monthly receipts, and refundable deposits "
                "will appear here in real time."
            ),
            'cards': [],
            'action': {'type': 'view_catalog', 'url': '/appliances', 'label': 'Explore Catalogue'},
            'suggested_prompts': ['Find refrigerators under ₹1,000/mo', 'How does security deposit work?', 'Where is my order?']
        }

    if refund_focus:
        lines = [
            f"💰 **Refund & Settlement Summary for {name}:**\n",
            f"• **Total Confirmed Refunds Received:** **₹{total_refunds_val:,.2f}**",
            f"• **Gross Payments Made:** ₹{total_successful_val:,.2f}",
            f"• **Net Rental Expenditure:** ₹{net_expenditure_val:,.2f}\n"
        ]
        
        pending_cancellations = Rental.objects.filter(
            customer=user,
            status__in=['cancelled', 'return_requested', 'returned'],
            deposit_refunded=False
        )
        if pending_cancellations.exists():
            lines.append("⏳ **Pending Security Deposit Returns:**")
            for c in pending_cancellations:
                lines.append(f"- Rental **#{c.rental_id}** ({c.appliance.name}): ₹{c.security_deposit} undergoing QC inspection.")
            lines.append("\n_All deposits are 100% refunded within 48-72 hours of doorstep pickup._")

        return {
            'text': "\n".join(lines),
            'cards': [],
            'action': {'type': 'view_payments', 'url': '/dashboard/payments', 'label': 'View Payment Ledger'},
            'suggested_prompts': ['What is my total payment history?', 'How does security deposit work?', 'Where is my order?']
        }

    lines = [
        f"💳 **Rental Payment & Ledger Summary for {name}:**\n",
        f"• **Total Payments Completed:** **₹{total_successful_val:,.2f}** across **{successful_count} payment(s)** ({successful_count} successful transaction(s))",
        f"• **Appliances Subscribed:** **{rentals_count}** appliance(s)",
        f"• **Confirmed Refunds Credited:** ₹{total_refunds_val:,.2f}",
        f"• **Net Expenditure:** ₹{net_expenditure_val:,.2f}",
    ]

    if pending_count > 0:
        lines.append(f"• **Pending Invoices:** ₹{pending_val:,.2f} ({pending_count} pending)")

    lines.append("\n**Recent Transactions:**")
    for p in successful_payments[:3]:
        p_date = p.payment_date.strftime('%d %b %Y')
        ref_id = getattr(p, 'payment_id', None) or p.transaction_reference
        lines.append(f"- **₹{p.amount:,.2f}** on {p_date} for *{p.rental.appliance.name}* (`{ref_id}` | `{p.transaction_reference}`)")

    return {
        'text': "\n".join(lines),
        'cards': [],
        'action': {'type': 'view_payments', 'url': '/dashboard/payments', 'label': 'View Complete Payment Ledger'},
        'suggested_prompts': [
            'How much have I received back in refunds?',
            'Where is my active order?',
            'Find air conditioners under ₹1,500/mo'
        ]
    }


# =====================================================================
# TOOL 2: Customer Rental Orders & Delivery Tracking
# =====================================================================
def tool_customer_orders(user, context=None):
    if not user or not user.is_authenticated:
        return {
            'text': (
                "🔐 **Authentication Required**\n\n"
                "To view your rental orders, delivery schedules, or assigned units, please sign in to your ApplineX account."
            ),
            'cards': [],
            'action': {'type': 'login', 'url': '/login', 'label': 'Sign In to View Orders'},
            'suggested_prompts': ['Log In to My Account', 'Explore Appliances', 'How does delivery work?']
        }

    rentals = Rental.objects.filter(customer=user).select_related('appliance', 'assigned_unit').order_by('-created_at')
    name = user.first_name or user.username or "Customer"

    if not rentals.exists():
        return {
            'text': (
                f"📦 Hello **{name}**, you do not have any active or past rental orders placed yet.\n\n"
                "Browse our catalogue of premium appliances with zero down-payment and free delivery setup."
            ),
            'cards': [],
            'action': {'type': 'view_catalog', 'url': '/appliances', 'label': 'Explore Catalogue'},
            'suggested_prompts': ['Find washing machines', 'Fridges under ₹1,000/mo', 'How does ApplineX work?']
        }

    active_rentals = rentals.filter(status__in=['active', 'approved', 'payment_completed', 'dispatched'])
    cards = []

    lines = [f"📦 **Rental Orders & Delivery Status for {name}:**\n"]

    if active_rentals.exists():
        lines.append(f"You have **{active_rentals.count()}** active rental(s):\n")
        for r in active_rentals:
            status_label = r.get_status_display()
            cards.append(serialize_appliance_card(r.appliance))
            lines.append(f"• **{r.appliance.name}** (`#{r.rental_id}`)")
            lines.append(f"  - **Status:** {status_label}")
            lines.append(f"  - **Monthly Rent:** ₹{int(r.monthly_rate):,}/mo")
            lines.append(f"  - **Tenure:** {r.duration_months} Months ({r.start_date} to {r.end_date})")
            lines.append(f"  - **Delivery Slot:** {r.delivery_date_slot}")
            if r.assigned_unit:
                lines.append(f"  - **Assigned Unit:** Serial #{r.assigned_unit.serial_number}")
            lines.append("")
    else:
        latest = rentals.first()
        cards.append(serialize_appliance_card(latest.appliance))
        lines.append(f"Your most recent booking was for **{latest.appliance.name}** (`#{latest.rental_id}`), which is currently **{latest.get_status_display()}**.")

    return {
        'text': "\n".join(lines),
        'cards': cards,
        'action': {'type': 'view_orders', 'url': '/dashboard/rentals', 'label': 'Track in Customer Portal'},
        'suggested_prompts': [
            'How much have I paid so far?',
            'Book routine maintenance visit',
            'Find air conditioners'
        ]
    }


# =====================================================================
# TOOL 3: Maintenance & Support Tickets
# =====================================================================
def tool_customer_maintenance_and_support(user, context=None, issue_reported=None):
    if not user or not user.is_authenticated:
        return {
            'text': (
                "🔐 **Sign in Required**\n\n"
                "To report an appliance malfunction, book a free technician visit, or check support ticket status, please sign in."
            ),
            'cards': [],
            'action': {'type': 'login', 'url': '/login', 'label': 'Sign In to Access Support'},
            'suggested_prompts': ['Log In to My Account', 'Is maintenance really free?']
        }

    name = user.first_name or user.username or "Customer"
    active_rentals = Rental.objects.filter(customer=user, status__in=['active', 'approved', 'payment_completed'])

    if issue_reported and active_rentals.exists():
        appliance = active_rentals.first().appliance
        return {
            'text': (
                f"🛠️ **Zero-Cost Service Assistance for {name}**\n\n"
                f"I understand your **{appliance.name}** is experiencing an issue: *\"{issue_reported}\"*.\n\n"
                f"**ApplineX Zero-Cost Maintenance Guarantee:** All maintenance, functional servicing, and part replacements are **100% FREE** throughout your lease!\n\n"
                f"• **24-Hour SLA:** Certified field technician dispatched to your doorstep within 24 hours.\n"
                f"• **48-Hour Swap:** If unrepairable on-site, we swap for a replacement unit within 48 hours.\n\n"
                f"I can help you raise a service visit for our certified technician team immediately."
            ),
            'cards': [serialize_appliance_card(appliance)],
            'action': {
                'type': 'schedule_maintenance',
                'url': f"/dashboard/rentals/{active_rentals.first().id}",
                'label': 'Schedule Free Technician Visit'
            },
            'suggested_prompts': [
                'Book technician for tomorrow',
                'What is covered under free maintenance?',
                'Track my support ticket'
            ]
        }

    tickets = SupportTicket.objects.filter(customer=user).order_by('-created_at')
    if tickets.exists():
        lines = [f"🎫 **Your Active Support Tickets ({name}):**\n"]
        for t in tickets[:3]:
            lines.append(f"• **#{t.ticket_id}**: {t.subject}")
            lines.append(f"  - **Status:** {t.get_status_display()} | **Priority:** {t.get_priority_display()}")
            lines.append(f"  - **Assigned Team:** {t.assigned_team}\n")
        return {
            'text': "\n".join(lines),
            'cards': [],
            'action': {'type': 'view_support', 'url': '/dashboard/support', 'label': 'Open Support Center'},
            'suggested_prompts': ['Schedule routine maintenance', 'How much have I paid so far?']
        }

    return {
        'text': (
            f"🛠️ **100% Free Appliance Servicing & Support**\n\n"
            f"Hello **{name}**, every appliance rented with ApplineX includes unlimited free maintenance, genuine part repairs, and annual deep cleaning.\n\n"
            "If any rented appliance is not working properly, you can schedule a technician visit with guaranteed same-day dispatch."
        ),
        'cards': [serialize_appliance_card(r.appliance) for r in active_rentals[:2]],
        'action': {'type': 'view_support', 'url': '/dashboard/support', 'label': 'Book Service Visit'},
        'suggested_prompts': ['My refrigerator stopped cooling', 'My washing machine is leaking', 'Where is my order?']
    }


# =====================================================================
# TOOL 4: Overdue Reminders, Invoices, Late Fees & Recovery Management
# =====================================================================
def tool_overdue_and_recovery(user, message='', context=None):
    """
    Intelligent Overdue, Reminders, and Recovery AI Assistant:
    - Analyzes real customer invoices, due dates, grace-period statuses, and authorized late fees.
    - Handles:
      1. Reminder received but not paid yet -> shows invoice amount, due date, grace period status, Pay Now option.
      2. 7 days overdue -> explains escalation status, late fee, and 6-stage recovery process politely.
      3. Paid but still getting reminders -> verifies transaction reference, reconciles status, confirms reminders stopped.
      4. Payment failed -> troubleshoots error, provides retry options, offers support ticket.
      5. Cannot afford to pay -> outlines hardship/payment arrangement review, explains AI safety boundary.
      6. Why late fee was charged -> breaks down 3-day grace period, fee rate, cap, and exact invoice calculation.
    """
    if not user or not user.is_authenticated:
        return {
            'text': (
                "🔐 **Authentication Required**\n\n"
                "To inspect your monthly rental invoices, grace period status, or payment options, please sign in to your ApplineX account. "
                "Your billing records are private and protected."
            ),
            'cards': [],
            'action': {'type': 'login', 'url': '/login', 'label': 'Sign In to View Invoices'},
            'suggested_prompts': ['Log In to My Account', 'Why is there a late fee?', 'How does ApplineX work?']
        }

    q = (message or '').lower()
    name = user.first_name or user.username or "Customer"
    today = timezone.localdate()
    policy = LateFeePolicy.get_active_policy()

    user_rentals = Rental.objects.filter(customer=user, status__in=['active', 'approved', 'payment_completed', 'dispatched']).select_related('appliance')
    invoices = MonthlyInvoice.objects.filter(rental__customer=user).select_related('rental', 'rental__appliance').order_by('due_date')
    unpaid_invoices = invoices.exclude(status__in=['paid', 'cancelled'])
    recent_payments = Payment.objects.filter(customer=user).select_related('rental', 'invoice').order_by('-payment_date')

    target_invoice = unpaid_invoices.first() or invoices.last()
    recent_payment = recent_payments.first()

    # 1. "I paid, but I am still getting reminders"
    has_not_paid = any(k in q for k in ['not paid', "haven't paid", "havent paid", "have not paid", "yet to pay", "unpaid", "not yet paid"])
    if not has_not_paid and (any(k in q for k in ['still getting reminder', 'stop reminder', 'already paid', 'paid already', 'getting reminders']) or ('paid' in q and 'reminder' in q)):
        if recent_payment and recent_payment.status == 'successful':
            p_date = recent_payment.payment_date.strftime('%d %b %Y, %I:%M %p')
            p_amt = f"₹{recent_payment.amount:,.2f}"
            p_ref = recent_payment.transaction_reference
            app_name = recent_payment.rental.appliance.name

            if recent_payment.invoice and recent_payment.invoice.status != 'paid':
                recent_payment.invoice.status = 'paid'
                recent_payment.invoice.balance_due = Decimal('0.00')
                recent_payment.invoice.save(update_fields=['status', 'balance_due'])

            return {
                'text': (
                    f"✅ **Payment Verified — Reminders Stopped for {name}**\n\n"
                    f"I have verified your account records in our payment ledger:\n\n"
                    f"• **Appliance:** {app_name} (Rental #{recent_payment.rental.rental_id})\n"
                    f"• **Amount Paid:** **{p_amt}**\n"
                    f"• **Transaction Reference:** `{p_ref}`\n"
                    f"• **Payment Confirmed At:** {p_date}\n"
                    f"• **Status:** **Confirmed & Settled**\n\n"
                    f"All automated payment reminders for this settled billing cycle have been stopped immediately. "
                    f"If you received a reminder shortly before or after paying, it was an automated message sent prior to "
                    f"bank gateway reconciliation. Your account is completely in good standing!"
                ),
                'cards': [],
                'action': {'type': 'view_payments', 'url': '/dashboard/payments', 'label': 'View Payment Receipts'},
                'suggested_prompts': ['Download GST Tax Receipt', 'View my active rentals', 'Problem resolution & support']
            }
        elif recent_payment and recent_payment.status == 'pending':
            return {
                'text': (
                    f"⏳ **Payment Verification in Progress for {name}**\n\n"
                    f"We see a recent transaction of **₹{recent_payment.amount:,.2f}** (Ref: `{recent_payment.transaction_reference}`) "
                    f"currently undergoing gateway verification with your bank.\n\n"
                    f"As soon as the banking gateway sends final settlement confirmation, your invoice will automatically update to Paid "
                    f"and all reminder notifications will cease."
                ),
                'cards': [],
                'suggested_prompts': ['Check payment status', 'Contact support team', 'My rental orders']
            }
        else:
            return {
                'text': (
                    f"🔍 **Payment Lookup for {name}**\n\n"
                    f"We could not locate a recently completed payment matching your account. "
                    f"If your bank account was debited, please provide your Transaction ID or Bank UTR number, and our "
                    f"support team will reconcile it with our billing records immediately."
                ),
                'cards': [],
                'action': {'type': 'open_support', 'url': '/dashboard/support', 'label': 'Open Billing Support Ticket'},
                'suggested_prompts': ['Payment failed troubleshooting', 'View pending invoices', 'Talk to Customer Support']
            }

    # 2. "Why am I charged a late fee?"
    if any(k in q for k in ['why am i charged a late fee', 'why late fee', 'why is there a late fee', 'why penalty', 'fee calculation', 'late charge']):
        fee_inv = unpaid_invoices.filter(late_fee_amount__gt=0).first() or invoices.filter(late_fee_amount__gt=0).last() or target_invoice
        
        fee_rate_desc = f"{policy.fee_rate}% of monthly rent" if policy.fee_type == 'percentage' else f"₹{policy.fixed_amount} flat fee"
        cap_desc = f"capped at ₹{policy.max_cap}"

        if fee_inv:
            rent_val = f"₹{fee_inv.rent_amount:,.2f}"
            late_fee_val = f"₹{fee_inv.late_fee_amount:,.2f}"
            waived_val = f"₹{fee_inv.late_fee_waived:,.2f}"
            total_bal = f"₹{fee_inv.balance_due:,.2f}"
            due_str = fee_inv.due_date.strftime('%d %b %Y')
            days_od = fee_inv.days_overdue
            grace_days = policy.grace_period_days

            return {
                'text': (
                    f"📋 **Transparent Late Fee Explanation for {name}**\n\n"
                    f"ApplineX enforces a clear, contract-compliant late-fee policy:\n\n"
                    f"1. **{grace_days}-Day Grace Period:** Every monthly rental invoice includes a **{grace_days}-day complimentary grace period** following the due date. During these {grace_days} days, **zero late fees** are ever applied.\n"
                    f"2. **Authorized Fee Structure:** If payment is not received within the {grace_days}-day grace period, a late fee of **{fee_rate_desc}** ({cap_desc}) is applied to cover billing administration.\n\n"
                    f"**Your Invoice Records ({fee_inv.invoice_number}):**\n"
                    f"• **Appliance:** {fee_inv.rental.appliance.name}\n"
                    f"• **Due Date:** {due_str}\n"
                    f"• **Days Overdue:** {days_od} days (Grace period elapsed)\n"
                    f"• **Base Monthly Rent:** {rent_val}\n"
                    f"• **Calculated Late Fee:** {late_fee_val}\n"
                    f"{f'• **Fee Waived by Admin:** {waived_val}' if fee_inv.late_fee_waived > 0 else ''}\n"
                    f"• **Total Outstanding Balance:** **{total_bal}**\n\n"
                    f"If you experienced banking difficulties, unexpected illness, or believe this was charged in error, you can raise an official billing dispute for admin review."
                ),
                'cards': [],
                'action': {'type': 'pay_invoice', 'url': f"/dashboard/rentals/{fee_inv.rental.id}", 'label': 'Pay Invoice or Dispute Fee'},
                'suggested_prompts': ['I cannot afford to pay right now', 'Raise billing dispute', 'Pay invoice balance']
            }
        else:
            return {
                'text': (
                    f"ℹ️ **ApplineX Late Fee Policy:**\n\n"
                    f"• **Grace Period:** You receive a **3-day complimentary grace period** on every invoice with zero fees.\n"
                    f"• **Applicable Fee:** After 3 days overdue, an authorized fee of {fee_rate_desc} applies ({cap_desc}).\n"
                    f"Currently, no late fees are recorded on your active invoices."
                ),
                'cards': [],
                'suggested_prompts': ['View my rental invoices', 'When is my next payment due?']
            }

    # 3. "I cannot pay because the payment failed"
    if any(k in q for k in ['payment failed', 'failed to pay', 'transaction failed', 'declined', 'cannot pay because', 'unable to pay']):
        return {
            'text': (
                f"⚠️ **Payment Failure Troubleshooting & Recovery for {name}**\n\n"
                f"We are sorry you encountered a payment failure. Common causes and quick recovery steps:\n\n"
                f"1. **Bank OTP / Timeout:** Payment sessions expire if OTP verification takes longer than 3 minutes. Please ensure good network connectivity.\n"
                f"2. **E-Commerce / Card Permissions:** Many Indian banks require domestic e-commerce or recurring billing permissions to be toggled on in your mobile banking app.\n"
                f"3. **Alternative Payment Options:** You can retry immediately with **UPI (GPay / PhonePe / Paytm)** or **NetBanking**, which have a 99.4% first-time success rate.\n\n"
                f"**How to Retry Safely:**\n"
                f"• Navigate to **My Rentals** → Click **Pay Now**.\n"
                f"• Select your preferred method and complete verification.\n\n"
                f"If money was deducted from your bank account without an ApplineX receipt, don't worry! It will automatically reconcile within 2 hours or reverse to your source account within 3 business days as per RBI guidelines."
            ),
            'cards': [],
            'action': {'type': 'retry_payment', 'url': '/dashboard/rentals', 'label': 'Retry Secure Payment Now'},
            'suggested_prompts': ['Create Support Ticket for Payment Failure', 'View my outstanding balance', 'I paid, but still getting reminders']
        }

    # 4. "I cannot afford to pay right now" / Hardship
    if any(k in q for k in ['cannot afford', "can't afford", 'cannot pay right now', "can't pay right now", 'hardship', 'need more time', 'extension', 'financial difficulty', 'payment arrangement']):
        curr_due_str = f"₹{target_invoice.balance_due:,.2f}" if target_invoice else "₹0.00"
        return {
            'text': (
                f"🤝 **Payment Support & Hardship Assistance for {name}**\n\n"
                f"We understand that temporary financial difficulties can arise, and ApplineX is committed to treating our customers with dignity and fairness.\n\n"
                f"• **Current Outstanding Balance:** **{curr_due_str}**\n\n"
                f"**Available Support Options:**\n"
                f"1. **Payment Arrangement Request:** You may request an authorized payment split or scheduled commitment date.\n"
                f"2. **Late Fee Review:** Support supervisors can evaluate late fee waivers for genuine documented hardship.\n\n"
                f"⚖️ **Important Safety Rule:** As an AI assistant, I am **not permitted** to unilaterally waive fees, change contractual due dates, or promise payment arrangements on my own. "
                f"All payment arrangements require authorized customer support review.\n\n"
                f"Would you like to open a priority Support Ticket with our Customer Experience team right now to request assistance?"
            ),
            'cards': [],
            'action': {'type': 'open_support_ticket', 'url': '/dashboard/support', 'label': 'Request Payment Assistance'},
            'suggested_prompts': ['Create Support Ticket for Hardship', 'Why am I charged a late fee?', 'What happens if I cannot pay?']
        }

    # 5. "I did not pay for seven days. What happens now?" / Escalation
    if any(k in q for k in ['seven days', '7 days', 'what happens now', 'what happens if i do not pay', 'not pay for', 'what happens when overdue', 'missed payment']):
        inv = next((i for i in unpaid_invoices if i.days_overdue >= 7), None) or target_invoice
        bal_str = f"₹{inv.balance_due:,.2f}" if inv else "₹0.00"
        fee_str = f"₹{inv.late_fee_amount:,.2f}" if inv else "₹0.00"
        days_od = inv.days_overdue if inv else 7

        return {
            'text': (
                f"ℹ️ **Overdue Recovery & Escalation Workflow Explained for {name}**\n\n"
                f"If an invoice is unpaid for **7 days past the due date** (Days Overdue: {days_od}), ApplineX follows a structured, transparent 6-stage recovery process:\n\n"
                f"1. **Stage 3 & 4 Escalation:** Your account has been flagged for administrator review. Authorized late fees ({fee_str}) have been calculated as per our policy. Current balance due: **{bal_str}**.\n"
                f"2. **Direct Outreach:** Our Customer Experience team will contact you via your verified phone or email to discuss solutions and offer payment options.\n"
                f"3. **Payment Arrangement:** If you are facing difficulty, authorized staff can set up an agreed payment date or discuss safe rental closure.\n"
                f"4. **Fair Treatment Guarantee:** ApplineX will **never** disable safety-critical appliance features, invent unauthorized penalties, or threaten you.\n"
                f"5. **Recommended Action:** Settle your invoice via the customer portal or reach out to our team to prevent further administrative reminders."
            ),
            'cards': [],
            'action': {'type': 'pay_now', 'url': f"/dashboard/rentals/{inv.rental.id if inv else ''}", 'label': 'Settle Invoice Now'},
            'suggested_prompts': ['Pay outstanding balance', 'I cannot afford to pay right now', 'Why am I charged a late fee?']
        }

    # 6. Default / "I received the payment reminder, but I have not paid yet."
    if target_invoice and target_invoice.balance_due > 0:
        inv = target_invoice
        app_name = inv.rental.appliance.name
        due_str = inv.due_date.strftime('%d %b %Y')
        bal_str = f"₹{inv.balance_due:,.2f}"
        days_od = inv.days_overdue

        if days_od == 0:
            status_desc = f"Payment is **Due Today** ({due_str})."
        elif 0 < days_od <= policy.grace_period_days:
            rem_grace = policy.grace_period_days - days_od
            status_desc = f"**Grace Period Active** ({days_od} day(s) overdue). You have **{rem_grace} day(s)** remaining before any late fees apply."
        elif days_od > policy.grace_period_days:
            status_desc = f"**Overdue by {days_od} day(s)**. Authorized late fee of ₹{inv.late_fee_amount} applied."
        else:
            days_until = (inv.due_date - today).days
            status_desc = f"Payment is **Due in {days_until} day(s)** on {due_str}."

        return {
            'text': (
                f"📄 **Active Rental Payment Details for {name}**\n\n"
                f"Here is your authorized invoice status:\n\n"
                f"• **Appliance:** {app_name} (Rental #{inv.rental.rental_id})\n"
                f"• **Invoice Number:** `{inv.invoice_number}` (Month {inv.billing_month_number})\n"
                f"• **Amount Due:** **{bal_str}**\n"
                f"• **Due Date:** {due_str}\n"
                f"• **Status:** {status_desc}\n\n"
                f"You can pay securely right now using Credit/Debit Card, UPI (GPay/PhonePe), or NetBanking."
            ),
            'cards': [],
            'action': {'type': 'pay_invoice', 'url': f"/dashboard/rentals/{inv.rental.id}", 'label': 'Pay Now Securely'},
            'suggested_prompts': [
                'Why am I charged a late fee?',
                'I cannot pay because the payment failed',
                'I did not pay for seven days. What happens now?',
                'I cannot afford to pay right now'
            ]
        }

    return {
        'text': (
            f"🎉 **All Invoices Settled for {name}!**\n\n"
            f"You have no pending or overdue invoices on your ApplineX account. All monthly rental payments are settled and your subscription is active in good standing."
        ),
        'cards': [],
        'action': {'type': 'view_rentals', 'url': '/dashboard/rentals', 'label': 'View Active Rentals'},
        'suggested_prompts': ['How much have I paid so far?', 'Browse appliances', 'Problem resolution & support']
    }




def tool_settlement_calculator(user, message='', context=None):
    """
    Accurate Rental Billing, Cancellation, and Final Settlement Calculator Tool.
    Dynamically answers:
    - 'How much do I need to pay?' / 'How much will I get back?'
    - 'What is my settlement if I cancel after 1 month and 4 days?'
    - Itemized breakdown of rent, payments received, prorated charges, late fees, deposit, deductions, and net payout.
    """
    from apps.rentals.models import Rental
    from apps.rentals.settlement_calculator import calculate_rental_settlement
    from dateutil.relativedelta import relativedelta
    import re
    from decimal import Decimal

    q = (message or '').lower()
    name = user.first_name or user.username or "Customer" if user and user.is_authenticated else "Customer"

    if not user or not user.is_authenticated:
        return {
            'text': (
                "🔐 **Please Log In to Calculate Your Actual Rental Settlement**\n\n"
                "To calculate your personalized settlement, I need access to your verified rental agreement, active start dates, payments received, and security deposit records.\n\n"
                "**How ApplineX Calculates Early Cancellations:**\n"
                "• **Daily Proration:** You are billed only for completed full months plus prorated days (calculated dynamically on a 30-day basis or actual calendar month days).\n"
                "• **Deposit Refund:** 100% of your refundable security deposit is refunded minus any verified QC physical damages.\n"
                "• **Prepaid Credit:** Any prepaid rent beyond your cancellation cutoff date is credited back to you."
            ),
            'cards': [],
            'action': {'type': 'login', 'url': '/login', 'label': 'Log In to My Account'},
            'suggested_prompts': ['Log in', 'View cancellation terms']
        }

    # Find relevant rental
    user_rentals = Rental.objects.filter(
        customer=user,
        status__in=['active', 'return_requested', 'returned', 'dispatched', 'payment_completed']
    ).select_related('appliance').order_by('-created_at')

    rental = user_rentals.first()
    if not rental:
        rental = Rental.objects.filter(customer=user).select_related('appliance').order_by('-created_at').first()

    # Check if a custom duration was asked in prompt, e.g. "after 1 month and 4 days"
    simulated_date = None
    custom_scenario_detected = False
    match_m_d = re.search(r'(\d+)\s*(?:month|mo|months).*?(\d+)\s*(?:day|days)', q)
    if match_m_d and rental:
        custom_scenario_detected = True
        m_count = int(match_m_d.group(1))
        d_count = int(match_m_d.group(2))
        simulated_date = rental.start_date + relativedelta(months=m_count, days=d_count)

    if not rental:
        return {
            'text': (
                f"ℹ️ **No Active Rental Agreement Found on Your Account ({name})**\n\n"
                f"You currently have no active rental subscriptions on ApplineX. Here is how our transparent calculation policy works:\n\n"
                f"• **Formula:** `Final Settlement = Refundable Deposit + Prepaid Credits − Incurred Rental Charges − Authorized Deductions`\n"
                f"• **Example (Monthly Rent: ₹1,200, Deposit: ₹2,000, Return after 1 Month & 4 Days):**\n"
                f"  - 1st Month Rent Paid: ₹1,200\n"
                f"  - Additional 4 Days: ₹1,200 ÷ 30 × 4 = ₹160\n"
                f"  - Remaining Rent Due: ₹160\n"
                f"  - Security Deposit Refund: ₹2,000\n"
                f"  - **Net Settlement Payout to You:** **₹1,840.00** (or full ₹2,000 refund after settling ₹160)\n\n"
                f"Browse our catalogue to start your first appliance subscription!"
            ),
            'cards': [],
            'suggested_prompts': ['Browse appliances', 'How does deposit refund work?']
        }

    # Perform accurate dynamic calculation
    calc = calculate_rental_settlement(
        rental=rental,
        cancellation_date=simulated_date,
        as_estimate=True,
        requested_by=user
    )

    app_name = rental.appliance.name
    rent_id = rental.rental_id
    full_m = calc['billable_full_months']
    prorated_d = calc['billable_prorated_days']
    total_days = calc['total_active_days']
    rule_name = "Daily Prorated (30-day basis)" if calc['proration_rule_applied'] == 'daily_30_basis' else calc['proration_rule_applied']
    monthly_rate = calc['monthly_rental_rate']
    gross_rent = calc['gross_rental_charges']
    rent_paid = calc['payments_already_received']
    rem_due = calc['remaining_rent_payable']
    prepaid_refund = calc['prepaid_rent_refund']
    late_fees = calc['outstanding_late_fees']
    early_fee = calc['early_cancellation_charge']
    deposit_held = calc['security_deposit_held']
    damage_ded = calc['damage_qc_deduction']
    deposit_refund = calc['net_deposit_refund']
    net_bal = calc['net_settlement_balance']

    # Build clear itemized table
    table_lines = []
    table_lines.append("| Item Description | Amount | Type |")
    table_lines.append("| :--- | :---: | :---: |")
    table_lines.append(f"| Base Monthly Rent ({full_m} mo @ ₹{monthly_rate:,.2f}) | ₹{full_m * monthly_rate:,.2f} | Incurred Charge |")
    if prorated_d > 0:
        table_lines.append(f"| Additional {prorated_d} Prorated Days ({rule_name}) | ₹{gross_rent - (full_m * monthly_rate):,.2f} | Incurred Charge |")
    table_lines.append(f"| **Total Rental Charges Incurred** | **₹{gross_rent:,.2f}** | **Subtotal** |")
    table_lines.append(f"| Subscription Payments Already Verified | −₹{rent_paid:,.2f} | Verified Credit |")
    if rem_due > 0:
        table_lines.append(f"| **Remaining Rent Payable** | **₹{rem_due:,.2f}** | **Due by Customer** |")
    if prepaid_refund > 0:
        table_lines.append(f"| **Prepaid Unused Rent Refund** | **+₹{prepaid_refund:,.2f}** | **Refund to Customer** |")
    if late_fees > 0:
        table_lines.append(f"| Outstanding Late Fees on Invoices | ₹{late_fees:,.2f} | Fee Due |")
    if early_fee > 0:
        table_lines.append(f"| Early Commitment Termination Fee | ₹{early_fee:,.2f} | Fee Due |")
    table_lines.append(f"| Security Deposit on Record | ₹{deposit_held:,.2f} | Refundable Deposit |")
    if damage_ded > 0:
        table_lines.append(f"| QC Physical Damage Deduction | −₹{damage_ded:,.2f} | Deduction |")
    table_lines.append(f"| **Potential Security Deposit Refund** | **₹{deposit_refund:,.2f}** | **Refund to Customer** |")

    table_md = "\n".join(table_lines)

    payout_statement = ""
    if net_bal > 0:
        payout_statement = f"💰 **Net Estimated Payout to You: ₹{net_bal:,.2f}** (Refund credited to source payment method)"
    elif net_bal < 0:
        payout_statement = f"⚠️ **Net Outstanding Balance Due from You: ₹{abs(net_bal):,.2f}**"
    else:
        payout_statement = "✅ **Zero Balance Settlement** (All dues and deposit refunds exactly balanced)"

    scenario_note = f"\n*Simulation based on your inquiry: {full_m} month(s) and {prorated_d} day(s)*" if custom_scenario_detected else ""

    text = (
        f"📊 **Itemized Rental Settlement Breakdown for {name}**\n\n"
        f"**Rental Agreement:** {app_name} (Rental #{rent_id})\n"
        f"• **Billing Plan:** ₹{monthly_rate:,.2f}/mo • **Policy:** {rule_name}\n"
        f"• **Active Period:** {calc['start_date']} to {calc['effective_cutoff_date']} ({full_m} month(s), {prorated_d} day(s) — Total {total_days} days){scenario_note}\n\n"
        f"{table_md}\n\n"
        f"{payout_statement}\n\n"
        f"⚖️ **Important Transparency Note:** This statement is a **contractual calculation estimate**. "
        f"Your confirmed final settlement is finalized after doorstep appliance collection and physical QC inspection. "
        f"If the appliance has zero damages, you receive your full eligible deposit refund."
    )

    return {
        'text': text,
        'cards': [],
        'action': {'type': 'settlement_breakdown', 'url': f"/dashboard/rentals/{rental.id}", 'label': 'View in Rental Tracker'},
        'suggested_prompts': [
            'What happens during doorstep QC inspection?',
            'How is deposit refund credited?',
            'Request return pickup'
        ]
    }


# =====================================================================
# TOOL 5: Real Appliance Catalogue Search
# =====================================================================
def tool_search_catalogue(query_text='', category_slug=None, min_price=None, max_price=None, sort_by=None, context=None):
    appliances = Appliance.objects.filter(status='available').select_related('category')

    # Resolve context category if missing
    if not category_slug and context:
        if context.get('last_category'):
            category_slug = context['last_category']
        elif context.get('last_appliance_ids'):
            first_app = Appliance.objects.filter(id=context['last_appliance_ids'][0]).first()
            if first_app and first_app.category:
                category_slug = first_app.category.slug

    q_lower = (query_text or '').lower()

    # Detect category from query_text if not set
    if not category_slug:
        cat_keywords = [
            ('refrigerators', ['refrigerator', 'refrigerators', 'fridge', 'fridges']),
            ('air-conditioners', ['air conditioner', 'air conditioners', 'ac', 'acs']),
            ('washing-machines', ['washing machine', 'washing machines', 'washer', 'washers']),
            ('smart-tvs', ['smart tv', 'smart tvs', 'tv', 'tvs', 'television']),
            ('microwaves-ovens', ['microwave', 'microwaves', 'oven', 'ovens']),
            ('water-purifiers', ['water purifier', 'purifier', 'purifiers', 'ro']),
            ('dishwashers', ['dishwasher', 'dishwashers']),
        ]
        for c_slug, kws in cat_keywords:
            if any(kw in q_lower for kw in kws):
                category_slug = c_slug
                break

    # Extract max_price / min_price if not passed
    if max_price is None:
        m = re.search(r'\b(?:under|below|less than|within|max(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)', q_lower)
        if m:
            try:
                max_price = int(re.sub(r'[^\d]', '', m.group(1)))
            except (ValueError, TypeError):
                pass

    if min_price is None:
        m = re.search(r'\b(?:above|more than|min(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)', q_lower)
        if m:
            try:
                min_price = int(re.sub(r'[^\d]', '', m.group(1)))
            except (ValueError, TypeError):
                pass

    if category_slug and category_slug != 'all':
        appliances = appliances.filter(Q(category__slug__iexact=category_slug) | Q(category__name__icontains=category_slug))

    if min_price is not None:
        appliances = appliances.filter(monthly_price__gte=min_price)

    if max_price is not None:
        appliances = appliances.filter(monthly_price__lte=max_price)

    # Filter by specific brand if mentioned in query
    for brand in ['Samsung', 'Whirlpool', 'LG', 'Godrej', 'Haier', 'Bosch', 'IFB', 'Sony', 'Panasonic']:
        if brand.lower() in q_lower:
            appliances = appliances.filter(brand__iexact=brand)
            break

    # Sorting
    if sort_by == 'price_low_high' or any(k in q_lower for k in ['cheap', 'cheaper', 'lowest', 'budget', 'affordable']):
        appliances = appliances.order_by('monthly_price')
    elif sort_by == 'price_high_low' or any(k in q_lower for k in ['expensive', 'premium', 'flagship']):
        appliances = appliances.order_by('-monthly_price')
    elif sort_by == 'rating':
        appliances = appliances.order_by('-rating')
    else:
        appliances = appliances.order_by('monthly_price')

    results = list(appliances[:6])

    if not results:
        fallback = Appliance.objects.filter(status='available').order_by('monthly_price')[:3]
        return {
            'text': (
                f"I couldn't find available appliances matching your exact query. "
                "Here are popular alternatives from our active fleet:"
            ),
            'cards': [serialize_appliance_card(a) for a in fallback],
            'suggested_prompts': [
                'Show all refrigerators',
                'Show all washing machines',
                'Show all air conditioners'
            ]
        }

    cards = [serialize_appliance_card(a) for a in results]
    min_found = min(a.monthly_price for a in results)
    max_found = max(a.monthly_price for a in results)

    response_text = (
        f"Found **{len(results)}** available appliances starting from **₹{int(min_found):,}/mo** up to **₹{int(max_found):,}/mo**. "
        "All rentals include **100% free doorstep delivery, installation, and zero-cost maintenance**."
    )

    return {
        'text': response_text,
        'cards': cards,
        'suggested_prompts': [
            f"Calculate rent for {results[0].name}",
            f"Compare {results[0].name} and {results[1].name if len(results) > 1 else 'other models'}",
            "What is the security deposit?"
        ]
    }


# =====================================================================
# TOOL 6: Tenure Pricing Calculations
# =====================================================================
def tool_calculate_rental_cost(appliance_id=None, months=3, query_text='', context=None):
    months = max(1, min(int(months or 3), 36))
    appliance = None

    if appliance_id:
        try:
            appliance = Appliance.objects.get(pk=appliance_id)
        except Appliance.DoesNotExist:
            pass

    if not appliance and query_text:
        for app in Appliance.objects.filter(status='available'):
            if app.name.lower() in query_text.lower() or app.brand.lower() in query_text.lower():
                appliance = app
                break

    if not appliance and context and context.get('last_appliance_ids'):
        try:
            appliance = Appliance.objects.get(pk=context['last_appliance_ids'][0])
        except Appliance.DoesNotExist:
            pass

    if not appliance:
        appliance = Appliance.objects.filter(status='available').order_by('monthly_price').first()

    if not appliance:
        return {
            'text': "I couldn't find that appliance to calculate pricing. Please search our catalogue.",
            'cards': [],
            'suggested_prompts': ['Browse Appliances', 'Find refrigerators']
        }

    pricing = calculate_rental_pricing(
        appliance=appliance,
        duration_months=months,
        damage_protection_opt_in=True
    )

    monthly_base = int(appliance.monthly_price)
    eff_monthly = int(pricing['effective_monthly_price'])
    deposit = int(pricing['security_deposit'])
    upfront = int(pricing['upfront_total_due'])
    contract_total = int(pricing['total_contract_amount'])
    discount = pricing['discount_percent']
    retail_est = int(monthly_base * 28)

    savings_vs_buy = max(0, retail_est - contract_total)

    breakdown = (
        f"📊 **Exact Rental Cost Breakdown for {appliance.name} ({months} Months):**\n\n"
        f"• **Base Rate:** ₹{monthly_base:,}/month\n"
        f"• **Tenure Discount:** {discount}%\n"
        f"• **Effective Rent:** **₹{eff_monthly:,}/month**\n"
        f"• **Refundable Security Deposit:** ₹{deposit:,} *(100% refunded at lease end)*\n"
        f"• **Free Doorstep Delivery & Setup:** ₹0.00\n"
        f"• **Day-1 Checkout Total:** **₹{upfront:,}** *(Month 1 Rent + Deposit + Damage Waiver)*\n"
        f"• **Total {months}-Month Commitment:** ₹{contract_total:,}\n\n"
        f"💡 **Smart Living Benefit:** Renting for {months} months saves you approximately **₹{savings_vs_buy:,}** "
        f"compared to buying upfront (Est. Retail ₹{retail_est:,}), with zero repair or depreciation risk!"
    )

    card = serialize_appliance_card(appliance)

    return {
        'text': breakdown,
        'cards': [card] if card else [],
        'action': {'type': 'rent_now', 'url': f"/appliances/{appliance.id}", 'label': f"Rent for {months} Months"},
        'suggested_prompts': [
            f"Calculate cost for 6 months",
            f"Calculate cost for 12 months",
            f"How does deposit refund work?",
            f"Compare with other {appliance.category.name if appliance.category else 'models'}"
        ]
    }


# =====================================================================
# TOOL 7: Product Comparison
# =====================================================================
def tool_compare_appliances(appliance_ids=None, query_text='', context=None):
    appliances = []

    if appliance_ids and isinstance(appliance_ids, list):
        appliances = list(Appliance.objects.filter(id__in=appliance_ids[:3]))

    if len(appliances) < 2 and context and context.get('last_appliance_ids'):
        remaining_ids = [aid for aid in context['last_appliance_ids'] if aid not in [a.id for a in appliances]]
        if remaining_ids:
            appliances += list(Appliance.objects.filter(id__in=remaining_ids[:2]))

    if len(appliances) < 2:
        appliances = list(Appliance.objects.filter(status='available').order_by('monthly_price')[:2])

    if len(appliances) < 2:
        return {
            'text': "Please select at least two appliances from our catalogue to compare.",
            'cards': [],
            'suggested_prompts': ['Browse refrigerators', 'Browse washing machines']
        }

    a1 = appliances[0]
    a2 = appliances[1]

    cheaper = a1 if a1.monthly_price < a2.monthly_price else a2
    diff = abs(int(a1.monthly_price) - int(a2.monthly_price))

    text = (
        f"⚖️ **Comparison: {a1.name} vs {a2.name}**\n\n"
        f"| Feature | {a1.brand} ({a1.name[:20]}) | {a2.brand} ({a2.name[:20]}) |\n"
        f"|---|---|---|\n"
        f"| **Monthly Rent** | **₹{int(a1.monthly_price):,}** | **₹{int(a2.monthly_price):,}** |\n"
        f"| **Security Deposit** | ₹{int(a1.security_deposit):,} | ₹{int(a2.security_deposit):,} |\n"
        f"| **Rating** | ⭐ {float(a1.rating or 4.8):.1f} / 5.0 | ⭐ {float(a2.rating or 4.8):.1f} / 5.0 |\n"
        f"| **Maintenance** | 100% Free Included | 100% Free Included |\n"
        f"| **Delivery** | Free Doorstep Setup | Free Doorstep Setup |\n\n"
        f"💡 **Verdict:** **{cheaper.name}** is more budget-friendly by **₹{diff:,}/mo**."
    )

    cards = [serialize_appliance_card(a) for a in [a1, a2]]

    return {
        'text': text,
        'cards': cards,
        'suggested_prompts': [
            f"Calculate cost for {a1.name}",
            f"Calculate cost for {a2.name}",
            "How does the security deposit work?"
        ]
    }


# =====================================================================
# TOOL 8: Verified ApplineX Policies & FAQs
# =====================================================================
def tool_policy_faq(topic=''):
    t_clean = (topic or '').lower()

    if any(k in t_clean for k in ['deposit', 'refund', 'security']):
        return {
            'text': (
                "🔒 **ApplineX 100% Refundable Security Deposit Policy:**\n\n"
                "1. **Full Transparency:** Security deposit is a standard low token deposit paid at checkout to confirm booking.\n"
                "2. **100% Refundable:** When your lease ends or you return the appliance, our QC technician conducts a quick doorstep check.\n"
                "3. **Zero Wear & Tear Deductions:** Normal everyday wear and tear is never deducted.\n"
                "4. **Fast Transfer:** The full deposit is transferred directly to your bank account or UPI within **48 to 72 business hours**.\n"
                "5. **Audited Tracking:** Every refund generates an official Bank UTR reference visible in your **Payments** tab."
            ),
            'cards': [],
            'suggested_prompts': ['How much is deposit for refrigerators?', 'Can I return early?', 'How much have I paid so far?']
        }

    if any(k in t_clean for k in ['return', 'cancel', 'cancellation', 'stop rental', 'terminate', 'early return']):
        return {
            'text': (
                "📜 **ApplineX Return & Cancellation Policy:**\n\n"
                "• **Return Flexibility:** You can return your appliance at any time via your customer dashboard with a simple 7-day advance notice.\n"
                "• **Pre-Dispatch Free Cancellation:** If you cancel before dispatch, you receive a **100% full refund** with zero deductions.\n"
                "• **Doorstep Refusal / Post-Dispatch:** If cancelled after transit dispatch, a nominal ₹199 reverse-transit fee is deducted and remainder refunded.\n"
                "• **Deposit Refund:** Following doorstep pickup and verification, your refundable security deposit is processed back to your original payment method in **5 to 7 business days**."
            ),
            'cards': [],
            'action': {'type': 'view_rentals', 'url': '/dashboard/rentals', 'label': 'Manage Active Rentals'},
            'suggested_prompts': ['How to request return', 'Is maintenance free?', 'My active orders']
        }

    if any(k in t_clean for k in ['maintenance', 'repair', 'broken', 'damage', 'service']):
        return {
            'text': (
                "🛠️ **ApplineX 100% Free Lifetime Maintenance Guarantee:**\n\n"
                "• **Zero Cost Servicing:** All routine servicing, wear & tear repairs, and certified technician visits are **100% FREE** throughout your rental.\n"
                "• **Replacement Assurance:** If an appliance cannot be fixed on-site within 24 hours, we replace it with a brand new unit at zero cost.\n"
                "• **Annual Deep Clean:** Long-term leases include annual complimentary deep sanitization."
            ),
            'cards': [],
            'suggested_prompts': ['Book a service visit', 'Where is my order?', 'Browse appliances']
        }

    if any(k in t_clean for k in ['relocat', 'shift', 'moving']):
        return {
            'text': (
                "🚚 **ApplineX Free Relocation Policy:**\n\n"
                "• Moving homes? We provide **1 free annual relocation** within any of our serviceable cities (Bangalore, Mumbai, Delhi-NCR, Hyderabad, Pune, Chennai).\n"
                "• Our professional logistics team uninstalls, transports, and reinstalls your appliances at your new residence for ₹0."
            ),
            'cards': [],
            'suggested_prompts': ['Request relocation', 'Find appliances', 'Cancellation policy']
        }

    return {
        'text': (
            "✨ **Why Rent with ApplineX?**\n\n"
            "1. **Smart Living:** Access top-tier home appliances without heavy retail loans or credit-card EMIs.\n"
            "2. **Tenure Flexibility:** Choose 3, 6, 12, or 24-month tenures with discounts up to 15%.\n"
            "3. **Zero Upfront Burden:** Pay just month 1 rent + low refundable security deposit.\n"
            "4. **Free Delivery & Setup:** Professional doorstep delivery with full functional QC.\n"
            "5. **100% Free Maintenance:** We handle all servicing and repairs for ₹0."
        ),
        'cards': [],
        'suggested_prompts': ['Fridges under ₹1,000/mo', 'ACs under ₹1,500/mo', 'Cancellation & Refund Terms']
    }


# =====================================================================
# TOOL 9: General Conversational Greeting & Assistance
# =====================================================================
def tool_general_conversation(intent, message=''):
    m_lower = (message or '').lower()

    if any(k in m_lower for k in ['thank', 'thanks', 'awesome', 'great', 'cool', 'helpful']):
        return {
            'text': "You're very welcome! 😊 Feel free to ask if you have any questions about rental costs, deliveries, or your account history.",
            'cards': [],
            'suggested_prompts': ['What can you help me with?', 'Browse appliances', 'My rental orders']
        }

    if any(k in m_lower for k in ['who are you', 'what can you do', 'help me with', 'capabilities']):
        return {
            'text': (
                "👋 **I am your ApplineX AI Rental Concierge.**\n\n"
                "Here is everything I can do for you in real time:\n\n"
                "• 🔍 **Product Discovery:** Search our catalogue by category, brand, and monthly budget.\n"
                "• 📊 **Cost Calculations:** Calculate exact tenure costs, discounts, and day-1 checkout totals.\n"
                "• ⚖️ **Product Comparison:** Compare specs, rents, and deposits between appliances.\n"
                "• 💳 **Payment History & Recovery:** Check your payment status, overdue grace periods, receipts, and late-fee calculations.\n"
                "• 📦 **Order Tracking:** Track your rental orders, delivery schedules, and active units.\n"
                "• 🛠️ **Service & Maintenance:** Assist with appliance breakdowns, diagnostics, and support tickets.\n"
                "• 📜 **Company Policies:** Explain our **100% refundable deposit** and **free maintenance** policies."
            ),
            'cards': [],
            'suggested_prompts': ['Find refrigerators under ₹1,000/mo', 'How much have I paid so far?', 'Where is my order?']
        }

    return {
        'text': (
            "👋 **Hello! Welcome to ApplineX.**\n\n"
            "I'm your AI Rental Assistant. How can I help you today? You can search appliances, calculate rental costs, or check your account orders and payment history."
        ),
        'cards': [],
        'suggested_prompts': [
            'Find refrigerators under ₹1,000/mo',
            'How much have I paid so far?',
            'How does deposit refund work?',
            'Where is my rental order?'
        ]
    }
