"""
APPLINEX AI SMART HOME COMBO & PACKAGE RECOMMENDATION ENGINE
Dynamic generator for Property-Based Packages (1BHK, 2BHK, 3BHK, 4BHK, Studio, Single Room, Bachelor, Family, Premium Apt, Luxury Home)
across 7 Quality/Pricing Levels (Lite, Basic, Standard, Value, Premium, Ultra Premium, Luxury).
Provides room-wise recommendations, budget-aware AI recommendations with transparent exclusion explanations,
and atomic database-driven checkout.
Uses 100% real database records from Appliance, Category, and ApplianceUnit models.
"""

from decimal import Decimal
import datetime
import calendar
from django.db import transaction
from django.db.models import Q, F
from django.utils import timezone
from apps.appliances.models import Appliance, Category, ApplianceUnit
from apps.rentals.models import Rental

# Helper to find best in-stock appliance matching criteria and quality tier
def find_appliance(category_slugs, query_keywords=None, exclude_ids=None, quality_tier='standard', preferred_brand=None):
    if not isinstance(category_slugs, list):
        category_slugs = [category_slugs]
        
    qs = Appliance.objects.filter(
        category__slug__in=category_slugs,
        status='available'
    ).select_related('category')
    
    if exclude_ids:
        qs = qs.exclude(id__in=exclude_ids)
        
    if preferred_brand and preferred_brand != 'all':
        brand_match = qs.filter(brand__icontains=preferred_brand)
        if brand_match.exists():
            qs = brand_match
            
    if query_keywords:
        for kw in query_keywords:
            qs_kw = qs.filter(
                Q(name__icontains=kw) | 
                Q(subcategory__icontains=kw) | 
                Q(appliance_type__icontains=kw) |
                Q(capacity__icontains=kw)
            )
            if qs_kw.exists():
                qs = qs_kw
                break

    # Prioritize items with units in warehouse
    unit_backed = qs.filter(units__status='available').distinct()
    pool = unit_backed if unit_backed.exists() else qs

    if not pool.exists():
        # Fallback to any available appliance in category
        pool = Appliance.objects.filter(category__slug__in=category_slugs, status='available')
        if not pool.exists():
            return None

    # Quality Tier price & specification sorting
    tier_lower = (quality_tier or 'standard').lower()
    if tier_lower in ['lite', 'basic']:
        # Sort lowest monthly price first
        app = pool.order_by('monthly_price', '-rating').first()
    elif tier_lower in ['standard', 'value']:
        # Balanced: featured & high rating
        app = pool.order_by('-featured', '-rating', 'monthly_price').first()
    elif tier_lower in ['premium', 'ultra_premium', 'luxury']:
        # High-end: highest capacity/features & premium pricing
        app = pool.order_by('-monthly_price', '-rating').first()
    else:
        app = pool.order_by('-featured', '-rating', 'monthly_price').first()
        
    return app

