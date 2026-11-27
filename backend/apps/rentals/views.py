from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.db import transaction, models
from django.utils import timezone
from decimal import Decimal
from apps.appliances.models import Appliance, ApplianceUnit
from apps.payments.models import Payment
from .models import (
    Rental, 
    MonthlyInvoice, 
    LateFeePolicy, 
    PaymentReminderLog, 
    FeeAdjustmentLog, 
    RecoveryContactLog,
    RentalSettlement
)
from .serializers import (
    RentalSerializer, 
    RentalCalculationSerializer, 
    RentalCreateSerializer,
    MonthlyInvoiceSerializer,
    LateFeePolicySerializer,
    PaymentReminderLogSerializer,
    FeeAdjustmentLogSerializer,
    RecoveryContactLogSerializer,
    RentalSettlementSerializer
)
import datetime
from dateutil.relativedelta import relativedelta
import random

SERVICEABLE_PINCODES = ['560', '400', '110', '500', '411', '600'] # Bangalore, Mumbai, Delhi-NCR, Hyderabad, Pune, Chennai

def calculate_rental_pricing(appliance, duration_months=3, start_date=None, damage_protection_opt_in=True, delivery_pincode='560001'):
    if not start_date:
        start_date = timezone.localdate()
    
    end_date = start_date + relativedelta(months=duration_months)
    monthly_base_price = float(appliance.monthly_price)
    
    # Rentomojo Tenure Discount Tiers
    if duration_months >= 24:
        discount_percent = 15.0
        delivery_fee = 0.0
    elif duration_months >= 12:
        discount_percent = 10.0
        delivery_fee = 0.0
    elif duration_months >= 6:
        discount_percent = 5.0
        delivery_fee = 0.0
    elif duration_months >= 3:
        discount_percent = 0.0
        delivery_fee = 0.0
    else:
        discount_percent = 0.0
        delivery_fee = 199.0
        
    effective_monthly_rent = round(monthly_base_price * (1.0 - (discount_percent / 100.0)), 2)
    damage_fee = 99.0 if damage_protection_opt_in else 0.0
    security_deposit = float(appliance.security_deposit)
    
    # 1. Rentomojo Upfront Checkout Due
    upfront_total_due = round(effective_monthly_rent + security_deposit + delivery_fee + damage_fee, 2)
    
    # 2. Subsequent Monthly Recurring Rent
    monthly_recurring_due = round(effective_monthly_rent + damage_fee, 2)
    
    # 3. Full Contract Life Value
    contract_subtotal = round(effective_monthly_rent * duration_months, 2)
    contract_total_value = round(contract_subtotal + delivery_fee + security_deposit + (damage_fee * duration_months), 2)

    # Check Pincode serviceability
    is_serviceable = any(delivery_pincode.startswith(prefix) for prefix in SERVICEABLE_PINCODES) if delivery_pincode else True

    return {
        'appliance_id': appliance.id,
        'appliance_name': appliance.name,
        'appliance_code': appliance.appliance_code,
        'base_monthly_price': monthly_base_price,
        'discount_percent': discount_percent,
        'effective_monthly_price': effective_monthly_rent,
        'duration_months': duration_months,
        'start_date': str(start_date),
        'end_date': str(end_date),
        
        # Upfront Payment Breakup (Rentomojo Standard)
        'first_month_rent': effective_monthly_rent,
        'security_deposit': security_deposit,
        'delivery_fee': delivery_fee,
        'damage_protection_fee': damage_fee,
        'damage_protection_opt_in': damage_protection_opt_in,
        'upfront_total_due': upfront_total_due,
        
        # Subsequent monthly payments
        'monthly_recurring_due': monthly_recurring_due,
        
        # Contract Totals
        'subtotal': contract_subtotal,
        'total_contract_amount': contract_total_value,
        
        # Serviceability
        'is_serviceable': is_serviceable,
        'estimated_delivery': '2 to 3 Business Days (Standard QC & Transit)' if is_serviceable else 'Out of Service Area'
    }

class RentalCalculateView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RentalCalculationSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
        
        appliance_id = serializer.validated_data['appliance_id']
        duration_months = serializer.validated_data.get('duration_months', 3)
        start_date = serializer.validated_data.get('start_date', timezone.localdate())
        damage_opt = serializer.validated_data.get('damage_protection_opt_in', True)
        pincode = serializer.validated_data.get('delivery_pincode', '560001')

        try:
            appliance = Appliance.objects.get(pk=appliance_id)
        except Appliance.DoesNotExist:
            return Response({'error': 'Appliance not found.'}, status=status.HTTP_404_NOT_FOUND)

        calc = calculate_rental_pricing(
            appliance=appliance,
            duration_months=duration_months,
            start_date=start_date,
            damage_protection_opt_in=damage_opt,
            delivery_pincode=pincode
        )
        return Response(calc, status=status.HTTP_200_OK)


class RentalListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        status_filter = request.GET.get('status')
        tab_filter = request.GET.get('tab')

        if request.user.role in ['admin', 'support']:
            queryset = Rental.objects.all()
        else:
            queryset = Rental.objects.filter(customer=request.user)

        if status_filter and status_filter != 'all':
            queryset = queryset.filter(status=status_filter)

        if tab_filter:
            if tab_filter == 'active':
                queryset = queryset.filter(status__in=['approved', 'payment_completed', 'active', 'dispatched'])
            elif tab_filter == 'pending':
                queryset = queryset.filter(status='pending')
            elif tab_filter == 'returned':
                queryset = queryset.filter(status__in=['return_requested', 'returned'])
            elif tab_filter == 'completed':
                queryset = queryset.filter(status='completed')

        search = request.GET.get('search')
        if search:
            search = search.strip()
            queryset = queryset.filter(
                models.Q(rental_id__icontains=search) |
                models.Q(appliance__name__icontains=search) |
                models.Q(appliance__brand__icontains=search) |
                models.Q(customer__first_name__icontains=search) |
                models.Q(customer__last_name__icontains=search) |
                models.Q(customer__email__icontains=search) |
                models.Q(delivery_address__icontains=search) |
                models.Q(delivery_city__icontains=search)
            )

        serializer = RentalSerializer(queryset, many=True)
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        serializer = RentalCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

        appliance = serializer.validated_data['appliance']
        duration_months = serializer.validated_data.get('duration_months', 3)
        start_date = serializer.validated_data.get('start_date', timezone.localdate())
        damage_opt = serializer.validated_data.get('damage_protection_opt_in', True)
        delivery_pincode = serializer.validated_data.get('delivery_pincode', '560001')
        
        # Calculate pricing
        pricing = calculate_rental_pricing(
            appliance=appliance,
            duration_months=duration_months,
            start_date=start_date,
            damage_protection_opt_in=damage_opt,
            delivery_pincode=delivery_pincode
        )
        
        # Verify appliance is available
        if appliance.status != 'available':
            return Response({'error': f'{appliance.name} is currently unavailable for rental.'}, status=status.HTTP_400_BAD_REQUEST)

        # Find or reserve an available physical unit with concurrency locking
        assigned_unit = appliance.units.select_for_update().filter(status='available').first()
        if not assigned_unit:
            appliance.status = 'out_of_stock'
            appliance.save(update_fields=['status'])
            return Response({'error': f'Sorry, {appliance.name} is currently out of stock.'}, status=status.HTTP_400_BAD_REQUEST)
        
        assigned_unit.status = 'rented'
        assigned_unit.save(update_fields=['status'])

        # Update appliance status to out_of_stock if no more available units remain
        if not appliance.units.filter(status='available').exists():
            appliance.status = 'out_of_stock'
            appliance.save(update_fields=['status'])

        # Create Rental Record
        rental = Rental.objects.create(
            customer=request.user,
            appliance=appliance,
            assigned_unit=assigned_unit,
            duration_months=duration_months,
            start_date=start_date,
            end_date=datetime.datetime.strptime(pricing['end_date'], '%Y-%m-%d').date(),
            monthly_rate=pricing['effective_monthly_price'],
            discount_percent=pricing['discount_percent'],
            first_month_rent=pricing['first_month_rent'],
            security_deposit=pricing['security_deposit'],
            delivery_fee=pricing['delivery_fee'],
            damage_protection_opt_in=damage_opt,
            damage_protection_fee=pricing['damage_protection_fee'],
            upfront_total_paid=pricing['upfront_total_due'],
            subtotal=pricing['subtotal'],
            total_amount=pricing['total_contract_amount'],
            delivery_address=serializer.validated_data.get('delivery_address', request.user.address or 'Standard Delivery Address'),
            delivery_phone=serializer.validated_data.get('delivery_phone', request.user.phone or '9999999999'),
            delivery_city=serializer.validated_data.get('delivery_city', request.user.city or 'Bangalore'),
            delivery_pincode=delivery_pincode,
            delivery_date_slot=serializer.validated_data.get('delivery_date_slot', 'Tomorrow, 9 AM - 1 PM'),
            installation_required=serializer.validated_data.get('installation_required', True),
            kyc_status=request.user.kyc_status or 'not_started',
            notes=serializer.validated_data.get('notes', ''),
            status='payment_completed'
        )

        # Log immutable stock movement
        try:
            from apps.appliances.models import record_stock_movement
            record_stock_movement(
                unit=assigned_unit,
                movement_type='rented',
                previous_status='available',
                new_status='rented',
                previous_location=assigned_unit.warehouse_location or (assigned_unit.warehouse.name if assigned_unit.warehouse else 'Warehouse'),
                new_location=f"Customer Delivery ({request.user.get_full_name() or request.user.email})",
                source_warehouse=assigned_unit.warehouse,
                destination_warehouse=None,
                reason=f"Auto-allocated for rental {rental.rental_id} ({duration_months}m)",
                reference_id=rental.rental_id,
                performed_by=request.user,
                notes=f"Auto-allocated for rental order. Duration: {duration_months} months."
            )
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("Failed to record rental StockMovement: %s", exc)

        # Generate Monthly Invoices Schedule with separate accounting entries
        for m in range(1, duration_months + 1):
            cycle_start = start_date + relativedelta(months=m - 1)
            cycle_end = start_date + relativedelta(months=m)
            due_d = cycle_start
            
            is_first_month = (m == 1)
            inv_status = 'paid' if is_first_month else 'unpaid'
            inv_tx_ref = f"TXN-APX-INIT-{random.randint(100000, 999999)}" if is_first_month else ''
            
            MonthlyInvoice.objects.create(
                rental=rental,
                invoice_number=f"INV-{rental.rental_id}-M{m:02d}",
                billing_month_number=m,
                billing_cycle_start=cycle_start,
                billing_cycle_end=cycle_end,
                due_date=due_d,
                rent_amount=pricing['effective_monthly_price'],
                damage_protection_amount=pricing['damage_protection_fee'],
                tax_amount=round(pricing['effective_monthly_price'] * 0.18, 2),
                security_deposit_amount=pricing['security_deposit'] if is_first_month else 0.00,
                delivery_fee_amount=pricing['delivery_fee'] if is_first_month else 0.00,
                advance_rent_amount=pricing['effective_monthly_price'] if is_first_month else 0.00,
                total_due=pricing['monthly_recurring_due'] if not is_first_month else pricing['upfront_total_due'],
                amount_paid=pricing['upfront_total_due'] if is_first_month else 0.00,
                balance_due=0.00 if is_first_month else pricing['monthly_recurring_due'],
                status=inv_status,
                paid_at=timezone.now() if is_first_month else None,
                transaction_reference=inv_tx_ref
            )

        # Create Initial Payment Entry linked to first invoice
        first_inv = rental.invoices.filter(billing_month_number=1).first()
        Payment.objects.create(
            rental=rental,
            invoice=first_inv,
            customer=request.user,
            amount=pricing['upfront_total_due'],
            payment_method='card',
            status='successful',
            transaction_reference=first_inv.transaction_reference if first_inv else f"TXN-APX-{random.randint(100000, 999999)}"
        )

        return Response(RentalSerializer(rental).data, status=status.HTTP_201_CREATED)


class RentalDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk_or_code):
        try:
            if str(pk_or_code).isdigit():
                rental = Rental.objects.get(pk=int(pk_or_code))
            else:
                rental = Rental.objects.get(rental_id=pk_or_code)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role not in ['admin', 'support'] and rental.customer != request.user:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = RentalSerializer(rental)
        return Response(serializer.data)


class RentalRelocationView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role != 'admin':
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        new_address = request.data.get('new_address', '')
        if not new_address:
            return Response({'error': 'Please provide the new relocation delivery address.'}, status=status.HTTP_400_BAD_REQUEST)

        rental.relocation_requested = True
        rental.relocation_address = new_address
        rental.add_timeline_event(
            'Relocation Requested',
            f'Customer requested free annual relocation to: {new_address}. Logistics team will coordinate uninstallation & transfer.'
        )
        rental.save()

        return Response({
            'message': 'Free Relocation request submitted successfully. Our technician will coordinate moving.',
            'rental': RentalSerializer(rental).data
        })


class RentalDepositSettlementView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized. Admin or support staff privilege required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.deposit_refunded:
            return Response({'error': 'Security deposit has already been settled for this rental.'}, status=status.HTTP_400_BAD_REQUEST)

        if rental.status not in ['returned', 'return_requested']:
            return Response({'error': 'Deposit settlement requires the appliance to be in return or inspection status.'}, status=status.HTTP_400_BAD_REQUEST)

        deduction = float(request.data.get('deduction_amount', 0.0))
        reason = request.data.get('deduction_reason', '').strip()
        if not reason:
            reason = 'Normal wear & tear - Full deposit refund approved without deductions.'

        deposit = float(rental.security_deposit)
        deduction = min(deduction, deposit)
        refund_amount = max(0.0, deposit - deduction)
        refund_ref = f"REF-APX-DEP-{random.randint(100000, 999999)}"

        rental.status = 'completed'
        rental.deposit_refunded = True
        rental.deposit_deduction_amount = deduction
        rental.deposit_deduction_reason = reason
        rental.deposit_refund_amount = refund_amount
        rental.refund_transaction_ref = refund_ref

        # Release unit back to available
        if rental.assigned_unit:
            rental.assigned_unit.status = 'available'
            rental.assigned_unit.save(update_fields=['status'])

        # Restore appliance availability if it was out of stock
        if rental.appliance.status == 'out_of_stock':
            rental.appliance.status = 'available'
            rental.appliance.save(update_fields=['status'])

        # Cancel remaining unpaid invoices
        rental.invoices.filter(status__in=['unpaid', 'overdue', 'due_soon', 'in_grace_period']).update(status='cancelled')

        # Create audit Payment record for the refund
        if refund_amount > 0:
            Payment.objects.create(
                rental=rental,
                customer=rental.customer,
                amount=refund_amount,
                payment_method='upi',
                status='refunded',
                transaction_reference=refund_ref
            )

        rental.add_timeline_event(
            'Deposit Refund Settled',
            f'QC Inspection Completed. Security deposit ₹{deposit:.2f} settled. '
            f'Deductions: ₹{deduction:.2f} ({reason}). Refund ₹{refund_amount:.2f} credited (Txn: {refund_ref}).'
        )
        rental.save()

        return Response({
            'message': 'Security deposit settled successfully.',
            'refund_reference': refund_ref,
            'refund_amount': refund_amount,
            'deduction_amount': deduction,
            'rental': RentalSerializer(rental).data
        })


