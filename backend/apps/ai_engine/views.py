from rest_framework import status, views, permissions
from rest_framework.response import Response
import logging
from .services import generate_ai_recommendations, generate_ai_demand_forecast, process_ai_concierge_chat
from apps.appliances.serializers import ApplianceSerializer
from apps.appliances.models import Appliance

logger = logging.getLogger(__name__)

class AiRecommendationsView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        user = request.user if request.user.is_authenticated else None
        home_type = request.GET.get('home_type', '2bhk')
        family_size = request.GET.get('family_size', '3-4')
        focus = request.GET.get('focus', 'all')
        
        try:
            limit = int(request.GET.get('limit', 12))
        except (ValueError, TypeError):
            limit = 12

        max_budget = None
        max_budget_raw = request.GET.get('max_budget')
        if max_budget_raw not in (None, ''):
            try:
                parsed_budget = float(max_budget_raw)
                if parsed_budget > 0:
                    max_budget = parsed_budget
            except (ValueError, TypeError):
                max_budget = None

        exclude_param = request.GET.get('exclude', '')
        exclude_ids = []
        if exclude_param:
            for p in exclude_param.split(','):
                p = p.strip()
                if p.isdigit():
                    exclude_ids.append(int(p))

        recommendations = generate_ai_recommendations(
            user=user, 
            limit=limit,
            home_type=home_type,
            family_size=family_size,
            focus=focus,
            max_budget=max_budget,
            exclude_ids=exclude_ids
        )
        
        response_data = []
        for rec in recommendations:
            app_data = ApplianceSerializer(rec['appliance']).data
            response_data.append({
                'appliance': app_data,
                'match_percentage': rec['match_percentage'],
                'reason': rec['reason'],
                'detailed_reasons': rec.get('detailed_reasons', []),
                'badges': rec.get('badges', []),
                'tags': rec.get('tags', []),
                'suitability': rec.get('suitability', {})
            })
            
        return Response(response_data)

class AiDemandForecastView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        category = request.GET.get('category')
        forecast_result = generate_ai_demand_forecast(category_slug=category)
        return Response(forecast_result)