def calculate_package_financials(items, duration_months=3):
    """
    Calculates dynamic package pricing:
    Package Monthly Price = Sum of (Product Monthly Rental Price x Quantity)
    Bundle Discount Tier:
      - 2 items: 8%
      - 3-4 items: 12%
      - 5-6 items: 15%
      - 7+ items: 18%
    Duration Discount Tier:
      - 6+ months: +3%
      - 12+ months: +5%
      - 24+ months: +8%
    Deposit = Sum of (Product Security Deposit x Quantity), with 15% bundle waiver for combos >= 3 items.
    """
    total_individual_price = Decimal('0.00')
    total_deposit = Decimal('0.00')
    processed_items = []
    
    total_item_count = sum(item.get('quantity', 1) for item in items)
    
    if total_item_count >= 7:
        base_bundle_discount = Decimal('18.0')
    elif total_item_count >= 5:
        base_bundle_discount = Decimal('15.0')
    elif total_item_count >= 3:
        base_bundle_discount = Decimal('12.0')
    elif total_item_count >= 2:
        base_bundle_discount = Decimal('8.0')
    else:
        base_bundle_discount = Decimal('0.0')

    duration_bonus = Decimal('0.0')
    if duration_months >= 24:
        duration_bonus = Decimal('8.0')
    elif duration_months >= 12:
        duration_bonus = Decimal('5.0')
    elif duration_months >= 6:
        duration_bonus = Decimal('3.0')
        
    total_discount_percent = min(base_bundle_discount + duration_bonus, Decimal('25.0'))
    
    for item in items:
        app = item['appliance']
        qty = int(item.get('quantity', 1))
        unit_price = Decimal(str(app.monthly_price if hasattr(app, 'monthly_price') else app.get('monthly_price', 0)))
        unit_deposit = Decimal(str(app.security_deposit if hasattr(app, 'security_deposit') else app.get('security_deposit', 1000)))
        
        subtotal_price = unit_price * qty
        subtotal_deposit = unit_deposit * qty
        
        total_individual_price += subtotal_price
        total_deposit += subtotal_deposit
        
        # Check stock in warehouse
        if hasattr(app, 'units'):
            avail_units = app.units.filter(status='available').count()
            condition_str = app.units.first().condition if app.units.exists() else 'pristine'
        else:
            avail_units = app.get('available_units_count', 5)
            condition_str = 'pristine'

        processed_items.append({
            'appliance_id': app.id if hasattr(app, 'id') else app.get('id'),
            'name': app.name if hasattr(app, 'name') else app.get('name'),
            'brand': app.brand if hasattr(app, 'brand') else app.get('brand'),
            'model_number': app.model_number if hasattr(app, 'model_number') else app.get('model_number', ''),
            'category_name': app.category.name if hasattr(app, 'category') and hasattr(app.category, 'name') else (app.get('category', {}).get('name') if isinstance(app.get('category'), dict) else ''),
            'category_slug': app.category.slug if hasattr(app, 'category') and hasattr(app.category, 'slug') else (app.get('category', {}).get('slug') if isinstance(app.get('category'), dict) else ''),
            'image_url': app.display_image if hasattr(app, 'display_image') else (app.get('image_url') or app.get('display_image', '')),
            'quantity': qty,
            'quantity_label': f"X{qty}",
            'unit_monthly_price': float(unit_price),
            'subtotal_price': float(subtotal_price),
            'unit_deposit': float(unit_deposit),
            'subtotal_deposit': float(subtotal_deposit),
            'energy_rating': app.energy_rating if hasattr(app, 'energy_rating') else app.get('energy_rating', '5 Star'),
            'capacity': app.capacity if hasattr(app, 'capacity') else app.get('capacity', ''),
            'condition': condition_str.replace('_', ' ').title(),
            'in_stock': avail_units >= qty,
            'available_units': avail_units
        })
        
    bundle_discount_amount = (total_individual_price * (total_discount_percent / Decimal('100.0'))).quantize(Decimal('0.01'))
    final_monthly_price = (total_individual_price - bundle_discount_amount).quantize(Decimal('0.01'))
    
    quarterly_price = (final_monthly_price * Decimal('3') * Decimal('0.95')).quantize(Decimal('0.01'))
    annual_price = (final_monthly_price * Decimal('12') * Decimal('0.88')).quantize(Decimal('0.01'))
    
    # Bundle deposit benefit (15% waiver for packages >= 3 items)
    effective_deposit = (total_deposit * Decimal('0.85')).quantize(Decimal('0.01')) if total_item_count >= 3 else total_deposit
    
    customer_savings_monthly = bundle_discount_amount
    customer_savings_annual = (customer_savings_monthly * Decimal('12') + (final_monthly_price * Decimal('12') * Decimal('0.12'))).quantize(Decimal('0.01'))
    
    return {
        'items': processed_items,
        'item_count': total_item_count,
        'total_individual_price': float(total_individual_price),
        'bundle_discount_percent': float(total_discount_percent),
        'bundle_discount_amount': float(bundle_discount_amount),
        'final_monthly_price': float(final_monthly_price),
        'quarterly_price': float(quarterly_price),
        'annual_price': float(annual_price),
        'total_deposit': float(effective_deposit),
        'original_deposit': float(total_deposit),
        'customer_savings_monthly': float(customer_savings_monthly),
        'customer_savings_annual': float(customer_savings_annual),
        'duration_months': duration_months
    }

def build_package_from_recipe(recipe, duration_months=3, user_budget=None, preferred_brand=None):
    """
    Builds a complete package from a dynamic recipe dictionary.
    Queries actual database products.
    """
    items = []
    used_appliance_ids = []
    tier = recipe.get('quality_tier', 'standard')
    
    for slot in recipe['slots']:
        qty = slot.get('quantity', 1)
        cats = slot['category_slugs']
        kws = slot.get('keywords', [])
        app = find_appliance(
            cats, 
            query_keywords=kws, 
            exclude_ids=used_appliance_ids, 
            quality_tier=tier,
            preferred_brand=preferred_brand
        )
        if app:
            used_appliance_ids.append(app.id)
            items.append({
                'appliance': app,
                'quantity': qty
            })
            
    if not items:
        return None
        
    financials = calculate_package_financials(items, duration_months=duration_months)
    
    # Calculate Base Compatibility Score
    tier_scores = {
        'lite': 92.0,
        'basic': 93.5,
        'standard': 96.0,
        'value': 97.0,
        'premium': 98.0,
        'ultra_premium': 98.5,
        'luxury': 99.0
    }
    base_score = tier_scores.get(tier, 95.0)
    
    # Budget adherence adjustment
    is_budget_fit = True
    budget_delta = 0.0
    if user_budget and user_budget > 0:
        budget_delta = financials['final_monthly_price'] - user_budget
        if financials['final_monthly_price'] <= user_budget:
            base_score = min(99.0, base_score + 2.0)
            is_budget_fit = True
        else:
            diff_ratio = (financials['final_monthly_price'] - user_budget) / user_budget
            base_score = max(75.0, base_score - (diff_ratio * 25.0))
            is_budget_fit = False

    collage_images = []
    for it in financials['items']:
        collage_images.append({
            'appliance_id': it['appliance_id'],
            'image_url': it['image_url'],
            'name': it['name'],
            'brand': it['brand'],
            'quantity_label': it['quantity_label'],
            'quantity': it['quantity'],
            'unit_price': it['unit_monthly_price'],
            'condition': it['condition'],
            'in_stock': it['in_stock']
        })
        
    return {
        'id': recipe['id'],
        'title': recipe['title'],
        'package_type': recipe.get('package_type', 'property'),
        'property_type': recipe.get('property_type', '2bhk'),
        'quality_tier': tier,
        'category_tag': recipe.get('category_tag', recipe.get('property_type', '2bhk')),
        'badge': recipe.get('badge', f"{tier.replace('_', ' ').title()} Tier"),
        'description': recipe.get('description', ''),
        'target_apartment': recipe.get('target_apartment', '2BHK'),
        'target_occupants': recipe.get('target_occupants', '2-4'),
        'compatibility_score': round(base_score, 1),
        'is_budget_fit': is_budget_fit,
        'budget_delta': round(budget_delta, 2),
        'compatibility_reasons': recipe.get('reasons', [
            f"Optimized for {recipe.get('target_apartment', 'home')} layout and {recipe.get('target_occupants', 'family')} capacity",
            f"Quality tier: {tier.replace('_', ' ').title()} grade with verified warehouse units",
            "Full free maintenance, doorstep setup, and free annual relocation included"
        ]),
        'financials': financials,
        'collage_images': collage_images
    }


