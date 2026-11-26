# Software Requirements Specification (SRS)
## StockFlow — Small-Business Inventory & Low-Stock Reorder System

**Version:** 1.0  
**Date:** November 27, 2026  
**Prepared For:** Small Businesses, Retail Stores & Shop Owners  
**Tech Stack:** React.js, Tailwind CSS, shadcn/ui, Recharts, Node.js, Express.js, MongoDB (Mongoose), JWT + bcrypt  

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, data, interface, and security requirements for **StockFlow**, a production-ready web application designed to help small businesses track inventory in real time, detect low-stock and out-of-stock conditions automatically, manage suppliers and purchase orders, maintain an immutable stock movement audit log, and generate actionable analytics reports.

### 1.2 Scope
StockFlow replaces manual spreadsheets and paper registers with a centralized, role-based inventory platform. It encompasses:
- Real-time stock visibility and KPI analytics dashboard
- Product catalog, category management, and supplier directory
- Automated low-stock detection and urgency-ranked reorder recommendations
- Purchase Order (PO) lifecycle management (`Pending` → `Ordered` → `Received` / `Cancelled`)
- Complete stock movement audit trail (`Stock In`, `Stock Out`, `Adjustment`, `Return`, `Purchase Received`)
- Automated, deduplicated in-app notifications
- Financial valuation and movement reports with CSV export
- Multi-role authentication (`Admin`, `Manager`, `Staff`)

### 1.3 Definitions & Acronyms
| Term | Definition |
| :--- | :--- |
| **SKU** | Stock Keeping Unit — unique alphanumeric identifier assigned to each product |
| **PO** | Purchase Order — formal restock order placed with a supplier |
| **RBAC** | Role-Based Access Control (`Admin`, `Manager`, `Staff`) |
| **JWT** | JSON Web Token used for stateless API authentication |
| **INR (`₹`)** | Indian Rupee — default workspace currency |

---

## 2. Overall Description

### 2.1 Product Perspective
StockFlow follows a decoupled client-server REST architecture:
- **Client SPA (`client/`)**: Built with React 18, Vite, Tailwind CSS, shadcn/ui primitives, React Hook Form + Zod, Axios, and Recharts.
- **API Server (`server/`)**: Built with Node.js, Express.js, Mongoose ODM, Zod request validation, and JWT authentication middleware.
- **Database**: MongoDB storing normalized collections with indexed relationships and unique constraints.

### 2.2 User Roles & Characteristics
| Role | Responsibilities & Access Level |
| :--- | :--- |
| **Admin** | Full system access: manage catalog, suppliers, categories, POs, stock movements, view all reports, configure business settings, and manage team user roles. |
| **Manager** | Operational management: create/edit/delete products, categories, suppliers, generate/update/receive purchase orders, record stock movements, and view all reports. |
| **Staff** | Frontline store operations: view inventory, search products, record `Stock In`, `Stock Out`, `Adjustment`, and `Return` movements, and view standard inventory/movement reports. |

### 2.3 Operating Environment
- **Server Runtime:** Node.js v18+ (verified on v25.2.1), Express.js v4.21+
- **Database:** MongoDB v6+ / v8+
- **Client Browsers:** Modern Chromium, Firefox, Safari, and Edge on desktop, tablet, and mobile viewports.

---

## 3. Functional Requirements

### 3.1 Authentication & Security (FR-AUTH)
- **FR-AUTH-01:** Users can register (`POST /api/auth/register`) and log in (`POST /api/auth/login`) with email and password.
- **FR-AUTH-02:** Passwords must be hashed with `bcryptjs` (salt rounds = 10) prior to database persistence; plain-text passwords are never stored or returned.
- **FR-AUTH-03:** Protected API routes validate Bearer JWTs (`protect` middleware) and enforce role permissions (`authorize` middleware).
- **FR-AUTH-04:** Authenticated users can update profile details (`PUT /api/auth/profile`) and change their password (`PUT /api/auth/password`).

### 3.2 Dashboard & Analytics (FR-DASH)
- **FR-DASH-01:** Display 5 real-time KPI cards: Total Products, Total Stock Units, Low Stock Items, Out-of-Stock Items, and Inventory Value (`₹`).
- **FR-DASH-02:** Render 3 database-driven visualizations:
  1. Inventory Value by Category (Donut chart)
  2. Stock Movement Trend over last 7 or 30 days (Line chart: Stock In vs Stock Out)
  3. Low-Stock Products vs Minimum Threshold (Horizontal bar chart)
- **FR-DASH-03:** Display Low-Stock Alerts, Immediate Reorder Priorities, Recently Added Products, Recent Stock Movements, and Quick Action triggers (`Add Product`, `Stock In`, `Stock Out`, `Create Reorder`).

### 3.3 Inventory & Product Management (FR-INV)
- **FR-INV-01:** Support full CRUD for products with fields: Product Name, unique SKU, Description, Category, Supplier, Current Stock, Minimum Stock Level, optional Maximum Stock Level, Unit (`piece`, `kg`, `litre`, `box`, `pack`, `dozen`, `bottle`, `gram`, `meter`), Cost Price, Selling Price, and optional Barcode.
- **FR-INV-02:** Support search by name/SKU/barcode, filter by category and stock status, sorting by name/stock/price/status, pagination, bulk selection (export selected, move category, bulk delete), and full CSV export.
- **FR-INV-03:** Enforce unique SKU constraints (`HTTP 409` on duplicates) on backend and Zod form validation on frontend.

