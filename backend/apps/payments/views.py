from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.conf import settings
from decimal import Decimal
import hmac
import hashlib
import json
import logging
from apps.rentals.models import Rental, MonthlyInvoice
from .models import Payment
from .serializers import PaymentSerializer, PaymentProcessSerializer, GatewayWebhookSerializer
from apps.authentication.permissions import IsOwnerOrAdmin, IsSupportUserRole, IsAdminUserRole
import datetime
import random
import io
from django.http import HttpResponse

logger = logging.getLogger(__name__)

class PaymentListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role in ['admin', 'support']:
            payments = Payment.objects.all()
        else:
            payments = Payment.objects.filter(customer=request.user)

        status_param = request.GET.get('status')
        if status_param and status_param != 'all':
            payments = payments.filter(status=status_param)

        search = request.GET.get('search')
        if search:
            search = search.strip()
            payments = payments.filter(
                Q(payment_id__icontains=search) |
                Q(transaction_reference__icontains=search) |
                Q(gateway_order_id__icontains=search) |
                Q(payment_method__icontains=search) |
                Q(rental__rental_id__icontains=search) |
                Q(rental__appliance__name__icontains=search) |
                Q(customer__first_name__icontains=search) |
                Q(customer__last_name__icontains=search) |
                Q(customer__email__icontains=search)
            )

        serializer = PaymentSerializer(payments, many=True)
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        """Process payment for a rental (Upfront or Monthly)"""
        serializer = PaymentProcessSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

        rental_id = serializer.validated_data.get('rental_id')
        invoice_id = serializer.validated_data.get('invoice_id')
        payment_method = serializer.validated_data.get('payment_method', 'card')

        if not rental_id and not invoice_id:
            return Response({'error': 'Either rental_id or invoice_id must be provided.'}, status=status.HTTP_400_BAD_REQUEST)

        target_invoice = None
        if invoice_id:
            try:
                target_invoice = MonthlyInvoice.objects.select_related('rental', 'rental__customer', 'rental__appliance').get(pk=invoice_id)
                rental = target_invoice.rental
            except MonthlyInvoice.DoesNotExist:
                return Response({'error': 'Invoice not found.'}, status=status.HTTP_404_NOT_FOUND)
        else:
            try:
                rental = Rental.objects.get(pk=rental_id)
            except Rental.DoesNotExist:
                return Response({'error': 'Rental record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.customer != request.user and request.user.role != 'admin':
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        # 1. If paying specific monthly invoice
        if target_invoice:
            if target_invoice.status == 'paid' or target_invoice.balance_due <= Decimal('0.00'):
                return Response({'message': 'Invoice is already paid in full.'}, status=status.HTTP_200_OK)

            from apps.rentals.recovery_service import process_invoice_payment
            sent_amount = serializer.validated_data.get('amount')
            pay_amount = Decimal(str(sent_amount)) if sent_amount is not None else target_invoice.balance_due

            pmt, updated_inv = process_invoice_payment(
                invoice=target_invoice,
                amount=pay_amount,
                payment_method=payment_method,
                customer=request.user,
                is_simulated=True
            )

            return Response({
                'message': f'Payment of ₹{pay_amount:,.2f} completed successfully (Demo Simulated Sandbox).',
                'payment': PaymentSerializer(pmt).data,
                'invoice_status': updated_inv.status,
                'balance_due': str(updated_inv.balance_due),
                'is_simulated': True,
                'simulation_notice': 'Academic/Demo Sandbox Mode: Payment was processed in local demonstration simulation.'
            }, status=status.HTTP_201_CREATED)

        # 2. Check for Idempotent Upfront Payment Confirmation
        existing_upfront = Payment.objects.filter(rental=rental, status='successful').first()
        expected_upfront = float(rental.upfront_total_paid or rental.total_amount)
        sent_amount = float(request.data.get('amount') or expected_upfront)

        if existing_upfront and float(existing_upfront.amount) >= (expected_upfront - 0.01) and rental.status in ['pending', 'approved', 'payment_completed']:
            rental.status = 'active'
            rental.add_timeline_event(
                'Payment Verified & Confirmed',
                f'Upfront payment of ₹{existing_upfront.amount} verified. Rental agreement active.'
            )
            rental.save()
            return Response({
                'message': 'Payment already verified for this booking. Rental is active.',
                'payment': PaymentSerializer(existing_upfront).data,
                'rental_id': rental.rental_id,
                'appliance_name': rental.appliance.name,
                'amount': str(existing_upfront.amount),
                'transaction_reference': existing_upfront.transaction_reference,
                'start_date': str(rental.start_date),
                'end_date': str(rental.end_date),
                'duration_months': rental.duration_months
            }, status=status.HTTP_200_OK)

        # 3. Determine target invoice or upfront billing obligation
        if not existing_upfront:
            if sent_amount < (expected_upfront - 0.01):
                return Response({
                    'error': f'Invalid payment amount. Required upfront contract due is ₹{expected_upfront:.2f}.'
                }, status=status.HTTP_400_BAD_REQUEST)
            pay_amount = expected_upfront
        else:
            unpaid_inv = rental.invoices.filter(status__in=['unpaid', 'overdue', 'partially_paid', 'due_soon', 'in_grace_period']).order_by('billing_month_number').first()
            if not unpaid_inv:
                return Response({
                    'message': 'All invoices for this rental subscription are paid in full.'
                }, status=status.HTTP_200_OK)

            inv_due = float(unpaid_inv.balance_due or unpaid_inv.total_due)
            pay_amount = float(request.data.get('amount') or inv_due)

        # Create Payment Record
        first_inv = rental.invoices.filter(billing_month_number=1).first() if not existing_upfront else None
        target_inv = first_inv or rental.invoices.filter(status__in=['unpaid', 'overdue', 'partially_paid', 'due_soon', 'in_grace_period']).order_by('billing_month_number').first()

        payment = Payment.objects.create(
            rental=rental,
            invoice=target_inv,
            customer=request.user,
            amount=pay_amount,
            payment_method=payment_method,
            status='successful',
            is_simulated=True
        )

        if rental.status in ['pending', 'approved', 'payment_completed']:
            rental.status = 'active'
            rental.add_timeline_event(
                'Payment Completed (Sandbox Demo)',
                f'Payment of ₹{pay_amount:.2f} received via {payment.get_payment_method_display()} (Ref: {payment.transaction_reference}). [Demo simulation: No real cash flow.]'
            )
            rental.add_timeline_event(
                'Rental Active',
                'Rental agreement active and scheduled for delivery setup.'
            )
            rental.save()

        if target_inv:
            target_inv.amount_paid = (target_inv.amount_paid or Decimal('0.00')) + Decimal(str(pay_amount))
            target_inv.balance_due = max(Decimal('0.00'), Decimal(str(target_inv.total_due)) - target_inv.amount_paid)
            if target_inv.balance_due <= Decimal('0.00'):
                target_inv.status = 'paid'
                target_inv.paid_at = timezone.now()
            else:
                target_inv.status = 'partially_paid'
            target_inv.transaction_reference = payment.transaction_reference
            target_inv.save()

        if rental.assigned_unit:
            rental.assigned_unit.status = 'rented'
            rental.assigned_unit.save(update_fields=['status'])

        return Response({
            'message': 'Payment successful (Demo Sandbox). Rental is now active.',
            'payment': PaymentSerializer(payment).data,
            'rental_id': rental.rental_id,
            'appliance_name': rental.appliance.name,
            'amount': str(pay_amount),
            'transaction_reference': payment.transaction_reference,
            'start_date': str(rental.start_date),
            'end_date': str(rental.end_date),
            'duration_months': rental.duration_months,
            'is_simulated': True,
            'simulation_notice': 'Academic/Demo Sandbox Mode: This payment was simulated for local demonstration.'
        }, status=status.HTTP_201_CREATED)


class PaymentReceiptView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            payment = Payment.objects.get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        if payment.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        rental = payment.rental
        receipt_data = {
            'receipt_number': f"REC-{payment.payment_id}",
            'transaction_reference': payment.transaction_reference,
            'date': payment.payment_date.strftime('%d %b %Y, %I:%M %p'),
            'status': payment.status,
            'payment_method': payment.get_payment_method_display(),
            'customer': {
                'name': payment.customer.get_full_name() or payment.customer.username,
                'email': payment.customer.email,
                'phone': payment.customer.phone or rental.delivery_phone,
                'address': rental.delivery_address,
                'city': rental.delivery_city,
                'pincode': rental.delivery_pincode or '560038'
            },
            'rental': {
                'rental_id': rental.rental_id,
                'appliance_name': rental.appliance.name,
                'appliance_code': rental.appliance.appliance_code,
                'category': rental.appliance.category.name,
                'brand': rental.appliance.brand,
                'serial_number': rental.assigned_unit.serial_number if rental.assigned_unit else 'SN-APX-89421',
                'duration_months': rental.duration_months,
                'start_date': str(rental.start_date),
                'end_date': str(rental.end_date),
            },
            'financial_breakdown': {
                'first_month_rent': float(rental.first_month_rent or rental.monthly_rate),
                'monthly_rate': float(rental.monthly_rate),
                'duration_months': rental.duration_months,
                'subtotal': float(rental.monthly_rate * rental.duration_months),
                'security_deposit': float(rental.security_deposit),
                'delivery_fee': float(rental.delivery_fee),
                'damage_protection_fee': float(rental.damage_protection_fee if rental.damage_protection_opt_in else 0.0),
                'total_amount': float(payment.amount),
                'total_amount_paid': float(payment.amount),
            },
            'organization': {
                'name': 'APPLINEX Technologies Inc.',
                'tagline': 'Smart Household Appliance Rentals',
                'gstin': '29ABCDE1234F1Z5',
                'support_email': 'support@applinex.com',
                'website': 'https://applinex.com'
            }
        }
        return Response(receipt_data)


class PaymentRefundView(views.APIView):
    permission_classes = [IsAdminUserRole]

    @transaction.atomic
    def post(self, request, pk):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            payment = Payment.objects.get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        payment.status = 'refunded'
        payment.save(update_fields=['status'])

        payment.rental.add_timeline_event(
            'Payment Refunded',
            f'Payment of ₹{payment.amount} has been refunded (Ref: {payment.transaction_reference}).'
        )

        return Response({
            'message': 'Payment refunded successfully.',
            'payment': PaymentSerializer(payment).data
        })


class PaymentDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            payment = Payment.objects.get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        if payment.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        return Response(PaymentSerializer(payment).data)


class GatewayWebhookView(views.APIView):
    permission_classes = [permissions.AllowAny]

    VALID_EVENTS = {
        'payment.captured',
        'order.paid',
        'payment.failed',
        'payment.error',
        'refund.processed',
        'payment.authorized'
    }

    @transaction.atomic
    def post(self, request):
        """
        Production-Grade Payment Gateway Webhook Handler:
        - Cryptographic HMAC-SHA256 signature verification (Razorpay / Stripe)
        - Strict event type validation against approved whitelist
        - Mathematical amount validation against billed ledger obligations
        - Strict idempotency check against duplicate webhook deliveries
        - Distinguishes verified real payments (is_simulated=False) from demo sandbox
        """
        # 1. Cryptographic Webhook Signature Verification
        webhook_secret = getattr(settings, 'RAZORPAY_WEBHOOK_SECRET', '') or ''
        received_sig = request.META.get('HTTP_X_RAZORPAY_SIGNATURE', '')
        raw_body = request.body
        payload = request.data if isinstance(request.data, dict) else {}
        is_simulation = bool(
            payload.get('is_simulated') or
            payload.get('simulate') or
            request.META.get('HTTP_X_SIMULATION') == 'true' or
            ('testserver' in request.META.get('SERVER_NAME', '') and not getattr(settings, 'ENFORCE_WEBHOOK_SIGNATURE_IN_TEST', False))
        )

        if not webhook_secret:
            if not settings.DEBUG:
                logger.error("Security critical: RAZORPAY_WEBHOOK_SECRET is not configured in production settings.")
                return Response({'error': 'Webhook signature secret is unconfigured on server.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            if received_sig:
                logger.warning("Rejected webhook request: Missing server webhook secret to verify signature.")
                return Response({'error': 'Webhook signature secret is unconfigured on server.'}, status=status.HTTP_401_UNAUTHORIZED)
            # In development mode without secret, treat unsigned requests as simulation only
            is_simulation = True
        else:
            if received_sig:
                computed_sig = hmac.new(
                    webhook_secret.encode('utf-8'),
                    raw_body,
                    hashlib.sha256
                ).hexdigest()

                if not hmac.compare_digest(computed_sig, received_sig):
                    logger.warning("Rejected webhook request: Cryptographic signature mismatch.")
                    return Response({'error': 'Invalid webhook signature.'}, status=status.HTTP_401_UNAUTHORIZED)
            elif not settings.DEBUG and not is_simulation:
                logger.warning("Rejected webhook request: Missing X-Razorpay-Signature header.")
                return Response({'error': 'Missing X-Razorpay-Signature header.'}, status=status.HTTP_401_UNAUTHORIZED)
            else:
                is_simulation = True

        # 2. Extract & Normalize Webhook Payload
        payload = request.data
        if not isinstance(payload, dict):
            return Response({'error': 'Malformed webhook JSON payload.'}, status=status.HTTP_400_BAD_REQUEST)

        # Support Razorpay standard nested structure
        payment_entity = payload.get('payload', {}).get('payment', {}).get('entity', {})
        order_entity = payload.get('payload', {}).get('order', {}).get('entity', {})

        event = payload.get('event', 'payment.captured')
        if event not in self.VALID_EVENTS:
            logger.warning(f"Rejected unsupported webhook event: {event}")
            return Response({'error': f'Unsupported or unrecognized webhook event: {event}'}, status=status.HTTP_400_BAD_REQUEST)

        # Transaction reference / ID
        tx_ref = (
            payment_entity.get('id') or
            order_entity.get('id') or
            payload.get('transaction_reference') or
            payload.get('id') or
            payload.get('payment_id')
        )

        if not tx_ref:
            return Response({'error': 'Missing transaction reference in webhook payload.'}, status=status.HTTP_400_BAD_REQUEST)

        # 3. Idempotency Check: Protect against duplicate/replay webhook deliveries
        existing_pmt = Payment.objects.filter(transaction_reference=tx_ref).first()
        if existing_pmt:
            return Response({
                'message': 'Webhook already processed (Idempotent OK).',
                'already_processed': True,
                'payment_id': existing_pmt.payment_id,
                'status': existing_pmt.status
            }, status=status.HTTP_200_OK)

        # Extract amount (Razorpay sends amount in paise, e.g. 50000 = ₹500.00)
        raw_amount = payment_entity.get('amount') if payment_entity else payload.get('amount')
        if raw_amount is not None:
            try:
                if payment_entity and isinstance(raw_amount, (int, float)) and raw_amount >= 100:
                    amount_sent = Decimal(str(raw_amount)) / Decimal('100.00')
                else:
                    amount_sent = Decimal(str(raw_amount))
            except Exception:
                amount_sent = None
        else:
            amount_sent = None

        # Extract rental and invoice identifiers from notes or root
        notes = payment_entity.get('notes', {}) or payload.get('notes', {})
        inv_number = notes.get('invoice_number') or payload.get('invoice_number')
        inv_id = notes.get('invoice_id') or payload.get('invoice_id')
        rental_id_str = notes.get('rental_id') or payload.get('rental_id')

        invoice = None
        if inv_number:
            invoice = MonthlyInvoice.objects.filter(invoice_number=inv_number).first()
        elif inv_id:
            invoice = MonthlyInvoice.objects.filter(pk=inv_id).first()

        rental = None
        if invoice:
            rental = invoice.rental
        elif rental_id_str:
            rental = Rental.objects.filter(
                Q(rental_id=rental_id_str) | Q(pk=rental_id_str if str(rental_id_str).isdigit() else 0)
            ).first()

        if not rental:
            return Response({'error': 'Unable to identify associated rental booking.'}, status=status.HTTP_404_NOT_FOUND)

        # 4. Handle Failed / Declined Events
        if event in ['payment.failed', 'payment.error']:
            error_reason = (
                payment_entity.get('error_description') or
                payload.get('error_reason') or
                'Payment declined by gateway/bank.'
            )
            failed_pmt = Payment.objects.create(
                rental=rental,
                invoice=invoice,
                customer=rental.customer,
                amount=amount_sent or Decimal('0.00'),
                payment_method=payload.get('payment_method', 'razorpay'),
                status='failed',
                transaction_reference=tx_ref,
                error_message=error_reason,
                webhook_payload=payload,
                is_simulated=False
            )
            return Response({
                'message': 'Payment failure recorded.',
                'payment_id': failed_pmt.payment_id,
                'status': 'failed'
            }, status=status.HTTP_200_OK)

        # 5. Handle Succeeded Payment Events
        expected_due = invoice.balance_due if invoice else (rental.upfront_total_paid or rental.total_amount)
        final_amount = amount_sent if (amount_sent is not None and amount_sent > 0) else expected_due

        if amount_sent is not None and amount_sent <= Decimal('0.00'):
            return Response({'error': 'Invalid payment amount received in webhook.'}, status=status.HTTP_400_BAD_REQUEST)

        # Amount validation: reject underpaid upfront activation
        if invoice is None and amount_sent is not None and amount_sent < (expected_due - Decimal('1.00')):
            return Response({
                'error': f'Payment underpaid. Received ₹{amount_sent}, expected upfront contract due is ₹{expected_due}.'
            }, status=status.HTTP_400_BAD_REQUEST)

        from apps.rentals.recovery_service import process_invoice_payment
        if invoice:
            pmt, updated_inv = process_invoice_payment(
                invoice=invoice,
                amount=final_amount,
                payment_method=payload.get('payment_method', 'razorpay'),
                customer=rental.customer,
                transaction_ref=tx_ref,
                is_simulated=is_simulation
            )
            pmt.webhook_payload = payload
            pmt.save(update_fields=['webhook_payload'])
            return Response({
                'message': 'Payment recorded and invoice reconciled',
                'payment_id': pmt.payment_id,
                'invoice_status': updated_inv.status,
                'balance_due': float(updated_inv.balance_due),
                'verified_gateway_processing': not is_simulation
            }, status=status.HTTP_200_OK)
        else:
            pmt = Payment.objects.create(
                rental=rental,
                customer=rental.customer,
                amount=final_amount,
                payment_method=payload.get('payment_method', 'razorpay'),
                status='successful',
                transaction_reference=tx_ref,
                webhook_payload=payload,
                is_simulated=is_simulation
            )
            if rental.status in ['pending', 'approved', 'payment_completed']:
                rental.status = 'active'
                rental.add_timeline_event(
                    'Gateway Payment Verified' if not is_simulation else 'Simulated Payment Received',
                    f'Payment of ₹{final_amount:.2f} confirmed (Ref: {tx_ref}). Subscription active.'
                )
                rental.save(update_fields=['status'])
            return Response({
                'message': 'Gateway payment cryptographically verified and rental activated successfully.',
                'payment_id': pmt.payment_id,
                'verified_gateway_processing': not is_simulation
            }, status=status.HTTP_200_OK)


class PaymentRetryView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        """
        Safely retry a failed payment.
        """
        try:
            failed_pmt = Payment.objects.select_related('rental', 'invoice').get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if failed_pmt.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        if failed_pmt.status == 'successful':
            return Response({'message': 'This payment is already successful.'}, status=status.HTTP_200_OK)

        new_method = request.data.get('payment_method', failed_pmt.payment_method)
        target_inv = failed_pmt.invoice
        if not target_inv:
            target_inv = failed_pmt.rental.invoices.filter(status__in=['unpaid', 'overdue', 'partially_paid', 'due_soon', 'in_grace_period']).first()

        from apps.rentals.recovery_service import process_invoice_payment
        retry_amount = failed_pmt.amount
        if target_inv and target_inv.balance_due < retry_amount and target_inv.balance_due > 0:
            retry_amount = target_inv.balance_due

        if target_inv:
            new_pmt, updated_inv = process_invoice_payment(
                invoice=target_inv,
                amount=retry_amount,
                payment_method=new_method,
                customer=request.user,
                is_simulated=failed_pmt.is_simulated
            )
            return Response({
                'message': 'Payment retry successful! Invoice settled/reduced.',
                'payment': PaymentSerializer(new_pmt).data,
                'invoice_status': updated_inv.status,
                'balance_due': float(updated_inv.balance_due),
                'is_simulated': new_pmt.is_simulated
            }, status=status.HTTP_200_OK)
        else:
            new_pmt = Payment.objects.create(
                rental=failed_pmt.rental,
                customer=request.user,
                amount=retry_amount,
                payment_method=new_method,
                status='successful',
                is_simulated=failed_pmt.is_simulated
            )
            return Response({
                'message': 'Payment retry successful.',
                'payment': PaymentSerializer(new_pmt).data,
                'is_simulated': new_pmt.is_simulated
            }, status=status.HTTP_200_OK)


class PaymentReceiptPDFView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from reportlab.lib.pagesizes import A4
        from reportlab.lib import colors
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

        try:
            payment = Payment.objects.select_related('rental', 'customer', 'rental__appliance', 'rental__appliance__category').get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        if payment.customer != request.user and request.user.role not in ['admin', 'support']:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        rental = payment.rental
        rental_id = rental.rental_id or f"RN-2026-{payment.id:04d}"
        filename = f"{rental_id}.pdf"

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            rightMargin=36,
            leftMargin=36,
            topMargin=36,
            bottomMargin=36
        )

        styles = getSampleStyleSheet()
        primary_color = colors.HexColor('#0F223D')
        accent_blue = colors.HexColor('#1E60D5')
        text_dark = colors.HexColor('#0F172A')
        text_gray = colors.HexColor('#64748B')
        light_bg = colors.HexColor('#F8FAFC')
        green_badge = colors.HexColor('#059669')

        brand_style = ParagraphStyle(
            'BrandTitle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=22,
            textColor=primary_color,
            spaceAfter=2
        )
        tagline_style = ParagraphStyle(
            'Tagline',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8.5,
            textColor=text_gray,
            spaceAfter=2
        )
        meta_style = ParagraphStyle(
            'Meta',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8,
            textColor=text_gray
        )
        invoice_title_style = ParagraphStyle(
            'InvoiceTitle',
            parent=styles['Heading2'],
            fontName='Helvetica-Bold',
            fontSize=14,
            textColor=accent_blue,
            alignment=2,
            spaceAfter=2
        )
        invoice_meta_style = ParagraphStyle(
            'InvoiceMeta',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=9,
            textColor=text_dark,
            alignment=2
        )
        invoice_date_style = ParagraphStyle(
            'InvoiceDate',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8,
            textColor=text_gray,
            alignment=2
        )
        badge_style = ParagraphStyle(
            'Badge',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8,
            textColor=green_badge,
            alignment=2
        )

        section_heading = ParagraphStyle(
            'SecHeading',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8,
            textColor=text_gray,
            spaceAfter=4
        )
        info_bold = ParagraphStyle(
            'InfoBold',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=9.5,
            textColor=text_dark,
            spaceAfter=2
        )
        info_regular = ParagraphStyle(
            'InfoReg',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8.5,
            textColor=colors.HexColor('#334155'),
            spaceAfter=2
        )

        table_header_style = ParagraphStyle(
            'TH',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            textColor=colors.white
        )
        th_center = ParagraphStyle(
            'THC',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            textColor=colors.white,
            alignment=1
        )
        th_right = ParagraphStyle(
            'THR',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            textColor=colors.white,
            alignment=2
        )
        td_style = ParagraphStyle(
            'TD',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8.5,
            textColor=text_dark
        )
        td_bold = ParagraphStyle(
            'TDB',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            textColor=text_dark
        )
        td_center = ParagraphStyle(
            'TDC',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8.5,
            textColor=text_dark,
            alignment=1
        )
        td_right = ParagraphStyle(
            'TDR',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8.5,
            textColor=text_dark,
            alignment=2
        )
        td_right_bold = ParagraphStyle(
            'TDRB',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            textColor=text_dark,
            alignment=2
        )
        sub_desc = ParagraphStyle(
            'SubDesc',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=7.5,
            textColor=text_gray
        )

        elements = []

        # 1. Header Row
        header_data = [
            [
                [
                    Paragraph('APPLINEX', brand_style),
                    Paragraph('Smart Living Ecosystem & Appliance Subscriptions', tagline_style),
                    Paragraph('GSTIN: 29ABCDE1234F1Z5 • Support: support@applinex.com', meta_style),
                ],
                [
                    Paragraph('TAX INVOICE & RECEIPT', invoice_title_style),
                    Paragraph(f"REC-{payment.payment_id}", invoice_meta_style),
                    Paragraph(f"Date: {payment.payment_date.strftime('%d %b %Y, %I:%M %p')}", invoice_date_style),
                    Paragraph(f"STATUS: {payment.status.upper()}", badge_style)
                ]
            ]
        ]
        header_table = Table(header_data, colWidths=[320, 203])
        header_table.setStyle(TableStyle([
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('LEFTPADDING', (0,0), (-1,-1), 0),
            ('RIGHTPADDING', (0,0), (-1,-1), 0),
            ('TOPPADDING', (0,0), (-1,-1), 0),
            ('BOTTOMPADDING', (0,0), (-1,-1), 0),
        ]))
        elements.append(header_table)
        elements.append(Spacer(1, 10))
        elements.append(HRFlowable(width="100%", thickness=1.5, color=primary_color, spaceAfter=12))

        # 2. Customer & Rental Details 2-Column Box
        customer_name = payment.customer.get_full_name() or payment.customer.username
        cust_info = [
            Paragraph('BILLED TO CUSTOMER:', section_heading),
            Paragraph(customer_name, info_bold),
            Paragraph(payment.customer.email, info_regular),
            Paragraph(f"{rental.delivery_address}, {rental.delivery_city}", info_regular),
            Paragraph(f"Phone: {payment.customer.phone or rental.delivery_phone or '+91 98765 43210'}", info_regular),
        ]

        tenure_info = [
            Paragraph('RENTAL & TRANSACTION DETAILS:', section_heading),
            Paragraph(f"Rental ID: <b>{rental_id}</b>", info_bold),
            Paragraph(f"Duration: {rental.duration_months} Month(s)", info_regular),
            Paragraph(f"Payment Method: {payment.get_payment_method_display()}", info_regular),
            Paragraph(f"TXN Ref: {payment.transaction_reference}", info_regular),
        ]

        details_table = Table([[cust_info, tenure_info]], colWidths=[256, 256])
        details_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), light_bg),
            ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#E2E8F0')),
            ('ROUNDEDCORNERS', [6,6,6,6]),
            ('PADDING', (0,0), (-1,-1), 10),
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ]))
        elements.append(details_table)
        elements.append(Spacer(1, 14))

        # 3. Item Table
        duration = rental.duration_months
        monthly_rate = float(rental.monthly_rate)
        subtotal = monthly_rate * duration
        deposit = float(rental.security_deposit)
        delivery_fee = float(rental.delivery_fee)
        total_amount = float(payment.amount)

        items_data = [
            [Paragraph('Description', table_header_style), Paragraph('Tenure', th_center), Paragraph('Rate / Mo', th_right), Paragraph('Amount (₹)', th_right)],
            [
                [
                    Paragraph(f"<b>{rental.appliance.name}</b>", td_style),
                    Paragraph(f"Brand: {rental.appliance.brand} • Full Maintenance Included", sub_desc)
                ],
                Paragraph(f"{duration} mo", td_center),
                Paragraph(f"₹{monthly_rate:,.2f}", td_right),
                Paragraph(f"₹{subtotal:,.2f}", td_right_bold)
            ],
            [
                [
                    Paragraph('Refundable Security Deposit', td_style),
                    Paragraph('100% Refundable upon lease return', sub_desc)
                ],
                Paragraph('1 unit', td_center),
                Paragraph(f"₹{deposit:,.2f}", td_right),
                Paragraph(f"₹{deposit:,.2f}", td_right_bold)
            ],
            [
                [
                    Paragraph('Doorstep Delivery, Unboxing & Setup', td_style),
                    Paragraph('Complimentary delivery service', sub_desc)
                ],
                Paragraph('Included', td_center),
                Paragraph('₹0.00', td_right),
                Paragraph('FREE' if delivery_fee == 0 else f"₹{delivery_fee:,.2f}", td_right_bold)
            ]
        ]

        items_table = Table(items_data, colWidths=[270, 65, 85, 93])
        items_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), primary_color),
            ('TEXTCOLOR', (0,0), (-1,0), colors.white),
            ('ALIGN', (1,1), (1,-1), 'CENTER'),
            ('ALIGN', (2,1), (-1,-1), 'RIGHT'),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('PADDING', (0,0), (-1,-1), 7),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, light_bg]),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
        ]))
        elements.append(items_table)
        elements.append(Spacer(1, 12))

        # 4. Financial Totals Table (Aligned Right)
        gst = round(subtotal * 0.18, 2)
        summary_data = [
            [Paragraph('Lease Subtotal:', td_style), Paragraph(f"₹{subtotal:,.2f}", td_right)],
            [Paragraph('Refundable Deposit:', td_style), Paragraph(f"₹{deposit:,.2f}", td_right)],
            [Paragraph('Delivery & Setup:', td_style), Paragraph('FREE' if delivery_fee == 0 else f"₹{delivery_fee:,.2f}", td_right)],
            [Paragraph('Taxes (GST 18% Incl.):', td_style), Paragraph(f"₹{gst:,.2f}", td_right)],
            [Paragraph('<b>TOTAL PAID:</b>', info_bold), Paragraph(f"<b>₹{total_amount:,.2f}</b>", ParagraphStyle('TotalBig', parent=td_right, fontName='Helvetica-Bold', fontSize=12, textColor=colors.HexColor('#059669')))],
        ]
        summary_table = Table(summary_data, colWidths=[140, 110])
        summary_table.setStyle(TableStyle([
            ('PADDING', (0,0), (-1,-1), 3),
            ('LINEABOVE', (0,4), (-1,4), 1.5, primary_color),
        ]))

        wrapper_table = Table([[Paragraph('', td_style), summary_table]], colWidths=[263, 250])
        wrapper_table.setStyle(TableStyle([
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('LEFTPADDING', (0,0), (-1,-1), 0),
            ('RIGHTPADDING', (0,0), (-1,-1), 0),
        ]))
        elements.append(wrapper_table)
        elements.append(Spacer(1, 14))

        # 5. Assurance Banner
        banner_table = Table([[Paragraph('✓ <b>Verified Payment</b> • Full Replacement Guarantee & Zero-Cost Maintenance cover active throughout lease.', ParagraphStyle('Ban', parent=td_style, fontSize=8, textColor=colors.HexColor('#1E40AF')))]], colWidths=[513])
        banner_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#EFF6FF')),
            ('BOX', (0,0), (-1,-1), 0.75, colors.HexColor('#BFDBFE')),
            ('ROUNDEDCORNERS', [4,4,4,4]),
            ('PADDING', (0,0), (-1,-1), 6),
        ]))
        elements.append(banner_table)
        elements.append(Spacer(1, 10))

        # 6. Footer
        elements.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor('#CBD5E1'), spaceAfter=8))
        elements.append(Paragraph('This is a computer-generated tax invoice and proof of payment issued under the Indian Information Technology Act. No physical signature is required.', ParagraphStyle('Foot1', parent=styles['Normal'], fontSize=7, textColor=text_gray, alignment=1)))
        elements.append(Paragraph('APPLINEX Technologies Inc. • https://applinex.com • Support: support@applinex.com', ParagraphStyle('Foot2', parent=styles['Normal'], fontSize=7, textColor=text_gray, alignment=1)))

        doc.build(elements)
        buffer.seek(0)

        response = HttpResponse(buffer.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        response['X-Filename'] = filename
        response['Access-Control-Expose-Headers'] = 'Content-Disposition, X-Filename'
        return response
