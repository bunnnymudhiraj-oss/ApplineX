from rest_framework import serializers
from .models import (
    Rental, 
    MonthlyInvoice, 
    LateFeePolicy, 
    PaymentReminderLog, 
    FeeAdjustmentLog, 
    RecoveryContactLog,
    RentalSettlement
)
from apps.appliances.models import ApplianceUnit
from apps.appliances.serializers import ApplianceSerializer
from apps.authentication.serializers import UserSerializer
from django.utils import timezone
import datetime

class ApplianceUnitSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApplianceUnit
        fields = [
            'id', 'serial_number', 'status', 'condition',
            'city', 'warehouse_location', 'qr_code_id'
        ]

class LateFeePolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = LateFeePolicy
        fields = '__all__'

class PaymentReminderLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentReminderLog
        fields = '__all__'

class FeeAdjustmentLogSerializer(serializers.ModelSerializer):
    adjusted_by_name = serializers.SerializerMethodField()

    class Meta:
        model = FeeAdjustmentLog
        fields = '__all__'

    def get_adjusted_by_name(self, obj):
        if obj.adjusted_by:
            return obj.adjusted_by.get_full_name() or obj.adjusted_by.username
        return 'System Administrator'

class RecoveryContactLogSerializer(serializers.ModelSerializer):
    contacted_by_name = serializers.SerializerMethodField()

    class Meta:
        model = RecoveryContactLog
        fields = '__all__'

    def get_contacted_by_name(self, obj):
        if obj.contacted_by:
            return obj.contacted_by.get_full_name() or obj.contacted_by.username
        return 'ApplineX Staff'

class MonthlyInvoiceSerializer(serializers.ModelSerializer):
    days_overdue = serializers.ReadOnlyField()
    is_in_grace_period = serializers.ReadOnlyField()
    net_late_fee = serializers.ReadOnlyField()
    rental_id_code = serializers.CharField(source='rental.rental_id', read_only=True)
    appliance_name = serializers.CharField(source='rental.appliance.name', read_only=True)
    customer_email = serializers.CharField(source='rental.customer.email', read_only=True)
    customer_name = serializers.CharField(source='rental.customer.get_full_name', read_only=True)
    reminder_logs = PaymentReminderLogSerializer(many=True, read_only=True)
    fee_adjustments = FeeAdjustmentLogSerializer(many=True, read_only=True)
    recovery_contacts = RecoveryContactLogSerializer(many=True, read_only=True)

    class Meta:
        model = MonthlyInvoice
        fields = [
            'id', 'invoice_number', 'rental', 'rental_id_code', 'appliance_name',
            'customer_email', 'customer_name', 'billing_month_number',
            'billing_cycle_start', 'billing_cycle_end', 'due_date',
            'rent_amount', 'damage_protection_amount', 'tax_amount',
            'security_deposit_amount', 'advance_rent_amount', 'delivery_fee_amount',
            'late_fee_amount', 'late_fee_waived', 'net_late_fee', 'late_fee_applied_at',
            'total_due', 'amount_paid', 'balance_due', 'status',
            'paid_at', 'transaction_reference',
            'is_escalated', 'escalated_at', 'escalation_reason',
            'dispute_reason', 'disputed_at', 'support_ticket',
            'days_overdue', 'is_in_grace_period',
            'reminder_logs', 'fee_adjustments', 'recovery_contacts',
            'created_at', 'updated_at'
        ]



class RentalSettlementSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', read_only=True)

    class Meta:
        model = RentalSettlement
        fields = [
            'id', 'settlement_id', 'rental', 'settlement_type', 'status',
            'calculation_date', 'start_date', 'cancellation_date', 'effective_cutoff_date',
            'actual_return_date', 'total_active_days', 'billable_full_months',
            'billable_prorated_days', 'notice_days_applied', 'billing_frequency',
            'proration_rule_applied', 'monthly_rental_rate', 'gross_rental_charges',
            'payments_already_received', 'remaining_rent_payable', 'prepaid_rent_refund',
            'outstanding_late_fees', 'early_cancellation_charge', 'transit_pickup_fee',
            'security_deposit_held', 'damage_qc_deduction', 'damage_deduction_reason',
            'net_deposit_refund', 'total_dues_payable_by_customer',
            'total_refund_payable_to_customer', 'net_settlement_balance',
            'itemized_breakdown', 'calculation_summary_text', 'refund_transaction_ref',
            'created_by', 'created_by_name', 'approved_by', 'approved_by_name',
            'notes', 'created_at', 'updated_at'
        ]


class RentalSerializer(serializers.ModelSerializer):
    appliance_details = ApplianceSerializer(source='appliance', read_only=True)
    customer_details = UserSerializer(source='customer', read_only=True)
    assigned_unit_details = ApplianceUnitSerializer(source='assigned_unit', read_only=True)
    invoices = MonthlyInvoiceSerializer(many=True, read_only=True)
    settlements = RentalSettlementSerializer(many=True, read_only=True)

    class Meta:
        model = Rental
        fields = [
            'id', 'rental_id', 'customer', 'customer_details', 'appliance', 'appliance_details',
            'assigned_unit', 'assigned_unit_details', 'duration_months', 'start_date', 'end_date',
            'monthly_rate', 'discount_percent', 'first_month_rent', 'security_deposit', 'delivery_fee',
            'damage_protection_opt_in', 'damage_protection_fee', 'upfront_total_paid',
            'subtotal', 'total_amount', 'delivery_address', 'delivery_phone',
            'delivery_city', 'delivery_pincode', 'delivery_date_slot', 'installation_required',
            'kyc_status', 'billing_frequency', 'proration_rule', 'minimum_commitment_months',
            'notice_period_days', 'early_cancellation_fee', 'prepaid_refund_allowed',
            'cancellation_requested_at', 'actual_return_date', 'qc_inspection_status',
            'deposit_refunded', 'deposit_refund_amount', 'deposit_deduction_amount',
            'deposit_deduction_reason', 'refund_transaction_ref', 'relocation_requested',
            'relocation_address', 'status', 'timeline_events', 'notes', 'invoices',
            'settlements', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'rental_id', 'monthly_rate', 'subtotal', 'total_amount', 'upfront_total_paid',
            'timeline_events', 'invoices', 'created_at', 'updated_at'
        ]

class RentalCalculationSerializer(serializers.Serializer):
    appliance_id = serializers.IntegerField()
    duration_months = serializers.IntegerField(min_value=1, max_value=24, default=3)
    start_date = serializers.DateField(required=False)
    damage_protection_opt_in = serializers.BooleanField(required=False, default=True)
    delivery_pincode = serializers.CharField(required=False, default='560001')

class RentalCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rental
        fields = [
            'appliance', 'duration_months', 'start_date',
            'delivery_address', 'delivery_phone', 'delivery_city',
            'delivery_pincode', 'delivery_date_slot', 'installation_required',
            'damage_protection_opt_in', 'notes'
        ]

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'appliance_id' in data and 'appliance' not in data:
            data['appliance'] = data['appliance_id']
        return super().to_internal_value(data)

    def validate(self, attrs):
        start_date = attrs.get('start_date')
        if start_date and start_date < timezone.localdate():
            raise serializers.ValidationError({'start_date': 'Rental start date cannot be in the past.'})

        duration = attrs.get('duration_months', 3)
        if duration < 1:
            raise serializers.ValidationError({'duration_months': 'Rental duration must be at least 1 month.'})

        appliance = attrs.get('appliance')
        if appliance:
            if appliance.status != 'available':
                raise serializers.ValidationError({'appliance': f'This appliance ({appliance.name}) is currently unavailable for rental.'})
            if not appliance.units.filter(status='available').exists():
                raise serializers.ValidationError({'appliance': f'This appliance ({appliance.name}) is currently out of stock.'})

        return attrs
