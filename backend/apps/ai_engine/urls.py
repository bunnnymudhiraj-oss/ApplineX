from django.urls import path
from .views import (
    AiRecommendationsView,
    AiDemandForecastView,
    AiChatAssistantView,
    AiHomePackagesView,
    AiComboCalculateView,
    AiComboCheckoutView,
    AiApplianceAlternativesView,
    AiPackageRecommendationSolveView,
    AiRoomWiseCatalogView,
    AiPropertyTierPackagesView,
    AiAdminPackagesTelemetryView,
    AiRecommendationHistoryView,
    SavedCustomerPackagesView,
    TrackCustomerInteractionView,
    CollaborativeFilteringMetricsView
)

urlpatterns = [
    path('recommendations/', AiRecommendationsView.as_view(), name='ai_recommendations'),
    path('track-interaction/', TrackCustomerInteractionView.as_view(), name='ai_track_interaction'),
    path('collaborative-metrics/', CollaborativeFilteringMetricsView.as_view(), name='ai_collaborative_metrics'),
    path('demand-forecast/', AiDemandForecastView.as_view(), name='ai_demand_forecast'),
    path('chat/', AiChatAssistantView.as_view(), name='ai_chat_assistant'),
    
    # AI Smart Home Combos & Package Recommendation Engine
    path('combos/', AiHomePackagesView.as_view(), name='ai_home_packages'),
    path('combos/calculate/', AiComboCalculateView.as_view(), name='ai_combo_calculate'),
    path('combos/checkout/', AiComboCheckoutView.as_view(), name='ai_combo_checkout'),
    path('combos/alternatives/', AiApplianceAlternativesView.as_view(), name='ai_combo_alternatives'),
    
    # Dynamic Property-Tier Packages & Solver
    path('packages/solve/', AiPackageRecommendationSolveView.as_view(), name='ai_package_solve'),
    path('packages/room-catalog/', AiRoomWiseCatalogView.as_view(), name='ai_room_catalog'),
    path('packages/property-tiers/', AiPropertyTierPackagesView.as_view(), name='ai_property_tier_packages'),
    
    # History & Saved Packages
    path('history/', AiRecommendationHistoryView.as_view(), name='ai_recommendation_history'),
    path('saved-packages/', SavedCustomerPackagesView.as_view(), name='ai_saved_packages'),
    path('saved-packages/<int:pk>/', SavedCustomerPackagesView.as_view(), name='ai_saved_package_detail'),

    # Aliases for flexibility across client versions
    path('property-tier-packages/', AiPropertyTierPackagesView.as_view()),
    path('room-wise-catalog/', AiRoomWiseCatalogView.as_view()),
    path('solve-package-recommendation/', AiPackageRecommendationSolveView.as_view()),
    
    # Admin Packages Telemetry Dashboard
    path('admin/packages-telemetry/', AiAdminPackagesTelemetryView.as_view(), name='ai_admin_packages_telemetry'),
]
