# Shopora

Shopora is a full-stack e-commerce application with a React/Vite storefront and an Express/Prisma/PostgreSQL API.

- **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 4
- **Backend:** Express 5, Prisma 7, PostgreSQL
- **Deployment:** Docker Compose with PostgreSQL, the API, and nginx serving the built frontend and proxying `/api` and `/uploads`

Current `main` (`549a5eb`) contains all merged phase branches: `phase-1-verification`, `phase-2-security-hardening`, `phase-3-checkout-reliability`, and `phase-4-ui-reliability`.

## Requirements

- Node.js `>=22.18.0` (Node 24 LTS recommended)
- npm
- PostgreSQL 16+ for the API

The Node requirement is important: the API imports the generated Prisma client as TypeScript, which requires Node's built-in type stripping.

## Repository structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── scripts/
│   │   └── run-integration-tests.js
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── middleware/authMiddleware.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── cartRoutes.js
│   │   │   ├── orderRoutes.js
│   │   │   ├── productRoutes.js
│   │   │   ├── uploadRoutes.js
│   │   │   ├── adminOrderRoutes.js
│   │   │   ├── adminAnalyticsRoutes.js
│   │   │   ├── customerRoutes.js
│   │   │   └── settingsRoutes.js
│   │   └── generated/prisma/
│   ├── tests/
│   │   └── integration/
│   ├── Dockerfile
│   ├── .env.example
│   └── .env.test.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   └── admin/
│   │   ├── services/
│   │   └── utils/
│   ├── tests/
│   ├── nginx.conf
│   ├── Dockerfile
│   └── .env.example
├── .github/workflows/docker-smoke.yml
├── docker-compose.yml
├── .env.example
└── README.md
```

## Local development

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Edit `backend/.env` and set `DATABASE_URL` and `JWT_SECRET` before starting the server. `npm install` generates the Prisma client automatically; run `npm run prisma:generate` after schema changes.

Create the database schema:

```bash
npx prisma migrate dev
```

The API runs at `http://localhost:5000` by default.

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and calls the API at `VITE_API_URL` (default `http://localhost:5000`).

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `JWT_SECRET` | Yes | Long random secret used to sign JWTs. |
| `CORS_ORIGIN` | Yes in production | Comma-separated allowed frontend origins, for example `https://shop.example.com`. Defaults to `http://localhost:5173` for local development. Wildcard `*` is allowed only outside production; production startup rejects it. |
| `PORT` | No | API port, defaults to `5000`. |
| `NODE_ENV` | No | Set to `production` for deployed environments. |

### Frontend (`frontend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_URL` | Yes for builds | API origin such as `https://api.example.com`, or `/` when the frontend and API share an origin behind a reverse proxy. Production builds fail when this is missing. |

### Integration tests (`backend/.env.test`)

| Variable | Required | Description |
| --- | --- | --- |
| `TEST_DATABASE_URL` | Yes | Dedicated PostgreSQL database whose name must contain `test`. |
| `JWT_SECRET` | No | Falls back to a test-only secret. |

### Docker Compose (root `.env`)

| Variable | Description |
| --- | --- |
| `POSTGRES_DB` | Database name, defaults to `shopora_db`. |
| `POSTGRES_USER` | Database user, defaults to `shopora`. |
| `POSTGRES_PASSWORD` | Required database password. |
| `JWT_SECRET` | Required JWT signing secret. |
| `CORS_ORIGIN` | Allowed frontend origin, defaults to `http://localhost:8080`. |
| `FRONTEND_PORT` | Published nginx port, defaults to `8080`. |

## Features

### Phase 1 — Verification and deployment

- Node `>=22.18.0` requirement for Prisma client TypeScript type stripping.
- Three-container Docker deployment: PostgreSQL, API, and nginx.
- nginx serves the frontend build and proxies `/api` and `/uploads` to the API.
- Named volumes for PostgreSQL data (`shopora-db`) and uploaded images (`shopora-uploads`).
- Startup health checks for database readiness and the API through nginx.
- Prisma migrations applied on production startup through `npm run start:prod`.
- GitHub Actions workflow `.github/workflows/docker-smoke.yml` verifies image builds, migrations, nginx proxy, static frontend, CORS allowlist, and production wildcard CORS rejection.

### Phase 2 — Security hardening

- JWT authentication with `HS256` and 7-day expiry.
- Token revocation via `User.tokenVersion`: logout increments the version and invalidates all issued tokens.
- Auth middleware verifies token signature, payload shape, user existence, active status, role, and token version.
- Passwords hashed with bcrypt cost 12 and validated to 8–72 UTF-8 bytes.
- Registration/login validation, normalized emails, duplicate-email `409`, and generic login failure messages.
- Rate limiting on `/api/auth/register` and `/api/auth/login`: 10 requests per 15 minutes.
- CORS allowlist via comma-separated `CORS_ORIGIN`; wildcard `*` is rejected when `NODE_ENV=production`.
- Helmet security headers.
- Upload security:
  - Admin-only upload endpoint.
  - MIME type and extension allowlist: JPEG, PNG, WebP, GIF.
  - Magic-byte signature verification.
  - Maximum file size 5 MB.
  - Invalid files are deleted.
  - Randomized sanitized filenames.