# =========================================================================
# COMPREHENSIVE PROPERTY TIER RECIPES (10 Property Types x 7 Quality Tiers)
# Dynamically pulls actual products from database
# =========================================================================

PROPERTY_TYPES_CONFIG = [
    {'id': '1bhk', 'name': '1 BHK Packages', 'apartment': '1 BHK', 'occupants': '1-2 People'},
    {'id': '2bhk', 'name': '2 BHK Packages', 'apartment': '2 BHK', 'occupants': '3-4 People'},
    {'id': '3bhk', 'name': '3 BHK Packages', 'apartment': '3 BHK', 'occupants': '4-6 People'},
    {'id': '4bhk', 'name': '4 BHK Packages', 'apartment': '4 BHK / Villa', 'occupants': '5-8 People'},
    {'id': 'studio', 'name': 'Studio Apartment Packages', 'apartment': 'Studio', 'occupants': '1 Person'},
    {'id': 'single_room', 'name': 'Single Room Packages', 'apartment': 'Single Room / PG', 'occupants': '1 Person'},
    {'id': 'bachelor', 'name': 'Bachelor Packages', 'apartment': 'Bachelor Pad', 'occupants': '1-2 Bachelors'},
    {'id': 'family', 'name': 'Family Packages', 'apartment': 'Family Home', 'occupants': '4+ People'},
    {'id': 'premium_apt', 'name': 'Premium Apartment Packages', 'apartment': 'Premium Apartment', 'occupants': '3-5 People'},
    {'id': 'luxury_home', 'name': 'Luxury Home Packages', 'apartment': 'Luxury Villa / Penthouse', 'occupants': '4-8 People'},
]

