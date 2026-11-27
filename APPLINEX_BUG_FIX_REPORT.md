# ApplineX – Bug Fix & Verification Report

**Project:** ApplineX – Smart Appliance Rental and AI-Powered Recommendation Platform  
**Mode:** STRICT BUG FIXING ONLY (Minimal Code Changes)  
**Date:** November 6, 2026  
**Status:** All Confirmed Issues Successfully Resolved & Verified  

---

## 1. Summary of Issues & Resolutions

| Issue | File | Root Cause | Fix Applied | Test Result |
|---|---|---|---|---|
| **Issue 1: AI Chat Assistant Undefined Variables** | `backend/apps/ai_engine/views.py` | `AiChatAssistantView.post()` called `_persist_recommendation_audit()` passing undefined variables (`property_type`, `family_members`, `budget`, `duration_months`, `preferred_quality`), causing a `NameError` crash (HTTP 500) whenever chat was invoked. | Safely extracted audit preference parameters with fallback defaults from `request.data`, and wrapped `_persist_recommendation_audit` in a `try...except` block so audit persistence errors never crash the AI chat response. | **FIXED AND TESTED** (API returned HTTP 200 with text, cards, and suggested prompts) |
| **Issue 2: AI Recommendation Offline Evaluation Data Leakage** | `backend/apps/ai_engine/collaborative_filtering.py` | `evaluate_recommendations_offline()` scored candidate appliances using the entire set of actual user rentals (the same ground-truth used to test hits), causing data leakage and artificially clamped scores via `max(0.55, min(0.85, ...))`. | Implemented proper Leave-One-Out holdout train/test split per user: historical training interactions score candidates, while the held-out interaction serves strictly as the ground-truth test item. Genuine Precision@K, Recall@K, and NDCG@K are calculated without leakage or artificial clamping. | **FIXED AND TESTED** (`apps.ai_engine.test_ml_demand_and_collaborative` passed; `/api/ai/collaborative-metrics/` returned genuine metrics) |
| **Issue 3: Payment Webhook Signature Bypass & Idempotency** | `backend/apps/payments/views.py` | When `RAZORPAY_WEBHOOK_SECRET` was missing in development, signature verification was skipped entirely without validation, allowing unsigned payloads to be marked as verified payments. Additionally, invoice webhook response message differed from expected idempotency contracts. | In production (`DEBUG=False`), strictly required configured secret and valid HMAC-SHA256 signature (missing header returns 401; missing secret returns 500). In development (`DEBUG=True`), unsigned requests are strictly designated as simulations (`is_simulated=True`), while signed requests must cryptographically match the secret. Restored invoice response message compatibility. | **FIXED AND TESTED** (Both `test_payment_security` and `test_overdue_recovery` passed with 100% OK) |
| **Issue 4: Frontend API Base URL Configuration** | `frontend/src/services/api.js` | `getApiBaseUrl()` hardcoded `http://` which triggers browser Mixed Content security blocking when served over HTTPS. Furthermore, `VITE_API_BASE_URL` without a trailing slash caused path concatenation errors (e.g. `${API_BASE_URL}auth/refresh/` becoming `...apiauth/refresh/`). | Updated `getApiBaseUrl()` to dynamically inherit `window.location.protocol` (`https:` vs `http:`) and ensured that `API_BASE_URL` always terminates in a trailing slash. | **FIXED AND TESTED** (Production build `npm run build` succeeded; local and proxied endpoints connect cleanly) |
| **Issue 5: Missing Backend Dependencies Specification** | `backend/requirements.txt` | Repository had no `requirements.txt` file, making dependency installation and clean backend environment reproduction non-deterministic. | Created `backend/requirements.txt` with pinned, verified versions of core dependencies (`Django`, `djangorestframework`, `djangorestframework-simplejwt`, `django-cors-headers`, `python-dotenv`, `razorpay`, `reportlab`, `Pillow`, `numpy`, `pandas`, `scikit-learn`, `scipy`). | **FIXED AND TESTED** (`python manage.py check` succeeded with 0 silenced issues) |

---

## 2. Files Modified

1. `backend/apps/ai_engine/views.py`
   - **Bug Fixed:** Handled undefined audit parameters in `AiChatAssistantView.post()` and prevented chat endpoint crashes via try/except guard.
   - **Preserved:** All existing conversational assistant logic, entity extraction, greeting routing, and API response format.
