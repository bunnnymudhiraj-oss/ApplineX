# ApplineX Frontend — Enterprise Appliance Rental Platform

Modern, responsive Single Page Application (SPA) built with **React 19**, **Vite 8**, **React Router v7**, and **Recharts**, delivering an intuitive e-commerce, rental lifecycle, and predictive analytics dashboard.

---

## 🛠️ Technology Stack

| Domain | Technology / Library | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Framework** | React | `^19.2.8` | Declarative UI component hierarchy |
| **Bundler & Dev Server** | Vite | `^8.2.2` | High-speed ESM hot-module reloading & Rollup production builds |
| **Routing** | React Router DOM | `^7.18.2` | Client-side routing, protected auth routes & role gates |
| **Visualizations** | Recharts | `^3.10.1` | Time-series demand forecast, actual-vs-predicted curves |
| **HTTP Client** | Axios | `^1.19.0` | JWT authentication interceptors, API requests |
| **Iconography** | Lucide React | `^1.34.0` | Consistent enterprise icon set |
| **Linter** | Oxlint | `^1.79.0` | Fast Rust-based JavaScript/React linting |

---

## 📁 Directory Architecture

```text
frontend/
├── public/                 # Static assets, logos, and high-resolution product imagery
├── src/
│   ├── assets/             # Brand graphics, CSS styles
│   ├── components/
│   │   ├── auth/           # Login, registration, KYC verification modals
│   │   ├── charts/         # AiForecastChart, utilization analytics charts
│   │   ├── combos/         # Package builder, room-wise catalog, custom package cart
│   │   ├── common/         # Navbar, Footer, ErrorBoundary, SkeletonLoader, Modals
│   │   └── customer/       # CustomerServiceVisits, OverduePaymentBanner, SettlementCalculator
│   ├── context/
│   │   └── AuthContext.jsx # Global JWT auth session state & user role persistence
│   ├── pages/
│   │   ├── public/         # LandingPage, ApplianceCatalog, ProductDetail, TechnicianLogin
│   │   ├── customer/       # CustomerDashboard, MyRentals, SmartRecommendations, AiAssistantPage
│   │   ├── admin/          # AdminDashboard, AdminInventory, AdminAiInsights, AdminServiceVisits
│   │   └── technician/     # TechnicianDashboard, ServiceVisitActionModal
│   ├── services/
│   │   └── api.js          # Unified Axios client with JWT interceptors & endpoint services
│   ├── App.jsx             # Route definitions with role-based RouteGuard guards
│   └── main.jsx            # React root mount point & AuthProvider wrapper
├── vite.config.js          # Vite configuration with `/api` and `/media` reverse proxy to Django
└── package.json
```

---

## ⚡ Setup & Development

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher (v22 recommended)
- **npm**: v9.0.0 or higher

### 2. Install Dependencies
```bash
cd frontend
npm install
```

### 3. Start Development Server
```bash
npm run dev
```
The application will launch on `http://localhost:5173`. API requests prefixed with `/api` and `/media` are automatically forwarded to the backend running at `http://127.0.0.1:8000`.

### 4. Build for Production
```bash
npm run build
```
Generates minified, production-optimized static assets inside `frontend/dist/`.

---

## 🧭 Key Feature Workflows

### 1. Smart Recommendations (`/recommendations`)
- **Hybrid Scoring**: Combines physical home constraint rules (BHK size, occupant count, budget ceiling) with collaborative filtering peer affinity vectors.
- **Transparent Reasoning**: Displays explicit "Why Recommended" explanation cards and badges (e.g. *Collaborative Match*, *Capacity Fit*, *5-Star Energy Saver*).
- **Behavioral Telemetry**: Tracks customer clicks, item views, wishlist additions, and checkout events for continuous ML personalization.

### 2. Fleet Demand ML Insights (`/admin/ai-insights`)
- Displays forward 3-month demand forecasts with mathematically calculated 95% confidence intervals derived from residual standard errors ($s_e$).
- **Actual vs. Predicted Toggle**: Backtested 12-month residual visualization comparing observed rentals against model predictions.
- **Predictive Low-Stock Alerts**: Alerts warehouse managers when forecasted next-month demand exceeds available stock, with recommended restock quantities.

### 3. Payment Processing & Demo Sandbox
- **Simulated Checkout**: In local demo mode, transactions are visibly tagged as sandbox demonstrations (`is_simulated: true`) without misrepresenting live money transfers.
- **Cryptographic Webhook Handlers**: Ready for Razorpay HMAC-SHA256 signature verification in production.