TIER_SLOT_BLUEPRINTS = {
    '1bhk': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed', 'Space-Saver'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door', '190'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['2-Door', 'Wardrobe'], 'quantity': 1}
        ],
        'basic': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load'], 'quantity': 1},
            {'category_slugs': ['fans'], 'keywords': ['Ceiling Fan', 'BLDC'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed', 'Double Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater', 'Felix', 'Henry'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Coffee Table', 'Centre Table'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '240'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'value': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['2-Seater', '3-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.0 Ton', '1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed', 'Aurora'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['3-Door', 'Wardrobe'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['TV Unit', 'Entertainment'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton', 'Inverter'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', 'Frost Free'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', 'Inverter'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['50', '55'], 'quantity': 1},
            {'category_slugs': ['microwaves-ovens'], 'keywords': ['Convection'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'ultra_premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed', 'Grandeur'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater', 'Sectional'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['TV Unit'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55', '4K'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', 'Side by Side'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['vacuum-cleaners'], 'keywords': ['Robot Vacuum'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Dressing Table'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater', 'L-Shaped'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Barney', 'Recliner'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65', '4K'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    '2bhk': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load', 'Front Load'], 'quantity': 1}
        ],
        'basic': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '240'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load'], 'quantity': 1},
            {'category_slugs': ['fans'], 'keywords': ['Ceiling Fan'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['32', '43'], 'quantity': 1}
        ],
        'standard': [
            # 2BHK FAMILY COMFORT (Official reference configuration)
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '260'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', '7'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton', 'Inverter'], 'quantity': 2},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43', '50'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'value': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['TV Unit'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '340'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['microwaves-ovens'], 'keywords': ['Convection'], 'quantity': 1}
        ],
        'ultra_premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55', '65'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Barney', 'Recliner'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['air-conditioners'], 'keywords': ['2.0 Ton', '2 Ton'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['vacuum-cleaners'], 'keywords': ['Robot Vacuum'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    '3bhk': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', 'Top Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1}
        ],
        'basic': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 3},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '260'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['fans'], 'keywords': ['Ceiling Fan'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '340'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['50', '55'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'value': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 3},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '340'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', '8'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 3},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['TV Unit'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', '8'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1}
        ],
        'ultra_premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 3},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Barney', 'Recliner'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Recliner'], 'quantity': 2},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['air-conditioners'], 'keywords': ['2.0 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['vacuum-cleaners'], 'keywords': ['Robot Vacuum'], 'quantity': 1},
            {'category_slugs': ['air-purifiers'], 'keywords': ['HEPA'], 'quantity': 2},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    '4bhk': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 3},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', '8'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['50'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 3},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 4},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '340'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load', '8'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 4},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 3},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 4},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4},
            {'category_slugs': ['air-conditioners'], 'keywords': ['2.0 Ton'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Barney', 'Recliner'], 'quantity': 2},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['vacuum-cleaners'], 'keywords': ['Robot Vacuum'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    'studio': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Wardrobe'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['2-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.0 Ton', '1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['50'], 'quantity': 1},
            {'category_slugs': ['microwaves-ovens'], 'keywords': ['Convection'], 'quantity': 1}
        ]
    },
    'single_room': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door', 'Mini'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['study-office-furniture'], 'keywords': ['Study Table'], 'quantity': 1},
            {'category_slugs': ['study-office-furniture'], 'keywords': ['Office Chair'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.0 Ton'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['32', '43'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door'], 'quantity': 1}
        ]
    },
    'bachelor': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Single Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Top Load'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['50', '55'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1}
        ]
    },
    'family': {
        'lite': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Single Bed'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1}
        ],
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['43', '50'], 'quantity': 1},
            {'category_slugs': ['ro-dispensers'], 'keywords': ['RO'], 'quantity': 1}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Double Bed'], 'quantity': 2},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Recliner'], 'quantity': 2},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    'premium_apt': {
        'standard': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['3-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '4-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Double Door', '340'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Front Load'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2}
        ],
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 1},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55', '65'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 2},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Recliner'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 3},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    },
    'luxury_home': {
        'premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['Hudson', '5-Seater'], 'quantity': 1},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4}
        ],
        'ultra_premium': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 2},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 2},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Recliner'], 'quantity': 2},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ],
        'luxury': [
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['King Bed'], 'quantity': 3},
            {'category_slugs': ['bedroom-essentials'], 'keywords': ['Queen Bed'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Prestige', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['living-room'], 'keywords': ['Recliner'], 'quantity': 2},
            {'category_slugs': ['dining-furniture'], 'keywords': ['Dining Table', '6-Seater'], 'quantity': 1},
            {'category_slugs': ['refrigerators'], 'keywords': ['Side by Side'], 'quantity': 1},
            {'category_slugs': ['dishwashers'], 'keywords': ['Dishwasher'], 'quantity': 1},
            {'category_slugs': ['washing-machines'], 'keywords': ['Washer Dryer'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['65'], 'quantity': 1},
            {'category_slugs': ['smart-tvs'], 'keywords': ['55'], 'quantity': 1},
            {'category_slugs': ['soundbars-audio'], 'keywords': ['Soundbar'], 'quantity': 1},
            {'category_slugs': ['vacuum-cleaners'], 'keywords': ['Robot Vacuum'], 'quantity': 1},
            {'category_slugs': ['air-conditioners'], 'keywords': ['1.5 Ton'], 'quantity': 4},
            {'category_slugs': ['air-conditioners'], 'keywords': ['2.0 Ton'], 'quantity': 1},
            {'category_slugs': ['inverters-power'], 'keywords': ['Inverter'], 'quantity': 1}
        ]
    }
}


def generate_property_tier_packages(duration_months=3, user_budget=None, preferred_brand=None):
    """
    Generates all dynamic property-based packages across all quality tiers.
    10 Property Categories x 7 Quality Tiers.
    """
    packages = []
    
    for prop in PROPERTY_TYPES_CONFIG:
        p_id = prop['id']
        p_name = prop['name']
        p_apt = prop['apartment']
        p_occ = prop['occupants']
        
        blueprints = TIER_SLOT_BLUEPRINTS.get(p_id, TIER_SLOT_BLUEPRINTS.get('2bhk', {}))
        
        # Ensure all requested tiers exist (Lite, Basic, Standard, Value, Premium, Ultra Premium, Luxury)
        for tier_key in ['lite', 'basic', 'standard', 'value', 'premium', 'ultra_premium', 'luxury']:
            slots = blueprints.get(tier_key)
            if not slots:
                # If specific tier not distinct, interpolate from nearest tier
                if tier_key == 'basic' and 'lite' in blueprints:
                    slots = blueprints['lite']
                elif tier_key == 'value' and 'standard' in blueprints:
                    slots = blueprints['standard']
                elif tier_key == 'ultra_premium' and 'premium' in blueprints:
                    slots = blueprints['premium']
                else:
                    slots = blueprints.get('standard') or blueprints.get('premium')
                    
            if not slots:
                continue

            tier_title = tier_key.replace('_', ' ').title()
            pkg_recipe = {
                'id': f"{p_id}_{tier_key}",
                'title': f"{p_apt} {tier_title} Package",
                'package_type': 'property',
                'property_type': p_id,
                'quality_tier': tier_key,
                'badge': f"{tier_title} Tier",
                'target_apartment': p_apt,
                'target_occupants': p_occ,
                'description': f"Dynamic {tier_title}-grade furniture and appliance setup engineered for {p_apt}. Verified warehouse inventory.",
                'slots': slots
            }
            
            pkg = build_package_from_recipe(pkg_recipe, duration_months=duration_months, user_budget=user_budget, preferred_brand=preferred_brand)
            if pkg:
                packages.append(pkg)
                
    return packages