### 3.4 Smart Low-Stock Detection (FR-ALERT)
- **FR-ALERT-01:** Automatically compute `stockStatus` on the backend whenever stock or threshold changes:
  - `currentStock > minStockLevel` → **In Stock** (Green)
  - `0 < currentStock <= minStockLevel` → **Low Stock** (Orange)
  - `currentStock === 0` → **Out of Stock** (Red)

### 3.5 Reorder & Purchase Order Management (FR-REORDER)
- **FR-REORDER-01:** Automatically calculate recommended reorder quantity for every `Low Stock` and `Out of Stock` product:
  - If `maxStockLevel > 0`: `Recommended Qty = max(0, maxStockLevel - currentStock)`
  - Else: `Recommended Qty = max(0, (minStockLevel * 2) - currentStock)`
- **FR-REORDER-02:** Classify reorder urgency:
  - **Critical:** `currentStock === 0`
  - **High:** `currentStock < minStockLevel * 0.5`
  - **Medium:** `currentStock <= minStockLevel`
- **FR-REORDER-03:** Allow users to edit quantities inline, export reorder lists to CSV, and create Purchase Orders (`Pending` or `Ordered`) grouped by supplier.
- **FR-REORDER-04:** Marking a PO as `Received` (`POST /api/reorders/:id/receive`) must atomically increment product stock, generate `Purchase Received` movement records, resolve open alerts, and block duplicate receiving (`HTTP 400`).

### 3.6 Categories & Suppliers (FR-CAT, FR-SUP)
- **FR-CAT-01:** CRUD for categories with live product counts, unit totals, and valuation. Deleting a category with assigned products is blocked unless products are reassigned to another category.
- **FR-SUP-01:** CRUD for suppliers (name, company name, contact person, email, phone, address, notes) with supplier detail views showing supplied products and PO history.

### 3.7 Stock Movement Audit Trail (FR-STOCK)
- **FR-STOCK-01:** Every stock mutation (`Stock In`, `Stock Out`, `Adjustment`, `Return`, `Purchase Received`) must record `previousStock`, `newStock`, `quantity`, `reason`, `referenceNumber`, timestamp, and responsible `user`.
- **FR-STOCK-02:** Negative stock quantities are strictly prohibited across all operations (`HTTP 400`).
- **FR-STOCK-03:** Support filtering by date range, product, movement type, search query, and CSV export.

### 3.8 Notifications, Reports & Settings (FR-SYS)
- **FR-SYS-01:** Generate severity-tagged notifications (`info`, `warning`, `critical`) for low stock, out of stock, pending POs, reorder reminders, and stock adjustments without duplicating unresolved product alerts.
- **FR-SYS-02:** Provide Inventory Valuation, Stock Movement, Low-Stock, Category-wise, Supplier-wise, and Purchase/Reorder reports with date filters and CSV export.
- **FR-SYS-03:** Provide Workspace Settings (Business Name, Logo URL, Currency defaulting to `INR ₹`, Timezone, Default Low-Stock Threshold, Notification Preferences), Profile/Password management, and Admin Team Role management.

---

## 4. Non-Functional Requirements

- **Security:** Helmet HTTP headers, CORS restriction, bcrypt password hashing, JWT expiry, Zod input validation, and role-based route protection.
- **Performance & Scalability:** MongoDB indexes on `sku`, `stockStatus`, `category`, `supplier`, and movement timestamps (`createdAt`); server-side pagination for inventory and movement tables.
- **Usability & Responsiveness:** Light SaaS UI with dark charcoal sidebar, loading skeletons, empty states, confirmation dialogs, toast feedback, keyboard shortcut (`Ctrl+K`) global search, and mobile drawer navigation.
- **Reliability:** Atomic status transition (`findOneAndUpdate`) on PO receiving to prevent race-condition double counting; centralized Express error handler.

---

## 5. System Architecture & Data Models

### 5.1 Entity-Relationship Summary
- **User** `1 ──< N` **StockMovement** (responsible user)
- **User** `1 ──< N` **PurchaseOrder** (`createdBy`, `receivedBy`)
- **Category** `1 ──< N` **Product**
- **Supplier** `1 ──< N` **Product**
- **Supplier** `1 ──< N` **PurchaseOrder**
- **Product** `1 ──< N` **StockMovement**
- **Product / PurchaseOrder** `1 ──< N` **Notification**

### 5.2 REST API Endpoints Overview
- `/api/auth/*` — Register, Login, Profile, Password
- `/api/products/*` — CRUD, Bulk actions, CSV Export
- `/api/categories/*` — CRUD & Reassign-on-Delete
- `/api/suppliers/*` — CRUD & Supplier Detail/History
- `/api/stock/*` — Stock In, Stock Out, Adjustment, Return, Audit Movements & CSV
- `/api/reorders/*` — Suggestions, PO CRUD, Mark Ordered, Receive PO
- `/api/reports/*` — Dashboard, Inventory Valuation, Movements, Low-Stock, Reorders
- `/api/notifications/*` — List, Mark Read, Mark All Read
- `/api/settings`, `/api/users`, `/api/search`, `/api/health`
