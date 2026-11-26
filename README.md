# StockFlow — Small-Business Inventory & Low-Stock Reorder System

StockFlow is a full-stack inventory management, stock-movement auditing, and automated low-stock reorder system built for small businesses, retail stores, and shop owners.

## Tech Stack

- **Frontend:** React.js (Vite), JavaScript, Tailwind CSS, shadcn/ui (Radix UI + CVA), Lucide React, Recharts, Axios, React Hook Form + Zod, Sonner
- **Backend:** Node.js, Express.js, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet, Morgan
- **Database:** MongoDB

---

## Project Structure

```text
stockflow/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── shared/          # ProductFormModal, StockOperationModal, StockStatusBadge, etc.
│   │   │   └── ui/              # shadcn/ui primitives (Button, Card, Dialog, Table, Select, etc.)
│   │   ├── context/             # AuthContext, SettingsContext
│   │   ├── layouts/             # MainLayout (collapsible dark sidebar + topbar + search + notifications)
│   │   ├── pages/               # Dashboard, Inventory, Categories, Suppliers, StockMovements, Reorders, Reports, Settings, Auth
│   │   ├── services/            # Axios client & typed API wrappers
│   │   └── utils/               # Formatters, CSV export, classnames helper
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/                  # db.js, env.js
│   ├── controllers/             # Route handlers per module
│   ├── middleware/              # JWT auth, RBAC authorize, Zod validate, errorHandler
│   ├── models/                  # Mongoose schemas (User, Product, Category, Supplier, StockMovement, PurchaseOrder, Notification, Settings)
│   ├── routes/                  # Express REST API routers
│   ├── seed/                    # seedData.js (32 Indian retail products, 7 categories, 6 suppliers, movements, POs)
│   ├── services/                # inventoryService, notificationService
│   ├── utils/                   # errors, csv
│   ├── validators/              # Zod request schemas
│   ├── app.js
│   ├── server.js
│   └── package.json
├── .env.example
└── package.json
```

---

## Demo Credentials

After running the seed script (`npm run seed`), you can sign in using any of the three role-based demo accounts (or use the 1-click Demo Access buttons on the Login screen):

| Role    | Email                   | Password       | Permissions |
|---------|-------------------------|----------------|-------------|
| Admin   | `admin@stockflow.in`    | `Password@123` | Full access (catalog, POs, reports, settings, user roles) |
| Manager | `manager@stockflow.in`  | `Password@123` | Manage products, stock, suppliers, categories, POs, view reports |
| Staff   | `staff@stockflow.in`    | `Password@123` | View inventory, record stock movements, view standard reports |

---

## Environment Variables

Copy `.env.example` to `server/.env` (and optionally `client/.env.example` to `client/.env`):

### Backend (`server/.env`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/stockflow
JWT_SECRET=replace_with_a_strong_random_secret_min_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

### Frontend (`client/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```
*(In local dev, Vite also proxies `/api` to `http://localhost:5000` automatically.)*

---

## Local Setup Instructions

### 1. Prerequisites
- **Node.js** 18+ (tested on v25.2.1)
- **MongoDB** 6+ / 8+ running locally on `127.0.0.1:27017` (or a MongoDB Atlas connection string)

### 2. Install Dependencies
```bash
cd stockflow
npm run install:all
```

### 3. Configure & Start MongoDB
Ensure MongoDB is running:
```bash
# Windows (if running standalone mongod):
mongod --dbpath ./data/db
```

### 4. Seed Demo Data
```bash
npm run seed
```
This inserts 32 realistic Indian retail products (with INR ₹ pricing), 7 categories, 6 suppliers, 18 historical stock movements, 3 purchase orders (`Pending`, `Ordered`, `Received`), notifications, and 3 demo user accounts.

### 5. Run Backend & Frontend
Open two terminals:

**Terminal 1 (Backend API on port 5000):**
```bash
npm run dev:server
```

**Terminal 2 (Frontend Vite dev server on port 5173):**
```bash
npm run dev:client
```

Open `http://localhost:5173` in your browser.

---

## Inventory & Reorder Business Logic

- **Automatic Stock Status:**
  - `currentStock > minStockLevel` → **In Stock** (Green)
  - `0 < currentStock <= minStockLevel` → **Low Stock** (Orange)
  - `currentStock === 0` → **Out of Stock** (Red)
- **Recommended Reorder Quantity:**
  - If `maxStockLevel` is set: `max(0, maxStockLevel - currentStock)`
  - Otherwise: `max(0, (minStockLevel * 2) - currentStock)`