- Input validation across products, categories, cart, orders, customers, settings, analytics, and uploads.
- Production startup validates required environment variables and `PORT`.

### Phase 3 — Checkout and cart reliability

- Idempotent checkout using the `Idempotency-Key` request header:
  - Format: `^[A-Za-z0-9._:-]{8,128}$`.
  - Stores `idempotencyKey` and a SHA-256 `idempotencyFingerprint` of normalized checkout details.
  - Replaying the same key with identical details returns the existing order (`200`) without duplicating orders or decrementing stock again.
  - Reusing the key with different details or another user returns `409`.
- Atomic order transaction:
  - Re-checks product availability and active status.
  - Decrements stock with a `stock >= quantity` guard.
  - Computes subtotal from stored product prices.
  - Applies shipping fee from `StoreSetting`.
  - Creates the order and order items.
  - Clears the user's cart when ordering from the cart.
- Concurrent checkout requests using the same key are handled through unique-constraint conflict recovery.
- `POST /api/cart/reconcile` removes only quantities purchased by an order, preserving items added after checkout. `Order.cartClearedAt` makes reconciliation idempotent.
- Order status lifecycle and admin updates:
  - `PENDING → CONFIRMED | CANCELLED`
  - `CONFIRMED → PROCESSING | CANCELLED`
  - `PROCESSING → SHIPPED | CANCELLED`
  - `SHIPPED → DELIVERED`
  - `DELIVERED` and `CANCELLED` are terminal.
  - Cancelling an order restores product stock.
- Frontend:
  - Guest cart persisted in `localStorage` (`shopora_guest_cart`).
  - Guest cart migrated to server cart after login with per-item failure reporting and retry.
  - Checkout idempotency key and recovery state stored per user in `sessionStorage`.
  - Checkout recovery records order details to resume confirmation if the response is lost.
  - Pending-state guards prevent duplicate cart mutations.

### Phase 4 — UI reliability and validation

- Global `ErrorBoundary` prevents full-app crashes.
- `ProtectedRoute` enforces authentication and optional admin role.
- `SessionUnavailable` component for session verification failures with retry.
- Auth state handles expired sessions and clears invalid tokens.
- Client-side validation utilities for names, emails, passwords, numbers, prices, stock, and shipping fees.
- Customer account menu with navigation to orders, checkout, and admin.
- Home page handles loading, retryable error, and empty catalogue states.
- Admin pages handle loading and pending states consistently.
- `NotFound` page for unknown routes.
- Form validation for login, registration, checkout, and admin forms.
- Toast notifications for success and error feedback.
- Responsive light/dark theme.

## Data model

Database: PostgreSQL. Schema source: `backend/prisma/schema.prisma`.

### Category

- `id`, `name` (unique), timestamps
- Relations: `products Product[]`

### Product

- `id`, `name`, `slug` (unique), `description?`
- `price Decimal(10,2)`, `stock Int`, `imageUrl?`, `isActive Boolean`
- `categoryId` → `Category`
- `cartItems CartItem[]`, `orderItems OrderItem[]`
- Indexes on `categoryId` and `isActive`

### User

- `id`, `name`, `email` (unique), `passwordHash`
- `role UserRole` (`CUSTOMER`, `ADMIN`)
- `isActive Boolean`, `tokenVersion Int`
- Relations: `cart Cart?`, `orders Order[]`
- Index on `role`

### Cart

- `id`, `userId` (unique) → `User` with cascade delete
- `items CartItem[]`

### CartItem

- `id`, `cartId`, `productId`, `quantity`
- Unique `[cartId, productId]`

### Order