def generate_all_packages(
    apartment_size='2bhk',
    occupants='3-4',
    lifestyle='family',
    season='none',
    budget_max=None,
    duration_months=3,
    sort_by='best_match'
):
    """
    Wrapper for Section 2 apartment-wise packages and lifestyle packages.
    """
    pkgs = generate_property_tier_packages(duration_months=duration_months, user_budget=budget_max)
    
    if apartment_size and apartment_size != 'all':
        apt_clean = apartment_size.lower().replace(' ', '')
        filtered = [p for p in pkgs if p['property_type'] == apt_clean]
        if filtered:
            pkgs = filtered

    if sort_by == 'price_low_high':
        pkgs.sort(key=lambda x: x['financials']['final_monthly_price'])
    elif sort_by == 'price_high_low':
        pkgs.sort(key=lambda x: x['financials']['final_monthly_price'], reverse=True)
    elif sort_by == 'best_match':
        pkgs.sort(key=lambda x: x.get('compatibility_score', 95.0), reverse=True)

    return {
        'packages': pkgs,
        'count': len(pkgs),
        'apartment_size': apartment_size,
        'duration_months': duration_months
    }



# =========================================================================
# AI RECOMMENDATION ENGINE (Budget Solver & Transparent Exclusion Analysis)
# =========================================================================

def solve_ai_package_recommendation(
    property_type='2bhk',
    family_members='4',
    budget=5000.0,
    duration_months=12,
    preferred_quality='standard',
    required_rooms=None,
    required_appliances=None,
    preferred_brand=None
):
    """
    Solves Section 5:
    Recommends the best matching package for the user's requirements.
    If the requested tier exceeds budget, recommends the closest affordable alternative
    and explicitly lists what is excluded to meet the budget, along with upgrade options!
    """
    prop_clean = (property_type or '2bhk').lower().replace(' ', '')
    tier_clean = (preferred_quality or 'standard').lower()
    user_budget = float(budget or 0)
    
    # 1. Generate all packages for this property type
    all_packages = generate_property_tier_packages(
        duration_months=duration_months,
        user_budget=user_budget,
        preferred_brand=preferred_brand
    )
    
    prop_packages = [p for p in all_packages if p['property_type'] == prop_clean]
    if not prop_packages:
        prop_packages = [p for p in all_packages if p['property_type'] == '2bhk']

    # 2. Find customer's preferred tier package
    preferred_pkg = next((p for p in prop_packages if p['quality_tier'] == tier_clean), prop_packages[0])
    
    pref_monthly = preferred_pkg['financials']['final_monthly_price']
    
    # Check if preferred package fits budget
    if user_budget <= 0 or pref_monthly <= user_budget:
        # Within budget!
        recommended_pkg = preferred_pkg
        budget_status = 'within_budget'
        budget_surplus = user_budget - pref_monthly if user_budget > 0 else 0
        exclusion_notes = []
        explanation_text = f"Your target budget of ₹{user_budget:,.0f}/mo comfortably covers the {preferred_pkg['title']} (₹{pref_monthly:,.0f}/mo) with all required {tier_clean.title()} grade furniture and appliances included."
        upgrade_alternative = None
    else:
        # Budget exceeded! Find closest affordable tier combination
        budget_status = 'budget_exceeded'
        deficit = pref_monthly - user_budget
        
        # Sort packages of this property type by monthly price ascending
        affordable_candidates = [p for p in prop_packages if p['financials']['final_monthly_price'] <= user_budget]
        
        if affordable_candidates:
            # Pick highest tier that fits budget
            recommended_pkg = max(affordable_candidates, key=lambda p: p['financials']['final_monthly_price'])
        else:
            # If even lowest tier exceeds, recommend lowest tier (Lite)
            recommended_pkg = min(prop_packages, key=lambda p: p['financials']['final_monthly_price'])

        rec_monthly = recommended_pkg['financials']['final_monthly_price']
        
        # Identify excluded products between preferred and recommended package
        pref_item_names = set(it['name'] for it in preferred_pkg['financials']['items'])
        rec_item_names = set(it['name'] for it in recommended_pkg['financials']['items'])
        excluded_items = list(pref_item_names - rec_item_names)
        
        if not excluded_items and pref_monthly > rec_monthly:
            excluded_items = ["Upgraded high-capacity models / additional room AC"]
            
        exclusion_notes = excluded_items
        upgrade_needed = pref_monthly - rec_monthly
        
        explanation_text = (
            f"Your specified monthly budget of ₹{user_budget:,.0f}/mo is below the {preferred_pkg['title']} (₹{pref_monthly:,.0f}/mo). "
            f"Our AI engine has generated the closest affordable combination: {recommended_pkg['title']} at ₹{rec_monthly:,.0f}/mo, "
            f"prioritizing essential bedroom, kitchen, and laundry necessities. "
            f"To stay within budget, {len(excluded_items)} non-essential luxury items have been excluded: {', '.join(excluded_items[:3])}. "
            f"(Upgrade to {preferred_pkg['quality_tier'].title()} available for +₹{upgrade_needed:,.0f}/mo)."
        )
        
        upgrade_alternative = {
            'package': preferred_pkg,
            'price_difference': round(upgrade_needed, 2)
        }

    # Log to CustomerPreferenceLog
    try:
        from apps.ai_engine.models import CustomerPreferenceLog, PackageRentalAnalytics
        log = CustomerPreferenceLog.objects.create(
            bhk_type=prop_clean,
            family_members=str(family_members),
            budget=Decimal(str(user_budget)),
            rental_duration=duration_months,
            preferred_quality=tier_clean,
            required_rooms=required_rooms or [],
            required_appliances=required_appliances or [],
            recommended_package_id=recommended_pkg['id'],
            is_budget_exceeded=(budget_status == 'budget_exceeded'),
            budget_exclusion_notes=explanation_text
        )
        
        # Track analytics
        analytics, _ = PackageRentalAnalytics.objects.get_or_create(
            package_code=recommended_pkg['id'],
            defaults={
                'package_title': recommended_pkg['title'],
                'property_type': prop_clean,
                'quality_tier': recommended_pkg['quality_tier']
            }
        )
        analytics.times_recommended = F('times_recommended') + 1
        analytics.save(update_fields=['times_recommended'])
    except Exception as e:
        print("[ANALYTICS] Preference logging skipped:", e)

    return {
        'recommended_package': recommended_pkg,
        'alternative_tiers': [p for p in prop_packages if p['id'] != recommended_pkg['id']],
        'budget_status': budget_status,
        'explanation_text': explanation_text,
        'exclusion_notes': exclusion_notes,
        'upgrade_alternative': upgrade_alternative,
        'user_budget': user_budget,
        'duration_months': duration_months
    }


