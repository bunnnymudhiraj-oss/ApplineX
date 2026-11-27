from django.test import TestCase
from apps.authentication.models import User
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.payments.models import Payment
from apps.ai_engine.services import process_ai_concierge_chat
import datetime


class AiConciergeComprehensiveTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name='Refrigerators', slug='refrigerators')
        self.category_wm = Category.objects.create(name='Washing Machines', slug='washing-machines')

        self.appliance1 = Appliance.objects.create(
            appliance_code='APP-REF-001',
            name='Samsung Inverter 340L Refrigerator',
            brand='Samsung',
            model_number='RT34T',
            category=self.category,
            monthly_price=1499.00,
            security_deposit=1000.00,
            status='available',
            rating=4.8,
            capacity='340L',
            energy_rating='5 Star'
        )

        self.appliance2 = Appliance.objects.create(
            appliance_code='APP-REF-002',
            name='Whirlpool 190L Single Door Refrigerator',
            brand='Whirlpool',
            model_number='WP190',
            category=self.category,
            monthly_price=899.00,
            security_deposit=800.00,
            status='available',
            rating=4.6,
            capacity='190L',
            energy_rating='4 Star'
        )

        self.customer_a = User.objects.create_user(
            username='aarav_customer',
            email='aarav@example.com',
            password='password123',
            role='customer',
            first_name='Aarav',
            last_name='Sharma'
        )

        self.customer_b = User.objects.create_user(
            username='priya_customer',
            email='priya@example.com',
            password='password123',
            role='customer',
            first_name='Priya',
            last_name='Patel'
        )

        # Create real payments for Customer A
        self.rental_a1 = Rental.objects.create(
            rental_id='RN-2026-TEST01',
            customer=self.customer_a,
            appliance=self.appliance1,
            monthly_rate=1499.00,
            security_deposit=1000.00,
            duration_months=3,
            start_date=datetime.date.today(),
            end_date=datetime.date.today() + datetime.timedelta(days=90),
            delivery_address='Indiranagar, Bangalore',
            delivery_phone='9876543210',
            status='active'
        )

        self.payment_a1 = Payment.objects.create(
            payment_id='PMT-2026-TEST01',
            customer=self.customer_a,
            rental=self.rental_a1,
            amount=2499.00, # 1st month rent + deposit
            status='successful',
            payment_method='card'
        )

        self.payment_a2 = Payment.objects.create(
            payment_id='PMT-2026-TEST02',
            customer=self.customer_a,
            rental=self.rental_a1,
            amount=1499.00, # 2nd month rent
            status='successful',
            payment_method='upi'
        )

    # 1. "Hello" — natural greeting, NO product query/cards
    def test_hello_natural_greeting_no_product_cards(self):
        res = process_ai_concierge_chat(self.customer_a, 'Hello')
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertIn('Hello', res['text'])
        self.assertNotIn('Found', res['text'])

    # 2. "Show refrigerators under ₹1,000 per month" — real catalogue search
    def test_product_search_real_catalogue(self):
        res = process_ai_concierge_chat(self.customer_a, 'Show refrigerators under ₹1,000 per month')
        self.assertGreater(len(res.get('cards', [])), 0)
        self.assertIn('Whirlpool', res['cards'][0]['brand'])
        self.assertLessEqual(res['cards'][0]['monthly_price'], 1000)

    # 3. Contextual search follow-up — "show cheaper ones"
    def test_contextual_follow_up_search(self):
        history = [
            {'sender': 'user', 'text': 'Show refrigerators'},
            {'sender': 'bot', 'text': 'Found refrigerators', 'cards': [{'id': self.appliance1.id}]}
        ]
        res = process_ai_concierge_chat(self.customer_a, 'show cheaper ones', history=history)
        self.assertGreater(len(res.get('cards', [])), 0)
        # Should return Whirlpool (899) before Samsung (1499)
        self.assertEqual(res['cards'][0]['id'], self.appliance2.id)

    # 4. Product comparison — "Compare the first two"
    def test_compare_appliances(self):
        history = [
            {'sender': 'user', 'text': 'Show refrigerators'},
            {'sender': 'bot', 'text': 'Here are fridges', 'cards': [{'id': self.appliance1.id}, {'id': self.appliance2.id}]}
        ]
        res = process_ai_concierge_chat(self.customer_a, 'Compare the first two', history=history)
        self.assertIn('Comparison:', res['text'])
        self.assertIn('Samsung', res['text'])
        self.assertIn('Whirlpool', res['text'])
        self.assertEqual(len(res.get('cards', [])), 2)

    # 5. Rental calculation — "Calculate the cost for six months"
    def test_rental_calculation_accurate(self):
        res = process_ai_concierge_chat(self.customer_a, 'Calculate the cost for six months on Samsung', current_appliance_id=self.appliance1.id)
        self.assertIn('Exact Rental Cost Breakdown', res['text'])
        self.assertIn('6 Months', res['text'])
        self.assertIn('Refundable Security Deposit', res['text'])

    # 6. CRITICAL TEST: "What is the total amount I have paid for all my appliances?"
    def test_total_amount_paid_authenticated(self):
        res = process_ai_concierge_chat(self.customer_a, 'What is the total amount I have paid for all my appliances?')
        # MUST NOT return product cards!
        self.assertEqual(len(res.get('cards', [])), 0)
        # Total should be 2499.00 + 1499.00 = 3998.00
        self.assertIn('3,998.00', res['text'])
        self.assertIn('2 payment(s)', res['text'])
        self.assertIn('PMT-2026-TEST01', res['text'])
        self.assertIn('Aarav', res['text'])

    # 7. "How much have I received back in refunds?"
    def test_refunds_summary_authenticated(self):
        res = process_ai_concierge_chat(self.customer_a, 'How much have I received back in refunds?')
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertIn('Refund & Settlement Summary', res['text'])
        self.assertIn('0.00', res['text'])

    # 8. "Where is my latest order?" — actual order lookup
    def test_order_status_lookup(self):
        res = process_ai_concierge_chat(self.customer_a, 'Where is my latest order?')
        self.assertIn('RN-2026-TEST01', res['text'])
        self.assertIn('Samsung', res['text'])
        self.assertIn('Rental Active', res['text'])

    # 9. "What is the cancellation policy?" — verified policy response
    def test_cancellation_policy_response(self):
        res = process_ai_concierge_chat(self.customer_a, 'What is the cancellation policy?')
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertIn('Return & Cancellation Policy', res['text'])
        self.assertIn('100% full refund', res['text'])
        self.assertIn('199 reverse-transit fee', res['text'])

    # 9b. CRITICAL TEST: "Can I return an appliance?" — must answer return policy, 0 product cards
    def test_can_i_return_an_appliance_policy(self):
        res = process_ai_concierge_chat(self.customer_a, 'Can I return an appliance?')
        # MUST NOT return product cards!
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertIn('return your appliance at any time', res['text'])
        self.assertIn('7-day advance notice', res['text'])
        self.assertIn('5 to 7 business days', res['text'])
        self.assertEqual(res.get('action', {}).get('url'), '/dashboard/rentals')

    # 10. "My washing machine is not working" — relevant maintenance assistance
    def test_maintenance_breakdown_assistance(self):
        res = process_ai_concierge_chat(self.customer_a, 'My washing machine is not working')
        self.assertIn('Zero-Cost Maintenance Guarantee', res['text'])
        self.assertIn('24-Hour SLA', res['text'])
        self.assertIn('48-Hour Swap', res['text'])

    # 11. "Show my payments" while logged out — requests authentication
    def test_payment_logged_out_requires_auth(self):
        res = process_ai_concierge_chat(None, 'Show my payments')
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertEqual(res.get('action', {}).get('type'), 'login')
        self.assertIn('Authentication Required', res['text'])

    # 12. Security Isolation: Customer B cannot see Customer A's records
    def test_customer_data_isolation(self):
        # Customer B has 0 payments
        res_b = process_ai_concierge_chat(self.customer_b, 'What is the total amount I have paid for all my appliances?')
        self.assertEqual(len(res_b.get('cards', [])), 0)
        self.assertIn('no completed rental payments were found', res_b['text'])
        self.assertNotIn('3,998', res_b['text'])
        self.assertNotIn('RN-2026-TEST01', res_b['text'])

    # 13. Ambiguous query prompt for clarification
    def test_ambiguous_query_asks_clarification(self):
        res = process_ai_concierge_chat(self.customer_a, 'tell me details')
        self.assertEqual(len(res.get('cards', [])), 0)
        self.assertIn('Could you please clarify', res['text'])

    # 14. Missing records honest explanation
    def test_customer_with_no_orders_gets_honest_response(self):
        res = process_ai_concierge_chat(self.customer_b, 'Where is my order?')
        self.assertIn('do not have any active or past rental orders', res['text'])
        self.assertEqual(len(res.get('cards', [])), 0)