class RentalInvoicePayView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, invoice_id):
        try:
            invoice = MonthlyInvoice.objects.select_related('rental', 'rental__customer', 'rental__appliance').get(pk=invoice_id)
        except MonthlyInvoice.DoesNotExist:
            return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)

        if invoice.rental.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        if invoice.status == 'paid' or invoice.balance_due <= Decimal('0.00'):
            return Response({'message': 'Invoice is already paid in full.'}, status=status.HTTP_200_OK)

        from apps.rentals.recovery_service import process_invoice_payment
        sent_amount = request.data.get('amount')
        payment_method = request.data.get('payment_method', 'card')
        pay_amount = Decimal(str(sent_amount)) if sent_amount is not None else invoice.balance_due

        if pay_amount <= Decimal('0.00'):
            return Response({'error': 'Payment amount must be greater than zero.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payment, updated_invoice = process_invoice_payment(
                invoice=invoice,
                amount=pay_amount,
                payment_method=payment_method,
                customer=request.user
            )
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        from apps.payments.serializers import PaymentSerializer
        is_partial = updated_invoice.status == 'partially_paid'
        msg = f"Partial payment of ₹{pay_amount:,.2f} recorded! Remaining balance: ₹{updated_invoice.balance_due:,.2f}." if is_partial else f"Month {updated_invoice.billing_month_number} rent paid in full!"

        return Response({
            'message': msg,
            'invoice': MonthlyInvoiceSerializer(updated_invoice).data,
            'payment': PaymentSerializer(payment).data
        }, status=status.HTTP_200_OK)


class RentalInvoiceWaiveFeeView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, invoice_id):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized. Admin or support privileges required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            invoice = MonthlyInvoice.objects.get(pk=invoice_id)
        except MonthlyInvoice.DoesNotExist:
            return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)

        from apps.rentals.recovery_service import waive_or_adjust_late_fee
        new_fee = request.data.get('new_late_fee', 0.0)
        reason = request.data.get('reason', '').strip()
        if not reason:
            return Response({'error': 'Please provide a valid administrative reason for the fee adjustment/waiver.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            result = waive_or_adjust_late_fee(invoice, request.user, new_late_fee=new_fee, reason=reason)
            return Response({
                'message': f"Late fee adjusted successfully. Waived amount: ₹{result['waived_amount']}.",
                'result': result,
                'invoice': MonthlyInvoiceSerializer(invoice).data
            }, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class RentalInvoiceDisputeView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, invoice_id):
        try:
            invoice = MonthlyInvoice.objects.get(pk=invoice_id)
        except MonthlyInvoice.DoesNotExist:
            return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)

        if invoice.rental.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        reason = request.data.get('reason', '').strip()
        details = (request.data.get('details') or request.data.get('dispute_details') or '').strip()
        if not reason:
            return Response({'error': 'Please provide a reason for disputing this invoice.'}, status=status.HTTP_400_BAD_REQUEST)

        from apps.rentals.recovery_service import raise_billing_dispute
        ticket = raise_billing_dispute(invoice, request.user, reason=reason, dispute_details=details)

        return Response({
            'message': f"Billing dispute registered. Support ticket #{ticket.ticket_id} opened for review.",
            'ticket_id': ticket.ticket_id,
            'invoice': MonthlyInvoiceSerializer(invoice).data
        }, status=status.HTTP_200_OK)


class RentalInvoiceContactLogView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, invoice_id):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized. Admin or support privileges required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            invoice = MonthlyInvoice.objects.get(pk=invoice_id)
        except MonthlyInvoice.DoesNotExist:
            return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)

        channel = request.data.get('contact_channel', 'phone')
        outcome = request.data.get('contact_outcome', 'contacted')
        promised_date = request.data.get('promised_payment_date') or None
        notes = request.data.get('notes', '').strip()

        contact_log = RecoveryContactLog.objects.create(
            invoice=invoice,
            customer=invoice.rental.customer,
            contacted_by=request.user,
            contact_channel=channel,
            contact_outcome=outcome,
            promised_payment_date=promised_date,
            notes=notes
        )

        invoice.rental.add_timeline_event(
            f'Customer Recovery Contact ({channel.title()})',
            f'Contact outcome: {outcome.replace("_", " ").title()}. Notes: {notes} (Staff: {request.user.get_full_name() or request.user.username})'
        )

        return Response({
            'message': 'Recovery contact attempt logged successfully.',
            'contact_log': RecoveryContactLogSerializer(contact_log).data
        }, status=status.HTTP_201_CREATED)


