from rest_framework import serializers
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken
from .models import CustomerPreference, AdminActivityLog

User = get_user_model()

def _normalize_and_validate_unique_email(value, exclude_pk=None):
    email = (value or '').strip().lower()
    if not email:
        raise serializers.ValidationError("A valid email address is required.")
    qs = User.objects.filter(email__iexact=email)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise serializers.ValidationError("An account with this email already exists.")
    return email


def _generate_unique_username(email):
    raw_prefix = (email.split('@')[0] if '@' in email else email).strip()
    base_username = raw_prefix or 'user'
    username = base_username
    counter = 1
    while User.objects.filter(username__iexact=username).exists():
        username = f"{base_username}{counter}"
        counter += 1
    return username


class UserSerializer(serializers.ModelSerializer):
    kyc_document_number = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role',
            'is_staff', 'is_superuser',
            'phone', 'address', 'city', 'postal_code', 'profile_image',
            'is_active', 'created_at',
            'kyc_status', 'kyc_document_type', 'kyc_document_number', 'kyc_verified_at', 'kyc_rejection_reason'
        ]
        read_only_fields = [
            'id', 'is_staff', 'is_superuser', 'created_at', 'kyc_status', 'kyc_document_type',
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

    def validate_email(self, value):
        return _normalize_and_validate_unique_email(value)

    def create(self, validated_data):
        password = validated_data.pop('password')
        email = validated_data['email']
        username = _generate_unique_username(email)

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

    def validate_email(self, value):
        exclude_pk = self.instance.pk if self.instance else None
        return _normalize_and_validate_unique_email(value, exclude_pk=exclude_pk)

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True)
    
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone', 'address', 'password', 'confirm_password']

    def validate_email(self, value):
        return _normalize_and_validate_unique_email(value)

    def validate(self, data):
        if data['password'] != data['confirm_password']:
            raise serializers.ValidationError({"password": "Passwords do not match."})
        return data

    def create(self, validated_data):
        validated_data.pop('confirm_password')
        password = validated_data.pop('password')
        email = validated_data['email']
        username = _generate_unique_username(email)
            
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
