from rest_framework import serializers
from .models import Payment
from apps.rentals.serializers import RentalSerializer
from apps.authentication.serializers import UserSerializer

class PaymentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.get_full_name', read_only=True)
    customer_email = serializers.CharField(source='customer.email', read_only=True)
    rental_code = serializers.CharField(source='rental.rental_id', read_only=True)
    appliance_name = serializers.CharField(source='rental.appliance.name', read_only=True)
    invoice_number = serializers.CharField(source='invoice.invoice_number', read_only=True, default='')

    class Meta:
        model = Payment
        fields = [
            'id', 'payment_id', 'rental', 'rental_code', 'invoice', 'invoice_number',
            'appliance_name', 'customer', 'customer_name', 'customer_email',
            'amount', 'payment_method', 'status', 'transaction_reference',
            'gateway_order_id', 'is_partial', 'is_simulated', 'error_message',
            'payment_date', 'updated_at'
        ]
        read_only_fields = ['id', 'payment_id', 'transaction_reference', 'payment_date', 'updated_at']

class PaymentProcessSerializer(serializers.Serializer):
    rental_id = serializers.IntegerField(required=False)
    invoice_id = serializers.IntegerField(required=False)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    payment_method = serializers.CharField(default='card')
    gateway_token = serializers.CharField(required=False, default='tok_simulated_success')

class GatewayWebhookSerializer(serializers.Serializer):
    event = serializers.CharField(default='payment.captured')
    payment_id = serializers.CharField(required=False)
    invoice_number = serializers.CharField(required=False)
    rental_id = serializers.CharField(required=False)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    transaction_reference = serializers.CharField(required=False)
    status = serializers.CharField(default='successful')