- `id`, `orderNumber` (unique), `idempotencyKey?` (unique), `idempotencyFingerprint?`
- `userId` → `User`
- `status OrderStatus`: `PENDING`, `CONFIRMED`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`
- `paymentMethod PaymentMethod`: `COD`, `CARD`, `BANK_TRANSFER`
- `paymentStatus PaymentStatus`: `PENDING`, `PAID`, `FAILED`, `REFUNDED`
- `subtotal`, `shippingCost`, `total` (`Decimal(10,2)`)
- Shipping fields: `shippingFullName`, `shippingPhone`, `shippingEmail?`, `shippingAddress`, `shippingCity`, `shippingPostalCode?`, `shippingCountry` (default `"Ethiopia"`)
- `notes?`, `cartClearedAt?`
- `items OrderItem[]`
- Indexes: `userId`, `status`, `paymentStatus`, `createdAt`, `orderNumber`

### OrderItem

- `id`, `orderId`, `productId`
- Snapshot fields: `productName`, `productSlug?`, `unitPrice`, `quantity`, `subtotal`
- Indexes: `orderId`, `productId`

### StoreSetting

- Singleton row with `id = 1`
- `storeName` (default `"Shopora"`), `storeDescription?`, `contactEmail?`, `contactPhone?`
- `currency` (default `"ETB"`), `shippingFee` (default `0`)

## API reference

All responses use JSON with `{ success, message?, data? }`.
Authenticated routes use `Authorization: Bearer <token>`.

### System

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | Public | API running message. |
| GET | `/uploads/...` | Public | Static uploaded files. |

### Authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public, rate-limited | Create customer account. |
| POST | `/api/auth/login` | Public, rate-limited | Login and return JWT. |
| POST | `/api/auth/logout` | User | Increment `tokenVersion` and revoke tokens. |
| GET | `/api/auth/me` | User | Current account details. |

### Products

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/products` | Public | List active products; supports `search`, `categoryId`, `page`, `limit`, `sortBy` (`createdAt`, `name`, `price`), and `order` (`asc`/`desc`). |
| GET | `/api/products?includeInactive=true` | Admin | Include inactive products. |
| POST | `/api/products` | Admin | Create product. |
| PUT | `/api/products/:id` | Admin | Update product fields. |
| DELETE | `/api/products/:id` | Admin | Delete product; blocked by existing order items. |

### Categories

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/categories` | Public | List categories with product counts. |
| POST | `/api/categories` | Admin | Create category. |
| PUT | `/api/categories/:id` | Admin | Rename category. |
| DELETE | `/api/categories/:id` | Admin | Delete category; blocked if products exist. |

### Cart (all require authentication)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/cart` | Get or create the user's cart. |
| POST | `/api/cart/items` | Add product (`productId`, `quantity`) with stock validation. |
| PATCH | `/api/cart/items/:productId` | Update item quantity with stock validation. |
| DELETE | `/api/cart/items/:productId` | Remove item. |
| POST | `/api/cart/reconcile` | Remove purchased quantities for `orderNumber` from cart. |
| DELETE | `/api/cart` | Empty cart. |

### Orders (all require authentication)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/orders` | Create order; requires `Idempotency-Key` header, shipping data, `paymentMethod`, optional `items` or use cart, and optional `notes`. |
| GET | `/api/orders/my-orders` | List current user's orders. |
| GET | `/api/orders/:id` | Get order if owner or admin. |

### Admin orders (all require `ADMIN`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/orders/stats` | Counts by status and total revenue excluding cancelled orders. |
| GET | `/api/admin/orders` | List orders; filters: `status`, `paymentStatus`, `userId`, `search`, `startDate`, `endDate`, `page`, `limit`. |
| GET | `/api/admin/orders/:id` | Get order details. |
| PATCH | `/api/admin/orders/:id/status` | Update `status` and optional `paymentStatus`; validates transitions and restores stock on cancellation. |

### Admin customers (all require `ADMIN`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/customers` | List customers; filters: `search`, `status` (`active`/`disabled`), `page`, `limit`. |
| GET | `/api/admin/customers/:id` | Customer details with total spending and latest contact info. |
| GET | `/api/admin/customers/:id/orders` | Customer's orders with pagination. |

### Admin analytics (all require `ADMIN`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/analytics/overview` | Dashboard metrics; optional `range`: `today`, `7d`, `30d`, `month`, `year`. |

### Admin settings (all require `ADMIN`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/settings` | Retrieve singleton store settings. |
| PUT | `/api/admin/settings` | Update store name, description, contact info, currency, and shipping fee. |

### Uploads (require `ADMIN`)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/uploads/product-image` | Multipart field `image`; returns `{ url: "/uploads/products/..." }`. |

## Frontend routes

### Public and customer routes

| Path | Page | Access |
| --- | --- | --- |
| `/` | HomePage | Public |
| `/login` | Login | Public |
| `/register` | Register | Public |
| `/checkout` | Checkout | Authenticated |
| `/order-confirmation/:orderNumber` | OrderConfirmation | Authenticated |
| `/orders` | MyOrders | Authenticated |
| `/orders/:id` | OrderDetails | Authenticated |

### Admin routes

Nested under `/admin` with `AdminLayout` and admin role protection:

| Path | Page |
| --- | --- |
| `/admin` | AdminDashboard |
| `/admin/products` | Products |
| `/admin/categories` | Categories |
| `/admin/orders` | AdminOrders |
| `/admin/customers` | AdminCustomers |
| `/admin/analytics` | AdminAnalytics |
| `/admin/settings` | Settings |
| `/admin/notifications` | Notifications |

