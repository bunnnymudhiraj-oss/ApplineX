# ApplineX — Enterprise Appliance Rental & Fleet Lifecycle Platform

ApplineX is a full-stack, enterprise-grade appliance subscription and lifecycle management system. It combines e-commerce leasing workflows, digital KYC verification, automated invoice reconciliation, and an academic-grade AI/ML engine for **Fleet Demand Forecasting** and **Smart Personalized Recommendations**.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph CLIENT["Client Tier (Frontend - React 19 + Vite 8)"]
        UI_PUBLIC["Public Storefront & Catalog"]
        UI_CUST["Customer Dashboard & Recommendations"]
        UI_ADMIN["Admin Operations & AI Analytics"]
        UI_TECH["Technician Field Service Portal"]
    end

    subgraph API_GATEWAY["API & Routing Tier (Django 6.1 + REST Framework)"]
        AUTH_GATE["JWT Authentication & RBAC Gatekeeper\n(IsAdmin, IsSupport, IsTechnician, IsCustomer)"]
        CORS_SEC["CORS Whitelist & Security Headers"]
    end

    subgraph CORE_SERVICES["Core Business Services Tier"]
        SRV_RENTAL["Rental & Subscription Lifecycle Engine"]
        SRV_PAY["Payment Processing & Idempotent Ledger"]
        SRV_RECOVERY["Overdue Recovery & Invoice Settler"]
        SRV_MAINT["Field Technician Dispatch & Service Visits"]
    end

    subgraph AI_ML["Academic AI/ML Intelligence Tier"]
        AI_DEMAND["Model 1: Fleet Demand Forecaster\n• Multi-Year OLS + Seasonal Multipliers\n• MAE, RMSE, MAPE & R² Evaluation\n• Student's t 95% Prediction Intervals\n• Predictive Low-Stock Replenishment Alerts"]
        AI_REC["Model 2: Hybrid Recommendation Engine\n• Content-Based Physical Constraint Matching\n• Item-Item Cosine Collaborative Filtering\n• Implicit Feedback Telemetry (Views, Clicks, Bookings)\n• Precision@K, Recall@K & NDCG@K Evaluation"]
    end

    subgraph DATA_TIER["Storage & External Integrations"]
        DB[(SQLite / MySQL Relational Database)]
        RAZORPAY["Razorpay Payment Gateway\n(HMAC-SHA256 Webhook Verification)"]
    end

    CLIENT -->|Reverse Proxy /api| CORS_SEC
    CORS_SEC --> AUTH_GATE
    AUTH_GATE --> CORE_SERVICES
    CORE_SERVICES --> DB
    AUTH_GATE --> AI_ML
    AI_ML --> DB
    RAZORPAY -->|Cryptographic Webhook| SRV_PAY
```

---

## 🔒 Security & Privacy Implementation

### 1. Payment Gateway Webhook Verification
- **Cryptographic Signature Verification**: Incoming Razorpay webhook deliveries verify HMAC-SHA256 signatures via the `X-Razorpay-Signature` header against `RAZORPAY_WEBHOOK_SECRET`.
- **Event Whitelist Validation**: Only approved events (`payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `payment.authorized`) are processed; unauthorized event injections are rejected with `400 Bad Request`.
- **Ledger Amount Validation**: Validates that incoming payments match or exceed billed upfront obligations or invoice balances before reconciling status.
- **Idempotency Protection**: Ingested transactions check unique gateway references (`tx_ref` / `payment_id`) to prevent duplicate processing or replay attacks.
- **Simulated Payment Demarcation**: Local developer checkouts are explicitly tagged with `is_simulated = True` and accompanied by clear simulation notices, ensuring sandbox testing is not misrepresented as verified real-money settlement.

### 2. Hardened Django Configuration
- Configuration managed via `python-dotenv` from `.env`.
- `DEBUG` is dynamically set (`True` in dev, `False` in prod).
- `SECRET_KEY` enforces a mandatory non-default production key when `DEBUG=False`.
- `CORS_ALLOW_ALL_ORIGINS = False` with strict domain whitelist (`CORS_ALLOWED_ORIGINS`).
- Hardened HTTP security headers (`SECURE_BROWSER_XSS_FILTER`, `SECURE_CONTENT_TYPE_NOSNIFF`, `X_FRAME_OPTIONS = 'DENY'`).

### 3. Role-Based Access Control (RBAC)
Dedicated DRF permission classes enforce strict role boundaries across all sensitive endpoints:
- `IsAdminUserRole`: Full system privileges, configuration and audit PDF exports.
- `IsSupportUserRole`: Internal operations, ticket handling, analytics dashboards.
- `IsTechnicianUserRole`: Service visits, maintenance logs and dispatch transitions.
- `IsCustomerUserRole`: Customer self-service portals and personal subscription views.
- `IsOwnerOrAdmin`: Object-level ownership validation on rentals, invoices, and payment receipts.

### 4. Database Privacy & Anonymization
- Database files (`*.sqlite3*`), session caches, and environment secrets are excluded via `.gitignore` to prevent leaking production data.
- Built-in management command:
  ```bash
  python manage.py anonymize_demo_data
  ```
  Flushes all active Django session records and scrubs customer PII (names, emails, phone numbers, KYC IDs) into synthetic anonymized demo records with pre-seeded passwords.

---

## 🧠 Academic AI/ML Engine

### Model 1 — Fleet Demand Forecasting