# =========================================================================
# ROOM-WISE SPECIFICATION CATALOG (Section 3)
# =========================================================================

def get_room_wise_recommendation_catalog():
    """
    Returns available database products organized strictly by the 6 rooms in Section 3:
    1. Living Room (2-seater, 3-seater, 5-seater, 6-seater, centre table, TV unit, television, shoe rack, bookshelf)
    2. Bedroom (Single bed, Queen bed, King bed, mattress, wardrobe, dressing table, bedside table, study table)
    3. Kitchen (Refrigerator, microwave oven, water purifier, dining table, dining chairs, kitchen storage rack)
    4. Utility Area (Washing machine, iron box, vacuum cleaner, water heater, clothes drying stand)
    5. Work From Home (Office chair, computer table, study table, bookshelf)
    6. Additional Appliances (Air conditioner, air cooler, air purifier, television, dishwasher, geyser, inverter)
    """
    room_specs = {
        'living_room': {
            'label': 'Living Room',
            'categories': ['smart-tvs', 'air-conditioners', 'air-coolers', 'air-purifiers'],
            'description': 'Smart TVs, Split Inverter ACs, Air Coolers & Air Purifiers'
        },
        'bedroom': {
            'label': 'Bedroom',
            'categories': ['air-conditioners', 'air-coolers', 'air-purifiers'],
            'description': 'Silent Inverter ACs, Tower Air Coolers & Air Purifiers'
        },
        'kitchen': {
            'label': 'Kitchen',
            'categories': ['refrigerators', 'microwaves-ovens', 'ro-dispensers', 'dishwashers', 'small-kitchen'],
            'description': 'Fridges, Microwave Ovens, Water Purifiers, Dishwashers & Small Kitchen Appliances'
        },
        'utility': {
            'label': 'Utility Area',
            'categories': ['washing-machines'],
            'description': 'Smart Inverter Washing Machines & Dryers'
        },
        'wfh': {
            'label': 'Work From Home',
            'categories': ['smart-tvs', 'air-purifiers', 'air-conditioners'],
            'description': 'Smart TVs / Monitors, Silent Air Conditioners & Air Purifiers'
        },
        'additional_appliances': {
            'label': 'Additional Appliances',
            'categories': ['air-conditioners', 'air-coolers', 'air-purifiers', 'smart-tvs', 'dishwashers', 'small-kitchen'],
            'description': 'Inverter ACs, Coolers, Purifiers, Dishwashers & Small Kitchen Appliances'
        }
    }

    catalog = {}
    for room_key, meta in room_specs.items():
        qs = Appliance.objects.filter(
            category__slug__in=meta['categories'],
            status='available'
        ).select_related('category').order_by('-featured', '-rating')[:25]
        
        items = []
        for app in qs:
            avail_units = app.units.filter(status='available').count() if hasattr(app, 'units') else 5
            items.append({
                'id': app.id,
                'name': app.name,
                'brand': app.brand,
                'model_number': app.model_number,
                'category_name': app.category.name,
                'category_slug': app.category.slug,
                'subcategory': app.subcategory or app.appliance_type,
                'monthly_price': float(app.monthly_price),
                'security_deposit': float(app.security_deposit),
                'display_image': app.display_image,
                'rating': float(app.rating),
                'energy_rating': app.energy_rating,
                'capacity': app.capacity,
                'in_stock': avail_units > 0,
                'available_units': avail_units
            })
        catalog[room_key] = {
            'label': meta['label'],
            'description': meta['description'],
            'items': items
        }
        
    return catalog