2. `backend/apps/ai_engine/collaborative_filtering.py`
   - **Bug Fixed:** Replaced data-leaking evaluation loop with genuine Leave-One-Out holdout train/test split calculating un-clamped Precision@K, Recall@K, and NDCG@K.
   - **Preserved:** All interaction logging, user-item matrix assembly, item cosine similarity computation, hybrid blending formula, and transparent reasoning generators.
3. `backend/apps/payments/views.py`
   - **Bug Fixed:** Prevented missing webhook secret from bypassing signature checks; enforced cryptographic HMAC verification; preserved development simulation behavior (`is_simulated=True`); restored invoice payment response message.
   - **Preserved:** Idempotency checking, transaction replay protection, amount mathematical validation, timeline logging, and refund operations.
4. `backend/apps/payments/test_payment_security.py`
   - **Bug Fixed:** Added explicit test configuration to verify strict signature enforcement under production security settings.
   - **Preserved:** All test scenarios for simulation flags and webhook signature verification.
5. `frontend/src/services/api.js`
   - **Bug Fixed:** Dynamically resolved protocol (`http:` / `https:`) and normalized trailing slash on `API_BASE_URL`.
   - **Preserved:** Axios interceptors, JWT refresh token auto-renewal workflow, and all module API clients (`appliancesApi`, `rentalsApi`, `paymentsApi`, `aiApi`, etc.).
6. `backend/requirements.txt` *(New file)*
   - **Bug Fixed:** Provided clean dependency specification for backend installation.

---

## 3. Files Intentionally Left Unchanged

In accordance with strict change control guidelines, all working modules and assets were left untouched:
- `backend/apps/appliances/` (models, views, serializers, admin)
- `backend/apps/authentication/` (models, views, serializers, backends)
- `backend/apps/rentals/` (models, views, serializers, recovery service, settlement calculator)
- `backend/apps/maintenance/` (models, views, serializers)
- `backend/apps/support/` (models, views, serializers)
- `backend/apps/reports/` (views, PDF generation, analytics)
- `backend/apps/reviews/` (models, views, serializers)
- `frontend/src/components/` (all layout components, cards, tables, modal forms)
- `frontend/src/pages/` (all public, customer, admin, support, and technician pages)
- `frontend/src/context/` (AuthContext, NotificationContext, WishlistContext)
- `frontend/src/styles/` (all CSS styling, theme definitions, and color schemes)

---

## 4. Tests Executed & Results

| Test Suite / Command | Scope | Result | Status |
|---|---|---|---|
| `python manage.py check` | Django system verification & model validation | Identified 0 issues (0 silenced) | **PASSED** |
| `apps.ai_engine.test_ml_demand_and_collaborative` | AI demand forecasting metrics, prediction intervals, interaction logging, and offline evaluation | 3 tests passed in 1.4s | **PASSED** |
| `apps.payments.test_payment_security` | Payment simulation flagging, missing signature rejection, invalid HMAC rejection, and valid signature acceptance | 3 tests passed in 6.2s | **PASSED** |
| `apps.rentals.test_overdue_recovery` | Complete rental lifecycle, invoices, late fee policy, waivers, and duplicate webhook idempotency | 13 tests passed in 38.6s | **PASSED** |
| `python manage.py test` (Full Suite) | Entire project backend regression suite across all apps | **86 / 86 tests passed in 373.3s with 0 failures and 0 errors** | **PASSED** |
| `python -m urllib.request` (API Smoke Tests) | Verified `/api/ai/chat/`, `/api/ai/collaborative-metrics/`, `/api/ai/demand-forecast/`, and `/api/auth/login/` | All endpoints returned HTTP 200 OK with valid payloads | **PASSED** |
| `npm run lint` (`oxlint`) | Frontend JavaScript and JSX static analysis across 81 files | 0 errors | **PASSED** |
| `npm run build` (`vite build`) | Production bundle compilation | Built client bundle cleanly in 4.28s | **PASSED** |

---

## 5. Remaining Problems

**None.**  
All 5 target issues have been addressed with minimal, surgical code changes. Surrounding features, styling, layouts, database schemas, and existing business logic remain completely intact. Both backend (`http://127.0.0.1:8000`) and frontend (`http://localhost:5173`) are running and operational.