class RentalInvoiceReminderTriggerView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, invoice_id):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            invoice = MonthlyInvoice.objects.get(pk=invoice_id)
        except MonthlyInvoice.DoesNotExist:
            return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)

        from apps.rentals.recovery_service import dispatch_invoice_reminders
        stage = request.data.get('stage', 'custom_manual')
        reminder = dispatch_invoice_reminders(invoice, force_stage=stage)

        if not reminder:
            return Response({'message': 'Reminder was skipped because this invoice is already paid or cancelled.'}, status=status.HTTP_200_OK)

        return Response({
            'message': f'Reminder [{stage}] dispatched successfully to customer.',
            'reminder': PaymentReminderLogSerializer(reminder).data
        }, status=status.HTTP_200_OK)


class AdminOverdueDashboardView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        status_filter = request.GET.get('status', 'all')
        search_query = request.GET.get('search', '').strip()
        sort_by = request.GET.get('sort_by', '-days_overdue')

        invoices = MonthlyInvoice.objects.select_related(
            'rental', 'rental__customer', 'rental__appliance', 'support_ticket'
        ).prefetch_related(
            'reminder_logs', 'fee_adjustments', 'recovery_contacts'
        ).exclude(status__in=['paid', 'cancelled'])

        if status_filter == 'overdue':
            invoices = invoices.filter(status='overdue')
        elif status_filter == 'in_grace_period':
            invoices = invoices.filter(status='in_grace_period')
        elif status_filter == 'escalated':
            invoices = invoices.filter(is_escalated=True)
        elif status_filter == 'disputed':
            invoices = invoices.filter(status='disputed')
        elif status_filter == 'partially_paid':
            invoices = invoices.filter(status='partially_paid')

        if search_query:
            invoices = invoices.filter(
                models.Q(invoice_number__icontains=search_query) |
                models.Q(rental__rental_id__icontains=search_query) |
                models.Q(rental__customer__email__icontains=search_query) |
                models.Q(rental__customer__username__icontains=search_query) |
                models.Q(rental__customer__first_name__icontains=search_query) |
                models.Q(rental__appliance__name__icontains=search_query)
            )

        serialized_data = MonthlyInvoiceSerializer(invoices, many=True).data

        if sort_by == 'days_overdue' or sort_by == '-days_overdue':
            reverse = sort_by.startswith('-')
            serialized_data.sort(key=lambda x: x.get('days_overdue', 0), reverse=reverse)
        elif sort_by == 'balance_due' or sort_by == '-balance_due':
            reverse = sort_by.startswith('-')
            serialized_data.sort(key=lambda x: float(x.get('balance_due', 0)), reverse=reverse)

        # Overview Metrics
        all_unpaid = MonthlyInvoice.objects.exclude(status__in=['paid', 'cancelled'])
        total_balance = sum(float(i.balance_due or 0) for i in all_unpaid)
        total_late_fees = sum(float(i.net_late_fee or 0) for i in all_unpaid)
        escalated_count = all_unpaid.filter(is_escalated=True).count()
        overdue_count = all_unpaid.filter(status='overdue').count()
        grace_period_count = all_unpaid.filter(status='in_grace_period').count()
        disputed_count = all_unpaid.filter(status='disputed').count()

        policy = LateFeePolicy.get_active_policy()

        return Response({
            'metrics': {
                'total_outstanding_balance': round(total_balance, 2),
                'total_late_fees': round(total_late_fees, 2),
                'total_unpaid_invoices': all_unpaid.count(),
                'overdue_count': overdue_count,
                'escalated_count': escalated_count,
                'grace_period_count': grace_period_count,
                'disputed_count': disputed_count,
            },
            'policy': LateFeePolicySerializer(policy).data,
            'invoices': serialized_data
        })