# =========================================================================
# RECALCULATE & ATOMIC CHECKOUT SERVICES
# =========================================================================

def recalculate_custom_package(raw_items, duration_months=3):
    """
    Accepts raw_items: [{'appliance_id': 12, 'quantity': 2}, ...]
    Validates stock from SQLite and recalculates exact pricing.
    """
    items_to_calc = []
    out_of_stock_warnings = []
    
    for raw in raw_items:
        app_id = raw.get('appliance_id')
        qty = int(raw.get('quantity', 1))
        if qty <= 0:
            continue
        try:
            app = Appliance.objects.get(id=app_id)
            avail = app.units.filter(status='available').count()
            if avail < qty:
                out_of_stock_warnings.append(f"{app.name}: requested {qty}, only {avail} available in warehouse")
            items_to_calc.append({
                'appliance': app,
                'quantity': qty
            })
        except Appliance.DoesNotExist:
            continue
            
    if not items_to_calc:
        return {'error': 'No valid appliances provided'}
        
    financials = calculate_package_financials(items_to_calc, duration_months=duration_months)
    
    collage_images = []
    for it in financials['items']:
        collage_images.append({
            'appliance_id': it['appliance_id'],
            'image_url': it['image_url'],
            'name': it['name'],
            'brand': it['brand'],
            'quantity_label': it['quantity_label'],
            'quantity': it['quantity'],
            'unit_price': it['unit_monthly_price'],
            'condition': it['condition'],
            'in_stock': it['in_stock']
        })
        
    return {
        'financials': financials,
        'collage_images': collage_images,
        'warnings': out_of_stock_warnings
    }

def checkout_package_rentals(user, package_data):
    """
    Creates batch rental bookings in an atomic database transaction.
    """
    raw_items = package_data.get('items', [])
    duration_months = int(package_data.get('duration_months', 3))
    delivery_address = package_data.get('delivery_address', '123 Smart Living Blvd')
    delivery_phone = package_data.get('delivery_phone', '9876543210')
    delivery_city = package_data.get('delivery_city', 'Bangalore')
    delivery_pincode = package_data.get('delivery_pincode', '560001')
    delivery_date_slot = package_data.get('delivery_date_slot', 'Tomorrow, 9 AM - 1 PM')
    damage_protection_opt_in = bool(package_data.get('damage_protection_opt_in', True))
    package_title = package_data.get('package_title', 'Smart Home Package')
    
    if not raw_items:
        raise ValueError("Cannot checkout an empty package.")
        
    recalculated = recalculate_custom_package(raw_items, duration_months=duration_months)
    if 'error' in recalculated:
        raise ValueError(recalculated['error'])
        
    financials = recalculated['financials']
    discount_pct = financials['bundle_discount_percent']
    
    start_date = datetime.date.today()
    year = start_date.year + (start_date.month + duration_months - 1) // 12
    month = (start_date.month + duration_months - 1) % 12 + 1
    day = min(start_date.day, calendar.monthrange(year, month)[1])
    end_date = datetime.date(year, month, day)
    
    package_group_id = f"APX-PKG-{datetime.date.today().strftime('%Y%m%d')}-{user.id}"
    created_rentals = []
    
    with transaction.atomic():
        for item in financials['items']:
            app_id = item['appliance_id']
            qty = item['quantity']
            app = Appliance.objects.get(id=app_id)
            
            available_units = list(app.units.filter(status='available')[:qty])
            
            for i in range(qty):
                assigned_unit = available_units[i] if i < len(available_units) else None
                if assigned_unit:
                    assigned_unit.status = 'reserved'
                    assigned_unit.save(update_fields=['status'])
                    
                unit_monthly = Decimal(str(item['unit_monthly_price']))
                effective_rate = (unit_monthly * (Decimal('1.0') - (Decimal(str(discount_pct)) / Decimal('100.0')))).quantize(Decimal('0.01'))
                unit_deposit = Decimal(str(item['unit_deposit']))
                damage_fee = Decimal('99.00') if damage_protection_opt_in else Decimal('0.00')
                upfront_due = effective_rate + unit_deposit + damage_fee
                contract_total = (effective_rate * Decimal(str(duration_months))) + unit_deposit + damage_fee
                
                rental = Rental.objects.create(
                    customer=user,
                    appliance=app,
                    assigned_unit=assigned_unit,
                    duration_months=duration_months,
                    start_date=start_date,
                    end_date=end_date,
                    monthly_rate=effective_rate,
                    discount_percent=Decimal(str(discount_pct)),
                    first_month_rent=effective_rate,
                    security_deposit=unit_deposit,
                    delivery_fee=Decimal('0.00'),
                    damage_protection_opt_in=damage_protection_opt_in,
                    damage_protection_fee=damage_fee,
                    upfront_total_paid=upfront_due,
                    subtotal=contract_total,
                    total_amount=contract_total,
                    delivery_address=delivery_address,
                    delivery_phone=delivery_phone,
                    delivery_city=delivery_city,
                    delivery_pincode=delivery_pincode,
                    delivery_date_slot=delivery_date_slot,
                    status='pending',
                    notes=f"Part of {package_title} [{package_group_id}]",
                    kyc_status='verified' if getattr(user, 'kyc_status', '') == 'verified' else 'pending'
                )
                created_rentals.append(rental)
                
        # Update analytics
        try:
            from apps.ai_engine.models import PackageRentalAnalytics
            pkg_code = package_data.get('package_id', 'custom_package')
            analytics, _ = PackageRentalAnalytics.objects.get_or_create(
                package_code=pkg_code,
                defaults={'package_title': package_title, 'property_type': 'custom', 'quality_tier': 'standard'}
            )
            analytics.times_rented = F('times_rented') + 1
            analytics.total_revenue = F('total_revenue') + Decimal(str(financials['final_monthly_price']))
            analytics.last_rented_at = timezone.now()
            analytics.save(update_fields=['times_rented', 'total_revenue', 'last_rented_at'])
        except Exception as e:
            print("[ANALYTICS] Analytics update skipped:", e)

    return {
        'package_group_id': package_group_id,
        'rentals_count': len(created_rentals),
        'rental_ids': [r.rental_id for r in created_rentals],
        'financials': financials,
        'message': f"Successfully booked {len(created_rentals)} appliances as part of your Smart Home Package!"
    }


