from django.urls import path
from .views import (
    PaymentListCreateView,
    PaymentReceiptView,
    PaymentReceiptPDFView,
    PaymentRefundView,
    PaymentDetailView,
    GatewayWebhookView,
    PaymentRetryView
)

urlpatterns = [
    path('', PaymentListCreateView.as_view(), name='payment_list_create'),
    path('webhook/', GatewayWebhookView.as_view(), name='payment_gateway_webhook'),
    path('<int:pk>/', PaymentDetailView.as_view(), name='payment_detail'),
    path('<int:pk>/retry/', PaymentRetryView.as_view(), name='payment_retry'),
    path('<int:pk>/receipt/', PaymentReceiptView.as_view(), name='payment_receipt'),
    path('<int:pk>/pdf/', PaymentReceiptPDFView.as_view(), name='payment_receipt_pdf'),
    path('<int:pk>/refund/', PaymentRefundView.as_view(), name='payment_refund'),
]
