from django.db import models
from apps.appliances.models import Appliance
from apps.rentals.models import Rental
import datetime
import random

class MaintenanceLog(models.Model):
    CONDITION_CHOICES = (
        ('excellent', 'Excellent'),
        ('good', 'Good / Working'),
        ('minor_wear', 'Minor Wear'),
        ('needs_repair', 'Needs Repair'),
        ('damaged', 'Damaged'),
    )

    STATUS_CHOICES = (
        ('scheduled', 'Scheduled'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    )

    log_id = models.CharField(max_length=50, unique=True, blank=True)
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='maintenance_logs')
    service_date = models.DateField(default=datetime.date.today)
    condition = models.CharField(max_length=30, choices=CONDITION_CHOICES, default='good')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='scheduled')
    technician_name = models.CharField(max_length=120, default='APPLINEX Certified Technician')
    cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    description = models.TextField(blank=True, default='')
    resolution_notes = models.TextField(blank=True, default='')
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-service_date', '-created_at']

    def save(self, *args, **kwargs):
        if not self.log_id:
            year = datetime.datetime.now().year
            rand_num = random.randint(100, 999)
            self.log_id = f"MNT-{year}-{rand_num}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.log_id} - {self.appliance.name} ({self.status})"

class ReturnRecord(models.Model):
    RETURN_STATUS = (
        ('pending', 'Pending Inspection'),
        ('inspected', 'Inspected & Approved'),
        ('deposit_refunded', 'Deposit Refunded & Closed'),
    )

    rental = models.OneToOneField(Rental, on_delete=models.CASCADE, related_name='return_record')
    return_date = models.DateField(default=datetime.date.today)
    condition = models.CharField(max_length=30, choices=MaintenanceLog.CONDITION_CHOICES, default='good')
    status = models.CharField(max_length=30, choices=RETURN_STATUS, default='pending')
    deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    refund_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    inspection_notes = models.TextField(blank=True, default='')
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Return for {self.rental.rental_id} - {self.status}"


class ServiceVisit(models.Model):
    STATUS_CHOICES = (
        ('BOOKED', 'Booked'),
        ('AWAITING_ASSIGNMENT', 'Awaiting Assignment'),
        ('ASSIGNED', 'Technician Assigned'),
        ('ACCEPTED', 'Accepted by Technician'),
        ('ON_THE_WAY', 'Technician On The Way'),
        ('IN_PROGRESS', 'Service In Progress'),
        ('ON_HOLD', 'On Hold (Parts/Follow-up)'),
        ('COMPLETED', 'Service Completed'),
        ('RESCHEDULED', 'Appointment Rescheduled'),
        ('CANCELLED', 'Booking Cancelled'),
        ('UNABLE_TO_COMPLETE', 'Unable to Complete'),
    )

    SERVICE_TYPE_CHOICES = (
        ('repair', 'Inspection & Repair'),
        ('routine', 'Routine Maintenance / Deep Clean'),
        ('breakdown', 'Breakdown / Not Working'),
        ('relocation', 'Relocation / Uninstallation'),
    )

    PRIORITY_CHOICES = (
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('urgent', 'Urgent'),
    )

    booking_reference = models.CharField(max_length=50, unique=True, blank=True)
    rental = models.ForeignKey(Rental, on_delete=models.CASCADE, related_name='service_visits')
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='service_visits')
    customer = models.ForeignKey('authentication.User', on_delete=models.CASCADE, related_name='service_visits')
    
    service_type = models.CharField(max_length=50, choices=SERVICE_TYPE_CHOICES, default='repair')
    issue_description = models.TextField()
    appointment_date = models.DateField()
    time_slot = models.CharField(max_length=60, default='10:00 AM - 01:00 PM')
    
    status = models.CharField(max_length=40, choices=STATUS_CHOICES, default='AWAITING_ASSIGNMENT')
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default='medium')
    sla_deadline = models.DateTimeField(null=True, blank=True)
    
    service_address = models.TextField()
    customer_phone = models.CharField(max_length=30)
    
    assigned_technician = models.ForeignKey(
        'authentication.User', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='assigned_service_visits'
    )
    assigned_by = models.ForeignKey(
        'authentication.User', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='technician_assignments_made'
    )
    assigned_at = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    travel_started_at = models.DateTimeField(null=True, blank=True)
    arrived_at = models.DateTimeField(null=True, blank=True)
    work_started_at = models.DateTimeField(null=True, blank=True)
    reassignment_count = models.PositiveIntegerField(default=0)
    
    parts_requested = models.BooleanField(default=False)
    parts_description = models.TextField(blank=True, default='')
    hold_reason = models.TextField(blank=True, default='')
    escalated = models.BooleanField(default=False)
    escalation_reason = models.TextField(blank=True, default='')
    
    technician_notes = models.TextField(blank=True, default='')
    completion_notes = models.TextField(blank=True, default='')
    unable_to_complete_reason = models.TextField(blank=True, default='')
    follow_up_required = models.BooleanField(default=False)
    
    reschedule_reason = models.TextField(blank=True, default='')
    cancellation_reason = models.TextField(blank=True, default='')
    cancelled_by = models.ForeignKey(
        'authentication.User', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='cancelled_service_visits'
    )
    cancelled_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-appointment_date', '-created_at']

    def save(self, *args, **kwargs):
        if not self.booking_reference:
            year = datetime.datetime.now().year
            rand_code = random.randint(10000, 99999)
            self.booking_reference = f"SV-{year}-{rand_code}"
        if not self.sla_deadline and self.appointment_date:
            from django.utils import timezone
            app_date = self.appointment_date
            if isinstance(app_date, str):
                try:
                    app_date = datetime.datetime.strptime(app_date, '%Y-%m-%d').date()
                except Exception:
                    app_date = datetime.date.today()
            deadline_dt = datetime.datetime.combine(app_date, datetime.time(18, 0))
            if timezone.is_naive(deadline_dt):
                deadline_dt = timezone.make_aware(deadline_dt)
            self.sla_deadline = deadline_dt
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.booking_reference} - {self.appliance.name} ({self.status})"


