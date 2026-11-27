from django.urls import path
from .views import (
    RentalCalculateView,
    RentalListCreateView,
    RentalDetailView,
    RentalStatusUpdateView,
    RentalReturnRequestView,
    RentalRelocationView,
    RentalDepositSettlementView,
    RentalInvoicePayView,
    RentalInvoiceWaiveFeeView,
    RentalInvoiceDisputeView,
    RentalInvoiceContactLogView,
    RentalInvoiceReminderTriggerView,
    AdminOverdueDashboardView,
    AdminTriggerOverdueProcessingView,
    CustomerOverdueOverviewView,
    LateFeePolicyView,
    RentalCancelView,
    RentalSettlementEstimateView,
    RentalSettlementConfirmView,
    RentalSettlementHistoryView
)

urlpatterns = [
    path('calculate/', RentalCalculateView.as_view(), name='rental_calculate'),
    path('', RentalListCreateView.as_view(), name='rental_list_create'),
    
    # Overdue, Recovery & Invoicing
    path('invoices/my-overdue/', CustomerOverdueOverviewView.as_view(), name='customer_my_overdue'),
    path('invoices/<int:invoice_id>/pay/', RentalInvoicePayView.as_view(), name='rental_invoice_pay'),
    path('invoices/<int:invoice_id>/waive-fee/', RentalInvoiceWaiveFeeView.as_view(), name='rental_invoice_waive_fee'),
    path('invoices/<int:invoice_id>/dispute/', RentalInvoiceDisputeView.as_view(), name='rental_invoice_dispute'),
    path('invoices/<int:invoice_id>/log-contact/', RentalInvoiceContactLogView.as_view(), name='rental_invoice_log_contact'),
    path('invoices/<int:invoice_id>/send-reminder/', RentalInvoiceReminderTriggerView.as_view(), name='rental_invoice_send_reminder'),
    path('overdue/dashboard/', AdminOverdueDashboardView.as_view(), name='admin_overdue_dashboard'),
    path('overdue/process-all/', AdminTriggerOverdueProcessingView.as_view(), name='admin_process_overdue'),
    path('policy/late-fee/', LateFeePolicyView.as_view(), name='late_fee_policy'),

    path('<int:pk>/status/', RentalStatusUpdateView.as_view(), name='rental_status_update'),
    path('<int:pk>/cancel/', RentalCancelView.as_view(), name='rental_cancel'),
    path('<int:pk>/request-return/', RentalReturnRequestView.as_view(), name='rental_return_request'),
    path('<int:pk>/relocate/', RentalRelocationView.as_view(), name='rental_relocate'),
    path('<int:pk>/settlement-estimate/', RentalSettlementEstimateView.as_view(), name='rental_settlement_estimate'),
    path('<int:pk>/settlement-confirm/', RentalSettlementConfirmView.as_view(), name='rental_settlement_confirm'),
    path('<int:pk>/settlements/', RentalSettlementHistoryView.as_view(), name='rental_settlement_history'),
    path('<int:pk>/settle-deposit/', RentalDepositSettlementView.as_view(), name='rental_settle_deposit'),
    path('<str:pk_or_code>/', RentalDetailView.as_view(), name='rental_detail'),
]
