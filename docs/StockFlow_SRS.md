# Software Requirements Specification (SRS)
## StockFlow — AI-Powered Small-Business Inventory & Low-Stock Reorder System

**Version:** 2.0 (AI Intelligence & Dynamic Light/Dark UI Upgrade)  
**Date:** November 27, 2026  
**Prepared For:** Small Businesses, Retail Stores, Wholesalers & Shop Owners  
**Tech Stack:** React.js 18, Vite, Tailwind CSS, shadcn/ui, Recharts, Node.js, Express.js, MongoDB (Mongoose), JWT + bcryptjs, Google Gemini (`gemini-3.5-flash-lite`)  

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, AI intelligence, UI/UX, data, and security requirements for **StockFlow (v2.0)**—an AI-powered inventory management, demand forecasting, and automated low-stock reorder system built for small businesses, retail stores, and shop owners.

### 1.2 Scope
StockFlow replaces manual registers and fragmented spreadsheets with a unified, role-based SaaS platform featuring:
- Colorful, dynamic dashboard with switchable **Light & Dark Mode**
- Real-time stock status tracking and KPI valuation in INR (`₹`)
- **Hybrid AI Intelligence**: Google Gemini (`gemini-3.5-flash-lite`) paired with deterministic backend analytics and automatic rule-based fallback
- AI Inventory Assistant chat grounded strictly in live MongoDB data
- 7-day & 30-day demand forecasting with transparent insufficient-data reliability flags
- Smart reorder recommendations and atomic Purchase Order (PO) lifecycle (`Pending` → `Ordered` → `Received` / `Cancelled`)
- Immutable stock movement audit trail (`Stock In`, `Stock Out`, `Adjustment`, `Return`, `Purchase Received`)
- Deduplicated notifications, category/supplier management, reports, and CSV exports

### 1.3 Competitive Comparison (StockFlow vs. Existing Real-World Apps)
Compared to popular real-world small-business inventory applications (**Zoho Inventory**, **Sortly**, **Vyapar**, and **Manual Spreadsheets**), StockFlow provides distinct operational advantages for growing retail shops:

| Capability | **StockFlow (v2.0)** | **Sortly** | **Vyapar** | **Zoho Inventory** |
| :--- | :--- | :--- | :--- | :--- |
| **Built-in AI Chat Assistant** | Live Q&A over real DB stock, valuation & risks | Not included | Not included | Paid higher-tier add-ons only |
| **Transparent Demand Forecasting** | 7D/30D forecast + explicit *Insufficient Data* warning | Basic alerts only | No demand forecasting | Enterprise tiers only |
| **Inventory Health Score (0–100)** | Deterministic score + exact penalty breakdown | Not available | Not available | Not available |
| **Double-Receive PO & Negative-Stock Guards** | Enforced atomically at API & DB level | Manual adjustment | Basic checks | Available |
| **Deployment & Cost Control** | Self-hosted, zero per-seat SaaS lock-in, INR (`₹`) default | Per-user subscription limits | Desktop/mobile billing focus | Tiered SKU/order limits |
| **Modern SaaS UX & Theme** | Dynamic colorful UI + Light/Dark mode + mobile cards | Clean but basic | Accounting-heavy UI | Complex ERP-style forms |

### 1.4 Definitions & Acronyms
| Term | Definition |
| :--- | :--- |
| **SKU** | Stock Keeping Unit — unique uppercase alphanumeric product identifier |
| **PO** | Purchase Order — formal restock order placed with a supplier |
| **RBAC** | Role-Based Access Control (`Admin`, `Manager`, `Staff`) |
| **JWT** | JSON Web Token used for stateless Bearer authentication |
| **Hybrid AI** | Deterministic code for exact math + LLM (`gemini-3.5-flash-lite`) for natural-language explanations & chat |

---

## 2. Overall Description

### 2.1 Product Perspective
StockFlow uses a decoupled client-server REST architecture:
- **Client SPA (`client/`)**: React 18, Vite, Tailwind CSS (`darkMode: 'class'`), shadcn/ui (Radix UI), React Hook Form + Zod, Axios, Recharts, Sonner, and `ThemeContext` (`light` / `dark` persisted in `localStorage`).
- **API Server (`server/`)**: Node.js, Express.js, Mongoose ODM, Zod validation, JWT middleware, rate limiting, and server-side Google Gemini integration (`aiProviderService.js` + `aiAnalyticsService.js`).
- **Database (`MongoDB`)**: 8 indexed collections (`User`, `Product`, `Category`, `Supplier`, `StockMovement`, `PurchaseOrder`, `Notification`, `Settings`).