class JobAssignmentHistory(models.Model):
    ACTION_CHOICES = (
        ('ASSIGNED', 'Assigned by Dispatcher'),
        ('SELF_CLAIMED', 'Claimed by Technician'),
        ('REASSIGNED', 'Reassigned by Dispatcher'),
        ('RELEASED', 'Released by Technician'),
        ('REJECTED', 'Rejected by Technician'),
    )

    service_visit = models.ForeignKey(ServiceVisit, on_delete=models.CASCADE, related_name='assignment_history')
    action = models.CharField(max_length=30, choices=ACTION_CHOICES, default='ASSIGNED')
    technician = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assignment_logs'
    )
    previous_technician = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reassigned_from_logs'
    )
    assigned_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assignments_dispatched'
    )
    reassignment_reason = models.TextField(blank=True, default='')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.service_visit.booking_reference}: {self.action} -> {self.technician}"


class ServiceVisitStatusHistory(models.Model):
    service_visit = models.ForeignKey(ServiceVisit, on_delete=models.CASCADE, related_name='status_history')
    from_status = models.CharField(max_length=40, blank=True, default='')
    to_status = models.CharField(max_length=40)
    notes = models.TextField(blank=True, default='')
    changed_by = models.ForeignKey(
        'authentication.User', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='service_status_changes'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.service_visit.booking_reference}: {self.from_status} -> {self.to_status}"


class AppNotification(models.Model):
    recipient = models.ForeignKey('authentication.User', on_delete=models.CASCADE, related_name='app_notifications')
    title = models.CharField(max_length=255)
    message = models.TextField()
    event_type = models.CharField(max_length=50)
    service_visit = models.ForeignKey(
        ServiceVisit, 
        on_delete=models.CASCADE, 
        null=True, 
        blank=True, 
        related_name='notifications'
    )
    link = models.CharField(max_length=255, blank=True, default='')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Notification for {self.recipient.email}: {self.title}"


def create_service_notification(recipient, title, message, event_type, service_visit=None, link=''):
    if not recipient:
        return None
    from django.utils import timezone
    recent = timezone.now() - datetime.timedelta(seconds=20)
    if service_visit and AppNotification.objects.filter(
        recipient=recipient,
        event_type=event_type,
        service_visit=service_visit,
        created_at__gte=recent
    ).exists():
        return None
    return AppNotification.objects.create(
        recipient=recipient,
        title=title,
        message=message,
        event_type=event_type,
        service_visit=service_visit,
        link=link
    )