- **Urgency Levels:**
  - **Critical:** `currentStock === 0`
  - **High:** `currentStock < minStockLevel * 0.5`
  - **Medium:** `currentStock <= minStockLevel`
- **Purchase Order Receiving:** Marking a PO as **Received** atomically transitions its status (preventing double-receiving), increments each product's stock, creates `Purchase Received` audit records, and resolves related stock notifications.

---

## API Reference

All routes except `/api/health`, `/api/auth/register`, and `/api/auth/login` require `Authorization: Bearer <token>`.

### Auth
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Authenticate & receive JWT
- `GET /api/auth/me` — Current user profile
- `PUT /api/auth/profile` — Update name/phone
- `PUT /api/auth/password` — Change password

### Products
- `GET /api/products` — List products (`page`, `limit`, `search`, `category`, `supplier`, `stockStatus`, `sortBy`, `sortOrder`)
- `GET /api/products/:id` — Product details + supplier + recent movements
- `POST /api/products` — Create product *(Admin, Manager)*
- `PUT /api/products/:id` — Update product *(Admin, Manager)*
- `DELETE /api/products/:id` — Delete product *(Admin, Manager)*
- `POST /api/products/bulk` — Bulk delete or category reassignment *(Admin, Manager)*
- `GET /api/products/export/csv` — Export filtered/selected products to CSV

### Categories
- `GET /api/categories` — List categories with product counts and total valuation
- `POST /api/categories` — Create category *(Admin, Manager)*
- `PUT /api/categories/:id` — Update category *(Admin, Manager)*
- `DELETE /api/categories/:id` — Delete category (requires `reassignToCategoryId` if products exist) *(Admin, Manager)*

### Suppliers
- `GET /api/suppliers` — List suppliers with SKU & PO counts
- `GET /api/suppliers/:id` — Supplier details + supplied products + PO history
- `POST /api/suppliers` — Create supplier *(Admin, Manager)*
- `PUT /api/suppliers/:id` — Update supplier *(Admin, Manager)*
- `DELETE /api/suppliers/:id` — Delete supplier *(Admin, Manager)*

### Stock Movements
- `POST /api/stock/in` — Record Stock In
- `POST /api/stock/out` — Record Stock Out (blocks negative stock)
- `POST /api/stock/adjustment` — Record Stock Adjustment
- `POST /api/stock/return` — Record Product Return
- `GET /api/stock/movements` — Paginated audit log (`type`, `productId`, `startDate`, `endDate`, `search`)
- `GET /api/stock/movements/export/csv` — Export audit log CSV

### Reorders & Purchase Orders
- `GET /api/reorders/suggestions` — Low/out-of-stock products with recommended qty & urgency
- `GET /api/reorders` — List Purchase Orders
- `POST /api/reorders` — Create Purchase Order *(Admin, Manager)*
- `GET /api/reorders/:id` — Purchase Order detail
- `PUT /api/reorders/:id` — Update PO quantities/status *(Admin, Manager)*
- `POST /api/reorders/:id/receive` — Receive PO & auto-update inventory *(Admin, Manager)*

### Reports, Notifications, Settings & Search
- `GET /api/reports/dashboard` — Dashboard KPIs, charts (`days=7|30`), alerts, recent activity
- `GET /api/reports/inventory` — Inventory valuation by category & supplier
- `GET /api/reports/movements` — Movement report by date range
- `GET /api/reports/low-stock` — Low-stock & reorder budget report
- `GET /api/reports/reorders` — Purchase order spend report *(Admin, Manager)*
- `GET /api/notifications` — List notifications & unread count
- `PUT /api/notifications/:id/read` — Mark notification read
- `PUT /api/notifications/read-all` — Mark all notifications read
- `GET /api/settings` / `PUT /api/settings` — Business & notification settings *(PUT: Admin)*
- `GET /api/users` / `PUT /api/users/:id` — Team role management *(Admin)*
- `GET /api/search?q=...` — Global search across products, suppliers, categories, POs

---

## Deployment Instructions

1. **Database:** Provision a MongoDB Atlas cluster and copy the `MONGODB_URI`.
2. **Backend (Render / Railway / Fly.io):**
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set environment variables: `PORT`, `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (your deployed frontend URL).
   - Run `npm run seed` once via a one-off shell if you want demo data in production.
3. **Frontend (Vercel / Netlify):**
   - Root directory: `client`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Set `VITE_API_URL=https://your-backend-domain.com/api`.
