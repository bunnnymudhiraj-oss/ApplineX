from rest_framework import serializers
from .models import MaintenanceLog, ReturnRecord
from apps.appliances.serializers import ApplianceSerializer
from apps.rentals.serializers import RentalSerializer

class MaintenanceLogSerializer(serializers.ModelSerializer):
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    appliance_code = serializers.CharField(source='appliance.appliance_code', read_only=True)
    category_name = serializers.CharField(source='appliance.category.name', read_only=True)

    class Meta:
        model = MaintenanceLog
        fields = [
            'id', 'log_id', 'appliance', 'appliance_name', 'appliance_code', 'category_name',
            'service_date', 'condition', 'status', 'technician_name', 'cost',
            'description', 'resolution_notes', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'log_id', 'created_at', 'updated_at']

class ReturnRecordSerializer(serializers.ModelSerializer):
    rental_details = RentalSerializer(source='rental', read_only=True)

    class Meta:
        model = ReturnRecord
        fields = [
            'id', 'rental', 'rental_details', 'return_date', 'condition',
            'status', 'deductions', 'refund_amount', 'inspection_notes',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class TechnicianUserSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    full_name = serializers.SerializerMethodField()
    phone = serializers.CharField(read_only=True)
    city = serializers.CharField(read_only=True)
    profile_image = serializers.CharField(read_only=True)
    is_available = serializers.BooleanField(default=True)
    active_workload = serializers.IntegerField(default=0)
    conflict_reason = serializers.CharField(default='', allow_blank=True)

    def get_full_name(self, obj):
        if isinstance(obj, dict):
            first = obj.get('first_name', '') or ''
            last = obj.get('last_name', '') or ''
            name = f"{first} {last}".strip()
            return name or obj.get('email', '')
        name = f"{obj.first_name} {obj.last_name}".strip()
        return name or getattr(obj, 'username', '') or getattr(obj, 'email', '')


class JobAssignmentHistorySerializer(serializers.ModelSerializer):
    technician_name = serializers.SerializerMethodField()
    previous_technician_name = serializers.SerializerMethodField()
    assigned_by_name = serializers.SerializerMethodField()

    class Meta:
        from .models import JobAssignmentHistory
        model = JobAssignmentHistory
        fields = [
            'id', 'action', 'technician', 'technician_name',
            'previous_technician', 'previous_technician_name',
            'assigned_by', 'assigned_by_name',
            'reassignment_reason', 'notes', 'created_at'
        ]
        read_only_fields = fields

    def get_technician_name(self, obj):
        if not obj.technician:
            return None
        return obj.technician.get_full_name() or obj.technician.username or obj.technician.email

    def get_previous_technician_name(self, obj):
        if not obj.previous_technician:
            return None
        return obj.previous_technician.get_full_name() or obj.previous_technician.username or obj.previous_technician.email

    def get_assigned_by_name(self, obj):
        if not obj.assigned_by:
            return 'System'
        return obj.assigned_by.get_full_name() or obj.assigned_by.username or obj.assigned_by.email


class ServiceVisitStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        from .models import ServiceVisitStatusHistory
        model = ServiceVisitStatusHistory
        fields = ['id', 'from_status', 'to_status', 'notes', 'changed_by', 'changed_by_name', 'created_at']
        read_only_fields = fields

    def get_changed_by_name(self, obj):
        if not obj.changed_by:
            return 'System'
        return obj.changed_by.get_full_name() or obj.changed_by.username or obj.changed_by.email


class ServiceVisitSerializer(serializers.ModelSerializer):
    rental_id = serializers.CharField(source='rental.rental_id', read_only=True)
    rental_status = serializers.CharField(source='rental.status', read_only=True)
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    appliance_model = serializers.CharField(source='appliance.model_number', read_only=True)
    appliance_image = serializers.SerializerMethodField()
    category_name = serializers.CharField(source='appliance.category.name', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='customer.email', read_only=True)
    technician_name = serializers.SerializerMethodField()
    technician_phone = serializers.CharField(source='assigned_technician.phone', read_only=True)
    technician_email = serializers.CharField(source='assigned_technician.email', read_only=True)
    assigned_by_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    service_type_display = serializers.CharField(source='get_service_type_display', read_only=True)
    status_history = ServiceVisitStatusHistorySerializer(many=True, read_only=True)
    assignment_history = JobAssignmentHistorySerializer(many=True, read_only=True)

    class Meta:
        from .models import ServiceVisit
        model = ServiceVisit
        fields = [
            'id', 'booking_reference', 'rental', 'rental_id', 'rental_status',
            'appliance', 'appliance_name', 'appliance_model', 'appliance_image', 'category_name',
            'customer', 'customer_name', 'customer_email', 'service_type', 'service_type_display',
            'issue_description', 'appointment_date', 'time_slot', 'status', 'status_display',
            'priority', 'sla_deadline', 'service_address', 'customer_phone',
            'assigned_technician', 'technician_name', 'technician_phone', 'technician_email',
            'assigned_by', 'assigned_by_name', 'assigned_at',
            'accepted_at', 'travel_started_at', 'arrived_at', 'work_started_at', 'reassignment_count',
            'parts_requested', 'parts_description', 'hold_reason', 'escalated', 'escalation_reason',
            'technician_notes', 'completion_notes', 'unable_to_complete_reason', 'follow_up_required',
            'reschedule_reason', 'cancellation_reason', 'cancelled_by', 'cancelled_at',
            'completed_at', 'status_history', 'assignment_history', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'booking_reference', 'customer', 'appliance', 'assigned_by',
            'assigned_at', 'accepted_at', 'travel_started_at', 'arrived_at', 'work_started_at',
            'reassignment_count', 'cancelled_by', 'cancelled_at', 'completed_at',
            'created_at', 'updated_at'
        ]

    def get_appliance_image(self, obj):
        if obj.appliance:
            if obj.appliance.image_url:
                return obj.appliance.image_url
            if obj.appliance.image:
                try:
                    return obj.appliance.image.url
                except Exception:
                    pass
        return None

    def get_customer_name(self, obj):
        if not obj.customer:
            return 'Unknown'
        return obj.customer.get_full_name() or obj.customer.username or obj.customer.email

    def get_technician_name(self, obj):
        if not obj.assigned_technician:
            return None
        return obj.assigned_technician.get_full_name() or obj.assigned_technician.username or obj.assigned_technician.email

    def get_assigned_by_name(self, obj):
        if not obj.assigned_by:
            return None
        return obj.assigned_by.get_full_name() or obj.assigned_by.username or obj.assigned_by.email


class AppNotificationSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import AppNotification
        model = AppNotification
        fields = [
            'id', 'recipient', 'title', 'message', 'event_type',
            'service_visit', 'link', 'is_read', 'created_at'
        ]
        read_only_fields = fields

