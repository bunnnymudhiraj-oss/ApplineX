import os
import django
import sys

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.rentals.models import Rental
from apps.maintenance.models import ServiceVisit, ServiceVisitStatusHistory, AppNotification

def run_tests():
    print("==================================================")
    print("STARTING COMPLETE SERVICE VISIT ACCEPTANCE TEST")
    print("==================================================")

    client = APIClient()

    # 1. Fetch Actors
    customer = User.objects.filter(email__iexact='nainimurali@gmail.com').first() or User.objects.filter(role='customer').first()
    assert customer is not None, "Customer not found!"
    print(f"[OK] Found Customer: {customer.email} (id={customer.id})")

    admin = User.objects.filter(role='admin').first()
    assert admin is not None, "Admin user not found!"
    print(f"[OK] Found Admin: {admin.email} (id={admin.id})")

    support = User.objects.filter(role='support').first()
    assert support is not None, "Support user not found!"
    print(f"[OK] Found Support: {support.email} (id={support.id})")

    tech_ramesh = User.objects.filter(email='tech.ramesh@applinex.com').first()
    tech_suresh = User.objects.filter(email='tech.suresh@applinex.com').first()
    assert tech_ramesh is not None, "Technician tech.ramesh not found!"
    assert tech_suresh is not None, "Technician tech.suresh not found!"
    print(f"[OK] Found Technicians: {tech_ramesh.get_full_name()} & {tech_suresh.get_full_name()}")

    target_rental = Rental.objects.filter(rental_id='RN-2026-437228').first() or Rental.objects.filter(customer=customer).first() or Rental.objects.first()
    assert target_rental is not None, "No Rental found for testing!"
    customer = target_rental.customer
    print(f"[OK] Target Rental found: {target_rental.rental_id} (Appliance: {target_rental.appliance.name})")

    # Clean up previous test visits for clean run
    ServiceVisit.objects.filter(rental=target_rental, appointment_date='2026-10-14').delete()

    # 2. Test Customer creates Service Booking
    client.force_authenticate(user=customer)
    create_payload = {
        'rental_id': target_rental.rental_id,
        'appointment_date': '2026-10-14',
        'time_slot': '10:00 AM - 01:00 PM',
        'service_type': 'repair',
        'issue_description': 'AC cooling coil freezing up and refrigerator temperature sensor warning blinking.',
        'priority': 'high',
        'service_address': target_rental.delivery_address,
        'customer_phone': target_rental.delivery_phone
    }

    create_res = client.post('/api/maintenance/service-visits/', create_payload, format='json')
    assert create_res.status_code == 201, f"Expected 201 Created, got {create_res.status_code}: {create_res.data}"
    visit_data = create_res.data
    booking_ref = visit_data['booking_reference']
    visit_id = visit_data['id']
    print(f"[PASS] [1] Customer successfully booked service visit: Ref #{booking_ref} (id={visit_id})")

    # Verify Initial Status
    assert visit_data['status'] == 'AWAITING_ASSIGNMENT', f"Initial status must be AWAITING_ASSIGNMENT, got {visit_data['status']}"
    assert visit_data['assigned_technician'] is None, "Technician must not be assigned initially"
    print(f"[PASS] [2] Initial status correctly set to: {visit_data['status_display']}")

    # Verify Customer Notification Created
    cust_notif = AppNotification.objects.filter(recipient=customer, service_visit_id=visit_id).first()
    assert cust_notif is not None, "Customer notification was not created!"
    print(f"[PASS] [3] Customer notification generated: '{cust_notif.title}'")

    # Verify Admin Notification Created
    admin_notif = AppNotification.objects.filter(recipient=admin, service_visit_id=visit_id).first()
    assert admin_notif is not None, "Admin notification was not created!"
    print(f"[PASS] [4] Admin alert generated: '{admin_notif.title}'")

    # 3. Test Admin and Support view visit
    client.force_authenticate(user=admin)
    admin_list_res = client.get('/api/maintenance/service-visits/')
    assert admin_list_res.status_code == 200
    refs = [v['booking_reference'] for v in admin_list_res.data]
    assert booking_ref in refs, "Booking ref not in admin list!"
    print("[PASS] [5] Booking appears in Admin dashboard queue")

    client.force_authenticate(user=support)
    support_list_res = client.get('/api/maintenance/service-visits/?unassigned=true')
    assert support_list_res.status_code == 200
    unassigned_refs = [v['booking_reference'] for v in support_list_res.data]
    assert booking_ref in unassigned_refs, "Booking ref not in support unassigned queue!"
    print("[PASS] [6] Booking appears in Support unassigned service requests queue")

    # 4. Test Available Technicians Check
    client.force_authenticate(user=admin)
    techs_res = client.get(f'/api/maintenance/service-visits/technicians/?date=2026-10-14&time_slot=10:00 AM - 01:00 PM&exclude_visit_id={visit_id}')
    assert techs_res.status_code == 200
    tech_ramesh_entry = next((t for t in techs_res.data if t['id'] == tech_ramesh.id), None)
    assert tech_ramesh_entry is not None and tech_ramesh_entry['is_available'] is True, "Tech Ramesh should be available"
    print("[PASS] [7] Technician availability API confirms Tech Ramesh is available")

    # 5. Test Admin assigns Technician Ramesh
    assign_res = client.post(f'/api/maintenance/service-visits/{visit_id}/assign/', {'technician_id': tech_ramesh.id}, format='json')
    assert assign_res.status_code == 200, f"Expected 200, got {assign_res.status_code}: {assign_res.data}"
    assigned_data = assign_res.data
    assert assigned_data['status'] == 'ASSIGNED', "Status must be ASSIGNED"
    assert assigned_data['assigned_technician'] == tech_ramesh.id
    assert assigned_data['technician_name'] == tech_ramesh.get_full_name()
    assert assigned_data['technician_phone'] == tech_ramesh.phone
    print(f"[PASS] [8] Admin assigned technician: {assigned_data['technician_name']} ({assigned_data['technician_phone']})")

    # Verify Notifications after Assignment
    tech_notif = AppNotification.objects.filter(recipient=tech_ramesh, service_visit_id=visit_id, event_type='technician_assigned').first()
    assert tech_notif is not None, "Technician job assignment notification missing!"
    print(f"[PASS] [9] Technician job notification received: '{tech_notif.title}'")

    cust_assigned_notif = AppNotification.objects.filter(recipient=customer, service_visit_id=visit_id, event_type='technician_assigned').first()
    assert cust_assigned_notif is not None, "Customer assignment confirmation missing!"
    print(f"[PASS] [10] Customer received technician assignment confirmation: '{cust_assigned_notif.title}'")

    # 6. Test Double Booking & Overlap Prevention (Section 3: "Prevent overlapping assignments and double booking through backend validation")
    # Create a 2nd visit on same date & time slot
    visit2 = ServiceVisit.objects.create(
        rental=target_rental,
        appliance=target_rental.appliance,
        customer=customer,
        service_type='routine',
        issue_description='Second simultaneous visit conflict test',
        appointment_date='2026-10-14',
        time_slot='10:00 AM - 01:00 PM',
        service_address='Conflict test location',
        customer_phone='9999999999'
    )
    # Attempt to assign Tech Ramesh again to visit 2 for the same slot!
    conflict_res = client.post(f'/api/maintenance/service-visits/{visit2.id}/assign/', {'technician_id': tech_ramesh.id}, format='json')
    assert conflict_res.status_code == 400, f"Expected 400 Double Booking Prohibited, got {conflict_res.status_code}"
    print(f"[PASS] [11] Double-booking rejection verified! Error returned: '{conflict_res.data.get('error')}'")
    # Clean up visit2
    visit2.delete()

    # 7. Test Technician Dashboard access
    client.force_authenticate(user=tech_ramesh)
    tech_jobs_res = client.get('/api/maintenance/service-visits/')
    assert tech_jobs_res.status_code == 200
    tech_job_ids = [j['id'] for j in tech_jobs_res.data]
    assert visit_id in tech_job_ids, "Assigned visit not visible in technician's jobs list!"
    print(f"[PASS] [12] Job #{booking_ref} appears on Technician Dashboard")

    # 8. Test Technician cannot access another technician's job
    client.force_authenticate(user=tech_suresh)
    unauthorized_res = client.get(f'/api/maintenance/service-visits/{visit_id}/')
    assert unauthorized_res.status_code == 403, f"Expected 403 for unauthorized technician, got {unauthorized_res.status_code}"
    print("[PASS] [13] Unauthorized access blocked: Other technicians cannot view or alter this job")

    # 9. Test Valid Status Transitions: ASSIGNED -> ACCEPTED -> ON_THE_WAY -> IN_PROGRESS -> COMPLETED
    client.force_authenticate(user=tech_ramesh)

    # Transition 1: ACCEPTED
    res1 = client.post(f'/api/maintenance/service-visits/{visit_id}/status/', {'status': 'ACCEPTED', 'notes': 'Accepted assignment'}, format='json')
    assert res1.status_code == 200 and res1.data['status'] == 'ACCEPTED'
    print("[PASS] [14] Status Transition: ASSIGNED -> ACCEPTED")

    # Transition 2: ON_THE_WAY
    res2 = client.post(f'/api/maintenance/service-visits/{visit_id}/status/', {'status': 'ON_THE_WAY', 'notes': 'Departing hub toward customer location'}, format='json')
    assert res2.status_code == 200 and res2.data['status'] == 'ON_THE_WAY'
    print("[PASS] [15] Status Transition: ACCEPTED -> ON_THE_WAY")

    # Transition 3: IN_PROGRESS
    res3 = client.post(f'/api/maintenance/service-visits/{visit_id}/status/', {'status': 'IN_PROGRESS', 'notes': 'Arrived at customer doorstep, inspecting coils and gas pressure'}, format='json')
    assert res3.status_code == 200 and res3.data['status'] == 'IN_PROGRESS'
    print("[PASS] [16] Status Transition: ON_THE_WAY -> IN_PROGRESS")

    # Transition 4: COMPLETED (Requires completion_notes)
    # Test failure without completion_notes
    fail_res = client.post(f'/api/maintenance/service-visits/{visit_id}/status/', {'status': 'COMPLETED'}, format='json')
    assert fail_res.status_code == 400, "Should reject completion without notes"
    
    # Complete with notes
    comp_notes = "Cleaned condenser and cooling coil. Refilled R32 refrigerant by 150g. Replaced defrost thermostat sensor. Both AC and 240L Frost Free Fridge tested nominal with 4-degree cold output. Customer signed service slip."
    res4 = client.post(f'/api/maintenance/service-visits/{visit_id}/status/', {
        'status': 'COMPLETED',
        'completion_notes': comp_notes
    }, format='json')
    assert res4.status_code == 200 and res4.data['status'] == 'COMPLETED'
    assert res4.data['completion_notes'] == comp_notes
    print("[PASS] [17] Status Transition: IN_PROGRESS -> COMPLETED with full technician work notes")

    # 10. Verify Audit History
    visit_obj = ServiceVisit.objects.get(id=visit_id)
    history_entries = list(visit_obj.status_history.all())
    assert len(history_entries) >= 5, f"Expected at least 5 history entries, found {len(history_entries)}"
    print(f"[PASS] [18] Audit status trail verified with {len(history_entries)} sequential history entries")

    # 11. Verify Customer view of Completed Visit & Work Notes
    client.force_authenticate(user=customer)
    cust_view_res = client.get(f'/api/maintenance/service-visits/{visit_id}/')
    assert cust_view_res.status_code == 200
    assert cust_view_res.data['status'] == 'COMPLETED'
    assert cust_view_res.data['technician_name'] == tech_ramesh.get_full_name()
    assert cust_view_res.data['completion_notes'] == comp_notes
    print(f"[PASS] [19] Customer sees final completed status and technician work notes")

    # 12. Verify Database Notifications API (Bell dropdown, mark-read, mark-all-read)
    notif_list_res = client.get('/api/maintenance/notifications/')
    assert notif_list_res.status_code == 200
    assert 'unread_count' in notif_list_res.data
    notifs = notif_list_res.data['notifications']
    assert len(notifs) > 0, "Expected notifications for customer"
    first_notif_id = notifs[0]['id']
    print(f"[PASS] [20] Notifications API returned {len(notifs)} notifications, unread count: {notif_list_res.data['unread_count']}")

    # Mark single read
    mark_res = client.patch(f'/api/maintenance/notifications/{first_notif_id}/read/')
    assert mark_res.status_code == 200

    # Mark all read
    mark_all_res = client.post('/api/maintenance/notifications/mark-all-read/')
    assert mark_all_res.status_code == 200
    
    # Check unread count is 0
    notif_check = client.get('/api/maintenance/notifications/')
    assert notif_check.data['unread_count'] == 0, "Unread count should be 0 after mark-all-read"
    print("[PASS] [21] Notifications read and mark-all-read functions confirmed")

    print("==================================================")
    print("ALL 21 ACCEPTANCE CRITERIA VERIFIED SUCCESSFULLY!")
    print("==================================================")

if __name__ == '__main__':
    run_tests()