# =========================================================================
# ADMIN DASHBOARD TELEMETRY & ANALYTICS API (Section 12)
# =========================================================================

def get_admin_packages_telemetry():
    """
    Returns complete telemetry for Section 12 Admin Dashboard:
    - View generated packages
    - Monitor package popularity
    - Manage package rules
    - Track product stock
    - View customer preferences
    - Analyze most frequently rented combinations
    """
    from apps.ai_engine.models import PackageRule, PackageRentalAnalytics, CustomerPreferenceLog
    from django.db.models import Sum, Count, Avg

    # 1. KPI summary
    total_revenue_agg = PackageRentalAnalytics.objects.aggregate(Sum('total_revenue'))['total_revenue__sum'] or 0.00
    total_rented_agg = PackageRentalAnalytics.objects.aggregate(Sum('times_rented'))['times_rented__sum'] or 0
    total_recs_agg = PackageRentalAnalytics.objects.aggregate(Sum('times_recommended'))['times_recommended__sum'] or 0

    # 2. Popularity table
    popularity_records = list(PackageRentalAnalytics.objects.all().values(
        'package_code', 'package_title', 'property_type', 'quality_tier',
        'times_recommended', 'times_customized', 'times_rented', 'total_revenue', 'last_rented_at'
    )[:15])

    # 3. Stock Health by Package Category
    categories_stock = []
    cat_slugs = [
        'bedroom-essentials', 'living-room', 'refrigerators', 'washing-machines',
        'air-conditioners', 'smart-tvs', 'dining-furniture', 'study-office-furniture',
        'dishwashers', 'ro-dispensers', 'inverters-power'
    ]
    for cslug in cat_slugs:
        cat = Category.objects.filter(slug=cslug).first()
        if cat:
            total_apps = cat.appliances.count()
            total_units = ApplianceUnit.objects.filter(appliance__category=cat).count()
            avail_units = ApplianceUnit.objects.filter(appliance__category=cat, status='available').count()
            rented_units = ApplianceUnit.objects.filter(appliance__category=cat, status='rented').count()
            categories_stock.append({
                'category_name': cat.name,
                'category_slug': cslug,
                'total_models': total_apps,
                'total_warehouse_units': total_units,
                'available_units': avail_units,
                'rented_units': rented_units,
                'utilization_rate': round((rented_units / total_units * 100), 1) if total_units > 0 else 0
            })

    # 4. Customer Preferences Distribution
    pref_bhk_dist = list(CustomerPreferenceLog.objects.values('bhk_type').annotate(count=Count('id')).order_by('-count'))
    pref_quality_dist = list(CustomerPreferenceLog.objects.values('preferred_quality').annotate(count=Count('id')).order_by('-count'))
    budget_exceeded_count = CustomerPreferenceLog.objects.filter(is_budget_exceeded=True).count()
    total_preferences = CustomerPreferenceLog.objects.count()

    # 5. Package Rules
    rules = list(PackageRule.objects.all().values(
        'id', 'name', 'property_type', 'quality_tier', 'target_occupants',
        'min_budget', 'max_budget', 'is_active', 'created_at'
    ))

    # 6. Sample live generated packages overview
    sample_pkgs = generate_property_tier_packages(duration_months=3)[:10]

    return {
        'kpi': {
            'total_package_revenue': float(total_revenue_agg),
            'total_packages_rented': total_rented_agg,
            'total_recommendations_served': total_recs_agg,
            'budget_exceeded_requests_rate': round((budget_exceeded_count / total_preferences * 100), 1) if total_preferences > 0 else 0
        },
        'popularity_records': popularity_records,
        'stock_health': categories_stock,
        'preferences': {
            'bhk_distribution': pref_bhk_dist,
            'quality_distribution': pref_quality_dist,
            'total_preferences_logged': total_preferences
        },
        'package_rules': rules,
        'sample_packages_preview': [
            {
                'id': p['id'],
                'title': p['title'],
                'property_type': p['property_type'],
                'quality_tier': p['quality_tier'],
                'monthly_price': p['financials']['final_monthly_price'],
                'item_count': p['financials']['item_count'],
                'badge': p['badge']
            } for p in sample_pkgs
        ]
    }