### 2.2 User Roles & Permissions
| Role | Responsibilities & Access Level |
| :--- | :--- |
| **Admin** | Full access: product/category/supplier CRUD, POs, stock movements, all reports, AI Insights & Chat, business settings, and team role management. |
| **Manager** | Operational management: product/category/supplier CRUD, PO creation/receiving, stock movements, AI Insights & Chat, and analytical reports. |
| **Staff** | Frontline store operations: view inventory, record `Stock In`, `Stock Out`, `Adjustment`, and `Return` movements, view standard reports, and query AI Insights & Chat. |

---

## 3. Functional Requirements

### 3.1 Authentication & Security (FR-AUTH)
- **FR-AUTH-01:** Registration (`POST /api/auth/register`), login (`POST /api/auth/login`), current session retrieval (`GET /api/auth/me`), profile editing (`PUT /api/auth/profile`), and password updates (`PUT /api/auth/password`).
- **FR-AUTH-02:** Passwords hashed via `bcryptjs` (salt rounds = 10); plain-text passwords are never stored or serialized.
- **FR-AUTH-03:** Protected routes enforce JWT verification (`protect`) and RBAC (`authorize`).

### 3.2 Dashboard & Dynamic Visualization (FR-DASH)
- **FR-DASH-01:** Display 5 KPI summary cards (Total Products, Total Stock Units, Low Stock, Out of Stock, Inventory Value in `₹`) with color-coded accents and live pulse indicators.
- **FR-DASH-02:** Render database-driven Recharts visualizations: Category Valuation Donut (with center total), 7D/30D Stock Movement Gradient Area Chart, and Low-Stock vs. Threshold Horizontal Bar Chart.
- **FR-DASH-03:** Display **AI Inventory Insights** banner (3–5 live insights with severity, relevant SKU, and suggested action), Immediate Reorders, Low-Stock Alerts, Recent Stock Movements, Recently Added Products, and Quick Actions (`Add Product`, `Stock In`, `Stock Out`, `Create Reorder`, `Ask AI`).

### 3.3 Inventory, Categories & Suppliers (FR-INV, FR-CAT, FR-SUP)
- **FR-INV-01:** Product CRUD with unique uppercase SKU (`HTTP 409` on duplicate), category, supplier, current/min/max stock levels, unit, cost/selling prices, and optional sparse barcode.
- **FR-INV-02:** Search, category/status filtering, sorting, pagination, bulk selection (export selected, move category, bulk delete), desktop table with visual stock progress bars, mobile card view, and CSV export.
- **FR-CAT-01:** Category CRUD with live product counts and valuation; blocks deletion if products exist unless reassigned to another category.
- **FR-SUP-01:** Supplier CRUD with detail modal displaying supplied products and PO history.

### 3.4 Smart Low-Stock Detection & Stock Movements (FR-STOCK)
- **FR-STOCK-01:** Backend automatically computes `stockStatus` on every mutation:
  - `currentStock > minStockLevel` → **In Stock** (Green)
  - `0 < currentStock <= minStockLevel` → **Low Stock** (Amber/Orange)
  - `currentStock === 0` → **Out of Stock** (Red)
- **FR-STOCK-02:** Every stock change (`Stock In`, `Stock Out`, `Adjustment`, `Return`, `Purchase Received`) records `previousStock`, `newStock`, `quantity`, `reason`, `referenceNumber`, timestamp, and user. Negative stock is strictly blocked (`HTTP 400`).

### 3.5 Reorder & Purchase Order Workflow (FR-REORDER)
- **FR-REORDER-01:** Computes recommended reorder quantity (`maxStockLevel - currentStock` or `(minStockLevel * 2) - currentStock`, clamped `>= 0`) and urgency (`Critical`, `High`, `Medium`).
- **FR-REORDER-02:** Supports inline quantity editing, multi-supplier PO generation, status transitions (`Pending` → `Ordered` → `Received` / `Cancelled`), and atomic receiving (`POST /api/reorders/:id/receive`) that prevents double-receiving (`HTTP 400` / `409`).