Any unknown path renders `NotFound`.

### Frontend state and services

- `AuthContext`: JWT storage, user loading, login/register/logout, and session expiration.
- `CartContext`: server cart, guest cart, migration, mutation pending guards, and recovery retry.
- `ThemeContext`: light/dark theme.
- `ToastContext`: global notifications.
- `services/api.js`: base URL handling, auth header injection, 401 session-expiry event, and request helpers.
- `services/checkoutSession.js`: per-user idempotency key and checkout recovery in `sessionStorage`.
- `utils/validation.js`: shared client-side field validation.

## Production builds

```bash
cd backend
npm ci
npm run build

cd ../frontend
npm ci
VITE_API_URL=/ npm run build
```

`npm ci` in the backend runs `prisma generate` via `postinstall`, so generated Prisma files do not need to be committed. Apply database migrations before starting the API:

```bash
cd backend
npm run migrate:deploy
npm run start
```

`npm run start:prod` combines both steps. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, and a production `CORS_ORIGIN` before starting.

## Docker deployment

Docker files are provided for a three-container deployment: PostgreSQL, the API, and nginx serving the built frontend and proxying `/api` and `/uploads` to the API.

```bash
cp .env.example .env
# Edit .env and replace the example secrets first.
docker compose up --build
```

The site is available at `http://localhost:8080` by default. Set `FRONTEND_PORT` to change the published port. The compose configuration mounts named volumes for PostgreSQL data and uploaded product images.

The GitHub Actions workflow in `.github/workflows/docker-smoke.yml` builds the images and smoke-tests the full stack, including migrations, nginx, the API proxy, and the CORS allowlist.

Production checks:

- Put the frontend behind TLS (for example with a reverse proxy or load balancer).
- Set `CORS_ORIGIN` to the exact public frontend origin. Multiple origins are comma-separated.
- Uploaded images are stored on the `shopora-uploads` volume. Back it up, or switch to object storage before scaling the API across multiple hosts.
- Do not expose the PostgreSQL or API containers publicly; only nginx needs a public port.
- Use URL-safe PostgreSQL credentials, because `POSTGRES_PASSWORD` is interpolated into `DATABASE_URL`.

## Testing

Backend unit tests use mocked Prisma and never touch a database. Frontend tests cover UI reliability, auth, cart, checkout recovery, and validation.

```bash
cd backend
npm test

cd ../frontend
npm test
```

Current results:

- Backend: 10 test files, 91 tests passing.
- Frontend: 12 vitest files, 38 tests passing, plus 4 `node:test` cases for checkout recovery scoping.

### Lint and build checks

```bash
cd frontend
npm run lint
npm run build

cd ../backend
npm run build
```

### Integration tests

Concurrency and cart-recovery integration tests use a dedicated real PostgreSQL database. The database name must contain `test`; the runner refuses to run against `shopora_db`.

```bash
# Create the isolated test database (Linux Mint / PostgreSQL 16)
sudo -u postgres psql -c "CREATE DATABASE shopora_test_db OWNER shopora_user;"
# If the role does not exist yet:
# sudo -u postgres psql -c "CREATE USER shopora_user WITH PASSWORD 'change-me' CREATEDB;"

cd backend
cp .env.test.example .env.test
# Edit .env.test with the real local password/connection string
npm run test:integration
```

`npm run test:integration` loads `.env.test`, applies all Prisma migrations to `TEST_DATABASE_URL`, and runs the tests in `backend/tests/integration`:

- `backend/tests/integration/checkoutConcurrency.integration.test.js`
- `backend/tests/integration/cartRecovery.integration.test.js`

The runner refuses to run if `TEST_DATABASE_URL` is missing, the database name does not contain `test`, or it matches `DATABASE_URL`.

To clean up the test database:

```bash
sudo -u postgres psql -c "DROP DATABASE shopora_test_db;"
```

## Security summary

- Bcrypt password hashing (cost 12).
- JWT verification with fixed `HS256` algorithm and payload validation.
- Token version revocation on logout and security changes.
- Auth rate limiting.
- CORS allowlist with production wildcard rejection.
- Helmet headers.
- Admin authorization on management routes.
- Generic login errors to prevent account enumeration.
- Upload MIME, extension, file signature, and size validation.
- Parameterized ORM queries through Prisma.
- Atomic stock updates, inventory checks, and order transactions.
- Idempotent checkout with fingerprint verification to prevent cross-user key reuse and duplicate orders.
- Graceful server shutdown with Prisma disconnect.

## Useful commands

```bash
# Backend
cd backend
npm test
npm run test:integration
npm run prisma:validate
npm run build
npm run migrate:deploy
npm run start:prod

# Frontend
cd frontend
npm test
npm run lint
VITE_API_URL=/ npm run build
```
