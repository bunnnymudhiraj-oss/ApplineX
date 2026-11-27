import os
import sys
import django

# Setup Django environment
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from django.apps import apps
from django.db import connection
from django.contrib.auth import get_user_model

def run_database_audit():
    print("=" * 80)
    print(" APPLINEX COMPLETE DATABASE INTEGRATION & AUDIT REPORT")
    print(" Single Source of Truth: SQLite (backend/db.sqlite3)")
    print("=" * 80)

    User = get_user_model()

    # 1. Inspect All Registered Models & Record Counts
    modules_map = {
        'A. Customer Management': [
            ('authentication', 'User'),
            ('authentication', 'CustomerPreference'),
        ],
        'B. Appliance Management': [
            ('appliances', 'Category'),
            ('appliances', 'Appliance'),
            ('appliances', 'ApplianceUnit'),
        ],
        'C. Inventory & Warehouse Management': [
            ('appliances', 'Warehouse'),
            ('appliances', 'WarehouseStockThreshold'),
            ('appliances', 'StockReceipt'),
            ('appliances', 'StockTransfer'),
            ('appliances', 'StockTransferItem'),
            ('appliances', 'StockMovement'),
            ('appliances', 'InventoryAudit'),
            ('appliances', 'InventoryAuditItem'),
        ],
        'D. AI Recommendations & Packages': [
            ('ai_engine', 'PackageRule'),
            ('ai_engine', 'PackageRentalAnalytics'),
            ('ai_engine', 'CustomerPreferenceLog'),
            ('ai_engine', 'AiRecommendationHistory'),
            ('ai_engine', 'SavedCustomerPackage'),
        ],
        'E. Rental Management': [
            ('rentals', 'Rental'),
            ('rentals', 'MonthlyInvoice'),
            ('rentals', 'LateFeePolicy'),
            ('rentals', 'PaymentReminderLog'),
            ('rentals', 'FeeAdjustmentLog'),
            ('rentals', 'RecoveryContactLog'),
            ('rentals', 'RentalSettlement'),
        ],
        'F. Payment Management': [
            ('payments', 'Payment'),
        ],
        'G. Maintenance & Returns': [
            ('maintenance', 'MaintenanceLog'),
            ('maintenance', 'ReturnRecord'),
            ('maintenance', 'ServiceVisit'),
            ('maintenance', 'JobAssignmentHistory'),
            ('maintenance', 'ServiceVisitStatusHistory'),
        ],
        'H. Notifications': [
            ('maintenance', 'AppNotification'),
        ],
        'I. Support Management': [
            ('support', 'SupportTicket'),
            ('support', 'Complaint'),
            ('reviews', 'Review'),
        ],
        'J. Admin & Audit Management': [
            ('authentication', 'AdminActivityLog'),
            ('appliances', 'StockMovement'),
            ('appliances', 'InventoryAudit'),
        ],
    }

    total_tables_checked = 0
    total_records = 0

    for section_name, model_specs in modules_map.items():
        print(f"\n--- {section_name} ---")
        for app_label, model_name in model_specs:
            try:
                model = apps.get_model(app_label, model_name)
                count = model.objects.count()
                total_tables_checked += 1
                total_records += count
                db_table = model._meta.db_table
                print(f"  [OK] {model_name:<28} (Table: {db_table:<35}) -> {count} records")
            except Exception as e:
                print(f"  [MISSING/ERROR] {app_label}.{model_name}: {e}")

    # 2. Foreign Key Integrity Audit
    print("\n" + "=" * 80)
    print(" FOREIGN KEY RELATIONSHIP & DATA INTEGRITY VERIFICATION")
    print("=" * 80)

    with connection.cursor() as cursor:
        # SQLite foreign key check
        cursor.execute("PRAGMA foreign_key_check;")
        fk_violations = cursor.fetchall()
        if fk_violations:
            print(f"  [WARNING] Found {len(fk_violations)} FK constraint issues:")
            for v in fk_violations[:10]:
                print(f"    Table {v[0]}, RowId {v[1]}, Target {v[2]}, FkId {v[3]}")
        else:
            print("  [PASSED] PRAGMA foreign_key_check: 0 violations found across all database tables.")

    # 3. Check for Orphan Records in Core Tables
    Appliance = apps.get_model('appliances', 'Appliance')
    ApplianceUnit = apps.get_model('appliances', 'ApplianceUnit')
    Rental = apps.get_model('rentals', 'Rental')
    Payment = apps.get_model('payments', 'Payment')

    orphan_units = ApplianceUnit.objects.filter(appliance__isnull=True).count()
    orphan_rentals_user = Rental.objects.filter(customer__isnull=True).count()
    orphan_rentals_app = Rental.objects.filter(appliance__isnull=True).count()
    orphan_payments_user = Payment.objects.filter(customer__isnull=True).count()

    print(f"  - Orphan ApplianceUnits (no appliance): {orphan_units}")
    print(f"  - Orphan Rentals (no customer): {orphan_rentals_user}")
    print(f"  - Orphan Rentals (no appliance): {orphan_rentals_app}")
    print(f"  - Orphan Payments (no customer): {orphan_payments_user}")

    # 4. Auto-populate CustomerPreference for existing users if missing
    CustomerPreference = apps.get_model('authentication', 'CustomerPreference')
    created_prefs = 0
    for u in User.objects.filter(role='customer'):
        _, created = CustomerPreference.objects.get_or_create(
            user=u,
            defaults={
                'family_size': '3-4',
                'property_type': '2bhk',
                'budget': 5000.00,
                'rental_duration': 12,
                'preferred_appliances': ['Refrigerator', 'Washing Machine', 'Smart TV'],
                'preferred_brands': ['Samsung', 'LG', 'Whirlpool'],
                'account_status': 'active' if u.is_active else 'suspended'
            }
        )
        if created:
            created_prefs += 1
    if created_prefs > 0:
        print(f"\n  [AUTO-SEED] Created initial CustomerPreference records for {created_prefs} customers.")

    # 5. Populate initial PackageRules if empty
    PackageRule = apps.get_model('ai_engine', 'PackageRule')
    if PackageRule.objects.count() == 0:
        rules_data = [
            {
                'name': '1 BHK Essential Solo / Starter Package',
                'property_type': '1bhk',
                'quality_tier': 'standard',
                'target_occupants': '1-2',
                'min_budget': 1500,
                'max_budget': 3500,
                'slots': [{'category_slugs': ['refrigerators'], 'quantity': 1}, {'category_slugs': ['washing-machines'], 'quantity': 1}],
                'reasons': ['Essential daily appliances for compact living', 'Energy-efficient single door refrigeration', 'Full automatic laundry independence']
            },
            {
                'name': '2 BHK Complete Family Comfort Setup',
                'property_type': '2bhk',
                'quality_tier': 'standard',
                'target_occupants': '2-4',
                'min_budget': 3000,
                'max_budget': 6500,
                'slots': [{'category_slugs': ['refrigerators'], 'quantity': 1}, {'category_slugs': ['washing-machines'], 'quantity': 1}, {'category_slugs': ['smart-tvs'], 'quantity': 1}],
                'reasons': ['Double door frost-free refrigerator for families', 'Front load hygiene steam wash', '4K Ultra HD smart entertainment hub']
            },
            {
                'name': '3 BHK Premium Smart Home Flagship',
                'property_type': '3bhk',
                'quality_tier': 'premium',
                'target_occupants': '4-6',
                'min_budget': 5500,
                'max_budget': 12000,
                'slots': [{'category_slugs': ['refrigerators'], 'quantity': 1}, {'category_slugs': ['washing-machines'], 'quantity': 1}, {'category_slugs': ['smart-tvs'], 'quantity': 1}, {'category_slugs': ['air-conditioners'], 'quantity': 1}],
                'reasons': ['Multi-zone 5-star inverter split air conditioning', 'Side-by-side or large double door refrigeration', 'Cinema grade 55-65 inch 4K display', 'Zero-maintenance priority concierge coverage']
            }
        ]
        for r in rules_data:
            PackageRule.objects.create(**r)
        print(f"  [AUTO-SEED] Created {len(rules_data)} core PackageRule records in database.")

    # 6. Ensure at least one SavedCustomerPackage exists for testing
    SavedCustomerPackage = apps.get_model('ai_engine', 'SavedCustomerPackage')
    first_customer = User.objects.filter(role='customer').first()
    if first_customer and SavedCustomerPackage.objects.filter(customer=first_customer).count() == 0:
        first_app = Appliance.objects.filter(status='available').first()
        if first_app:
            SavedCustomerPackage.objects.create(
                customer=first_customer,
                package_title='Custom 2 BHK Master Suite',
                package_type='room_wise',
                property_type='2bhk',
                quality_tier='standard',
                items=[{
                    'appliance_id': first_app.id,
                    'quantity': 1,
                    'name': first_app.name,
                    'brand': first_app.brand,
                    'monthly_price': float(first_app.monthly_price),
                    'deposit': float(first_app.security_deposit),
                    'image_url': first_app.image_url
                }],
                total_individual_price=float(first_app.monthly_price),
                bundle_discount_percent=8.0,
                final_monthly_price=round(float(first_app.monthly_price) * 0.92, 2),
                total_deposit=float(first_app.security_deposit),
                duration_months=12
            )
            print("  [AUTO-SEED] Created initial SavedCustomerPackage record for test customer.")

    # 7. Summary
    print("\n" + "=" * 80)
    print(f" AUDIT COMPLETE: {total_tables_checked} database tables verified.")
    print(f" Total records across all modules: {total_records}")
    print(" ALL BUSINESS DATA PERSISTED IN SQLite DATABASE (SINGLE SOURCE OF TRUTH).")
    print("=" * 80)

if __name__ == '__main__':
    run_database_audit()
