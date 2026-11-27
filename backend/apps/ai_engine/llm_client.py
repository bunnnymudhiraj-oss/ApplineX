"""
ApplineX AI Concierge - LLM Integration Client
Provides OpenAI / Gemini-compatible conversational tool-calling interface.
If no LLM API key is configured or the external provider times out / fails,
the system falls back gracefully to the deterministic tool-execution layer.
"""
import os
import json
import logging
import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# Available LLM Tools Schema for OpenAI-compatible function calling
AVAILABLE_TOOLS_SCHEMA = [
    {
        "type": "function",
        "function": {
            "name": "get_customer_payments",
            "description": "Retrieve the authenticated customer's payment history, total amount paid, refunds, and pending dues. Never pass user ID; authenticated session is used.",
            "parameters": {
                "type": "object",
                "properties": {
                    "refund_focus": {
                        "type": "boolean",
                        "description": "True if customer specifically asked about refunds received or deposit returns."
                    }
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_customer_orders",
            "description": "Retrieve the authenticated customer's rental orders, active appliances, and delivery tracking status.",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "search_catalogue",
            "description": "Search the real ApplineX appliance database catalogue by category, monthly budget, brand, or feature.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query_text": {"type": "string", "description": "Search keywords like 'refrigerator', '1.5 ton AC', etc."},
                    "category_slug": {"type": "string", "description": "Category slug like 'refrigerators', 'air-conditioners', 'washing-machines'"},
                    "max_price": {"type": "number", "description": "Maximum monthly rental budget in INR"},
                    "min_price": {"type": "number", "description": "Minimum monthly rental budget in INR"},
                    "sort_by": {"type": "string", "enum": ["cheapest", "deposit", "rating"], "description": "Sorting preference"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "calculate_rental_cost",
            "description": "Calculate exact tenure-based rental pricing, discounts, deposit, and upfront total due at checkout.",
            "parameters": {
                "type": "object",
                "properties": {
                    "appliance_id": {"type": "integer", "description": "ID of the target appliance"},
                    "months": {"type": "integer", "description": "Tenure in months (3, 6, 12, 24, 36)"},
                    "query_text": {"type": "string", "description": "Appliance name or category if ID is unknown"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "compare_appliances",
            "description": "Compare two appliances side-by-side on monthly rent, refundable deposit, energy rating, and capacity.",
            "parameters": {
                "type": "object",
                "properties": {
                    "appliance_ids": {"type": "array", "items": {"type": "integer"}, "description": "Array of 2 appliance IDs"},
                    "query_text": {"type": "string", "description": "Names or category of appliances to compare"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_maintenance_or_support",
            "description": "Handle breakdown reports, service requests, maintenance SLA explanations, and support tickets.",
            "parameters": {
                "type": "object",
                "properties": {
                    "issue_reported": {"type": "string", "description": "Description of the fault or breakdown reported by the customer"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_policy_faq",
            "description": "Retrieve verified company policies on returning appliances, cancellations, refundable security deposit, relocation, or doorstep maintenance.",
            "parameters": {
                "type": "object",
                "properties": {
                    "topic": {"type": "string", "description": "Policy topic: 'return', 'cancellation', 'deposit', 'maintenance', 'relocation'"}
                }
            }
        }
    }
]

SYSTEM_PROMPT = """You are the ApplineX AI Rental Concierge, a smart, polite, and helpful assistant for ApplineX — India's premier smart appliance rental platform.
Your goals:
1. Understand the user's intent naturally.
2. If the user asks about their personal payments, amount paid, refunds, orders, or support tickets, ALWAYS select the appropriate account tool. Never guess numbers or show product recommendations for payment questions.
3. If the user asks policy or procedure questions (such as "Can I return an appliance?", cancellation terms, deposit refund, maintenance), use get_policy_faq. Never return product search cards for policy questions.
4. If the user is searching for appliances, search the real catalogue using search_catalogue.
5. If the user is calculating costs, use calculate_rental_cost.
6. If the user is greeting you or asking general chitchat, respond warmly and naturally without querying tools.
7. All monetary figures are in Indian Rupees (₹).
8. Keep answers concise, factual, and accurate. Never invent products or transactions.
"""


def is_llm_configured():
    """Check if an external LLM API key is configured."""
    key = os.environ.get('OPENAI_API_KEY') or os.environ.get('GEMINI_API_KEY') or os.environ.get('LLM_API_KEY') or getattr(settings, 'LLM_API_KEY', None)
    return bool(key and str(key).strip())


def call_llm_router(user, message, history=None):
    """
    Attempt to use external LLM provider if configured.
    Returns:
        dict: {'tool_name': str, 'tool_args': dict} or {'text': str}
        None: if LLM is not configured, timed out, or encountered an error.
    """
    api_key = os.environ.get('OPENAI_API_KEY') or os.environ.get('LLM_API_KEY') or getattr(settings, 'LLM_API_KEY', None)
    if not api_key:
        return None

    api_base = os.environ.get('OPENAI_API_BASE', 'https://api.openai.com/v1')
    model_name = os.environ.get('OPENAI_MODEL', 'gpt-4o-mini')

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]

    # Add conversation history
    if history and isinstance(history, list):
        for h in history[-5:]:
            role = 'assistant' if h.get('sender') == 'bot' else 'user'
            text = h.get('text') or h.get('message') or ''
            if text:
                messages.append({"role": role, "content": text})

    messages.append({"role": "user", "content": message})

    payload = {
        "model": model_name,
        "messages": messages,
        "tools": AVAILABLE_TOOLS_SCHEMA,
        "tool_choice": "auto",
        "temperature": 0.2,
        "max_tokens": 500
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }

    try:
        response = requests.post(
            f"{api_base.rstrip('/')}/chat/completions",
            headers=headers,
            json=payload,
            timeout=7
        )
        if response.status_code != 200:
            logger.warning(f"LLM API returned status {response.status_code}: {response.text}")
            return None

        data = response.json()
        choice = data.get('choices', [{}])[0]
        msg = choice.get('message', {})

        tool_calls = msg.get('tool_calls')
        if tool_calls and len(tool_calls) > 0:
            fn = tool_calls[0].get('function', {})
            fn_name = fn.get('name')
            try:
                fn_args = json.loads(fn.get('arguments', '{}'))
            except Exception:
                fn_args = {}
            return {'tool_name': fn_name, 'tool_args': fn_args}

        if msg.get('content'):
            return {'text': msg.get('content')}

    except Exception as e:
        logger.warning(f"LLM call failed with error: {e}. Gracefully falling back to deterministic router.")
        return None

    return None
