from rest_framework import serializers
from .models import SupportTicket, Complaint
from apps.appliances.models import Appliance
from apps.rentals.models import Rental


class SupportTicketSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.get_full_name', read_only=True)
    customer_email = serializers.CharField(source='customer.email', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    rental_code = serializers.CharField(source='rental.rental_id', read_only=True)
    assigned_staff_name = serializers.CharField(source='assigned_staff.get_full_name', read_only=True)
    admin_response = serializers.CharField(source='staff_notes', required=False, allow_blank=True)
    message = serializers.CharField(source='description', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    priority_display = serializers.CharField(source='get_priority_display', read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'ticket_id', 'customer', 'customer_name', 'customer_email', 'customer_phone',
            'appliance', 'appliance_name', 'rental', 'rental_code',
            'category', 'category_display',
            'subject', 'description', 'message',
            'priority', 'priority_display', 'status', 'status_display',
            'diagnostic_steps', 'resolution_details', 'assigned_team',
            'assigned_staff', 'assigned_staff_name', 'staff_notes', 'admin_response',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'ticket_id', 'customer', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'title' in data and 'subject' not in data:
            data['subject'] = data['title']
        if 'message' in data and 'description' not in data:
            data['description'] = data['message']
        if 'admin_response' in data and 'staff_notes' not in data:
            data['staff_notes'] = data['admin_response']
        if 'troubleshooting_steps' in data and 'diagnostic_steps' not in data:
            data['diagnostic_steps'] = data['troubleshooting_steps']
        return super().to_internal_value(data)

    def validate(self, attrs):
        request = self.context.get('request')
        rental = attrs.get('rental')

        if rental and request and request.user and request.user.is_authenticated:
            if request.user.role not in ['admin', 'support'] and rental.customer != request.user:
                raise serializers.ValidationError({'rental': 'Referenced rental does not belong to your account.'})
            if not attrs.get('appliance') and rental.appliance:
                attrs['appliance'] = rental.appliance

        return attrs


class ComplaintSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.get_full_name', read_only=True)
    customer_email = serializers.CharField(source='customer.email', read_only=True)
    rental_code = serializers.CharField(source='rental.rental_id', read_only=True)
    appliance_name = serializers.SerializerMethodField()
    subject = serializers.CharField(source='issue', read_only=True)
    action_taken = serializers.CharField(source='resolution', required=False, allow_blank=True)

    class Meta:
        model = Complaint
        fields = [
            'id', 'complaint_id', 'customer', 'customer_name', 'customer_email',
            'rental', 'rental_code', 'appliance_name', 'issue', 'subject', 'description',
            'status', 'resolution', 'action_taken', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'complaint_id', 'customer', 'created_at', 'updated_at']

    def get_appliance_name(self, obj):
        if obj.rental and obj.rental.appliance:
            return obj.rental.appliance.name
        return 'Service / General'

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'title' in data and 'issue' not in data:
            data['issue'] = data['title']
        elif 'subject' in data and 'issue' not in data:
            data['issue'] = data['subject']
        if 'action_taken' in data and 'resolution' not in data:
            data['resolution'] = data['action_taken']
        return super().to_internal_value(data)
