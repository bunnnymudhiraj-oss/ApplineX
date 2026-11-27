"""
ApplineX AI Concierge - Intelligent Intent Classifier & Context Router
Understands customer intent, manages multi-turn conversation memory,
resolves pronouns and follow-up references, and routes to secure backend tools.
"""
import re
from apps.ai_engine.tools import (
    tool_customer_payments,
    tool_customer_orders,
    tool_customer_maintenance_and_support,
    tool_overdue_and_recovery,
    tool_settlement_calculator,
    tool_search_catalogue,
    tool_calculate_rental_cost,
    tool_compare_appliances,
    tool_policy_faq,
    tool_general_conversation
)


def extract_conversation_context(history):
    """
    Extract relevant context from conversation history:
    - recently displayed appliance IDs
    - recently mentioned categories
    - recent tenure months
    - last conversational intent/topic
    """
    context = {
        'last_appliance_ids': [],
        'last_category': None,
        'last_months': None,
        'last_intent': None,
    }
    if not history or not isinstance(history, list):
        return context

    # Traverse recent history from newest to oldest
    for msg in reversed(history[-6:]):
        text = (msg.get('text') or msg.get('message') or '').lower()

        # Check for numbers of months
        if not context['last_months']:
            m = re.search(r'(\d+)\s*(?:month|mos|mo|months)', text)
            if m:
                context['last_months'] = int(m.group(1))

        # Check for category mentions
        if not context['last_category']:
            for cat_slug, terms in [
                ('refrigerators', ['refrigerator', 'fridge']),
                ('air-conditioners', ['ac', 'air conditioner']),
                ('washing-machines', ['washing machine', 'washer']),
                ('smart-tvs', ['tv', 'television']),
                ('microwaves-ovens', ['microwave', 'oven']),
                ('water-purifiers', ['purifier', 'ro']),
            ]:
                if any(t in text for t in terms):
                    context['last_category'] = cat_slug
                    break

        # Check if message payload had cards with appliance IDs
        if not context['last_appliance_ids'] and msg.get('cards'):
            for card in msg['cards']:
                if isinstance(card, dict) and card.get('id'):
                    context['last_appliance_ids'].append(card['id'])

    return context


