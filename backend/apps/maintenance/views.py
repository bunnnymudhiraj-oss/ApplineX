from rest_framework import status, views, permissions
from rest_framework.response import Response
from .models import MaintenanceLog, ReturnRecord
from apps.appliances.models import Appliance
from apps.rentals.models import Rental
from apps.payments.models import Payment
from .serializers import MaintenanceLogSerializer, ReturnRecordSerializer
import random

class MaintenanceListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        logs = MaintenanceLog.objects.all()
        status_filter = request.GET.get('status')
        if status_filter and status_filter != 'all':
            logs = logs.filter(status=status_filter)
        return Response(MaintenanceLogSerializer(logs, many=True).data)

    def post(self, request):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = MaintenanceLogSerializer(data=request.data)
        if serializer.is_valid():
            log = serializer.save()
            # Update appliance status to maintenance
            appliance = log.appliance
            appliance.status = 'maintenance'
            appliance.save(update_fields=['status'])
            return Response(MaintenanceLogSerializer(log).data, status=status.HTTP_201_CREATED)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

class MaintenanceDetailUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            log = MaintenanceLog.objects.get(pk=pk)
        except MaintenanceLog.DoesNotExist:
            return Response({'error': 'Log not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(MaintenanceLogSerializer(log).data)

    def put(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            log = MaintenanceLog.objects.get(pk=pk)
        except MaintenanceLog.DoesNotExist:
            return Response({'error': 'Log not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = MaintenanceLogSerializer(log, data=request.data, partial=True)
        if serializer.is_valid():
            log = serializer.save()
            if log.status == 'completed':
                appliance = log.appliance
                appliance.status = 'available'
                appliance.save(update_fields=['status'])
            return Response(MaintenanceLogSerializer(log).data)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            log = MaintenanceLog.objects.get(pk=pk)
            log.delete()
            return Response({'message': 'Maintenance log deleted successfully.'}, status=status.HTTP_204_NO_CONTENT)
        except MaintenanceLog.DoesNotExist:
            return Response({'error': 'Log not found.'}, status=status.HTTP_404_NOT_FOUND)

class ReturnsListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        records = ReturnRecord.objects.all()
        return Response(ReturnRecordSerializer(records, many=True).data)

class ProcessReturnActionView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        """Process return for a Rental (pk = rental_id or return_record id)"""
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            rental = Rental.objects.get(pk=pk)
        except Rental.DoesNotExist:
            try:
                ret_rec = ReturnRecord.objects.get(pk=pk)
                rental = ret_rec.rental
            except ReturnRecord.DoesNotExist:
                return Response({'error': 'Rental or Return Record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if rental.deposit_refunded:
            return Response({'error': 'Security deposit has already been settled and refunded for this rental.'}, status=status.HTTP_400_BAD_REQUEST)

        condition = request.data.get('condition', 'good')
        deductions = float(request.data.get('deductions', 0.0))
        notes = request.data.get('inspection_notes', 'Inspection completed successfully.')

        deposit = float(rental.security_deposit)
        deductions = min(deductions, deposit)
        refund_amount = max(0.0, deposit - deductions)
        refund_ref = f"REF-APX-RET-{random.randint(100000, 999999)}"

        return_rec, created = ReturnRecord.objects.get_or_create(
            rental=rental,
            defaults={
                'condition': condition,
                'status': 'deposit_refunded',
                'deductions': deductions,
                'refund_amount': refund_amount,
                'inspection_notes': notes
            }
        )
        if not created:
            return_rec.condition = condition
            return_rec.status = 'deposit_refunded'
            return_rec.deductions = deductions
            return_rec.refund_amount = refund_amount
            return_rec.inspection_notes = notes
            return_rec.save()

        # Update Rental Status & Deposit Audit
        rental.status = 'completed'
        rental.deposit_refunded = True
        rental.deposit_refund_amount = refund_amount
        rental.deposit_deduction_amount = deductions
        rental.deposit_deduction_reason = notes
        rental.refund_transaction_ref = refund_ref

        # Cancel remaining unpaid monthly invoices since appliance has been returned
        rental.invoices.filter(status__in=['unpaid', 'overdue']).update(status='cancelled')
        rental.add_timeline_event(
            'Returned & Deposit Refunded',
            f'QC Inspection: Condition {condition.title()}. Deductions ₹{deductions:.2f}. Refund ₹{refund_amount:.2f} processed (Ref: {refund_ref}).'
        )
        rental.save()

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

        # Update Appliance & Assigned Unit status
        if rental.assigned_unit:
            unit = rental.assigned_unit
            prev_status = unit.status
            if condition in ['damaged', 'needs_repair']:
                unit.status = 'maintenance'
            elif condition == 'damaged_irreparable':
                unit.status = 'damaged'
            else:
                unit.status = 'available'
            unit.save(update_fields=['status'])

            # Log StockMovement for returned unit
            try:
                from apps.appliances.models import record_stock_movement
                movement_type = (
                    'maintenance_start' if unit.status == 'maintenance'
                    else ('damaged' if unit.status == 'damaged' else 'qc_passed')
                )
                record_stock_movement(
                    unit=unit,
                    movement_type=movement_type,
                    previous_status=prev_status,
                    new_status=unit.status,
                    previous_location=f"Customer Return (Rental #{rental.id})",
                    new_location=unit.warehouse_location or (unit.warehouse.name if unit.warehouse else 'Warehouse'),
                    source_warehouse=None,
                    destination_warehouse=unit.warehouse,
                    reason=f"Return QC Inspection ({condition})",
                    reference_id=rental.rental_id,
                    performed_by=request.user,
                    notes=f"Return inspection. Condition: {condition}. Deductions: {deductions}. Notes: {notes}"
                )
            except Exception as exc:
                import logging
                logging.getLogger(__name__).warning("Failed to record return StockMovement: %s", exc)

        if condition in ['damaged', 'needs_repair']:
            rental.appliance.status = 'maintenance'
            # Create maintenance log automatically
            MaintenanceLog.objects.create(
                appliance=rental.appliance,
                condition=condition,
                status='scheduled',
                description=f'Automatic inspection maintenance post-return. Notes: {notes}'
            )
        else:
            rental.appliance.status = 'available'
        rental.appliance.save(update_fields=['status'])

        return Response({
            'message': 'Return processed successfully.',
            'return_record': ReturnRecordSerializer(return_rec).data
        })


from django.utils import timezone
from django.db import transaction
from django.db.models import Q
from .models import (
    ServiceVisit, 
    ServiceVisitStatusHistory, 
    JobAssignmentHistory,
    AppNotification, 
    create_service_notification
)
from .serializers import (
    ServiceVisitSerializer, 
    ServiceVisitStatusHistorySerializer,
    JobAssignmentHistorySerializer,
    TechnicianUserSerializer,
    AppNotificationSerializer
)
from apps.authentication.models import User


class ServiceVisitListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == 'customer':
            visits = ServiceVisit.objects.filter(customer=user)
        elif user.role == 'technician':
            visits = ServiceVisit.objects.filter(assigned_technician=user)
        elif user.role in ['admin', 'support']:
            visits = ServiceVisit.objects.all()
        else:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        # Filters
        status_filter = request.GET.get('status')
        if status_filter and status_filter != 'all':
            visits = visits.filter(status=status_filter)

        rental_id = request.GET.get('rental_id')
        if rental_id:
            visits = visits.filter(Q(rental__rental_id=rental_id) | Q(rental__id=rental_id))

        tech_id = request.GET.get('technician_id')
        if tech_id:
            visits = visits.filter(assigned_technician_id=tech_id)

        priority = request.GET.get('priority')
        if priority and priority != 'all':
            visits = visits.filter(priority=priority)

        date = request.GET.get('date')
        if date:
            visits = visits.filter(appointment_date=date)

        unassigned = request.GET.get('unassigned')
        if unassigned == 'true':
            visits = visits.filter(assigned_technician__isnull=True)

        search = request.GET.get('search')
        if search:
            visits = visits.filter(
                Q(booking_reference__icontains=search) |
                Q(rental__rental_id__icontains=search) |
                Q(appliance__name__icontains=search) |
                Q(customer__email__icontains=search) |
                Q(customer__first_name__icontains=search) |
                Q(customer__last_name__icontains=search) |
                Q(issue_description__icontains=search)
            )

        return Response(ServiceVisitSerializer(visits, many=True).data)

    def post(self, request):
        user = request.user
        rental_id = request.data.get('rental_id') or request.data.get('rental')
        if not rental_id:
            return Response({'error': 'Rental ID is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if str(rental_id).isdigit():
                rental = Rental.objects.get(Q(id=rental_id) | Q(rental_id=rental_id))
            else:
                rental = Rental.objects.get(rental_id=rental_id)
        except Rental.DoesNotExist:
            return Response({'error': 'Rental not found.'}, status=status.HTTP_404_NOT_FOUND)

        if user.role == 'customer' and rental.customer != user:
            return Response({'error': 'You can only book service visits for your own rentals.'}, status=status.HTTP_403_FORBIDDEN)

        issue_description = request.data.get('issue_description', '').strip()
        if not issue_description:
            issue_description = request.data.get('description', '').strip()
        if not issue_description:
            return Response({'error': 'Issue description is required.'}, status=status.HTTP_400_BAD_REQUEST)

        appointment_date = request.data.get('appointment_date')
        if not appointment_date:
            return Response({'error': 'Appointment date is required.'}, status=status.HTTP_400_BAD_REQUEST)

        time_slot = request.data.get('time_slot', '10:00 AM - 01:00 PM')
        service_type = request.data.get('service_type', 'repair')
        priority = request.data.get('priority', 'medium')
        service_address = request.data.get('service_address') or rental.delivery_address
        customer_phone = request.data.get('customer_phone') or rental.delivery_phone or user.phone or ''

        with transaction.atomic():
            visit = ServiceVisit.objects.create(
                rental=rental,
                appliance=rental.appliance,
                customer=rental.customer,
                service_type=service_type,
                issue_description=issue_description,
                appointment_date=appointment_date,
                time_slot=time_slot,
                status='AWAITING_ASSIGNMENT',
                priority=priority,
                service_address=service_address,
                customer_phone=customer_phone
            )

            # Record initial history
            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status='',
                to_status='AWAITING_ASSIGNMENT',
                notes='Service visit booked by customer. Awaiting technician assignment.',
                changed_by=user
            )

            # 1. Notification to Customer
            create_service_notification(
                recipient=rental.customer,
                title="Service Visit Booked 📅",
                message=f"Your service visit for {rental.appliance.name} (Ref: {visit.booking_reference}) is scheduled for {visit.appointment_date} ({visit.time_slot}). Initial status: Awaiting Assignment.",
                event_type="booking_created",
                service_visit=visit,
                link=f"/dashboard/rentals/{rental.id}"
            )

            # 2. Notification to Admins & Support
            admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
            for staff in admin_and_support:
                create_service_notification(
                    recipient=staff,
                    title="New Service Visit Request 🔧",
                    message=f"Booking #{visit.booking_reference} created for Rental #{rental.rental_id} ({rental.appliance.name}). Scheduled: {visit.appointment_date} ({visit.time_slot}). Priority: {priority.upper()}.",
                    event_type="booking_created",
                    service_visit=visit,
                    link="/admin/service-visits"
                )

            # 3. Notification to Available Field Technicians (Zepto Dispatch Alert)
            technicians = User.objects.filter(role='technician', is_active=True)
            for tech in technicians:
                create_service_notification(
                    recipient=tech,
                    title="New Service Job in Pool ⚡",
                    message=f"Job #{visit.booking_reference} ({visit.appliance.name}) is now available in dispatch pool on {visit.appointment_date} ({visit.time_slot}). Tap to claim first!",
                    event_type="booking_created",
                    service_visit=visit,
                    link="/technician/dashboard"
                )

        return Response(ServiceVisitSerializer(visit).data, status=status.HTTP_201_CREATED)


class ServiceVisitDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            if str(pk).isdigit():
                visit = ServiceVisit.objects.get(Q(id=pk) | Q(booking_reference=pk))
            else:
                visit = ServiceVisit.objects.get(booking_reference=pk)
        except ServiceVisit.DoesNotExist:
            return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

        user = request.user
        if user.role == 'customer' and visit.customer != user:
            return Response({'error': 'Unauthorized to view this visit.'}, status=status.HTTP_403_FORBIDDEN)
        if user.role == 'technician' and visit.assigned_technician != user:
            return Response({'error': 'Unauthorized to view jobs assigned to other technicians.'}, status=status.HTTP_403_FORBIDDEN)

        return Response(ServiceVisitSerializer(visit).data)


class AvailableTechniciansView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        date = request.GET.get('date')
        time_slot = request.GET.get('time_slot')
        exclude_visit_id = request.GET.get('exclude_visit_id')

        technicians = User.objects.filter(role='technician', is_active=True).order_by('first_name', 'last_name')
        result = []

        active_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']

        for tech in technicians:
            conflict_qs = ServiceVisit.objects.filter(
                assigned_technician=tech,
                status__in=active_statuses
            )
            if date:
                conflict_qs = conflict_qs.filter(appointment_date=date)
            if time_slot:
                conflict_qs = conflict_qs.filter(time_slot=time_slot)
            if exclude_visit_id and str(exclude_visit_id).isdigit():
                conflict_qs = conflict_qs.exclude(id=exclude_visit_id)

            has_conflict = conflict_qs.exists()
            conflict_reason = ''
            if has_conflict:
                conf = conflict_qs.first()
                conflict_reason = f"Already booked for #{conf.booking_reference} ({conf.time_slot})"

            active_workload = ServiceVisit.objects.filter(
                assigned_technician=tech,
                status__in=active_statuses
            ).count()

            result.append({
                'id': tech.id,
                'email': tech.email,
                'first_name': tech.first_name,
                'last_name': tech.last_name,
                'phone': tech.phone,
                'city': tech.city,
                'profile_image': tech.profile_image,
                'is_available': not has_conflict,
                'active_workload': active_workload,
                'conflict_reason': conflict_reason
            })

        return Response(TechnicianUserSerializer(result, many=True).data)


class ServiceVisitAssignView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Admin or support privileges required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            if str(pk).isdigit():
                visit = ServiceVisit.objects.get(Q(id=pk) | Q(booking_reference=pk))
            else:
                visit = ServiceVisit.objects.get(booking_reference=pk)
        except ServiceVisit.DoesNotExist:
            return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

        tech_id = request.data.get('technician_id')
        if not tech_id:
            return Response({'error': 'Technician ID is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            tech = User.objects.get(pk=tech_id, role='technician', is_active=True)
        except User.DoesNotExist:
            return Response({'error': 'Eligible technician not found.'}, status=status.HTTP_404_NOT_FOUND)

        # STRICT BACKEND CONFLICT / DOUBLE-BOOKING CHECK
        active_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']
        conflict = ServiceVisit.objects.filter(
            assigned_technician=tech,
            appointment_date=visit.appointment_date,
            time_slot=visit.time_slot,
            status__in=active_statuses
        ).exclude(pk=visit.pk).first()

        if conflict:
            tech_name = tech.get_full_name() or tech.email
            return Response({
                'error': f"Double Booking Prohibited: Technician {tech_name} already has an active visit (#{conflict.booking_reference}) on {visit.appointment_date} during slot {visit.time_slot}."
            }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            old_status = visit.status
            old_tech = visit.assigned_technician
            visit.assigned_technician = tech
            visit.assigned_by = request.user
            visit.assigned_at = timezone.now()
            visit.status = 'ASSIGNED'
            visit.save()

            tech_name = tech.get_full_name() or tech.email
            action_desc = f"Assigned to {tech_name}" if not old_tech else f"Reassigned from {old_tech.get_full_name() or old_tech.email} to {tech_name}"
            
            # Assignment audit history log
            JobAssignmentHistory.objects.create(
                service_visit=visit,
                action='ASSIGNED' if not old_tech else 'REASSIGNED',
                technician=tech,
                previous_technician=old_tech,
                assigned_by=request.user,
                notes=f"{action_desc} by dispatcher {request.user.email}."
            )

            # Status History log
            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=old_status,
                to_status='ASSIGNED',
                notes=f"{action_desc} by {request.user.email}.",
                changed_by=request.user
            )

            # Notifications
            # 1. Customer notification
            create_service_notification(
                recipient=visit.customer,
                title="Technician Assigned 👷",
                message=f"Certified technician {tech_name} (Phone: {tech.phone or 'Verified Dispatch'}) has been assigned to your service visit #{visit.booking_reference}.",
                event_type="technician_assigned",
                service_visit=visit,
                link=f"/dashboard/rentals/{visit.rental.id}"
            )

            # 2. Technician notification
            create_service_notification(
                recipient=tech,
                title="New Service Job Assigned 📋",
                message=f"You have been assigned to service visit #{visit.booking_reference} for {visit.appliance.name} on {visit.appointment_date} ({visit.time_slot}) at {visit.service_address}.",
                event_type="technician_assigned",
                service_visit=visit,
                link="/technician/dashboard"
            )

            # 3. Admin / Support notification
            admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True).exclude(pk=request.user.pk)
            for staff in admin_and_support:
                create_service_notification(
                    recipient=staff,
                    title="Technician Assignment Recorded ✅",
                    message=f"Technician {tech_name} assigned to #{visit.booking_reference} by {request.user.email}.",
                    event_type="technician_assigned",
                    service_visit=visit,
                    link="/admin/service-visits"
                )

        return Response(ServiceVisitSerializer(visit).data)


class AvailableJobsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['technician', 'admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        # Unassigned claimable jobs
        claimable_statuses = ['BOOKED', 'AWAITING_ASSIGNMENT']
        visits = ServiceVisit.objects.filter(
            status__in=claimable_statuses,
            assigned_technician__isnull=True
        ).order_by('-priority', 'appointment_date')

        search = request.GET.get('search')
        if search:
            visits = visits.filter(
                Q(booking_reference__icontains=search) |
                Q(rental__rental_id__icontains=search) |
                Q(appliance__name__icontains=search) |
                Q(service_address__icontains=search) |
                Q(issue_description__icontains=search)
            )

        priority = request.GET.get('priority')
        if priority and priority != 'all':
            visits = visits.filter(priority=priority)

        return Response(ServiceVisitSerializer(visits, many=True).data)


class ServiceVisitClaimView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if request.user.role != 'technician':
            return Response({'error': 'Only certified technicians can claim jobs.'}, status=status.HTTP_403_FORBIDDEN)

        # ATOMIC ROW LOCKING & CONCURRENCY CONTROL
        from django.db.utils import OperationalError
        try:
            with transaction.atomic():
                try:
                    if str(pk).isdigit():
                        visit = ServiceVisit.objects.select_for_update().get(Q(id=pk) | Q(booking_reference=pk))
                    else:
                        visit = ServiceVisit.objects.select_for_update().get(booking_reference=pk)
                except ServiceVisit.DoesNotExist:
                    return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

                # Idempotent retry: if this technician already claimed it
                if visit.assigned_technician == request.user:
                    return Response(ServiceVisitSerializer(visit).data, status=status.HTTP_200_OK)

                # CONFLICT DETECTION: If already assigned to another technician or not claimable
                if visit.assigned_technician is not None or visit.status not in ['BOOKED', 'AWAITING_ASSIGNMENT']:
                    return Response({
                        'error': 'This service job has already been accepted by another technician. Refresh to see available jobs.',
                        'conflict': True
                    }, status=status.HTTP_409_CONFLICT)

                # Schedule collision check for this technician
                active_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']
                conflict = ServiceVisit.objects.filter(
                    assigned_technician=request.user,
                    appointment_date=visit.appointment_date,
                    time_slot=visit.time_slot,
                    status__in=active_statuses
                ).exists()

                if conflict:
                    return Response({
                        'error': f'Schedule Conflict: You already have an active job booked on {visit.appointment_date} during slot {visit.time_slot}.'
                    }, status=status.HTTP_400_BAD_REQUEST)

                # Save Claim Atomically
                old_status = visit.status
                visit.assigned_technician = request.user
                visit.assigned_by = request.user
                visit.assigned_at = timezone.now()
                visit.accepted_at = timezone.now()
                visit.status = 'ACCEPTED'
                visit.save()

                tech_name = request.user.get_full_name() or request.user.email

                # Assignment Audit History
                JobAssignmentHistory.objects.create(
                    service_visit=visit,
                    action='SELF_CLAIMED',
                    technician=request.user,
                    assigned_by=request.user,
                    notes=f'Job claimed from available pool by technician {tech_name}.'
                )

                # Status History Log
                ServiceVisitStatusHistory.objects.create(
                    service_visit=visit,
                    from_status=old_status,
                    to_status='ACCEPTED',
                    notes=f'Claimed and accepted by technician {tech_name}.',
                    changed_by=request.user
                )

                # Notifications
                create_service_notification(
                    recipient=request.user,
                    title="Job Claim Confirmed 📋",
                    message=f"You successfully claimed service job #{visit.booking_reference} for {visit.appliance.name} on {visit.appointment_date} ({visit.time_slot}).",
                    event_type="job_accepted",
                    service_visit=visit,
                    link="/technician/dashboard"
                )

                create_service_notification(
                    recipient=visit.customer,
                    title="Technician Assigned 👷",
                    message=f"Technician {tech_name} (Phone: {request.user.phone or 'Verified Dispatch'}) has claimed and accepted your service visit #{visit.booking_reference}.",
                    event_type="technician_assigned",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )

                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Technician Claimed Job 🔧",
                        message=f"Technician {tech_name} claimed service visit #{visit.booking_reference}.",
                        event_type="technician_assigned",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

                return Response(ServiceVisitSerializer(visit).data, status=status.HTTP_200_OK)
        except OperationalError:
            return Response({
                'error': 'This service job has already been accepted by another technician. Refresh to see available jobs.',
                'conflict': True
            }, status=status.HTTP_409_CONFLICT)


class ServiceVisitReassignView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Dispatcher or admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        new_tech_id = request.data.get('new_technician_id') or request.data.get('technician_id')
        reason = request.data.get('reason', '').strip()
        if not new_tech_id:
            return Response({'error': 'New technician ID is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not reason:
            return Response({'error': 'A valid reassignment reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            new_tech = User.objects.get(pk=new_tech_id, role='technician', is_active=True)
        except User.DoesNotExist:
            return Response({'error': 'New technician not found or inactive.'}, status=status.HTTP_404_NOT_FOUND)

        with transaction.atomic():
            try:
                if str(pk).isdigit():
                    visit = ServiceVisit.objects.select_for_update().get(Q(id=pk) | Q(booking_reference=pk))
                else:
                    visit = ServiceVisit.objects.select_for_update().get(booking_reference=pk)
            except ServiceVisit.DoesNotExist:
                return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

            if visit.status in ['COMPLETED', 'CANCELLED']:
                return Response({'error': f'Cannot reassign a job that is already {visit.status}.'}, status=status.HTTP_400_BAD_REQUEST)

            # Slot collision check for new technician
            active_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']
            conflict = ServiceVisit.objects.filter(
                assigned_technician=new_tech,
                appointment_date=visit.appointment_date,
                time_slot=visit.time_slot,
                status__in=active_statuses
            ).exclude(pk=visit.pk).first()

            if conflict:
                new_name = new_tech.get_full_name() or new_tech.email
                return Response({
                    'error': f"Technician {new_name} has a schedule conflict on {visit.appointment_date} during slot {visit.time_slot}."
                }, status=status.HTTP_400_BAD_REQUEST)

            old_tech = visit.assigned_technician
            old_status = visit.status
            visit.assigned_technician = new_tech
            visit.assigned_by = request.user
            visit.assigned_at = timezone.now()
            visit.status = 'ASSIGNED'
            visit.reassignment_count += 1
            visit.save()

            new_name = new_tech.get_full_name() or new_tech.email
            old_name = (old_tech.get_full_name() or old_tech.email) if old_tech else 'None'

            # Audit log
            JobAssignmentHistory.objects.create(
                service_visit=visit,
                action='REASSIGNED',
                technician=new_tech,
                previous_technician=old_tech,
                assigned_by=request.user,
                reassignment_reason=reason,
                notes=f"Reassigned from {old_name} to {new_name}. Reason: {reason}"
            )

            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=old_status,
                to_status='ASSIGNED',
                notes=f"Job reassigned from {old_name} to {new_name}. Reason: {reason}",
                changed_by=request.user
            )

            # Notifications
            if old_tech and old_tech != new_tech:
                create_service_notification(
                    recipient=old_tech,
                    title="Job Reassigned ⚠️",
                    message=f"Job #{visit.booking_reference} has been reassigned to {new_name}. Reason: {reason}",
                    event_type="reassigned",
                    service_visit=visit,
                    link="/technician/dashboard"
                )

            create_service_notification(
                recipient=new_tech,
                title="New Reassigned Job 📋",
                message=f"You have been reassigned job #{visit.booking_reference} for {visit.appliance.name} on {visit.appointment_date} ({visit.time_slot}).",
                event_type="technician_assigned",
                service_visit=visit,
                link="/technician/dashboard"
            )

            create_service_notification(
                recipient=visit.customer,
                title="Technician Updated 👷",
                message=f"Your technician for visit #{visit.booking_reference} has been updated to {new_name}.",
                event_type="technician_assigned",
                service_visit=visit,
                link=f"/dashboard/rentals/{visit.rental.id}"
            )

            return Response(ServiceVisitSerializer(visit).data, status=status.HTTP_200_OK)


class ServiceVisitReleaseView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        with transaction.atomic():
            try:
                if str(pk).isdigit():
                    visit = ServiceVisit.objects.select_for_update().get(Q(id=pk) | Q(booking_reference=pk))
                else:
                    visit = ServiceVisit.objects.select_for_update().get(booking_reference=pk)
            except ServiceVisit.DoesNotExist:
                return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

            if user.role == 'technician' and visit.assigned_technician != user:
                return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

            if visit.status in ['IN_PROGRESS', 'COMPLETED']:
                return Response({'error': f'Cannot release a job that is already {visit.status}.'}, status=status.HTTP_400_BAD_REQUEST)

            old_tech = visit.assigned_technician
            old_status = visit.status
            reason = request.data.get('reason', 'Technician released job back to pool.')

            visit.assigned_technician = None
            visit.status = 'AWAITING_ASSIGNMENT'
            visit.save()

            JobAssignmentHistory.objects.create(
                service_visit=visit,
                action='RELEASED',
                technician=old_tech,
                assigned_by=user,
                reassignment_reason=reason,
                notes=f"Released back to pool by {user.email}."
            )

            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=old_status,
                to_status='AWAITING_ASSIGNMENT',
                notes=f"Released back to pool. Reason: {reason}",
                changed_by=user
            )

            admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
            for staff in admin_and_support:
                create_service_notification(
                    recipient=staff,
                    title="Job Released to Pool ⚠️",
                    message=f"Job #{visit.booking_reference} was released back to unassigned queue. Reason: {reason}",
                    event_type="released",
                    service_visit=visit,
                    link="/admin/service-visits"
                )

            return Response(ServiceVisitSerializer(visit).data)


class DispatchOverviewView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        now = timezone.now()
        today = now.date()

        open_statuses = ['BOOKED', 'AWAITING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'ON_HOLD', 'RESCHEDULED']
        active_job_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']

        total_open_jobs = ServiceVisit.objects.filter(status__in=open_statuses).count()
        unassigned_jobs = ServiceVisit.objects.filter(assigned_technician__isnull=True).filter(status__in=['BOOKED', 'AWAITING_ASSIGNMENT']).count()
        awaiting_acceptance = ServiceVisit.objects.filter(status='ASSIGNED').count()
        assigned_jobs = ServiceVisit.objects.filter(status__in=['ASSIGNED', 'ACCEPTED']).count()
        in_progress_jobs = ServiceVisit.objects.filter(status__in=['ON_THE_WAY', 'IN_PROGRESS']).count()
        today_visits = ServiceVisit.objects.filter(appointment_date=today).exclude(status__in=['CANCELLED']).count()
        completed_jobs = ServiceVisit.objects.filter(status='COMPLETED').count()
        follow_up_jobs = ServiceVisit.objects.filter(follow_up_required=True).count()
        parts_requested_jobs = ServiceVisit.objects.filter(Q(parts_requested=True) | Q(status='ON_HOLD')).count()
        sla_breaches = ServiceVisit.objects.filter(sla_deadline__lt=now).exclude(status__in=['COMPLETED', 'CANCELLED']).count()

        all_techs = User.objects.filter(role='technician', is_active=True)
        techs_on_active_ids = ServiceVisit.objects.filter(status__in=active_job_statuses).values_list('assigned_technician_id', flat=True).distinct()
        technicians_on_active_jobs = all_techs.filter(id__in=techs_on_active_ids).count()
        available_technicians = all_techs.exclude(id__in=techs_on_active_ids).count()

        return Response({
            'total_open_jobs': total_open_jobs,
            'unassigned_jobs': unassigned_jobs,
            'awaiting_acceptance': awaiting_acceptance,
            'assigned_jobs': assigned_jobs,
            'in_progress_jobs': in_progress_jobs,
            'available_technicians': available_technicians,
            'technicians_on_active_jobs': technicians_on_active_jobs,
            'today_visits': today_visits,
            'sla_breaches': sla_breaches,
            'completed_jobs': completed_jobs,
            'follow_up_jobs': follow_up_jobs,
            'parts_requested_jobs': parts_requested_jobs
        })


class DispatchAutoAssignView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        unassigned = ServiceVisit.objects.filter(
            assigned_technician__isnull=True,
            status__in=['BOOKED', 'AWAITING_ASSIGNMENT']
        ).order_by('-priority', 'appointment_date')

        technicians = list(User.objects.filter(role='technician', is_active=True))
        if not technicians:
            return Response({'assigned_count': 0, 'message': 'No active technicians available.'})

        assigned_count = 0
        active_statuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']

        with transaction.atomic():
            for visit in unassigned:
                # Find available technician with lowest active workload and no slot collision
                candidates = []
                for tech in technicians:
                    has_conflict = ServiceVisit.objects.filter(
                        assigned_technician=tech,
                        appointment_date=visit.appointment_date,
                        time_slot=visit.time_slot,
                        status__in=active_statuses
                    ).exists()
                    if not has_conflict:
                        workload = ServiceVisit.objects.filter(
                            assigned_technician=tech,
                            status__in=active_statuses
                        ).count()
                        candidates.append((workload, tech))

                if candidates:
                    candidates.sort(key=lambda x: x[0])
                    chosen_tech = candidates[0][1]

                    visit.assigned_technician = chosen_tech
                    visit.assigned_by = request.user
                    visit.assigned_at = timezone.now()
                    visit.status = 'ASSIGNED'
                    visit.save()

                    tech_name = chosen_tech.get_full_name() or chosen_tech.email

                    JobAssignmentHistory.objects.create(
                        service_visit=visit,
                        action='ASSIGNED',
                        technician=chosen_tech,
                        assigned_by=request.user,
                        notes='Automated dispatch assignment based on lowest active workload and availability.'
                    )

                    ServiceVisitStatusHistory.objects.create(
                        service_visit=visit,
                        from_status='AWAITING_ASSIGNMENT',
                        to_status='ASSIGNED',
                        notes=f'Auto-assigned to {tech_name}.',
                        changed_by=request.user
                    )

                    create_service_notification(
                        recipient=chosen_tech,
                        title="New Service Job Assigned (Auto-Dispatch) 📋",
                        message=f"You have been assigned job #{visit.booking_reference} for {visit.appliance.name} on {visit.appointment_date} ({visit.time_slot}).",
                        event_type="technician_assigned",
                        service_visit=visit,
                        link="/technician/dashboard"
                    )

                    create_service_notification(
                        recipient=visit.customer,
                        title="Technician Assigned 👷",
                        message=f"Technician {tech_name} has been assigned to your service visit #{visit.booking_reference}.",
                        event_type="technician_assigned",
                        service_visit=visit,
                        link=f"/dashboard/rentals/{visit.rental.id}"
                    )

                    assigned_count += 1

        return Response({
            'assigned_count': assigned_count,
            'message': f'Successfully auto-assigned {assigned_count} jobs.'
        })


class ServiceVisitPartsRequestView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            if str(pk).isdigit():
                visit = ServiceVisit.objects.get(Q(id=pk) | Q(booking_reference=pk))
            else:
                visit = ServiceVisit.objects.get(booking_reference=pk)
        except ServiceVisit.DoesNotExist:
            return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role == 'technician' and visit.assigned_technician != request.user:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        description = request.data.get('parts_description', '').strip()
        if not description:
            return Response({'error': 'Parts description is required.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            old_status = visit.status
            visit.parts_requested = True
            visit.parts_description = description
            visit.status = 'ON_HOLD'
            visit.hold_reason = f"Spare parts requested: {description}"
            visit.save()

            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=old_status,
                to_status='ON_HOLD',
                notes=f"Spare parts requested: {description}",
                changed_by=request.user
            )

            admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
            for staff in admin_and_support:
                create_service_notification(
                    recipient=staff,
                    title="Spare Parts Requested ⚙️",
                    message=f"Technician requested parts for #{visit.booking_reference}: {description}",
                    event_type="parts_requested",
                    service_visit=visit,
                    link="/admin/service-visits"
                )

        return Response(ServiceVisitSerializer(visit).data)


class ServiceVisitEscalateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            if str(pk).isdigit():
                visit = ServiceVisit.objects.get(Q(id=pk) | Q(booking_reference=pk))
            else:
                visit = ServiceVisit.objects.get(booking_reference=pk)
        except ServiceVisit.DoesNotExist:
            return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role == 'technician' and visit.assigned_technician != request.user:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        reason = request.data.get('escalation_reason', '').strip()
        if not reason:
            return Response({'error': 'Escalation reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            visit.escalated = True
            visit.escalation_reason = reason
            visit.save()

            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=visit.status,
                to_status=visit.status,
                notes=f"Escalated to Support/Dispatch: {reason}",
                changed_by=request.user
            )

            admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
            for staff in admin_and_support:
                create_service_notification(
                    recipient=staff,
                    title="Job Escalated 🚨",
                    message=f"Job #{visit.booking_reference} escalated: {reason}",
                    event_type="escalated",
                    service_visit=visit,
                    link="/admin/service-visits"
                )

        return Response(ServiceVisitSerializer(visit).data)


class ServiceVisitStatusUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            if str(pk).isdigit():
                visit = ServiceVisit.objects.get(Q(id=pk) | Q(booking_reference=pk))
            else:
                visit = ServiceVisit.objects.get(booking_reference=pk)
        except ServiceVisit.DoesNotExist:
            return Response({'error': 'Service visit not found.'}, status=status.HTTP_404_NOT_FOUND)

        user = request.user
        new_status = request.data.get('status')
        notes = request.data.get('notes', '').strip()
        completion_notes = request.data.get('completion_notes', '').strip()
        unable_to_complete_reason = request.data.get('unable_to_complete_reason', '').strip()
        follow_up_required = bool(request.data.get('follow_up_required', False))
        reschedule_reason = request.data.get('reschedule_reason', '').strip()
        cancellation_reason = request.data.get('cancellation_reason', '').strip()
        new_date = request.data.get('appointment_date')
        new_slot = request.data.get('time_slot')

        valid_statuses = [
            'BOOKED', 'AWAITING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED', 
            'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULED', 
            'CANCELLED', 'UNABLE_TO_COMPLETE'
        ]

        if new_status not in valid_statuses:
            return Response({'error': f'Invalid status. Allowed values: {", ".join(valid_statuses)}'}, status=status.HTTP_400_BAD_REQUEST)

        # ROLE PERMISSIONS & TRANSITION VALIDATION
        if user.role == 'technician':
            if visit.assigned_technician != user:
                return Response({'error': 'You can only update jobs assigned directly to you.'}, status=status.HTTP_403_FORBIDDEN)
            
            allowed_transitions = {
                'ASSIGNED': ['ACCEPTED', 'UNABLE_TO_COMPLETE'],
                'ACCEPTED': ['ON_THE_WAY', 'IN_PROGRESS', 'UNABLE_TO_COMPLETE'],
                'ON_THE_WAY': ['IN_PROGRESS', 'UNABLE_TO_COMPLETE'],
                'IN_PROGRESS': ['COMPLETED', 'ON_HOLD', 'UNABLE_TO_COMPLETE'],
                'ON_HOLD': ['IN_PROGRESS', 'UNABLE_TO_COMPLETE'],
                'UNABLE_TO_COMPLETE': ['ACCEPTED', 'IN_PROGRESS'],
                'RESCHEDULED': ['ACCEPTED', 'ON_THE_WAY'],
            }
            allowed = allowed_transitions.get(visit.status, [])
            if new_status not in allowed:
                return Response({
                    'error': f"Invalid status transition from {visit.status} to {new_status}. Allowed next steps: {', '.join(allowed) or 'None'}"
                }, status=status.HTTP_400_BAD_REQUEST)

            if new_status == 'COMPLETED' and not completion_notes:
                return Response({'error': 'Technician work completion notes are required to complete the visit.'}, status=status.HTTP_400_BAD_REQUEST)

            if new_status == 'UNABLE_TO_COMPLETE' and not unable_to_complete_reason:
                return Response({'error': 'Reason for being unable to complete the visit is required.'}, status=status.HTTP_400_BAD_REQUEST)

        elif user.role == 'customer':
            if visit.customer != user:
                return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
            if new_status not in ['CANCELLED', 'RESCHEDULED']:
                return Response({'error': 'Customers can only request rescheduling or cancellation.'}, status=status.HTTP_403_FORBIDDEN)
            if visit.status in ['IN_PROGRESS', 'COMPLETED']:
                return Response({'error': f'Cannot {new_status.lower()} an appointment that is already {visit.status}.'}, status=status.HTTP_400_BAD_REQUEST)

        elif user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            old_status = visit.status
            visit.status = new_status

            if new_status == 'ACCEPTED' and not visit.accepted_at:
                visit.accepted_at = timezone.now()
            elif new_status == 'ON_THE_WAY' and not visit.travel_started_at:
                visit.travel_started_at = timezone.now()
            elif new_status == 'IN_PROGRESS':
                if not visit.arrived_at:
                    visit.arrived_at = timezone.now()
                if not visit.work_started_at:
                    visit.work_started_at = timezone.now()
            elif new_status == 'COMPLETED':
                visit.completion_notes = completion_notes or notes
                visit.completed_at = timezone.now()
            elif new_status == 'UNABLE_TO_COMPLETE':
                visit.unable_to_complete_reason = unable_to_complete_reason or notes
                visit.follow_up_required = follow_up_required
            elif new_status == 'RESCHEDULED':
                if new_date:
                    visit.appointment_date = new_date
                if new_slot:
                    visit.time_slot = new_slot
                visit.reschedule_reason = reschedule_reason or notes
            elif new_status == 'CANCELLED':
                visit.cancellation_reason = cancellation_reason or notes
                visit.cancelled_by = user
                visit.cancelled_at = timezone.now()

            if notes:
                visit.technician_notes = f"{visit.technician_notes}\n[{timezone.now().strftime('%d %b %Y %H:%M')}] {notes}".strip()

            visit.save()

            history_notes = notes or f"Status changed from {old_status} to {new_status}."
            if new_status == 'COMPLETED':
                history_notes = f"Service Completed. Work Notes: {completion_notes}"
            elif new_status == 'UNABLE_TO_COMPLETE':
                history_notes = f"Visit Incomplete: {unable_to_complete_reason}. Follow-up required: {follow_up_required}"
            elif new_status == 'RESCHEDULED':
                history_notes = f"Rescheduled to {visit.appointment_date} ({visit.time_slot}). Reason: {reschedule_reason}"
            elif new_status == 'CANCELLED':
                history_notes = f"Booking Cancelled. Reason: {cancellation_reason}"

            ServiceVisitStatusHistory.objects.create(
                service_visit=visit,
                from_status=old_status,
                to_status=new_status,
                notes=history_notes,
                changed_by=user
            )

            tech = visit.assigned_technician
            tech_name = (tech.get_full_name() or tech.email) if tech else 'Technician'

            # NOTIFICATIONS PER EVENT MATRIX (Section 6)
            if new_status == 'ACCEPTED':
                create_service_notification(
                    recipient=visit.customer,
                    title="Service Booking Accepted 👍",
                    message=f"Technician {tech_name} has accepted your service booking #{visit.booking_reference} for {visit.appointment_date} ({visit.time_slot}).",
                    event_type="job_accepted",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Job Accepted by Technician",
                        message=f"{tech_name} accepted service booking #{visit.booking_reference}.",
                        event_type="job_accepted",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'ON_THE_WAY':
                create_service_notification(
                    recipient=visit.customer,
                    title="Technician On The Way 🚗",
                    message=f"Technician {tech_name} is travelling to your doorstep for booking #{visit.booking_reference}.",
                    event_type="on_the_way",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Technician In Transit 🚗",
                        message=f"{tech_name} is on the way to customer address for #{visit.booking_reference}.",
                        event_type="on_the_way",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'IN_PROGRESS':
                create_service_notification(
                    recipient=visit.customer,
                    title="Service Work In Progress 🔧",
                    message=f"Technician {tech_name} has arrived and started inspection/repair for #{visit.booking_reference}.",
                    event_type="in_progress",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Service In Progress 🔧",
                        message=f"Service inspection underway for #{visit.booking_reference}.",
                        event_type="in_progress",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'COMPLETED':
                create_service_notification(
                    recipient=visit.customer,
                    title="Service Visit Completed 🎉",
                    message=f"Service visit #{visit.booking_reference} for {visit.appliance.name} is completed! Work summary: {visit.completion_notes}",
                    event_type="completed",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Service Visit Completed ✅",
                        message=f"Booking #{visit.booking_reference} successfully completed by {tech_name}.",
                        event_type="completed",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'UNABLE_TO_COMPLETE':
                create_service_notification(
                    recipient=visit.customer,
                    title="Service Visit Update ⚠️",
                    message=f"Technician reported visit #{visit.booking_reference} could not be completed: {visit.unable_to_complete_reason}. Our support team will follow up shortly.",
                    event_type="unable_to_complete",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Visit Incomplete Alert ⚠️",
                        message=f"Technician {tech_name} reported visit #{visit.booking_reference} as unable to complete: {visit.unable_to_complete_reason}.",
                        event_type="unable_to_complete",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'RESCHEDULED':
                create_service_notification(
                    recipient=visit.customer,
                    title="Appointment Rescheduled 📅",
                    message=f"Your visit #{visit.booking_reference} is now scheduled for {visit.appointment_date} ({visit.time_slot}).",
                    event_type="rescheduled",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                if tech:
                    create_service_notification(
                        recipient=tech,
                        title="Appointment Rescheduled 📅",
                        message=f"Assigned visit #{visit.booking_reference} was rescheduled to {visit.appointment_date} ({visit.time_slot}).",
                        event_type="rescheduled",
                        service_visit=visit,
                        link="/technician/dashboard"
                    )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Service Rescheduled 📅",
                        message=f"Booking #{visit.booking_reference} rescheduled to {visit.appointment_date} ({visit.time_slot}).",
                        event_type="rescheduled",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

            elif new_status == 'CANCELLED':
                create_service_notification(
                    recipient=visit.customer,
                    title="Service Booking Cancelled ❌",
                    message=f"Your service booking #{visit.booking_reference} has been cancelled. Reason: {cancellation_reason or 'Requested by user.'}",
                    event_type="cancelled",
                    service_visit=visit,
                    link=f"/dashboard/rentals/{visit.rental.id}"
                )
                if tech:
                    create_service_notification(
                        recipient=tech,
                        title="Job Cancelled ❌",
                        message=f"Assigned service visit #{visit.booking_reference} has been cancelled.",
                        event_type="cancelled",
                        service_visit=visit,
                        link="/technician/dashboard"
                    )
                admin_and_support = User.objects.filter(role__in=['admin', 'support'], is_active=True)
                for staff in admin_and_support:
                    create_service_notification(
                        recipient=staff,
                        title="Service Booking Cancelled ❌",
                        message=f"Booking #{visit.booking_reference} cancelled by {user.email}.",
                        event_type="cancelled",
                        service_visit=visit,
                        link="/admin/service-visits"
                    )

        return Response(ServiceVisitSerializer(visit).data)


class NotificationListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        notifications = AppNotification.objects.filter(recipient=user).order_by('-created_at')[:50]
        unread_count = AppNotification.objects.filter(recipient=user, is_read=False).count()

        return Response({
            'unread_count': unread_count,
            'notifications': AppNotificationSerializer(notifications, many=True).data
        })

    def delete(self, request):
        deleted_count, _ = AppNotification.objects.filter(recipient=request.user).delete()
        return Response({
            'message': f'All {deleted_count} notifications cleared.',
            'cleared_count': deleted_count
        })


class NotificationDetailDeleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        try:
            notif = AppNotification.objects.get(pk=pk, recipient=request.user)
            notif.delete()
            return Response({'message': 'Notification deleted successfully.'})
        except AppNotification.DoesNotExist:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)


class NotificationMarkReadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        try:
            notif = AppNotification.objects.get(pk=pk, recipient=request.user)
            notif.is_read = True
            notif.save(update_fields=['is_read'])
            return Response({'message': 'Notification marked as read.'})
        except AppNotification.DoesNotExist:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)

    def delete(self, request, pk):
        try:
            notif = AppNotification.objects.get(pk=pk, recipient=request.user)
            notif.delete()
            return Response({'message': 'Notification deleted successfully.'})
        except AppNotification.DoesNotExist:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)


class NotificationMarkAllReadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        updated_count = AppNotification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({'message': f'{updated_count} notifications marked as read.'})


class NotificationClearAllView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        deleted_count, _ = AppNotification.objects.filter(recipient=request.user).delete()
        return Response({
            'message': f'All {deleted_count} notifications cleared.',
            'cleared_count': deleted_count
        })

    def delete(self, request):
        deleted_count, _ = AppNotification.objects.filter(recipient=request.user).delete()
        return Response({
            'message': f'All {deleted_count} notifications cleared.',
            'cleared_count': deleted_count
        })

