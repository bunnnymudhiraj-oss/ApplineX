import re
from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.contrib.auth import authenticate, get_user_model
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import (
    UserSerializer,
    RegisterSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    AdminUserCreateSerializer,
    UserAdminUpdateSerializer
)

User = get_user_model()

def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    # Add custom claims
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['name'] = user.get_full_name() or user.username
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }

class RegisterView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            tokens = get_tokens_for_user(user)
            return Response({
                'message': 'Account created successfully.',
                'user': UserSerializer(user).data,
                'tokens': tokens
            }, status=status.HTTP_201_CREATED)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

class LoginView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
        
        email = str(serializer.validated_data['email'] or '').strip()
        password = serializer.validated_data['password']
        
        user = authenticate(request, username=email, password=password)
        if not user:
            # Fallback check if user entered username instead of email, or case-insensitive email
            user_obj = User.objects.filter(username__iexact=email).first() or User.objects.filter(email__iexact=email).first()
            if user_obj:
                user = authenticate(request, username=user_obj.email, password=password)

        if user:
            if not user.is_active:
                return Response({'error': 'Account is disabled.'}, status=status.HTTP_403_FORBIDDEN)
            tokens = get_tokens_for_user(user)
            return Response({
                'message': 'Login successful.',
                'user': UserSerializer(user).data,
                'tokens': tokens
            }, status=status.HTTP_200_OK)
        
        return Response({'error': 'Invalid email or password.'}, status=status.HTTP_401_UNAUTHORIZED)

class ProfileView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def put(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response({
                'message': 'Profile updated successfully.',
                'user': UserSerializer(request.user).data
            }, status=status.HTTP_200_OK)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request):
        return self.put(request)

class ForgotPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = str(request.data.get('email') or '').strip()
        if not email:
            return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(email__iexact=email).first()
        if user:
            return Response({
                'message': f'Password reset link has been dispatched to {user.email}.',
                'reset_token': 'applinex-reset-demo-token-12345'
            }, status=status.HTTP_200_OK)
        # For security, return generic success
        return Response({
            'message': f'If an account exists with {email}, a reset link has been sent.'
        }, status=status.HTTP_200_OK)

class ResetPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = str(request.data.get('email') or '').strip()
        new_password = request.data.get('new_password')
        confirm_password = request.data.get('confirm_password')

        if not email or not new_password:
            return Response({'error': 'Email and new password are required.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(str(new_password)) < 6:
            return Response({'error': 'Password must be at least 6 characters.'}, status=status.HTTP_400_BAD_REQUEST)
        if new_password != confirm_password:
            return Response({'error': 'Passwords do not match.'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response({'error': 'Account not found.'}, status=status.HTTP_404_NOT_FOUND)
        user.set_password(new_password)
        user.save()
        return Response({'message': 'Password has been reset successfully. You can now login.'}, status=status.HTTP_200_OK)

class UserListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        users = User.objects.all().order_by('-created_at')
        role = request.GET.get('role')
        if role and role != 'all':
            users = users.filter(role=role)
        kyc_status = request.GET.get('kyc_status')
        if kyc_status and kyc_status != 'all':
            users = users.filter(kyc_status=kyc_status)
        search = request.GET.get('search')
        if search:
            from django.db.models import Q
            users = users.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(email__icontains=search) |
                Q(username__icontains=search)
            )
        return Response(UserSerializer(users, many=True).data)

class UserDetailUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            user = User.objects.get(pk=pk)
        except User.DoesNotExist:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(UserSerializer(user).data)

    def put(self, request, pk):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            user = User.objects.get(pk=pk)
        except User.DoesNotExist:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = UserAdminUpdateSerializer(user, data=request.data, partial=True)
        if serializer.is_valid():
            user = serializer.save()
            return Response(UserSerializer(user).data)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            user = User.objects.get(pk=pk)
            if user.id == request.user.id:
                return Response({'error': 'Cannot delete your own account.'}, status=status.HTTP_400_BAD_REQUEST)
            user.delete()
            return Response({'message': 'User deleted successfully.'}, status=status.HTTP_204_NO_CONTENT)
        except User.DoesNotExist:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

class AdminCreateUserView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = AdminUserCreateSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response({
                'message': 'User created successfully.',
                'user': UserSerializer(user).data
            }, status=status.HTTP_201_CREATED)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

class CustomerStatsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.rentals.models import Rental
        from apps.payments.models import Payment
        from apps.support.models import SupportTicket, Complaint
        from django.db.models import Sum

        user = request.user
        rentals = Rental.objects.filter(customer=user)
        total_rentals = rentals.count()
        active_rentals = rentals.filter(status__in=['active', 'payment_completed', 'approved']).count()
        completed_rentals = rentals.filter(status__in=['returned', 'completed']).count()

        payments = Payment.objects.filter(customer=user, status='successful')
        amount_spent = payments.aggregate(total=Sum('amount'))['total'] or 0.0

        pending_tickets = SupportTicket.objects.filter(customer=user, status__in=['open', 'in_progress']).count()
        pending_complaints = Complaint.objects.filter(customer=user, status__in=['open', 'in_progress']).count()
        pending_requests = pending_tickets + pending_complaints

        return Response({
            'total_rentals': total_rentals,
            'active_rentals': active_rentals,
            'completed_rentals': completed_rentals,
            'amount_spent': float(amount_spent),
            'pending_requests': pending_requests,
        })

class FileUploadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]
    from rest_framework.parsers import MultiPartParser, FormParser
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        import os, uuid
        from django.conf import settings
        file_obj = request.FILES.get('image') or request.FILES.get('avatar') or request.FILES.get('file')
        if not file_obj:
            return Response({'error': 'No file uploaded.'}, status=status.HTTP_400_BAD_REQUEST)

        ext = os.path.splitext(file_obj.name)[1].lower()
        if ext not in ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg']:
            return Response({'error': 'Invalid format. Allowed: JPG, PNG, WEBP, GIF, SVG.'}, status=status.HTTP_400_BAD_REQUEST)

        filename = f"upload_{uuid.uuid4().hex[:10]}{ext}"
        upload_dir = os.path.join(settings.MEDIA_ROOT, 'uploads')
        os.makedirs(upload_dir, exist_ok=True)
        filepath = os.path.join(upload_dir, filename)

        with open(filepath, 'wb+') as destination:
            for chunk in file_obj.chunks():
                destination.write(chunk)

        file_url = request.build_absolute_uri(f"{settings.MEDIA_URL}uploads/{filename}")
        return Response({
            'message': 'Image uploaded successfully.',
            'url': file_url,
            'filename': filename
        }, status=status.HTTP_201_CREATED)

class UploadAvatarView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]
    from rest_framework.parsers import MultiPartParser, FormParser
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        import os, uuid
        from django.conf import settings
        file_obj = request.FILES.get('image') or request.FILES.get('avatar') or request.FILES.get('file')
        if not file_obj:
            return Response({'error': 'No image file uploaded.'}, status=status.HTTP_400_BAD_REQUEST)

        ext = os.path.splitext(file_obj.name)[1].lower()
        if ext not in ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg']:
            return Response({'error': 'Invalid format. Allowed: JPG, PNG, WEBP, GIF.'}, status=status.HTTP_400_BAD_REQUEST)

        filename = f"avatar_{request.user.id}_{uuid.uuid4().hex[:8]}{ext}"
        upload_dir = os.path.join(settings.MEDIA_ROOT, 'avatars')
        os.makedirs(upload_dir, exist_ok=True)
        filepath = os.path.join(upload_dir, filename)

        with open(filepath, 'wb+') as destination:
            for chunk in file_obj.chunks():
                destination.write(chunk)

        file_url = request.build_absolute_uri(f"{settings.MEDIA_URL}avatars/{filename}")
        request.user.profile_image = file_url
        request.user.save(update_fields=['profile_image'])

        return Response({
            'message': 'Profile picture uploaded and updated successfully.',
            'profile_image': file_url,
            'user': UserSerializer(request.user).data
        }, status=status.HTTP_200_OK)

class KYCSubmitView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        doc_type = request.data.get('document_type', '').strip()
        doc_number = request.data.get('document_number', '').strip()
        doc_url = request.data.get('document_url', '').strip()

        allowed_doc_types = ['Aadhaar Card', 'PAN Card', 'Passport', 'Driving License', 'Voter ID']
        if not doc_type or doc_type not in allowed_doc_types:
            return Response(
                {'error': f"Please select a valid document type from: {', '.join(allowed_doc_types)}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not doc_number or len(doc_number) < 4:
            return Response(
                {'error': 'Please provide a valid document identification number.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        clean_num = re.sub(r'[\s\-]+', '', str(doc_number).strip())
        if doc_type == 'Aadhaar Card':
            if '•' in clean_num or '*' in clean_num:
                if not user.kyc_document_number:
                    return Response(
                        {'error': 'Please provide the complete 12-digit Aadhaar number.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                clean_num = user.kyc_document_number
            elif not (clean_num.isdigit() and len(clean_num) == 12):
                return Response(
                    {'error': 'Aadhaar number must contain exactly 12 numeric digits.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
        elif doc_type == 'PAN Card':
            clean_num = clean_num.upper()
            if '•' in clean_num or '*' in clean_num:
                if not user.kyc_document_number:
                    return Response(
                        {'error': 'Please provide the complete 10-character PAN card number.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                clean_num = user.kyc_document_number
            elif len(clean_num) != 10 or not clean_num.isalnum():
                return Response(
                    {'error': 'PAN card number must contain exactly 10 alphanumeric characters.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        user.kyc_document_type = doc_type
        user.kyc_document_number = clean_num
        if doc_url:
            user.kyc_document_url = doc_url

        # Legitimate submission sets status to 'pending', never auto-verified
        user.kyc_status = 'pending'
        user.kyc_verified_at = None
        user.save(update_fields=['kyc_document_type', 'kyc_document_number', 'kyc_document_url', 'kyc_status', 'kyc_verified_at'])

        return Response({
            'message': 'Identity document submitted successfully. Verification status is now Pending Verification.',
            'user': UserSerializer(user).data
        }, status=status.HTTP_200_OK)


class KYCAdminVerificationView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, user_id):
        if request.user.role != 'admin':
            return Response({'error': 'Admin privilege required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            target_user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('kyc_status', 'verified')
        if new_status not in ['not_started', 'pending', 'verified', 'rejected']:
            return Response({'error': 'Invalid KYC status.'}, status=status.HTTP_400_BAD_REQUEST)

        target_user.kyc_status = new_status
        rejection_reason = request.data.get('rejection_reason', '').strip()
        if new_status == 'verified':
            target_user.kyc_verified_at = timezone.now()
            target_user.kyc_rejection_reason = ''
        elif new_status == 'rejected':
            target_user.kyc_verified_at = None
            if rejection_reason:
                target_user.kyc_rejection_reason = rejection_reason
        else:
            target_user.kyc_verified_at = None

        target_user.save(update_fields=['kyc_status', 'kyc_verified_at', 'kyc_rejection_reason'])

        return Response({
            'message': f'Customer KYC status updated to {new_status}.',
            'user': UserSerializer(target_user).data
        })


from .models import CustomerPreference, AdminActivityLog
from .serializers import CustomerPreferenceSerializer, AdminActivityLogSerializer

class CustomerPreferenceView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        pref, _ = CustomerPreference.objects.get_or_create(user=request.user)
        return Response(CustomerPreferenceSerializer(pref).data, status=status.HTTP_200_OK)

    def put(self, request):
        pref, _ = CustomerPreference.objects.get_or_create(user=request.user)
        serializer = CustomerPreferenceSerializer(pref, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request):
        return self.put(request)


class AdminActivityLogView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'inventory_manager']:
            return Response({'error': 'Admin permissions required.'}, status=status.HTTP_403_FORBIDDEN)
        
        logs = AdminActivityLog.objects.all()
        action_type = request.GET.get('action_type')
        if action_type:
            logs = logs.filter(action_type=action_type)
        target_model = request.GET.get('target_model')
        if target_model:
            logs = logs.filter(target_model=target_model)
        
        try:
            limit = min(int(request.GET.get('limit', 50)), 200)
        except (ValueError, TypeError):
            limit = 50
        logs = logs[:limit]
        return Response(AdminActivityLogSerializer(logs, many=True).data, status=status.HTTP_200_OK)