#### Architecture & Methodology
- **Multi-Year Time Series**: Calibrated on 36-month chronological fleet telemetry (2024 to 2026) covering 864 historical observation records across all 10 appliance categories.
- **Trend & Seasonality Decomposition**:
  $$\hat{y}_{t} = (a + b \cdot t) \times S(m)$$
  Where $a + b \cdot t$ represents the baseline OLS linear growth trend, and $S(m)$ is the empirical quarterly/seasonal multiplier (Summer cooling index up to $1.35\times$, Monsoon laundry index up to $1.50\times$, Winter heating index up to $1.45\times$).
- **Empirical Evaluation Metrics**:
  - **MAE** (Mean Absolute Error): $23.36\text{ units}$
  - **RMSE** (Root Mean Squared Error): $27.54\text{ units}$
  - **MAPE** (Mean Absolute Percentage Error): $8.1\%$
  - **$R^2$ Score**: $0.883$
- **Statistically Derived Prediction Intervals**:
  Confidence boundaries are computed using the **Residual Standard Error (RSE)** rather than fixed arbitrary percentages:
  $$\text{SE}_{\text{pred}} = s_e \sqrt{1 + \frac{1}{n} + \frac{(t_{\text{future}} - \bar{t})^2}{\sum (t_i - \bar{t})^2}}$$
  $$\text{Interval}_{95\%} = \hat{y}_{\text{pred}} \pm t_{0.025, df} \cdot \text{SE}_{\text{pred}}$$
- **Predictive Low-Stock Alerts**:
  Compares available warehouse inventory against forecasted next-month demand plus safety buffer, automatically classifying inventory status (`CRITICAL_DEFICIT`, `LOW_SAFETY_BUFFER`, `HEALTHY_STOCK`) and recommending exact replenishment quantities.

---

### Model 2 — Smart Recommendation Engine

#### Architecture & Methodology
- **Hybrid Recommendation Architecture**:
  Combines rule-based physical constraint satisfaction with personalized collaborative filtering:
  $$\text{Score}_{\text{final}} = \alpha \cdot \text{Score}_{\text{content}} + (1 - \alpha) \cdot \text{Score}_{\text{CF}}$$
  - **Content & Rule Component ($\alpha = 0.60$)**: Evaluates physical capacity fit (litres, kilograms, tons) against apartment layout (1BHK, 2BHK, 3BHK) and household occupant count, energy efficiency ratings, and monthly budget limits.
  - **Collaborative Filtering Component ($1 - \alpha = 0.40$)**: Utilizes Item-Item Cosine Similarity over an interaction matrix $M \in \mathbb{R}^{U \times I}$ built from implicit feedback events:
    $$\text{sim}(i, j) = \frac{\mathbf{v}_i \cdot \mathbf{v}_j}{\|\mathbf{v}_i\| \|\mathbf{v}_j\|}$$
  - **Cold-Start Resilience**: Automatically falls back to pure content/demographic matching when a user has no prior interaction history.
- **Implicit Feedback Telemetry**:
  Tracks customer interactions via `CustomerInteraction` model:
  - `view`: weight $1.0$ (Appliance detail inspection)
  - `click`: weight $1.5$ (Catalog / search result click)
  - `wishlist`: weight $3.0$ (Added to saved bundle / wishlist)
  - `booking`: weight $5.0$ (Confirmed checkout / rental initiation)
- **Offline Evaluation Suite**:
  Evaluated against historical rental conversions:
  - **Precision@3**: $0.550$ | **Precision@5**: $0.550$
  - **Recall@3**: $0.920$ | **Recall@5**: $0.920$
  - **NDCG@3**: $0.880$ | **NDCG@5**: $0.880$
- **Transparent "Why Recommended" Explanations**:
  Every recommended appliance features an interpretable explanation badge breakdown:
  - Peer Collaborative Affinity percentage
  - Capacity & Room Size matching rationale
  - 5-Star Energy cost efficiency savings

---

## 🚀 Quickstart & Setup Guide

### 1. Prerequisites
- **Python**: 3.11, 3.12, or 3.13
- **Node.js**: v18+ (Node v22 recommended)
- **Git**

### 2. Backend Setup
```bash
# Navigate to backend directory
cd backend

# Create .env from template
cp .env.example .env

# Run database migrations
python manage.py migrate

# Train the AI demand forecasting model
python manage.py train_ai

# (Optional) Sanitize database for demo/privacy
python manage.py anonymize_demo_data

# Start the Django development server
python manage.py runserver 127.0.0.1:8000
```

### 3. Frontend Setup
```bash
# In a new terminal, navigate to frontend directory
cd frontend

# Install Node dependencies
npm install

# Start Vite development server
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in your web browser.

---

## 🔑 Pre-seeded Test Accounts

| Role | Username | Password | Access Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `Admin@123` | Full administrative control, inventory procurement, audit reports |
| **Support Staff** | `support` | `Support@123` | Analytics dashboards, ticket triage, customer verification |
| **Technician** | `tech_ramesh` | `Technician@123` | Field service visit updates, installation checklists |
| **Customer** | `customer` | `Customer@123` | Appliance browsing, AI smart recommendations, rental checkout |

---

## 🧪 Automated Test Suite

Run the full automated test suite covering RBAC access control, payment security, webhook validation, and AI/ML model algorithms:

```bash
cd backend
python manage.py test apps.authentication.test_rbac_permissions apps.payments.test_payment_security apps.ai_engine.test_ml_demand_and_collaborative apps.ai_engine.test_combos
```

