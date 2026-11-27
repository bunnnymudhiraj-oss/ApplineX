from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from apps.appliances.models import Appliance, Category, ApplianceUnit
from apps.ai_engine.combo_engine import (
    generate_property_tier_packages,
    solve_ai_package_recommendation,
    get_room_wise_recommendation_catalog,
    recalculate_custom_package,
    checkout_package_rentals,
    get_admin_packages_telemetry
)

User = get_user_model()

class AiCombosAndPackagesTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='combo_customer',
            email='combo_test@applinex.com',
            password='TestPassword123!',
            first_name='Test',
            last_name='Customer',
            role='customer',
            kyc_status='verified'
        )
        self.admin = User.objects.create_user(
            username='combo_admin',
            email='admin_test@applinex.com',
            password='AdminPassword123!',
            first_name='Admin',
            last_name='User',
            role='admin',
            is_staff=True
        )

        # Create necessary categories for package recipes
        categories_data = [
            ('Bedroom Essentials', 'bedroom-essentials'),
            ('Living Room', 'living-room'),
            ('Refrigerators', 'refrigerators'),
            ('Washing Machines', 'washing-machines'),
            ('Air Conditioners', 'air-conditioners'),
            ('Smart TVs', 'smart-tvs'),
            ('Dining Furniture', 'dining-furniture'),
            ('Study & Office Furniture', 'study-office-furniture'),
            ('Dishwashers', 'dishwashers'),
            ('RO & Water Dispensers', 'ro-dispensers'),
            ('Inverters & Power Backup', 'inverters-power'),
            ('Small Kitchen Appliances', 'small-kitchen'),
            ('Irons & Steamers', 'irons-steamers'),
            ('Vacuum Cleaners', 'vacuum-cleaners'),
            ('Water Heaters & Geysers', 'water-heaters'),
            ('Laptops & Workstations', 'laptops-wfh'),
            ('Soundbars & Audio', 'soundbars-audio')
        ]

        self.categories = {}
        for name, slug in categories_data:
            cat, _ = Category.objects.get_or_create(name=name, slug=slug)
            self.categories[slug] = cat

        # Seed representative appliances
        sample_appliances = [
            ('Queen Size Engineered Wood Bed', 'bedroom-essentials', 'Prestige', 399.00, 1000.00, 'Queen Bed'),
            ('Orthopedic Dual Comfort Mattress', 'bedroom-essentials', 'Wakefit', 342.00, 800.00, 'Mattress'),
            ('3-Door Solid Wood Wardrobe', 'bedroom-essentials', 'Godrej', 718.00, 1500.00, 'Wardrobe'),
            ('3-Seater Fabric Sofa', 'living-room', 'Urban', 650.00, 1200.00, 'Sofa'),
            ('Solid Wood Centre Coffee Table', 'living-room', 'Urban', 180.00, 500.00, 'Coffee Table'),
            ('Samsung 253L Double Door Refrigerator', 'refrigerators', 'Samsung', 502.00, 2000.00, 'Double Door'),
            ('LG 7kg Smart Inverter Washing Machine', 'washing-machines', 'LG', 422.00, 1800.00, 'Washing Machine'),
            ('43-inch 4K Smart Google TV', 'smart-tvs', 'Sony', 850.00, 2500.00, 'Smart TV'),
            ('1.5 Ton 5-Star Split Inverter AC', 'air-conditioners', 'Daikin', 1350.00, 3000.00, 'Split AC')
        ]

        for idx, (name, cat_slug, brand, monthly, deposit, subcat) in enumerate(sample_appliances):
            cat = self.categories[cat_slug]
            app = Appliance.objects.create(
                appliance_code=f"APP-TEST-{idx+1:03d}",
                name=name,
                category=cat,
                brand=brand,
                monthly_price=monthly,
                security_deposit=deposit,
                subcategory=subcat,
                status='available',
                rating=4.8,
                featured=True
            )
            # Create warehouse unit
            ApplianceUnit.objects.create(
                appliance=app,
                serial_number=f"UNIT-{app.id}-001",
                condition='pristine',
                status='available'
            )

    def test_property_tier_packages_generation(self):
        """Verify dynamic package assembly for property types across tiers."""
        pkgs = generate_property_tier_packages(duration_months=3)
        self.assertGreater(len(pkgs), 0)
        first = pkgs[0]
        self.assertIn('financials', first)
        self.assertIn('items', first['financials'])
        self.assertIn('final_monthly_price', first['financials'])
        self.assertIn('total_deposit', first['financials'])
        self.assertIn('bundle_discount_percent', first['financials'])
        # Verify quantity indicators
        for item in first['financials']['items']:
            self.assertIn('quantity_label', item)
            self.assertTrue(item['quantity_label'].startswith('X'))

    def test_ai_budget_solver_within_budget(self):
        """Test AI recommendation within budget."""
        res = solve_ai_package_recommendation(
            property_type='1bhk',
            family_members='1-2',
            budget=8000.0,
            duration_months=12,
            preferred_quality='standard'
        )
        self.assertEqual(res['budget_status'], 'within_budget')
        self.assertIsNotNone(res['recommended_package'])

    def test_ai_budget_solver_budget_exceeded_fallback(self):
        """Test AI recommendation when preferred tier exceeds budget, triggering closest affordable fallback and exclusions."""
        res = solve_ai_package_recommendation(
            property_type='2bhk',
            family_members='3-4',
            budget=1500.0,  # Below standard 2BHK
            duration_months=12,
            preferred_quality='luxury'
        )
        self.assertEqual(res['budget_status'], 'budget_exceeded')
        self.assertIsNotNone(res['recommended_package'])
        self.assertIn('explanation_text', res)
        self.assertIn('exclusion_notes', res)

    def test_room_wise_catalog_6_zones(self):
        """Verify all 6 living zones return database products."""
        catalog = get_room_wise_recommendation_catalog()
        expected_rooms = ['living_room', 'bedroom', 'kitchen', 'utility', 'wfh', 'additional_appliances']
        for r in expected_rooms:
            self.assertIn(r, catalog)

    def test_recalculate_custom_package(self):
        """Verify dynamic price calculation with quantity changes."""
        first_app = Appliance.objects.first()
        items = [{'appliance_id': first_app.id, 'quantity': 2}]
        res = recalculate_custom_package(items, duration_months=6)
        self.assertIn('financials', res)
        self.assertEqual(res['financials']['item_count'], 2)
        self.assertEqual(res['financials']['items'][0]['quantity_label'], 'X2')

    def test_atomic_package_checkout(self):
        """Verify atomic transaction package checkout creates rentals and reserves units."""
        first_app = Appliance.objects.first()
        checkout_payload = {
            'package_id': 'test_pkg',
            'package_title': 'Test 1BHK Starter',
            'items': [{'appliance_id': first_app.id, 'quantity': 1}],
            'duration_months': 3,
            'delivery_address': 'Flat 101, Test Residency',
            'delivery_phone': '+91 99999 88888',
            'delivery_city': 'Bangalore',
            'delivery_pincode': '560001',
            'delivery_date_slot': 'Tomorrow, 9 AM - 1 PM',
            'damage_protection_opt_in': True
        }
        res = checkout_package_rentals(self.user, checkout_payload)
        self.assertIn('package_group_id', res)
        self.assertEqual(res['rentals_count'], 1)

    def test_admin_telemetry(self):
        """Verify Admin Dashboard telemetry KPIs, stock health, and customer preferences."""
        telemetry = get_admin_packages_telemetry()
        self.assertIn('kpi', telemetry)
        self.assertIn('popularity_records', telemetry)
        self.assertIn('stock_health', telemetry)
        self.assertIn('preferences', telemetry)
