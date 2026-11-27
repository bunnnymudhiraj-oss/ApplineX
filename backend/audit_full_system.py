import os
import sys
import re
import django

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from django.urls import get_resolver
from django.apps import apps
from django.conf import settings
from django.db import connection

def audit_urls():
    print("\n--- 1. AUDITING BACKEND URLS ---")
    resolver = get_resolver()
    url_list = []

    def extract_urls(patterns, prefix=''):
        for p in patterns:
            if hasattr(p, 'url_patterns'):
                extract_urls(p.url_patterns, prefix + str(p.pattern))
            else:
                full_path = prefix + str(p.pattern)
                callback_name = getattr(p.callback, '__name__', str(p.callback))
                url_list.append((full_path, callback_name))

    extract_urls(resolver.url_patterns)
    print(f"Total backend endpoints registered: {len(url_list)}")
    for p, c in sorted(url_list)[:15]:
        print(f"  {p:<50} -> {c}")
    print(f"  ... and {len(url_list)-15} more endpoints.")
    return url_list

def audit_frontend_api_endpoints(backend_urls):
    print("\n--- 2. AUDITING FRONTEND API ENDPOINT MATCHES ---")
    frontend_api_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'frontend', 'src', 'services', 'api.js')
    if not os.path.exists(frontend_api_file):
        print("Frontend api.js not found at:", frontend_api_file)
        return

    with open(frontend_api_file, 'r', encoding='utf-8') as f:
        content = f.read()

    # Extract all api.get/post/put/patch/delete calls with string literals
    calls = re.findall(r"api\.(get|post|put|patch|delete)\(['\"`]([^'\"`$]+)", content)
    backend_paths = [u[0] for u in backend_urls]

    print(f"Found {len(calls)} static API endpoint calls in frontend services/api.js:")
    mismatches = []
    for method, path in calls:
        clean_path = path.strip()
        # Normalization: backend urls usually start with api/ or without
        matches = [bp for bp in backend_paths if clean_path in bp or bp in clean_path or bp.endswith(clean_path)]
        if not matches:
            # Check without trailing slash or prefix
            matches = [bp for bp in backend_paths if clean_path.rstrip('/') in bp]
        if not matches:
            mismatches.append((method.upper(), clean_path))

    if mismatches:
        print(f"  [POTENTIAL MISMATCHES] {len(mismatches)} endpoints might not match backend URL patterns:")
        for m, p in mismatches[:10]:
            print(f"    - {m} '{p}'")
    else:
        print("  [ALL MATCHED] All frontend API endpoints correspond to registered backend views!")

def audit_database_consistency():
    print("\n--- 3. AUDITING DATABASE DATA & BUSINESS LOGIC CONSISTENCY ---")
    Appliance = apps.get_model('appliances', 'Appliance')
    ApplianceUnit = apps.get_model('appliances', 'ApplianceUnit')
    Warehouse = apps.get_model('appliances', 'Warehouse')
    Rental = apps.get_model('rentals', 'Rental')
    Payment = apps.get_model('payments', 'Payment')

    # A. Check stock vs available ApplianceUnits
    mismatched_stock = []
    for app in Appliance.objects.all():
        units_count = app.units.filter(status='available').count()
        # check if calculation matches
        if hasattr(app, 'available_units_count') and app.available_units_count != units_count:
            mismatched_stock.append((app.id, app.name, app.available_units_count, units_count))

    print(f"  - Appliances with stock count mismatch: {len(mismatched_stock)}")
    if mismatched_stock:
        for m in mismatched_stock[:5]:
            print(f"      Appliance #{m[0]} '{m[1]}': property={m[2]} vs actual units={m[3]}")

    # B. Check ApplianceUnits with null warehouse or null appliance
    unassigned_units = ApplianceUnit.objects.filter(warehouse__isnull=True).count()
    print(f"  - Physical ApplianceUnits without warehouse: {unassigned_units}")
    
    # C. Check duplicate serial numbers
    with connection.cursor() as cursor:
        cursor.execute("SELECT serial_number, COUNT(*) FROM appliances_applianceunit GROUP BY serial_number HAVING COUNT(*) > 1;")
        dup_serials = cursor.fetchall()
        print(f"  - Duplicate serial numbers found: {len(dup_serials)}")
        for ds in dup_serials[:5]:
            print(f"      Duplicate: {ds[0]} (count: {ds[1]})")

    # D. Check duplicate appliances by model or name
    with connection.cursor() as cursor:
        cursor.execute("SELECT appliance_code, COUNT(*) FROM appliances_appliance GROUP BY appliance_code HAVING COUNT(*) > 1;")
        dup_codes = cursor.fetchall()
        print(f"  - Duplicate appliance_codes found: {len(dup_codes)}")

    # E. Check rentals with invalid dates
    invalid_rentals = Rental.objects.filter(end_date__lt=django.db.models.F('start_date')).count()
    print(f"  - Rentals where end_date < start_date: {invalid_rentals}")

def audit_security_and_settings():
    print("\n--- 4. AUDITING SECURITY & APPLICATION SETTINGS ---")
    print(f"  - DEBUG mode: {settings.DEBUG}")
    print(f"  - ALLOWED_HOSTS: {settings.ALLOWED_HOSTS}")
    print(f"  - CORS_ALLOW_ALL_ORIGINS: {getattr(settings, 'CORS_ALLOW_ALL_ORIGINS', False)}")
    print(f"  - CORS_ALLOWED_ORIGINS: {getattr(settings, 'CORS_ALLOWED_ORIGINS', [])}")
    print(f"  - Database Engine: {settings.DATABASES['default']['ENGINE']}")
    print(f"  - Has SECRET_KEY configured: {bool(settings.SECRET_KEY)}")

if __name__ == '__main__':
    backend_urls = audit_urls()
    audit_frontend_api_endpoints(backend_urls)
    audit_database_consistency()
    audit_security_and_settings()
    print("\n" + "=" * 80)
    print(" SYSTEM AUDIT SCAN COMPLETE")
    print("=" * 80)
