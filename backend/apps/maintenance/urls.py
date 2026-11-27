from django.urls import path
from .views import (
    MaintenanceListCreateView,
    MaintenanceDetailUpdateView,
    ReturnsListView,
    ProcessReturnActionView,
    ServiceVisitListCreateView,
    ServiceVisitDetailView,
    AvailableTechniciansView,
    ServiceVisitAssignView,
    ServiceVisitStatusUpdateView,
    AvailableJobsView,
    ServiceVisitClaimView,
    ServiceVisitReassignView,
    ServiceVisitReleaseView,
    DispatchOverviewView,
    DispatchAutoAssignView,
    ServiceVisitPartsRequestView,
    ServiceVisitEscalateView,
    NotificationListView,
    NotificationMarkReadView,
    NotificationMarkAllReadView,
    NotificationDetailDeleteView,
    NotificationClearAllView
)

urlpatterns = [
    path('', MaintenanceListCreateView.as_view(), name='maintenance_list_create'),
    path('returns/', ReturnsListView.as_view(), name='returns_list'),
    path('returns/<int:pk>/process/', ProcessReturnActionView.as_view(), name='process_return'),
    path('<int:pk>/', MaintenanceDetailUpdateView.as_view(), name='maintenance_detail_update'),
    
    # Dispatch & Available Pool (registered before <int:pk>/)
    path('dispatch/overview/', DispatchOverviewView.as_view(), name='dispatch_overview'),
    path('dispatch/auto-assign/', DispatchAutoAssignView.as_view(), name='dispatch_auto_assign'),
    path('service-visits/available/', AvailableJobsView.as_view(), name='available_jobs'),
    path('service-visits/technicians/', AvailableTechniciansView.as_view(), name='available_technicians'),
    path('service-visits/', ServiceVisitListCreateView.as_view(), name='service_visit_list_create'),

    # Specific Service Visit Actions
    path('service-visits/<int:pk>/', ServiceVisitDetailView.as_view(), name='service_visit_detail'),
    path('service-visits/<int:pk>/claim/', ServiceVisitClaimView.as_view(), name='service_visit_claim'),
    path('service-visits/<int:pk>/assign/', ServiceVisitAssignView.as_view(), name='service_visit_assign'),
    path('service-visits/<int:pk>/reassign/', ServiceVisitReassignView.as_view(), name='service_visit_reassign'),
    path('service-visits/<int:pk>/release/', ServiceVisitReleaseView.as_view(), name='service_visit_release'),
    path('service-visits/<int:pk>/status/', ServiceVisitStatusUpdateView.as_view(), name='service_visit_status_update'),
    path('service-visits/<int:pk>/parts-request/', ServiceVisitPartsRequestView.as_view(), name='service_visit_parts_request'),
    path('service-visits/<int:pk>/escalate/', ServiceVisitEscalateView.as_view(), name='service_visit_escalate'),

    # Real-Time Database Notifications
    path('notifications/', NotificationListView.as_view(), name='notification_list'),
    path('notifications/<int:pk>/', NotificationDetailDeleteView.as_view(), name='notification_detail_delete'),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view(), name='notification_mark_read'),
    path('notifications/mark-all-read/', NotificationMarkAllReadView.as_view(), name='notification_mark_all_read'),
    path('notifications/clear-all/', NotificationClearAllView.as_view(), name='notification_clear_all'),
]