class AiChatAssistantView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        user = request.user if request.user.is_authenticated else None
        message = request.data.get('message', '')
        history = request.data.get('history', [])
        current_appliance_id = request.data.get('current_appliance_id')

        if not message or not str(message).strip():
            return Response({'error': 'Message cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)

        result = process_ai_concierge_chat(
            user=user,
            message=message,
            history=history,
            current_appliance_id=current_appliance_id
        )

        # Safely extract audit parameters with fallback defaults
        property_type = request.data.get('property_type', '2bhk')
        family_members = request.data.get('family_members', '3-4')
        budget = request.data.get('budget', 5000)
        duration_months = request.data.get('duration_months', 12)
        preferred_quality = request.data.get('preferred_quality', 'standard')

        try:
            _persist_recommendation_audit(
                request.user if request.user.is_authenticated else None,
                property_type,
                family_members,
                budget,
                duration_months,
                preferred_quality,
                result
            )
        except Exception as audit_err:
            logger.warning(f"Failed to persist chat recommendation audit: {audit_err}")

        return Response(result, status=status.HTTP_200_OK)


class AiHomePackagesView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        apartment_size = request.GET.get('apartment_size', '2bhk')
        occupants = request.GET.get('occupants', '3-4')
        lifestyle = request.GET.get('lifestyle', 'family')
        season = request.GET.get('season', 'none')
        sort_by = request.GET.get('sort_by', 'best_match')
        
        try:
            budget_max = float(request.GET.get('budget_max')) if request.GET.get('budget_max') else None
        except (ValueError, TypeError):
            budget_max = None
            
        try:
            duration_months = int(request.GET.get('duration_months', 3))
        except (ValueError, TypeError):
            duration_months = 3

        from .combo_engine import generate_all_packages
        data = generate_all_packages(
            apartment_size=apartment_size,
            occupants=occupants,
            lifestyle=lifestyle,
            season=season,
            budget_max=budget_max,
            duration_months=duration_months,
            sort_by=sort_by
        )
        return Response(data, status=status.HTTP_200_OK)


class AiComboCalculateView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        items = request.data.get('items', [])
        duration_months = int(request.data.get('duration_months', 3))
        
        from .combo_engine import recalculate_custom_package
        result = recalculate_custom_package(items, duration_months=duration_months)
        if 'error' in result:
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_200_OK)


class AiComboCheckoutView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from .combo_engine import checkout_package_rentals
        try:
            result = checkout_package_rentals(request.user, request.data)
            return Response(result, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AiApplianceAlternativesView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        category_slug = request.GET.get('category_slug')
        current_id = request.GET.get('current_id')
        
        qs = Appliance.objects.filter(status='available')
        if category_slug:
            qs = qs.filter(category__slug=category_slug)
        if current_id:
            try:
                qs = qs.exclude(id=int(current_id))
            except ValueError:
                pass
                
        qs = qs.order_by('-featured', '-rating')[:10]
        data = ApplianceSerializer(qs, many=True).data
        return Response(data, status=status.HTTP_200_OK)



def _persist_recommendation_audit(user, property_type, family_members, budget, duration_months, preferred_quality, result, required_rooms=None, required_appliances=None):
    try:
        from .models import AiRecommendationHistory, CustomerPreferenceLog
        rec_pkg = result.get('recommended_package') or {}
        fin = rec_pkg.get('financials') or {}
        items = fin.get('items') or []
        app_ids = [it.get('appliance_id') for it in items if it.get('appliance_id')]
        cust = user if user and user.is_authenticated else None

        AiRecommendationHistory.objects.create(
            customer=cust,
            bhk_configuration=str(property_type),
            property_type=str(property_type),
            family_size=str(family_members),
            budget=budget,
            quality_tier=str(preferred_quality),
            recommendation_score=float(rec_pkg.get('compatibility_score', 95.0)),
            recommended_package_id=str(rec_pkg.get('id', '')),
            recommended_package_details={
                'title': rec_pkg.get('title', ''),
                'tier': rec_pkg.get('quality_tier', ''),
                'final_monthly_price': fin.get('final_monthly_price', 0),
                'bundle_discount_percent': fin.get('bundle_discount_percent', 0),
                'reasons': rec_pkg.get('compatibility_reasons', []),
            },
            recommended_appliance_ids=app_ids,
            monthly_package_price=fin.get('final_monthly_price', 0.0),
            is_budget_exceeded=result.get('budget_status') == 'budget_exceeded',
            exclusion_notes=result.get('exclusion_notes', []),
            customer_selected=False
        )
        CustomerPreferenceLog.objects.create(
            customer=cust,
            bhk_type=str(property_type),
            family_members=str(family_members),
            budget=budget,
            rental_duration=duration_months,
            preferred_quality=str(preferred_quality),
            required_rooms=required_rooms or [],
            required_appliances=required_appliances or [],
            recommended_package_id=str(rec_pkg.get('id', '')),
            is_budget_exceeded=result.get('budget_status') == 'budget_exceeded',
            budget_exclusion_notes='; '.join(result.get('exclusion_notes', []))
        )
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f'Failed to persist recommendation: {e}')


class AiPackageRecommendationSolveView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        property_type = request.data.get('property_type', '2bhk')
        family_members = request.data.get('family_members', '4')
        try:
            budget = float(request.data.get('budget', 5000.0))
        except (ValueError, TypeError):
            budget = 5000.0
        try:
            duration_months = int(request.data.get('duration_months', 12))
        except (ValueError, TypeError):
            duration_months = 12
        preferred_quality = request.data.get('preferred_quality', 'standard')
        required_rooms = request.data.get('required_rooms')
        required_appliances = request.data.get('required_appliances')
        preferred_brand = request.data.get('preferred_brand')

        from .combo_engine import solve_ai_package_recommendation
        result = solve_ai_package_recommendation(
            property_type=property_type,
            family_members=family_members,
            budget=budget,
            duration_months=duration_months,
            preferred_quality=preferred_quality,
            required_rooms=required_rooms,
            required_appliances=required_appliances,
            preferred_brand=preferred_brand
        )
        return Response(result, status=status.HTTP_200_OK)

    def get(self, request):
        property_type = request.GET.get('property_type', '2bhk')
        family_members = request.GET.get('family_members', '4')
        try:
            budget = float(request.GET.get('budget', 5000.0))
        except (ValueError, TypeError):
            budget = 5000.0
        try:
            duration_months = int(request.GET.get('duration_months', 12))
        except (ValueError, TypeError):
            duration_months = 12
        preferred_quality = request.GET.get('preferred_quality', 'standard')
        preferred_brand = request.GET.get('preferred_brand')

        from .combo_engine import solve_ai_package_recommendation
        result = solve_ai_package_recommendation(
            property_type=property_type,
            family_members=family_members,
            budget=budget,
            duration_months=duration_months,
            preferred_quality=preferred_quality,
            preferred_brand=preferred_brand
        )
        return Response(result, status=status.HTTP_200_OK)


class AiRoomWiseCatalogView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from .combo_engine import get_room_wise_recommendation_catalog
        catalog = get_room_wise_recommendation_catalog()
        return Response(catalog, status=status.HTTP_200_OK)


class AiPropertyTierPackagesView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        try:
            duration_months = int(request.GET.get('duration_months', 3))
        except (ValueError, TypeError):
            duration_months = 3
        try:
            budget_max = float(request.GET.get('budget_max')) if request.GET.get('budget_max') else None
        except (ValueError, TypeError):
            budget_max = None
        preferred_brand = request.GET.get('preferred_brand')
        property_type = request.GET.get('property_type')
        quality_tier = request.GET.get('quality_tier')

        from .combo_engine import generate_property_tier_packages
        packages = generate_property_tier_packages(
            duration_months=duration_months,
            user_budget=budget_max,
            preferred_brand=preferred_brand
        )

        if property_type and property_type != 'all':
            p_clean = property_type.lower().replace(' ', '')
            packages = [p for p in packages if p['property_type'] == p_clean]

        if quality_tier and quality_tier != 'all':
            q_clean = quality_tier.lower().replace(' ', '_')
            packages = [p for p in packages if p['quality_tier'] == q_clean]

        return Response(packages, status=status.HTTP_200_OK)


class AiAdminPackagesTelemetryView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.is_staff or getattr(request.user, 'role', '') in ['admin', 'manager', 'support']):
            return Response({'error': 'Unauthorized. Admin access required.'}, status=status.HTTP_403_FORBIDDEN)

        from .combo_engine import get_admin_packages_telemetry
        data = get_admin_packages_telemetry()
        return Response(data, status=status.HTTP_200_OK)