class AdminTriggerOverdueProcessingView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        from apps.rentals.recovery_service import process_all_overdue_rentals
        metrics = process_all_overdue_rentals()
        return Response({
            'message': 'Automated overdue rental processing run completed successfully.',
            'metrics': metrics
        }, status=status.HTTP_200_OK)


class CustomerOverdueOverviewView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        customer_rentals = Rental.objects.filter(
            customer=user, 
            status__in=['active', 'payment_completed', 'approved', 'dispatched']
        ).select_related('appliance')

        unpaid_invoices = MonthlyInvoice.objects.filter(
            rental__customer=user
        ).exclude(status__in=['paid', 'cancelled']).select_related('rental', 'rental__appliance').order_by('due_date')

        policy = LateFeePolicy.get_active_policy()
        total_balance = sum(float(i.balance_due or 0) for i in unpaid_invoices)
        total_late_fees = sum(float(i.net_late_fee or 0) for i in unpaid_invoices)
        overdue_invoices = [i for i in unpaid_invoices if (i.days_overdue > policy.grace_period_days or i.status == 'overdue')]
        grace_period_invoices = [i for i in unpaid_invoices if 0 < i.days_overdue <= policy.grace_period_days and i.status != 'overdue']
        next_due_invoice = unpaid_invoices.first()

        return Response({
            'total_balance_due': round(total_balance, 2),
            'total_late_fees': round(total_late_fees, 2),
            'has_overdue': len(overdue_invoices) > 0,
            'overdue_count': len(overdue_invoices),
            'in_grace_period_count': len(grace_period_invoices),
            'next_due_date': str(next_due_invoice.due_date) if next_due_invoice else None,
            'policy': {
                'grace_period_days': policy.grace_period_days,
                'fee_type': policy.fee_type,
                'fee_rate': float(policy.fee_rate),
                'fixed_amount': float(policy.fixed_amount),
                'max_cap': float(policy.max_cap)
            },
            'invoices': MonthlyInvoiceSerializer(unpaid_invoices, many=True).data,
            'active_rentals_count': customer_rentals.count()
        })


