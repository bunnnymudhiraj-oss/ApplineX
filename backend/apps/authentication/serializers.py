from rest_framework import serializers
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken
from .models import CustomerPreference, AdminActivityLog

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    kyc_document_number = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role',
            'phone', 'address', 'city', 'postal_code', 'profile_image',
            'is_active', 'created_at',
            'kyc_status', 'kyc_document_type', 'kyc_document_number', 'kyc_verified_at', 'kyc_rejection_reason'
        ]
        read_only_fields = [
            'id', 'created_at', 'kyc_status', 'kyc_document_type',
            'kyc_document_number', 'kyc_verified_at', 'kyc_rejection_reason'
        ]

    def get_kyc_document_number(self, obj):
        num = obj.kyc_document_number
        if not num:
            return ''
        clean = str(num).strip()
        if not clean or clean == '•••• •••• 8899':
            return ''
        if '•' in clean or '*' in clean:
            return clean
        if len(clean) > 4:
            if len(clean) == 12:
                return f"•••• •••• {clean[-4:]}"
            return f"{'•' * (len(clean) - 4)} {clean[-4:]}"
        return clean

class AdminUserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone', 'address', 'city', 'postal_code', 'role', 'password', 'is_active']

    def create(self, validated_data):
        password = validated_data.pop('password')
        email = validated_data['email']
        username = email.split('@')[0]
        base_username = username
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username}{counter}"
            counter += 1

        user = User.objects.create(
            username=username,
            **validated_data
        )
        user.set_password(password)
        user.save()
        return user

class UserAdminUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone', 'address', 'city', 'postal_code', 'role', 'is_active']

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True)
    
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone', 'address', 'password', 'confirm_password']

    def validate(self, data):
        if data['password'] != data['confirm_password']:
            raise serializers.ValidationError({"password": "Passwords do not match."})
        return data

    def create(self, validated_data):
        validated_data.pop('confirm_password')
        password = validated_data.pop('password')
        email = validated_data['email']
        username = email.split('@')[0]
        base_username = username
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username}{counter}"
            counter += 1
            
        user = User.objects.create(
            username=username,
            role='customer',
            **validated_data
        )
        user.set_password(password)
        user.save()
        return user

class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(required=True)
    password = serializers.CharField(write_only=True)

class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'phone', 'address', 'city', 'postal_code', 'profile_image']

class CustomerPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerPreference
        fields = [
            'id', 'family_size', 'property_type', 'budget',
            'rental_duration', 'preferred_appliances', 'preferred_brands',
            'account_status', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

class AdminActivityLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdminActivityLog
        fields = [
            'id', 'admin', 'admin_username', 'action_type',
            'target_model', 'target_id', 'details', 'ip_address', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']