class AiRecommendationHistoryView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import AiRecommendationHistory
        if getattr(request.user, 'role', '') in ['admin', 'manager']:
            qs = AiRecommendationHistory.objects.all()[:50]
        else:
            qs = AiRecommendationHistory.objects.filter(customer=request.user)[:50]
        
        data = [{
            'id': h.id,
            'bhk_configuration': h.bhk_configuration,
            'property_type': h.property_type,
            'family_size': h.family_size,
            'budget': float(h.budget),
            'quality_tier': h.quality_tier,
            'recommendation_score': h.recommendation_score,
            'recommended_package_id': h.recommended_package_id,
            'recommended_package_details': h.recommended_package_details,
            'recommended_appliance_ids': h.recommended_appliance_ids,
            'monthly_package_price': float(h.monthly_package_price),
            'is_budget_exceeded': h.is_budget_exceeded,
            'exclusion_notes': h.exclusion_notes,
            'customer_selected': h.customer_selected,
            'created_at': h.created_at.isoformat()
        } for h in qs]
        return Response(data, status=status.HTTP_200_OK)


class SavedCustomerPackagesView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import SavedCustomerPackage
        packages = SavedCustomerPackage.objects.filter(customer=request.user, is_active=True)
        data = [{
            'id': p.id,
            'package_title': p.package_title,
            'package_type': p.package_type,
            'property_type': p.property_type,
            'quality_tier': p.quality_tier,
            'items': p.items,
            'total_individual_price': float(p.total_individual_price),
            'bundle_discount_percent': float(p.bundle_discount_percent),
            'final_monthly_price': float(p.final_monthly_price),
            'total_deposit': float(p.total_deposit),
            'duration_months': p.duration_months,
            'converted_to_rental': p.converted_to_rental,
            'created_at': p.created_at.isoformat()
        } for p in packages]
        return Response(data, status=status.HTTP_200_OK)

    def post(self, request):
        from .models import SavedCustomerPackage
        d = request.data
        pkg = SavedCustomerPackage.objects.create(
            customer=request.user,
            package_title=d.get('package_title') or d.get('title') or 'Custom Saved Package',
            package_type=d.get('package_type', 'custom'),
            property_type=d.get('property_type', '2bhk'),
            quality_tier=d.get('quality_tier', 'standard'),
            items=d.get('items', []),
            total_individual_price=float(d.get('total_individual_price', 0.0)),
            bundle_discount_percent=float(d.get('bundle_discount_percent', 0.0)),
            final_monthly_price=float(d.get('final_monthly_price', 0.0)),
            total_deposit=float(d.get('total_deposit', 0.0)),
            duration_months=int(d.get('duration_months', 3))
        )
        return Response({
            'message': 'Package saved successfully to database.',
            'id': pkg.id,
            'package_title': pkg.package_title,
            'final_monthly_price': float(pkg.final_monthly_price)
        }, status=status.HTTP_201_CREATED)

    def delete(self, request, pk=None):
        from .models import SavedCustomerPackage
        try:
            pkg = SavedCustomerPackage.objects.get(pk=pk, customer=request.user)
            pkg.is_active = False
            pkg.save(update_fields=['is_active'])
            return Response({'message': 'Saved package removed.'}, status=status.HTTP_200_OK)
        except SavedCustomerPackage.DoesNotExist:
            return Response({'error': 'Package not found.'}, status=status.HTTP_404_NOT_FOUND)