class LateFeePolicyView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        policy = LateFeePolicy.get_active_policy()
        return Response(LateFeePolicySerializer(policy).data)

    def put(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        policy = LateFeePolicy.get_active_policy()
        serializer = LateFeePolicySerializer(policy, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response({
                'message': 'Late fee policy updated successfully.',
                'policy': serializer.data
            })
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)


class RentalReturnRequestView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role != 'admin':
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        if rental.status not in ['active', 'payment_completed', 'dispatched']:
            return Response({'error': 'Return can only be requested for active rentals.'}, status=status.HTTP_400_BAD_REQUEST)

        rental.status = 'return_requested'
        rental.add_timeline_event('Return Requested', 'Customer has requested appliance return and pickup for QC.')
        # Cancel future unpaid monthly invoices since appliance return has been initiated
        rental.invoices.filter(status__in=['unpaid', 'overdue', 'due_soon', 'in_grace_period']).update(status='cancelled')
        rental.save()

        return Response({
            'message': 'Return request submitted successfully. Our logistics pickup team will inspect and pick up.',
            'rental': RentalSerializer(rental).data
        })


class RentalStatusUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('status')
        description = request.data.get('description', f'Status updated to {new_status}')

        if new_status not in [c[0] for c in Rental.STATUS_CHOICES]:
            return Response({'error': f'Invalid status: {new_status}'}, status=status.HTTP_400_BAD_REQUEST)

        rental.status = new_status
        status_display_map = dict(Rental.STATUS_CHOICES)
        rental.add_timeline_event(status_display_map.get(new_status, new_status.title()), description)

        if new_status in ['return_requested', 'returned', 'completed', 'cancelled']:
            rental.invoices.filter(status__in=['unpaid', 'overdue', 'due_soon', 'in_grace_period']).update(status='cancelled')

        # Sync unit status
        if rental.assigned_unit:
            if new_status in ['active', 'payment_completed', 'approved', 'dispatched']:
                rental.assigned_unit.status = 'rented'
                rental.assigned_unit.save(update_fields=['status'])
            elif new_status in ['completed', 'rejected', 'cancelled']:
                rental.assigned_unit.status = 'available'
                rental.assigned_unit.save(update_fields=['status'])
                if rental.appliance.status == 'out_of_stock':
                    rental.appliance.status = 'available'
                    rental.appliance.save(update_fields=['status'])

        rental.save()

        return Response({
            'message': 'Rental status updated successfully.',
            'rental': RentalSerializer(rental).data
        })

    def patch(self, request, pk):
        return self.put(request, pk)


class RentalCancelView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role != 'admin':
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        if rental.status == 'cancelled' or rental.deposit_refunded:
            return Response({'error': 'This rental booking has already been cancelled and refund processed.'}, status=status.HTTP_400_BAD_REQUEST)

        if rental.status in ['active', 'relocation_requested']:
            return Response({
                'error': 'Active rentals cannot be cancelled via pre-delivery cancellation. Please initiate an Early Return request with 7 days notice.'
            }, status=status.HTTP_400_BAD_REQUEST)

        if rental.status in ['completed', 'returned', 'return_requested']:
            return Response({'error': 'This rental order cannot be cancelled in its current state.'}, status=status.HTTP_400_BAD_REQUEST)

        is_post_dispatch = (rental.status == 'dispatched')
        upfront_paid = float(rental.upfront_total_paid or rental.total_amount or 0.0)

        if is_post_dispatch:
            deduction = min(199.00, upfront_paid)
            refund_amount = max(0.0, upfront_paid - deduction)
            deduction_reason = 'Contractually disclosed nominal transit & logistics handling charge (₹199) for post-dispatch doorstep cancellation.'
            msg = f'Booking cancelled after dispatch. Nominal transit handling charge of ₹{deduction:.2f} deducted as per policy. Refund of ₹{refund_amount:.2f} initiated.'
        else:
            deduction = 0.00
            refund_amount = upfront_paid
            deduction_reason = 'Pre-dispatch cancellation - 100% full refund with zero deductions.'
            msg = f'Booking cancelled successfully before dispatch. 100% full refund of ₹{refund_amount:.2f} initiated.'

        refund_ref = f"REF-APX-CNL-{random.randint(100000, 999999)}"

        if is_post_dispatch:
            timeline_desc = (
                f'Order cancelled after dispatch / doorstep inspection. Disclosed transit fee of ₹{deduction:.2f} '
                f'deducted. Net refund of ₹{refund_amount:.2f} initiated to original payment method (Txn: {refund_ref}).'
            )
        else:
            timeline_desc = (
                f'Order cancelled before dispatch. 100% pre-dispatch refund of ₹{refund_amount:.2f} '
                f'initiated to source payment method (Txn: {refund_ref}).'
            )

        rental.status = 'cancelled'
        rental.deposit_refunded = True
        rental.deposit_refund_amount = refund_amount
        rental.deposit_deduction_amount = deduction
        rental.deposit_deduction_reason = deduction_reason
        rental.refund_transaction_ref = refund_ref

        if rental.assigned_unit:
            rental.assigned_unit.status = 'available'
            rental.assigned_unit.save(update_fields=['status'])

        if rental.appliance.status == 'out_of_stock':
            rental.appliance.status = 'available'
            rental.appliance.save(update_fields=['status'])

        rental.invoices.filter(status__in=['unpaid', 'overdue', 'due_soon', 'in_grace_period']).update(status='cancelled')

        if refund_amount > 0:
            Payment.objects.create(
                rental=rental,
                customer=rental.customer,
                amount=refund_amount,
                payment_method='card',
                status='refunded',
                transaction_reference=refund_ref
            )

        rental.add_timeline_event('Booking Cancelled', timeline_desc)
        rental.save()

        return Response({
            'message': msg,
            'refund_reference': refund_ref,
            'refund_amount': refund_amount,
            'deduction_amount': deduction,
            'is_post_dispatch': is_post_dispatch,
            'rental': RentalSerializer(rental).data
        }, status=status.HTTP_200_OK)


class RentalSettlementEstimateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            rental = Rental.objects.select_related('customer', 'appliance').get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        cancellation_date = request.query_params.get('cancellation_date')
        damage_deduction = request.query_params.get('damage_deduction', '0.00')
        damage_reason = request.query_params.get('damage_reason', '')
        notice_days = request.query_params.get('notice_days')

        from .settlement_calculator import calculate_rental_settlement
        estimate = calculate_rental_settlement(
            rental=rental,
            cancellation_date=cancellation_date,
            notice_days_override=int(notice_days) if notice_days and notice_days.isdigit() else None,
            damage_deduction=Decimal(str(damage_deduction or 0)),
            damage_reason=damage_reason,
            as_estimate=True,
            requested_by=request.user
        )

        return Response(estimate, status=status.HTTP_200_OK)

    @transaction.atomic
    def post(self, request, pk):
        try:
            rental = Rental.objects.select_related('customer', 'appliance').get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        if rental.status in ['cancelled', 'completed'] or rental.deposit_refunded:
            return Response({'error': 'This rental has already been cancelled or settled.'}, status=status.HTTP_400_BAD_REQUEST)

        cancellation_date = request.data.get('cancellation_date')
        return_reason = request.data.get('reason', 'Customer requested return and settlement')

        from .settlement_calculator import calculate_rental_settlement
        estimate = calculate_rental_settlement(
            rental=rental,
            cancellation_date=cancellation_date,
            as_estimate=True,
            requested_by=request.user
        )

        c_date = datetime.datetime.strptime(estimate['cancellation_date'], '%Y-%m-%d').date()
        cutoff_date = datetime.datetime.strptime(estimate['effective_cutoff_date'], '%Y-%m-%d').date()

        settlement_quote = RentalSettlement.objects.create(
            rental=rental,
            settlement_type='estimate',
            status='quoted',
            start_date=rental.start_date,
            cancellation_date=c_date,
            effective_cutoff_date=cutoff_date,
            total_active_days=estimate['total_active_days'],
            billable_full_months=estimate['billable_full_months'],
            billable_prorated_days=estimate['billable_prorated_days'],
            notice_days_applied=estimate['notice_days_applied'],
            billing_frequency=estimate['billing_frequency'],
            proration_rule_applied=estimate['proration_rule_applied'],
            monthly_rental_rate=Decimal(str(estimate['monthly_rental_rate'])),
            gross_rental_charges=Decimal(str(estimate['gross_rental_charges'])),
            payments_already_received=Decimal(str(estimate['payments_already_received'])),
            remaining_rent_payable=Decimal(str(estimate['remaining_rent_payable'])),
            prepaid_rent_refund=Decimal(str(estimate['prepaid_rent_refund'])),
            outstanding_late_fees=Decimal(str(estimate['outstanding_late_fees'])),
            early_cancellation_charge=Decimal(str(estimate['early_cancellation_charge'])),
            transit_pickup_fee=Decimal(str(estimate['transit_pickup_fee'])),
            security_deposit_held=Decimal(str(estimate['security_deposit_held'])),
            damage_qc_deduction=Decimal(str(estimate['damage_qc_deduction'])),
            damage_deduction_reason=estimate['damage_deduction_reason'],
            net_deposit_refund=Decimal(str(estimate['net_deposit_refund'])),
            total_dues_payable_by_customer=Decimal(str(estimate['total_dues_payable_by_customer'])),
            total_refund_payable_to_customer=Decimal(str(estimate['total_refund_payable_to_customer'])),
            net_settlement_balance=Decimal(str(estimate['net_settlement_balance'])),
            itemized_breakdown=estimate['itemized_breakdown'],
            calculation_summary_text=estimate['calculation_summary_text'],
            created_by=request.user,
            notes=return_reason
        )

        if rental.status == 'active':
            rental.status = 'return_requested'
            rental.cancellation_requested_at = timezone.now()
            rental.add_timeline_event(
                'Cancellation & Return Requested',
                f'Customer requested early return. Settlement Quote #{settlement_quote.settlement_id} generated. Effective Cutoff: {cutoff_date}.'
            )
            rental.save(update_fields=['status', 'cancellation_requested_at', 'timeline_events'])

        return Response({
            'message': 'Settlement quote generated successfully.',
            'quote_id': settlement_quote.settlement_id,
            'estimate': estimate
        }, status=status.HTTP_200_OK)


class RentalSettlementConfirmView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized. Admin or support staff credentials required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            rental = Rental.objects.select_related('customer', 'appliance').get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.deposit_refunded:
            return Response({'error': 'Final settlement and deposit refund have already been settled for this rental.'}, status=status.HTTP_400_BAD_REQUEST)

        damage_deduction = Decimal(str(request.data.get('damage_deduction', '0.00')))
        damage_reason = request.data.get('damage_reason', '')
        logistics_deduction = Decimal(str(request.data.get('logistics_deduction', '0.00')))
        refund_method = request.data.get('refund_payment_method', 'bank_transfer')
        cancellation_date = request.data.get('cancellation_date')
        notes = request.data.get('notes', '')

        from .settlement_calculator import execute_final_rental_settlement
        settlement = execute_final_rental_settlement(
            rental=rental,
            staff_user=request.user,
            cancellation_date=cancellation_date,
            damage_deduction=damage_deduction,
            damage_reason=damage_reason,
            logistics_deduction=logistics_deduction,
            refund_payment_method=refund_method,
            notes=notes
        )

        return Response({
            'message': f"Final settlement #{settlement.settlement_id} executed successfully. Net Payout: INR {settlement.net_settlement_balance:,.2f}.",
            'settlement': RentalSettlementSerializer(settlement).data,
            'rental': RentalSerializer(rental).data
        }, status=status.HTTP_200_OK)


class RentalSettlementHistoryView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        settlements = rental.settlements.all().order_by('-created_at')
        return Response(RentalSettlementSerializer(settlements, many=True).data, status=status.HTTP_200_OK)
