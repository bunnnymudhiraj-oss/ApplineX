import datetime
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.payments.models import Payment
from apps.maintenance.models import ServiceVisit, ReturnRecord
from apps.support.models import SupportTicket
from apps.support.services import (
    tool_troubleshoot_issue,
    tool_customer_payments,
    tool_customer_orders,
    tool_customer_service_visits,
    tool_create_support_ticket,
    process_support_ai_chat,
    detect_safety_hazard
)


class SupportResolutionSystemTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Users
        self.customer_a = User.objects.create_user(
            username='arjun_a',
            email='arjun@example.com',
            password='password123',
            role='customer',
            first_name='Arjun',
            last_name='Reddy'
        )
        self.customer_b = User.objects.create_user(
            username='rohan_b',
            email='rohan@example.com',
            password='password123',
            role='customer',
            first_name='Rohan',
            last_name='Verma'
        )
        self.support_staff = User.objects.create_user(
            username='neha_support',
            email='neha@applinex.com',
            password='password123',
            role='support',
            first_name='Neha',
            last_name='Kapoor'
        )
        self.technician = User.objects.create_user(
            username='vikram_tech',
            email='vikram@applinex.com',
            password='password123',
            role='technician',
            first_name='Vikram',
            last_name='Singh'
        )

        # Catalog
        self.category_ref = Category.objects.create(name='Refrigerators', slug='refrigerators')
        self.category_wm = Category.objects.create(name='Washing Machines', slug='washing-machines')

        self.fridge = Appliance.objects.create(
            appliance_code='APP-REF-901',
            name='LG Double Door 260L Frost-Free Refrigerator',
            brand='LG',
            model_number='GL-T292RPZY',
            category=self.category_ref,
            monthly_price=1299.00,
            security_deposit=1000.00,
            status='available'
        )

        self.washer = Appliance.objects.create(
            appliance_code='APP-WM-902',
            name='Bosch 7kg Front Load Washing Machine',
            brand='Bosch',
            model_number='WAJ2426SIN',
            category=self.category_wm,
            monthly_price=1499.00,
            security_deposit=1200.00,
            status='available'
        )

        # Rental for Customer A
        self.rental_a = Rental.objects.create(
            rental_id='RN-2026-ARJUN01',
            customer=self.customer_a,
            appliance=self.fridge,
            duration_months=6,
            start_date=datetime.date.today(),
            end_date=datetime.date.today() + datetime.timedelta(days=180),
            monthly_rate=1299.00,
            security_deposit=1000.00,
            upfront_total_paid=2299.00,
            delivery_address='Koramangala 4th Block, Bangalore',
            delivery_phone='9876543210',
            delivery_city='Bangalore',
            delivery_date_slot='Tomorrow, 10 AM - 1 PM',
            status='active'
        )

        # Rental for Customer B
        self.rental_b = Rental.objects.create(
            rental_id='RN-2026-ROHAN01',
            customer=self.customer_b,
            appliance=self.washer,
            duration_months=3,
            start_date=datetime.date.today(),
            end_date=datetime.date.today() + datetime.timedelta(days=90),
            monthly_rate=1499.00,
            security_deposit=1200.00,
            delivery_address='HSR Layout, Bangalore',
            delivery_phone='9123456789',
            status='active'
        )

        # Payment for Customer A
        self.payment_a = Payment.objects.create(
            payment_id='PMT-2026-ARJUN01',
            customer=self.customer_a,
            rental=self.rental_a,
            amount=2299.00,
            status='successful',
            payment_method='upi',
            transaction_reference='TXN-APX-ARJUN001'
        )

        # Ticket for Customer A
        self.ticket_a = SupportTicket.objects.create(
            customer=self.customer_a,
            rental=self.rental_a,
            appliance=self.fridge,
            category='appliance',
            subject='Strange noise from refrigerator compressor',
            description='The fridge makes a humming vibration sound since yesterday.',
            priority='medium',
            status='open'
        )

    # 1. Unauthenticated request blocked
    def test_unauthenticated_request_blocked(self):
        url = reverse('support_tickets')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    # 2. Customer A accesses own tickets only
    def test_customer_cannot_view_other_customer_tickets_list(self):
        self.client.force_authenticate(user=self.customer_b)
        url = reverse('support_tickets')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Should not see Customer A's ticket
        ticket_ids = [t['id'] for t in response.data]
        self.assertNotIn(self.ticket_a.id, ticket_ids)

    # 3. IDOR Protection: Customer B cannot view Customer A's ticket detail
    def test_customer_b_cannot_view_customer_a_ticket_detail(self):
        self.client.force_authenticate(user=self.customer_b)
        url = reverse('support_ticket_detail', kwargs={'pk': self.ticket_a.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # 4. Support staff CAN view Customer A's ticket detail
    def test_support_staff_can_view_any_ticket_detail(self):
        self.client.force_authenticate(user=self.support_staff)
        url = reverse('support_ticket_detail', kwargs={'pk': self.ticket_a.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['ticket_id'], self.ticket_a.ticket_id)

    # 5. IDOR Protection: Customer B cannot create a ticket referencing Customer A's rental
    def test_customer_b_cannot_attach_customer_a_rental(self):
        self.client.force_authenticate(user=self.customer_b)
        url = reverse('support_tickets')
        payload = {
            'subject': 'Malfunction in my rental',
            'description': 'Water leaking from the tray.',
            'category': 'appliance',
            'rental': self.rental_a.id  # Customer A's rental!
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('rental', response.data['errors'])

    # 6. Successful ticket creation for Customer A
    def test_successful_ticket_creation(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_tickets')
        payload = {
            'subject': 'Delivery reschedule inquiry',
            'description': 'Can we postpone the delivery slot to 2 PM?',
            'category': 'delivery',
            'rental': self.rental_a.id
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['ticket_id'].startswith('TKT-'))
        self.assertEqual(response.data['customer_email'], self.customer_a.email)
        self.assertEqual(response.data['category'], 'delivery')
        self.assertEqual(response.data['rental_code'], self.rental_a.rental_id)

    # 7. Safety Hazard Detection & Auto-Escalation to Urgent Priority
    def test_electrical_safety_hazard_triggers_urgent_priority(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_tickets')
        payload = {
            'subject': 'Appliance is sparking and giving electric shocks!',
            'description': 'I noticed smoke and burning smell coming from the rear socket and got a shock.',
            'category': 'appliance',
            'rental': self.rental_a.id
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['priority'], 'urgent')
        self.assertEqual(response.data['assigned_team'], 'Emergency Safety & Technical Dispatch')

    # 8. Duplicate ticket submission prevention within 60 seconds
    def test_duplicate_ticket_submission_prevention(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_tickets')
        payload = {
            'subject': 'Unique Inquiry About Billing 2026',
            'description': 'Where can I find the invoice?',
            'category': 'payment'
        }
        # First submission
        res1 = self.client.post(url, payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Immediate retry with same subject & category
        res2 = self.client.post(url, payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertTrue(res2.data.get('is_duplicate'))
        self.assertEqual(res2.data['ticket']['ticket_id'], res1.data['ticket_id'])

    # 9. Diagnostic Endpoint returns verified records and findings
    def test_diagnostic_endpoint_verified_payment_diagnosis(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_diagnose')
        payload = {
            'category': 'payment',
            'description': 'Did my last transaction go through?'
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        self.assertTrue(data['authenticated'])
        self.assertGreater(len(data['verified_records']['payments']), 0)
        self.assertEqual(data['verified_records']['payments'][0]['payment_id'], self.payment_a.payment_id)

    # 10. Diagnostic Endpoint detects safety hazard
    def test_diagnostic_endpoint_safety_hazard_detection(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_diagnose')
        payload = {
            'category': 'appliance',
            'description': 'The motor is sparking with thick smoke and burning smell!'
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(response.data.get('safety_alert'))
        self.assertEqual(response.data['safety_alert']['level'], 'CRITICAL_SAFETY_HAZARD')
        self.assertEqual(response.data['recommended_priority'], 'urgent')

    # 11. Diagnostic with other customer's rental blocked
    def test_diagnostic_with_unauthorized_rental_blocked(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_diagnose')
        payload = {
            'category': 'delivery',
            'rental_id': self.rental_b.id  # Belongs to Customer B
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # 12. Support AI Chat endpoint with verified data
    def test_support_ai_chat_endpoint(self):
        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_chat')
        payload = {
            'message': 'Where is my delivery scheduled for?'
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('text', response.data)
        self.assertIn('Arjun', response.data['text'])

    # 13. Customer Service Visits endpoint returns only customer visits
    def test_customer_service_visits_endpoint(self):
        # Create a service visit for Customer A
        visit_a = ServiceVisit.objects.create(
            customer=self.customer_a,
            rental=self.rental_a,
            appliance=self.fridge,
            service_type='repair',
            issue_description='Compressor inspection',
            appointment_date=datetime.date.today() + datetime.timedelta(days=2),
            time_slot='10:00 AM - 01:00 PM',
            status='ASSIGNED',
            assigned_technician=self.technician
        )

        self.client.force_authenticate(user=self.customer_a)
        url = reverse('support_customer_service_visits')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['service_visits']), 1)
        self.assertEqual(response.data['service_visits'][0]['booking_reference'], visit_a.booking_reference)
        self.assertEqual(response.data['service_visits'][0]['technician_name'], self.technician.get_full_name())

        # Customer B should see zero visits
        self.client.force_authenticate(user=self.customer_b)
        response_b = self.client.get(url)
        self.assertEqual(response_b.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response_b.data['service_visits']), 0)

