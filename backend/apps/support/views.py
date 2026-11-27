import datetime
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status, views, permissions
from rest_framework.response import Response

from .models import SupportTicket, Complaint
from apps.reviews.models import Review
from apps.rentals.models import Rental
from .serializers import SupportTicketSerializer, ComplaintSerializer
from .services import (
    tool_troubleshoot_issue,
    tool_customer_service_visits,
    tool_customer_payments,
    tool_customer_orders,
    tool_create_support_ticket,
    process_support_ai_chat,
    detect_safety_hazard
)


class SupportTicketListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role in ['admin', 'support']:
            tickets = SupportTicket.objects.all().select_related('customer', 'appliance', 'rental', 'assigned_staff')
        else:
            tickets = SupportTicket.objects.filter(customer=request.user).select_related('customer', 'appliance', 'rental', 'assigned_staff')

        status_param = request.GET.get('status')
        if status_param and status_param != 'all':
            tickets = tickets.filter(status=status_param)

        category_param = request.GET.get('category')
        if category_param and category_param != 'all':
            tickets = tickets.filter(category=category_param)

        priority_param = request.GET.get('priority')
        if priority_param and priority_param != 'all':
            tickets = tickets.filter(priority=priority_param)

        rental_param = request.GET.get('rental_id')
        if rental_param:
            tickets = tickets.filter(Q(rental__rental_id=rental_param) | Q(rental__id=rental_param) if str(rental_param).isdigit() else Q(rental__rental_id=rental_param))

        serializer = SupportTicketSerializer(tickets, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request):
        serializer = SupportTicketSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

        subject = serializer.validated_data.get('subject', '').strip()
        category = serializer.validated_data.get('category', 'general')
        description = serializer.validated_data.get('description', '').strip()
        rental = serializer.validated_data.get('rental')

        # 1. Deduplication check: Same user, subject, and category in the last 60 seconds
        one_minute_ago = timezone.now() - datetime.timedelta(seconds=60)
        existing_duplicate = SupportTicket.objects.filter(
            customer=request.user,
            subject=subject,
            category=category,
            created_at__gte=one_minute_ago
        ).first()

        if existing_duplicate:
            return Response({
                'message': 'A ticket with this subject was recently submitted.',
                'ticket': SupportTicketSerializer(existing_duplicate, context={'request': request}).data,
                'is_duplicate': True
            }, status=status.HTTP_200_OK)

        # 2. Automated Safety Hazard & Priority Determination
        full_text = f"{subject} {description}"
        is_hazard, _ = detect_safety_hazard(full_text)
        
        assigned_team = serializer.validated_data.get('assigned_team') or 'Customer Experience'
        priority = serializer.validated_data.get('priority') or 'medium'

        if is_hazard:
            priority = 'urgent'
            assigned_team = 'Emergency Safety & Technical Dispatch'
        elif category == 'payment':
            assigned_team = 'Payments & Billing Desk'
            priority = 'high'
        elif category == 'appliance':
            assigned_team = 'Field Engineering & Service Visits'
            priority = 'high'
        elif category == 'delivery':
            assigned_team = 'Logistics & Delivery Operations'
        elif category == 'refund':
            assigned_team = 'Refunds & Deposit Settlement'
            priority = 'high'
        elif category == 'escalation':
            assigned_team = 'Tier-2 Technical Escalations'
            priority = 'high'

        with transaction.atomic():
            ticket = serializer.save(
                customer=request.user,
                priority=priority,
                assigned_team=assigned_team
            )

        return Response(
            SupportTicketSerializer(ticket, context={'request': request}).data,
            status=status.HTTP_201_CREATED
        )


class SupportTicketDetailUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            ticket = SupportTicket.objects.select_related('customer', 'appliance', 'rental', 'assigned_staff').get(pk=pk)
        except SupportTicket.DoesNotExist:
            return Response({'error': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role not in ['admin', 'support'] and ticket.customer != request.user:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        return Response(SupportTicketSerializer(ticket, context={'request': request}).data)

    def put(self, request, pk):
        try:
            ticket = SupportTicket.objects.get(pk=pk)
        except SupportTicket.DoesNotExist:
            return Response({'error': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role not in ['admin', 'support'] and ticket.customer != request.user:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = SupportTicketSerializer(ticket, data=request.data, partial=True, context={'request': request})
        if serializer.is_valid():
            ticket = serializer.save()
            return Response(SupportTicketSerializer(ticket, context={'request': request}).data)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            ticket = SupportTicket.objects.get(pk=pk)
            ticket.delete()
            return Response({'message': 'Ticket deleted successfully.'}, status=status.HTTP_204_NO_CONTENT)
        except SupportTicket.DoesNotExist:
            return Response({'error': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)


class SupportDiagnosticView(views.APIView):
    """
    POST /api/support/diagnose/
    Runs real-time diagnostic engine on verified customer records and issues.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        issue_type = request.data.get('issue_type') or request.data.get('category') or 'general'
        issue_description = request.data.get('issue_description') or request.data.get('description') or ''
        rental_id = request.data.get('rental_id')

        # Validate rental ownership if rental_id passed
        if rental_id:
            user_has_rental = Rental.objects.filter(
                Q(id=rental_id) | Q(rental_id=str(rental_id)) if str(rental_id).isdigit() else Q(rental_id=str(rental_id)),
                customer=request.user
            ).exists()
            if not user_has_rental and request.user.role not in ['admin', 'support']:
                return Response(
                    {'error': 'Referenced rental does not belong to your account.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        result = tool_troubleshoot_issue(
            user=request.user,
            issue_type=issue_type,
            issue_description=issue_description,
            rental_id=rental_id
        )
        return Response(result, status=status.HTTP_200_OK)


class SupportAiChatView(views.APIView):
    """
    POST /api/support/chat/
    Conversational AI Support Specialist with verified account context.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        message = request.data.get('message', '')
        history = request.data.get('history', [])
        category = request.data.get('category')
        rental_id = request.data.get('rental_id')

        if not message or not str(message).strip():
            return Response({'error': 'Message cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)

        # Validate rental ownership if rental_id passed
        if rental_id:
            user_has_rental = Rental.objects.filter(
                Q(id=rental_id) | Q(rental_id=str(rental_id)) if str(rental_id).isdigit() else Q(rental_id=str(rental_id)),
                customer=request.user
            ).exists()
            if not user_has_rental and request.user.role not in ['admin', 'support']:
                return Response(
                    {'error': 'Referenced rental does not belong to your account.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        response_data = process_support_ai_chat(
            user=request.user,
            message=message,
            history=history,
            category=category,
            rental_id=rental_id
        )
        return Response(response_data, status=status.HTTP_200_OK)


class CustomerServiceVisitsView(views.APIView):
    """
    GET /api/support/service-visits/
    Returns authorized service requests and confirmed appointments for the authenticated customer.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        rental_ref = request.GET.get('rental_id')
        result = tool_customer_service_visits(user=request.user, rental_ref=rental_ref)
        return Response(result)


class ComplaintListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role in ['admin', 'support']:
            complaints = Complaint.objects.all().select_related('customer', 'rental')
        else:
            complaints = Complaint.objects.filter(customer=request.user).select_related('customer', 'rental')

        status_param = request.GET.get('status')
        if status_param and status_param != 'all':
            complaints = complaints.filter(status=status_param)

        search = request.GET.get('search')
        if search:
            search = search.strip()
            complaints = complaints.filter(
                Q(complaint_id__icontains=search) |
                Q(issue__icontains=search) |
                Q(description__icontains=search) |
                Q(customer__first_name__icontains=search) |
                Q(customer__last_name__icontains=search) |
                Q(customer__email__icontains=search) |
                Q(rental__rental_id__icontains=search)
            )

        return Response(ComplaintSerializer(complaints, many=True).data)

    def post(self, request):
        serializer = ComplaintSerializer(data=request.data)
        if serializer.is_valid():
            complaint = serializer.save(customer=request.user)
            return Response(ComplaintSerializer(complaint).data, status=status.HTTP_201_CREATED)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)


class ComplaintDetailUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            complaint = Complaint.objects.get(pk=pk)
        except Complaint.DoesNotExist:
            return Response({'error': 'Complaint not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role not in ['admin', 'support'] and complaint.customer != request.user:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        return Response(ComplaintSerializer(complaint).data)

    def put(self, request, pk):
        try:
            complaint = Complaint.objects.get(pk=pk)
        except Complaint.DoesNotExist:
            return Response({'error': 'Complaint not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role not in ['admin', 'support'] and complaint.customer != request.user:
            return Response({'error': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = ComplaintSerializer(complaint, data=request.data, partial=True)
        if serializer.is_valid():
            complaint = serializer.save()
            return Response(ComplaintSerializer(complaint).data)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            complaint = Complaint.objects.get(pk=pk)
            complaint.delete()
            return Response({'message': 'Complaint deleted successfully.'}, status=status.HTTP_204_NO_CONTENT)
        except Complaint.DoesNotExist:
            return Response({'error': 'Complaint not found.'}, status=status.HTTP_404_NOT_FOUND)


class SupportDashboardOverviewView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        open_tickets = SupportTicket.objects.filter(status='open').count()
        in_progress_tickets = SupportTicket.objects.filter(status__in=['in_progress', 'assigned', 'waiting_for_customer']).count()
        resolved_tickets = SupportTicket.objects.filter(status__in=['resolved', 'closed']).count()
        pending_complaints = Complaint.objects.filter(status__in=['logged', 'open', 'investigating', 'in_progress']).count()
        pending_reviews = Review.objects.filter(status='pending').count()

        recent_tickets = SupportTicket.objects.all()[:8]
        recent_complaints = Complaint.objects.all()[:8]
        recent_reviews = Review.objects.filter(status='pending')[:8]

        from apps.reviews.serializers import ReviewSerializer

        return Response({
            'kpis': {
                'open_tickets': open_tickets,
                'in_progress_tickets': in_progress_tickets,
                'resolved_tickets': resolved_tickets,
                'pending_complaints': pending_complaints,
                'complaints': pending_complaints,
                'pending_reviews': pending_reviews,
            },
            'recent_tickets': SupportTicketSerializer(recent_tickets, many=True, context={'request': request}).data,
            'recent_complaints': ComplaintSerializer(recent_complaints, many=True).data,
            'recent_reviews': ReviewSerializer(recent_reviews, many=True).data,
        })