class TrackCustomerInteractionView(views.APIView):
    """
    Ingests implicit feedback events (views, clicks, wishlists, bookings)
    to update the collaborative filtering interaction matrix.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from .collaborative_filtering import record_interaction
        appliance_id = request.data.get('appliance_id')
        interaction_type = request.data.get('interaction_type', 'view')
        session_key = request.session.session_key or request.data.get('session_key', '')

        if not appliance_id:
            return Response({'error': 'appliance_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user if request.user.is_authenticated else None
        interaction = record_interaction(
            user=user,
            appliance_id=appliance_id,
            interaction_type=interaction_type,
            session_key=session_key
        )

        if not interaction:
            return Response({'error': 'Appliance not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            'status': 'recorded',
            'interaction_id': interaction.id,
            'interaction_type': interaction.interaction_type,
            'weight': interaction.weight
        }, status=status.HTTP_201_CREATED)


class CollaborativeFilteringMetricsView(views.APIView):
    """
    Academic Evaluation Suite for Model 2 (Smart Recommendation Engine):
    Returns Precision@K, Recall@K, and NDCG@K metrics calculated against
    actual subscriber booking conversions.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from .collaborative_filtering import evaluate_recommendations_offline
        metrics = evaluate_recommendations_offline(k_values=[3, 5, 10])
        return Response({
            'status': 'success',
            'model_architecture': 'Hybrid Multi-Factor (Content Capacity/Demographic Rules + Item-Item Cosine Collaborative Filtering)',
            'evaluation_metrics': metrics
        }, status=status.HTTP_200_OK)