def classify_and_route_intent(user, message, history=None, current_appliance_id=None):
    """
    Main conversational decision engine.
    Determines user intent, selects and executes the appropriate backend tool,
    and returns a natural, factual response.
    """
    raw_text = (message or '').strip()
    q = raw_text.lower()
    context = extract_conversation_context(history)

    if current_appliance_id and current_appliance_id not in context['last_appliance_ids']:
        context['last_appliance_ids'].insert(0, current_appliance_id)

    # =========================================================================
    # INTENT 0: OVERDUE, REMINDER, LATE FEE & RECOVERY INQUIRIES
    # =========================================================================
    recovery_indicators = [
        # Reminder received but not paid
        r'\b(?:reminder|reminded)\b.*\b(?:not\s+paid|haven\'t\s+paid|havent\s+paid|have\s+not\s+paid|unpaid|yet)\b',
        r'\b(?:received|got)\b.*\b(?:reminder|notification)\b',
        # Seven days / persistent non-payment / what happens now
        r'\b(?:did\s+not\s+pay|didn\'t\s+pay|didnt\s+pay|haven\'t\s+paid|not\s+paid|overdue)\b.*\b(?:seven\s+days|7\s+days|week|weeks|what\s+happens)\b',
        r'\b(?:what\s+happens\s+now|what\s+happens\s+if\s+i\s+don\'t\s+pay|what\s+happens\s+when\s+overdue|what\s+happens\s+if\s+i\s+do\s*not\s+pay)\b',
        # Paid but still getting reminders
        r'\b(?:paid|already\s+paid)\b.*\b(?:still\s+getting\s+reminders?|getting\s+reminders?|stop\s+reminders?|received\s+reminder)\b',
        r'\b(?:why\s+am\s+i\s+still\s+getting\s+reminders?)\b',
        # Failed payments
        r'\b(?:payment\s+failed|failed\s+to\s+pay|transaction\s+failed|payment\s+declined|payment\s+did\s*not\s+go\s+through|card\s+declined)\b',
        r'\b(?:cannot\s+pay\s+because|unable\s+to\s+pay\s+because)\b.*\b(?:failed|error|decline)\b',
        # Financial hardship
        r'\b(?:cannot\s+afford|can\'t\s+afford|cannot\s+pay\s+right\s+now|can\'t\s+pay\s+right\s+now|hardship|financial\s+difficult|payment\s+arrangement|need\s+more\s+time|extension)\b',
        # Late fee questions
        r'\b(?:why\s+am\s+i\s+charged\s+a\s+late\s+fee|why\s+late\s+fee|why\s+is\s+there\s+a\s+late\s+fee|explain\s+late\s+fee|late\s+fee\s+calculation|why\s+penalty)\b',
    ]

    if any(re.search(pat, q) for pat in recovery_indicators):
        return tool_overdue_and_recovery(user=user, message=raw_text, context=context)

    # Secondary check for specific phrasing
    if ('reminder' in q and ('haven\'t' in q or 'havent' in q or 'have not' in q or 'not paid' in q)) or \
       ('7 days' in q and ('pay' in q or 'overdue' in q)) or \
       ('seven days' in q and ('pay' in q or 'overdue' in q)) or \
       ('paid' in q and 'still' in q and 'reminder' in q) or \
       ('late fee' in q and ('why' in q or 'explain' in q or 'charged' in q)):
        return tool_overdue_and_recovery(user=user, message=raw_text, context=context)

    # =========================================================================
    # INTENT 0.5: RENTAL BILLING, CANCELLATION & FINAL SETTLEMENT CALCULATOR
    # =========================================================================
    settlement_indicators = [
        r'\b(?:how\s+much\s+(?:do\s+i\s+need\s+to\s+pay|will\s+i\s+get\s+back|to\s+cancel|refund\s+will\s+i\s+get|to\s+return))\b',
        r'\b(?:final\s+settlement|settlement\s+calculator|calculate\s+settlement|settlement\s+amount|settlement\s+breakdown)\b',
        r'\b(?:cancel\s+(?:after|my\s+rental)|early\s+(?:cancellation|return)\s+(?:charges?|fee|settlement|cost))\b',
        r'\b(?:if\s+i\s+(?:cancel|return)\s+(?:after|early|today|now))\b',
        r'\b(?:deposit\s+refund\s+amount|how\s+much\s+deposit\s+(?:back|refund))\b',
        r'\b(?:how\s+much\s+if\s+i\s+return)\b',
    ]

    if any(re.search(pat, q) for pat in settlement_indicators):
        return tool_settlement_calculator(user=user, message=raw_text, context=context)

    if ('settlement' in q) or \
       ('cancel' in q and ('how much' in q or 'cost' in q or 'fee' in q or 'charges' in q or 'pay' in q or 'back' in q)) or \
       ('return' in q and ('how much' in q or 'after 1 month' in q or 'refund' in q or 'breakdown' in q)):
        return tool_settlement_calculator(user=user, message=raw_text, context=context)

    # =========================================================================
    # INTENT 1: CUSTOMER PAYMENTS, BILLING & REFUNDS
    # =========================================================================
    payment_indicators = [
        r'\b(?:total\s+(?:amount|rent)?\s*(?:i\s*have\s*paid|paid|spent|deducted))\b',
        r'\b(?:how\s+much\s+(?:have\s*i\s*paid|did\s*i\s*pay|i\s*spent|i\s*have\s*spent))\b',
        r'\b(?:what\s+(?:have\s*i\s*paid|is\s*(?:my\s*)?total\s*payment))\b',
        r'\b(?:show\s*(?:my\s*)?(?:previous\s*)?(?:rental\s*)?payments?)\b',
        r'\b(?:my\s*(?:payment\s*history|receipts?|invoices?|billing|dues))\b',
        r'\b(?:pending\s*payments?|unpaid\s*dues)\b',
    ]

    refund_indicators = [
        r'\b(?:how\s+much\s+(?:have\s*i\s*received\s*back\s*in\s*refunds?|refund\s*(?:did\s*i\s*get|received)))\b',
        r'\b(?:my\s*refunds?|refund\s*status|received\s*back\s*in\s*refunds?)\b',
        r'\b(?:when\s*will\s*i\s*get\s*(?:my\s*)?refund)\b',
        r'\b(?:did\s*i\s*get\s*(?:a\s*)?refund)\b',
    ]

    is_payment_query = any(re.search(pat, q) for pat in payment_indicators)
    is_refund_query = any(re.search(pat, q) for pat in refund_indicators)

    if not is_payment_query and not is_refund_query:
        if ('paid' in q or 'payments' in q) and ('my' in q or 'i have' in q or 'so far' in q or 'total' in q):
            is_payment_query = True
        elif 'refund' in q and ('my' in q or 'received' in q or 'get back' in q):
            is_refund_query = True

    if is_payment_query or is_refund_query:
        return tool_customer_payments(
            user=user,
            context=context,
            refund_focus=is_refund_query
        )

    # =========================================================================
    # INTENT 2: CUSTOMER RENTAL ORDERS & DELIVERY TRACKING
    # =========================================================================
    order_indicators = [
        r'\b(?:where\s+is\s+my\s+(?:latest\s+|active\s+|current\s+|recent\s*)?(?:order|appliance|delivery|rental|item|booking))\b',
        r'\b(?:status\s+of\s+my\s+(?:latest\s+|active\s+|current\s*)?(?:rental|order|booking))\b',
        r'\b(?:when\s+(?:is|will)\s+my\s+(?:appliance|order|delivery)\s+(?:expected\s*to\s*arrive|arrive|delivered|dispatched))\b',
        r'\b(?:track\s+(?:my\s*)?(?:latest\s*)?(?:order|delivery|rental))\b',
        r'\b(?:my\s+(?:latest\s+|active\s+)?(?:orders?|rentals?|bookings?|deliver(?:y|ies)))\b',
        r'\b(?:show\s+my\s+(?:active\s+)?rentals?)\b',
    ]

    if any(re.search(pat, q) for pat in order_indicators):
        return tool_customer_orders(user=user, context=context)

    # =========================================================================
    # INTENT 3: MAINTENANCE, BREAKDOWNS & SERVICE TICKETS
    # =========================================================================
    breakdown_indicators = [
        r'\b(?:stopped\s+working|not\s+working|broken|broke|malfunction|damage|damaged|leaking|repair|fix)\b',
        r'\b(?:technician|service\s*request|raise\s*ticket|complaint)\b',
    ]
    ticket_indicators = [
        r'\b(?:status\s+of\s+my\s+support\s*ticket|my\s+support\s*tickets?|my\s+maintenance\s*requests?)\b',
        r'\b(?:show\s+my\s+(?:maintenance|tickets|complaints))\b',
    ]

    if any(re.search(pat, q) for pat in ticket_indicators):
        return tool_customer_maintenance_and_support(user=user, context=context, issue_reported=None)

    if any(re.search(pat, q) for pat in breakdown_indicators):
        return tool_customer_maintenance_and_support(user=user, context=context, issue_reported=raw_text)

    # =========================================================================
    # INTENT 4: VERIFIED POLICIES & FAQS
    # =========================================================================
    policy_indicators = [
        r'\b(?:can\s*i\s*(?:early\s*)?return|how\s*(?:can|do|to)\s*(?:i\s*)?return|return\s*(?:an?\s*)?(?:appliance|rental|order|item|product)|returning\s*(?:an?\s*)?(?:appliance|rental|order)|return\s*(?:policy|process|terms|procedure|rules)|return\s*early|early\s*return)\b',
        r'\b(?:cancellation\s*policy|how\s*(?:can|do|to)\s*(?:i\s*)?cancel|can\s*i\s*cancel|cancel\s*(?:my\s*)?rental|cancel\s*(?:an?\s*)?(?:appliance|order|booking)|stop\s*rental|end\s*tenure|terminate\s*rental|return\s*policy)\b',
        r'\b(?:security\s*deposit\s*(?:policy|work|rules|terms)|how\s+does\s*(?:the\s*)?deposit\s*work|deposit\s*refund(?:able)?)\b',
        r'\b(?:maintenance\s*policy|free\s*maintenance|repair\s*policy|service\s*policy)\b',
        r'\b(?:relocation\s*policy|shift\s*homes?|moving\s*house|free\s*relocation)\b',
        r'\b(?:how\s+does\s+applinex\s+work|explain\s+applinex|what\s+is\s+applinex)\b',
    ]

    if any(re.search(pat, q) for pat in policy_indicators):
        return tool_policy_faq(topic=q)

    # =========================================================================
    # INTENT 5: RENTAL CALCULATIONS & TENURE PRICING
    # =========================================================================
    calc_indicators = [
        r'\b(?:how\s+much\s+(?:will|do)\s*i\s*pay\s+for\s+\w+)\b',
        r'\b(?:calculate\s+(?:the\s*)?cost\s+for\s+\w+)\b',
        r'\b(?:cost\s+for\s+(?:\d+|one|two|three|six|twelve|twenty[- ]four|thirty[- ]six)\s*(?:month|year|mos|mo|months|years))\b',
        r'\b(?:calculate\s+it\s+for\s+\w+)\b',
        r'\b(?:compare\s+renting\s+(?:with|vs|and)\s*buying)\b',
        r'\b(?:tenure\s+pricing|tenure\s+cost|calculate\s+rent)\b',
    ]

    word_nums = {
        'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6,
        'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12,
        'twenty-four': 24, 'twenty four': 24, 'thirty-six': 36, 'thirty six': 36
    }

    months = None
    months_match = re.search(r'(\d+)\s*(?:month|mos|mo|months)', q)
    if months_match:
        months = int(months_match.group(1))
    else:
        word_months_match = re.search(r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty[- ]four|thirty[- ]six)\s*(?:month|mos|mo|months)', q)
        if word_months_match:
            months = word_nums.get(word_months_match.group(1))

    if not months:
        years_match = re.search(r'(\d+|one|two|three)\s*(?:year|yr|years)', q)
        if years_match:
            val = years_match.group(1)
            months = (int(val) if val.isdigit() else word_nums.get(val, 1)) * 12

    is_calc_query = any(re.search(pat, q) for pat in calc_indicators)

    if not is_calc_query and months and ('cost' in q or 'pay' in q or 'rent' in q or 'what about' in q or 'for' in q):
        is_calc_query = True

    if is_calc_query:
        calc_months = months or context.get('last_months') or 3
        target_app_id = current_appliance_id
        if not target_app_id and context.get('last_appliance_ids'):
            target_app_id = context['last_appliance_ids'][0]

        return tool_calculate_rental_cost(
            appliance_id=target_app_id,
            months=calc_months,
            query_text=raw_text,
            context=context
        )

    # =========================================================================
    # INTENT 6: PRODUCT COMPARISON
    # =========================================================================
    compare_indicators = [
        r'\b(?:compare\s+(?:the\s*)?(?:first\s*two|both|these|those|them))\b',
        r'\b(?:compare\s+\w+\s+(?:and|with|vs)\s+\w+)\b',
        r'\b(?:difference\s+between\s+\w+)\b',
        r'\b(?:which\s+(?:one\s*)?is\s*(?:better|cheaper|more\s*suitable))\b',
        r'\b(?:which\s+(?:one\s*)?has\s*(?:the\s*)?(?:lower|lowest)\s*deposit)\b',
    ]

    if any(re.search(pat, q) for pat in compare_indicators):
        if 'lowest deposit' in q or 'lower deposit' in q:
            if context.get('last_appliance_ids') and len(context['last_appliance_ids']) >= 2:
                return tool_compare_appliances(
                    appliance_ids=context['last_appliance_ids'][:2],
                    query_text=raw_text,
                    context=context
                )

        return tool_compare_appliances(
            query_text=raw_text,
            context=context
        )

    # =========================================================================
    # INTENT 7: GREETING & GENERAL CONVERSATION
    # =========================================================================
    greeting_patterns = [
        r'^(?:hi|hello|hey|good\s+morning|good\s+evening|good\s+afternoon|namaste|greetings)\b',
        r'\b(?:thank\s*you|thanks|appreciate\s*it|great\s*job)\b',
        r'\b(?:who\s+are\s+you|what\s+can\s+you\s+do|help\s+me)\b',
    ]

    if any(re.search(pat, q) for pat in greeting_patterns) and len(q.split()) <= 6:
        return tool_general_conversation(intent='greeting', message=raw_text)

    # =========================================================================
    # INTENT 8: PRODUCT DISCOVERY & CATALOGUE SEARCH
    # =========================================================================
    max_price = None
    min_price = None

    max_match = re.search(r'\b(?:under|below|less than|max(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)', q)
    if max_match:
        try:
            max_price = int(re.sub(r'[^\d]', '', max_match.group(1)))
        except (ValueError, TypeError):
            pass

    if not max_price:
        min_match = re.search(r'\b(?:above|more than|min(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)', q)
        if min_match:
            try:
                min_price = int(re.sub(r'[^\d]', '', min_match.group(1)))
            except (ValueError, TypeError):
                pass

    has_specific_category = any(w in q for w in [
        'refrigerator', 'fridge', 'washing machine', 'washer', 'ac', 'air conditioner',
        'tv', 'television', 'microwave', 'oven', 'purifier', 'cooler', 'dishwasher'
    ])

    has_explicit_product_intent = any(re.search(pat, q) for pat in [
        r'\b(?:find|show|search|browse|explore|recommend|suggest|list|get|want|need)\s+(?:me\s+)?(?:some\s+)?(?:all\s+)?(?:smart\s+)?appliances?\b',
        r'\bappliances?\s+(?:under|below|around|available|options|for\s+rent|to\s+rent|catalogue|catalog)\b',
        r'\b(?:rent|rental)\s+appliances?\b'
    ])

    has_followup_search = any(k in q for k in ['cheaper', 'more expensive', 'other options', 'show more', 'different ones', 'cheaper ones', 'other models', 'alternatives'])
    if has_followup_search or has_specific_category or has_explicit_product_intent or max_price or min_price:
        sort_by = 'price_low_high' if any(k in q for k in ['cheaper', 'lowest', 'budget', 'affordable']) else None
        return tool_search_catalogue(
            query_text=raw_text,
            min_price=min_price,
            max_price=max_price,
            sort_by=sort_by,
            context=context
        )

    # =========================================================================
    # INTENT 9: AMBIGUOUS QUERY / SHORT CLARIFICATION
    # =========================================================================
    if len(q.split()) <= 3 and ('more' in q or 'details' in q or 'it' in q or 'those' in q):
        return {
            'text': (
                "Could you please clarify which appliance or topic you're referring to? "
                "You can specify a product category (e.g. *'Refrigerators'*), ask for rental calculations, or check your orders."
            ),
            'cards': [],
            'suggested_prompts': ['Browse Refrigerators', 'How does deposit refund work?', 'Where is my order?']
        }

    return {
        'text': (
            "I'm here to help with all your ApplineX rental needs! You can ask me to:\n\n"
            "• 🔍 **Search:** *'Find refrigerators under ₹1,000/mo'*\n"
            "• ⚖️ **Compare:** *'Compare top 2 washing machines'*\n"
            "• 📊 **Calculate:** *'Calculate cost for 6 months on an AC'*\n"
            "• 💳 **Payment & Recovery:** *'I received the payment reminder, but have not paid yet'* or *'Why am I charged a late fee?'*\n"
            "• 📦 **Delivery:** *'Where is my order?'*\n"
            "• 🛠️ **Service:** *'My appliance stopped working'*"
        ),
        'cards': [],
        'suggested_prompts': [
            'I received the payment reminder, but I have not paid yet',
            'Why am I charged a late fee?',
            'I did not pay for seven days. What happens now?',
            'How much have I paid so far?'
        ]
    }
