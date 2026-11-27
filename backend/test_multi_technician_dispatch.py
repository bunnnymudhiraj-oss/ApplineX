import os
import django
import threading
import time

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.maintenance.models import ServiceVisit, JobAssignmentHistory, ServiceVisitStatusHistory
import datetime

def run_tests():
    print("=====================================================================")
    print("APPLINEX MULTI-TECHNICIAN DISPATCH & JOB CONCURRENCY TEST SUITE")
    print("=====================================================================")

    # 1. Setup Test Users
    admin, _ = User.objects.get_or_create(
        email='admin@applinex.com',
        defaults={'role': 'admin', 'first_name': 'Admin', 'last_name': 'Dispatcher'}
    )
    admin.set_password('Admin@123')
    admin.role = 'admin'
    admin.is_active = True
    admin.save()

    tech1, _ = User.objects.get_or_create(
        email='tech.ramesh@applinex.com',
        defaults={'role': 'technician', 'first_name': 'Ramesh', 'last_name': 'Kumar', 'phone': '+91 98451 11111'}
    )
    tech1.set_password('Technician@123')
    tech1.role = 'technician'
    tech1.is_active = True
    tech1.save()

    tech2, _ = User.objects.get_or_create(
        email='tech.suresh@applinex.com',
        defaults={'role': 'technician', 'first_name': 'Suresh', 'last_name': 'Patel', 'phone': '+91 98451 22222'}
    )
    tech2.set_password('Technician@123')
    tech2.role = 'technician'
    tech2.is_active = True
    tech2.save()

    customer, _ = User.objects.get_or_create(
        email='customer.test@applinex.com',
        defaults={'role': 'customer', 'first_name': 'Test', 'last_name': 'Customer', 'phone': '+91 99999 88888'}
    )
    customer.set_password('Customer@123')
    customer.role = 'customer'
    customer.is_active = True
    customer.save()

    category = Category.objects.filter(slug='refrigerators').first() or Category.objects.first()
    appliance = Appliance.objects.first()
    if not appliance:
        appliance = Appliance.objects.create(
            name='LG Smart 260L Double Door',
            category=category,
            monthly_rental_price=1200.00,
            security_deposit=2500.00,
            is_available=True
        )

    rental, _ = Rental.objects.get_or_create(
        rental_id='RNT-TEST-001',
        defaults={
            'customer': customer,
            'appliance': appliance,
            'end_date': datetime.date.today() + datetime.timedelta(days=180),
            'delivery_address': 'Flat 302, Green Glen Layout, Bellandur, Bangalore',
            'status': 'active',
            'duration_months': 6,
            'monthly_rate': 1200.00
        }
    )

    # Clean previous test visits
    ServiceVisit.objects.filter(booking_reference__startswith='SV-TEST-').delete()

    print("[OK] Test fixtures, technicians, and rental contracts prepared.")

    # -------------------------------------------------------------------------
    # TEST 1: Technician A claims an unassigned available job
    # -------------------------------------------------------------------------
    visit1 = ServiceVisit.objects.create(
        booking_reference='SV-TEST-001',
        rental=rental,
        customer=customer,
        appliance=appliance,
        service_address=rental.delivery_address,
        issue_description='Refrigerator cooling coils making humming noise.',
        priority='medium',
        appointment_date='2026-10-15',
        time_slot='09:00 AM - 12:00 PM',
        status='AWAITING_ASSIGNMENT'
    )

    c_tech1 = APIClient()
    c_tech1.force_authenticate(user=tech1)

    c_tech2 = APIClient()
    c_tech2.force_authenticate(user=tech2)

    res_claim1 = c_tech1.post(f'/api/maintenance/service-visits/{visit1.id}/claim/')
    assert res_claim1.status_code == 200, f"Expected 200, got {res_claim1.status_code}: {res_claim1.data}"
    
    visit1.refresh_from_db()
    assert visit1.assigned_technician == tech1, "Technician 1 must be assigned"
    assert visit1.status == 'ACCEPTED', f"Status must be ACCEPTED, got {visit1.status}"
    assert JobAssignmentHistory.objects.filter(service_visit=visit1, action='SELF_CLAIMED', technician=tech1).exists(), "Audit log must record SELF_CLAIMED"

    print("[PASSED] TEST 1: Technician A claimed available job successfully with row-lock & audit history.")

    # -------------------------------------------------------------------------
    # TEST 2: Technician B cannot claim the same job (HTTP 409 Conflict)
    # -------------------------------------------------------------------------
    res_claim2 = c_tech2.post(f'/api/maintenance/service-visits/{visit1.id}/claim/')
    assert res_claim2.status_code == 409, f"Expected 409 Conflict, got {res_claim2.status_code}: {res_claim2.data}"
    assert 'already been accepted by another technician' in res_claim2.data.get('error', ''), "Must return standard conflict message"

    print("[PASSED] TEST 2: Technician B was rejected with HTTP 409 Conflict.")

    # -------------------------------------------------------------------------
    # TEST 3: Concurrent claim race condition simulation (Threads)
    # -------------------------------------------------------------------------
    visit_race = ServiceVisit.objects.create(
        booking_reference='SV-TEST-RACE',
        rental=rental,
        customer=customer,
        appliance=appliance,
        service_address=rental.delivery_address,
        issue_description='Temperature sensor glitch.',
        priority='high',
        appointment_date='2026-10-16',
        time_slot='02:00 PM - 05:00 PM',
        status='AWAITING_ASSIGNMENT'
    )

    results = []
    barrier = threading.Barrier(2)

    def worker(user, name):
        from django.db import connection
        barrier.wait()
        try:
            cl = APIClient()
            cl.force_authenticate(user=user)
            res = cl.post(f'/api/maintenance/service-visits/{visit_race.id}/claim/')
            results.append((name, res.status_code, res.data))
        finally:
            connection.close()

    t1 = threading.Thread(target=worker, args=(tech1, 'Tech1'))
    t2 = threading.Thread(target=worker, args=(tech2, 'Tech2'))

    t1.start()
    t2.start()
    t1.join()
    t2.join()

    status_codes = [r[1] for r in results]
    assert 200 in status_codes, f"One claim must succeed with 200: {status_codes}"
    assert 409 in status_codes, f"One claim must fail with 409: {status_codes}"

    visit_race.refresh_from_db()
    assert visit_race.assigned_technician in [tech1, tech2], "Exactly one technician must be recorded"
    print(f"[PASSED] TEST 3: Concurrent race test: Winner assigned, loser received 409 Conflict. Results: {status_codes}")

    # -------------------------------------------------------------------------
    # TEST 4: Technician A cannot modify jobs assigned to Technician B
    # -------------------------------------------------------------------------
    visit_for_tech2 = ServiceVisit.objects.create(
        booking_reference='SV-TEST-TECH2',
        rental=rental,
        customer=customer,
        appliance=appliance,
        service_address=rental.delivery_address,
        issue_description='Motor vibration.',
        priority='medium',
        appointment_date='2026-10-18',
        time_slot='09:00 AM - 12:00 PM',
        assigned_technician=tech2,
        status='ASSIGNED'
    )

    # Tech 1 attempts to update Tech 2's job status
    res_unauth = c_tech1.post(f'/api/maintenance/service-visits/{visit_for_tech2.id}/status/', {
        'status': 'ACCEPTED'
    })
    assert res_unauth.status_code == 403, f"Expected 403 Forbidden, got {res_unauth.status_code}"

    print("[PASSED] TEST 4: Security enforcement verified - Tech A cannot update Tech B's assigned job.")

    # -------------------------------------------------------------------------
    # TEST 5: Admin Manual Assignment & Reassignment with Audit Log
    # -------------------------------------------------------------------------
    c_admin = APIClient()
    c_admin.force_authenticate(user=admin)

    # Reassign visit1 from Tech 1 to Tech 2
    res_reassign = c_admin.post(f'/api/maintenance/service-visits/{visit1.id}/reassign/', {
        'new_technician_id': tech2.id,
        'reason': 'Customer requested Hindi-speaking technician and schedule optimization.'
    })
    assert res_reassign.status_code == 200, f"Expected 200, got {res_reassign.status_code}: {res_reassign.data}"

    visit1.refresh_from_db()
    assert visit1.assigned_technician == tech2, "Job must now be assigned to Tech 2"
    assert visit1.reassignment_count == 1, "Reassignment count must be 1"

    # Verify audit history
    reassign_audit = JobAssignmentHistory.objects.filter(service_visit=visit1, action='REASSIGNED').first()
    assert reassign_audit is not None, "Reassignment audit must exist"
    assert reassign_audit.technician == tech2
    assert reassign_audit.previous_technician == tech1
    assert reassign_audit.reassignment_reason == 'Customer requested Hindi-speaking technician and schedule optimization.'

    # Verify Old Technician (Tech 1) now loses actionable access
    res_tech1_after = c_tech1.post(f'/api/maintenance/service-visits/{visit1.id}/status/', {
        'status': 'ON_THE_WAY'
    })
    assert res_tech1_after.status_code == 403, "Previous technician must be barred from updating reassigned job"

    print("[PASSED] TEST 5: Admin reassignment succeeded, audit history recorded, and old technician access revoked.")

    # -------------------------------------------------------------------------
    # TEST 6: Auto-Dispatch Balancing
    # -------------------------------------------------------------------------
    unassigned_job = ServiceVisit.objects.create(
        booking_reference='SV-TEST-AUTO',
        rental=rental,
        customer=customer,
        appliance=appliance,
        service_address=rental.delivery_address,
        issue_description='Display error code E04.',
        priority='medium',
        appointment_date='2026-10-20',
        time_slot='09:00 AM - 12:00 PM',
        status='AWAITING_ASSIGNMENT'
    )

    res_auto = c_admin.post('/api/maintenance/dispatch/auto-assign/')
    assert res_auto.status_code == 200, f"Expected 200, got {res_auto.status_code}"

    unassigned_job.refresh_from_db()
    assert unassigned_job.assigned_technician is not None, "Auto-dispatch must assign an available technician"
    print(f"[PASSED] TEST 6: Auto-dispatch successfully assigned #{unassigned_job.booking_reference} to {unassigned_job.assigned_technician.email}.")

    # -------------------------------------------------------------------------
    # TEST 7: Dispatch Overview Telemetry (12 dynamic DB metrics)
    # -------------------------------------------------------------------------
    res_telemetry = c_admin.get('/api/maintenance/dispatch/overview/')
    assert res_telemetry.status_code == 200, f"Expected 200, got {res_telemetry.status_code}"
    data = res_telemetry.data

    expected_keys = [
        'total_open_jobs', 'unassigned_jobs', 'awaiting_acceptance', 'assigned_jobs',
        'in_progress_jobs', 'available_technicians', 'technicians_on_active_jobs',
        'today_visits', 'sla_breaches', 'completed_jobs', 'follow_up_jobs', 'parts_requested_jobs'
    ]
    for k in expected_keys:
        assert k in data, f"Key {k} missing from dispatch telemetry"
        assert isinstance(data[k], int), f"Metric {k} must be an integer count"

    print(f"[PASSED] TEST 7: Dispatch Overview telemetry returned all 12 metrics from database: {data}")

    print("\n=====================================================================")
    print("SUCCESS: ALL 7 MULTI-TECHNICIAN DISPATCH & CONCURRENCY TESTS PASSED!")
    print("=====================================================================\n")

if __name__ == '__main__':
    run_tests()

    run_tests()
