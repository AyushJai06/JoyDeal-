# Joydeal.store — Full-Stack Foundation

Clean **JavaScript** monorepo for **Joydeal.store** — customized photo frames, motivational photo frames, postcards, wallpapers, and banners.

*(Note: Your earlier TypeScript monorepo was safely archived outside this folder at `../joyDeal-ts-archive`.)*

## Folder Structure

```text
joydeal/
├── frontend/                   # React + Vite + JavaScript + Tailwind CSS + Axios
│   ├── src/
│   │   ├── components/         # Navbar, Footer, ProductCard, CategoryCard, SearchBar, ProductGrid,
│   │   │                       # HeroBanner, PromotionalBanner, LoginForm, LoadingSpinner, ErrorMessage, MobileNav
│   │   ├── context/            # AuthContext.jsx (JWT session state)
│   │   ├── hooks/              # useFetch.js
│   │   ├── layouts/            # MainLayout.jsx, AdminLayout.jsx (ADMIN role guard)
│   │   ├── pages/              # 13 pages (Home, Shop, Categories, ProductDetails, About, Contact,
│   │   │                       # Login, Register, Cart, Checkout, MyAccount, MyOrders, AdminDashboard)
│   │   ├── services/           # api.js (Axios), authService, productService, categoryService, adminService
│   │   ├── styles/index.css    # Tailwind design tokens
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── backend/                    # Node.js + Express.js + JavaScript + Prisma + PostgreSQL
│   ├── prisma/
│   │   ├── schema.prisma       # 12 models: User, Category, Product, ProductImage, ProductVariant,
│   │   │                       # Address, Cart, CartItem, Order, OrderItem, Payment, Customization
│   │   └── seed.js             # Env-based ADMIN user + 5 categories + sample products
│   ├── src/
│   │   ├── config/             # env.js, prisma.js
│   │   ├── controllers/        # auth, category, product, admin, placeholder (HTTP 501)
│   │   ├── middleware/         # authMiddleware, errorMiddleware, validateMiddleware
│   │   ├── routes/             # auth, users, products, categories, cart, orders, admin, payments
│   │   ├── services/           # authService, categoryService, productService
│   │   ├── utils/              # ApiError, asyncHandler, jwt, slugify
│   │   ├── validators/         # authValidator, categoryValidator, productValidator
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

## Windows Setup (VS Code PowerShell Terminal)

> If PowerShell reports `npm.ps1 cannot be loaded`, use `npm.cmd` and `npx.cmd` instead of `npm`/`npx`.

### 1. Install Dependencies
```powershell
cd backend
npm.cmd install

cd ..\frontend
npm.cmd install
```

### 2. Configure Environment Variables
Copy both example files:
```powershell
cd ..\backend
Copy-Item .env.example .env

cd ..\frontend
Copy-Item .env.example .env
```

Edit `backend/.env` with your PostgreSQL `DATABASE_URL` (local PostgreSQL or Neon/Supabase), a strong random `JWT_SECRET`, and initial `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

### 3. Generate Prisma Client, Run Migrations & Seed
```powershell
cd backend
npm.cmd run prisma:generate
npm.cmd run prisma:migrate -- --name init
npm.cmd run seed
```

### 4. Start Backend & Frontend (two terminals)
**Terminal 1 (Backend — port 5000):**
```powershell
cd backend
npm.cmd run dev
```

**Terminal 2 (Frontend — port 5173):**
```powershell
cd frontend
npm.cmd run dev
```

## REST API Groups (Postman Testing)

| Route Group | Status | Endpoints |
| --- | --- | --- |
| `/api/health` | Live | `GET /api/health` |
| `/api/auth` | Live | `POST /register`, `POST /login`, `GET /me` (Bearer JWT) |
| `/api/categories` | Live | `GET /`, `GET /:slugOrId`, Admin: `POST /`, `PUT /:id`, `DELETE /:id` |
| `/api/products` | Live | `GET /` (filters: `category`, `search`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`), `GET /:slugOrId`, Admin: `POST /`, `PUT /:id`, `DELETE /:id` |
| `/api/admin/overview` | Live (ADMIN) | `GET /api/admin/overview` |
| `/api/users` | Placeholder (`501`) | Protected scaffold |
| `/api/cart` | Placeholder (`501`) | Protected scaffold |
| `/api/orders` | Placeholder (`501`) | Protected scaffold |
| `/api/payments` | Placeholder (`501`) | Protected scaffold |
| `/api/admin/orders\|customers\|inventory` | Placeholder (`501`) | Admin-protected scaffold |

## Neon + Vercel Deployment

1. **Neon Postgres (via Vercel Marketplace):** Connect your Neon integration to the `joydeal-api` Vercel project (sets `DATABASE_URL`), then pull env vars locally or paste `DATABASE_URL` into `backend/.env` and run `npm.cmd run prisma:migrate -- --name init` + `npm.cmd run seed`.
2. **Backend (`joydeal-api`):** Vercel Root Directory = `backend`, Framework = `Express`, uses [backend/api/index.js](backend/api/index.js) + [backend/vercel.json](backend/vercel.json). Set `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, and `FRONTEND_URL` (your deployed frontend domain) in Vercel Environment Variables.
3. **Frontend (`joydeal-web`):** Vercel Root Directory = `frontend`, Framework = `Vite`, uses [frontend/vercel.json](frontend/vercel.json) for SPA routing. Set `VITE_API_URL=https://<your-joydeal-api-domain>/api`.