### 3.6 AI Inventory Intelligence Module (FR-AI)
- **FR-AI-01 (AI Inventory Assistant):** `POST /api/ai/chat` answers natural-language questions (e.g., urgent restocking, 7-day stockout risks, excess stock, slow-moving items, health summary, highest value SKUs) using real DB context, with clear-chat, suggested prompts, and prompt-injection sanitization.
- **FR-AI-02 (AI Demand Forecasting):** `GET /api/ai/forecast` computes 7-day & 30-day demand predictions, average daily demand, estimated depletion date, demand trend (`Increasing`, `Stable`, `Decreasing`, `Insufficient Data`), and confidence level. Items with insufficient movement history are explicitly flagged as unreliable.
- **FR-AI-03 (Smart Reorder Recommendations):** `GET /api/ai/reorder-recommendations` computes safety stock, days until stockout, suggested quantity, priority (`Critical`, `High`, `Medium`, `Low`), and AI reasoning explanations. Recommendations are strictly advisory and never modify stock without user action.
- **FR-AI-04 (Inventory Health Analysis):** `GET /api/ai/inventory-health` calculates a deterministic `0–100` score with transparent penalty deductions, risk breakdowns (shortages, slow-moving 30d, overstock, irregular movements, high-value risks, potential waste value), and an AI executive summary.
- **FR-AI-05 (AI Insights & Fallback):** `GET /api/ai/insights` returns 3–5 actionable insights; automatically refreshes when inventory mutates via cache invalidation, and falls back seamlessly to deterministic rule-based insights/chat if the Gemini API is unavailable.

### 3.7 Reports, Notifications & Settings (FR-SYS)
- **FR-SYS-01:** Deduplicated notifications for low stock, out of stock, pending POs, reorder reminders, and adjustments; supports mark-read and mark-all-read.
- **FR-SYS-02:** Valuation, Movement, Low-Stock, Category, Supplier, and PO reports with date filters and CSV exports.
- **FR-SYS-03:** Workspace Settings (INR `₹`, timezone, thresholds, notification preferences), Profile/Password updates, Admin Team Role management, and Appearance switcher (**Light / Dark Mode**).

---

## 4. Non-Functional Requirements

- **Security & AI Safety:** Helmet headers, CORS restriction, bcrypt hashing, JWT auth, Zod validation, AI rate limiting (`15 req/min` chat, `40 req/min` reads), server-side-only `GEMINI_API_KEY`, prompt-injection filtering, and zero direct DB mutation from LLM outputs.
- **Usability & Responsiveness:** Light & Dark theme support, consistent color-coded navigation, loading skeletons, empty states, confirmation dialogs, `Ctrl+K` global search, and responsive layouts tested across desktop (`1440px`), tablet (`1024px` / `768px`), and mobile (`390px`) with mobile card views.
- **Performance & Reliability:** Indexed MongoDB collections, 90s AI response cache with automatic mutation invalidation, 9s Gemini fetch timeout with rule-based fallback, and atomic PO receiving.

---

## 5. System Architecture & REST API Summary

### 5.1 Database Collections
`User`, `Category`, `Supplier`, `Product`, `StockMovement`, `PurchaseOrder`, `Notification`, `Settings`

### 5.2 REST API Endpoints
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/password`
- **Products:** `GET/POST /api/products`, `GET/PUT/DELETE /api/products/:id`, `POST /api/products/bulk`, `GET /api/products/export/csv`
- **Categories & Suppliers:** `GET/POST /api/categories`, `PUT/DELETE /api/categories/:id`, `GET/POST /api/suppliers`, `GET/PUT/DELETE /api/suppliers/:id`
- **Stock:** `POST /api/stock/in`, `/out`, `/adjustment`, `/return`, `GET /api/stock/movements`, `GET /api/stock/movements/export/csv`
- **Reorders:** `GET /api/reorders/suggestions`, `GET/POST /api/reorders`, `GET/PUT /api/reorders/:id`, `POST /api/reorders/:id/receive`
- **AI Intelligence:** `POST /api/ai/chat`, `GET /api/ai/insights`, `GET /api/ai/forecast`, `GET /api/ai/inventory-health`, `GET /api/ai/reorder-recommendations`
- **Reports & System:** `GET /api/reports/dashboard|inventory|movements|low-stock|reorders`, `/api/notifications/*`, `/api/settings`, `/api/users`, `/api/search`, `/api/health`
