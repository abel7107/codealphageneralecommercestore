# Shopora

Full-stack e-commerce application with a React/Vite storefront and an Express/Prisma/PostgreSQL API.

## Requirements

- Node.js `>=22.18.0` (Node 24 LTS recommended)
- npm
- PostgreSQL 16+ for the API

The Node requirement is important: the API imports the generated Prisma client as TypeScript, which requires Node's built-in type stripping.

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

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and calls the API at `VITE_API_URL` (default `http://localhost:5000`).

## Environment variables

### Backend

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `JWT_SECRET` | Yes | Long random secret used to sign JWTs. |
| `CORS_ORIGIN` | Yes in production | Comma-separated allowed frontend origins, for example `https://shop.example.com`. Defaults to `http://localhost:5173` for local development. Wildcard `*` is allowed only outside production; production startup rejects it. |
| `PORT` | No | API port, defaults to `5000`. |
| `NODE_ENV` | No | Set to `production` for deployed environments. |

### Frontend

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_URL` | Yes for builds | API origin such as `https://api.example.com`, or `/` when the frontend and API share an origin behind a reverse proxy. Production builds fail when this is missing. |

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

Backend unit tests use mocked Prisma and never touch a database. Frontend tests cover checkout recovery session scoping:

```bash
cd backend
npm test

cd ../frontend
npm test
```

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

`npm run test:integration` loads `.env.test`, applies all Prisma migrations to `TEST_DATABASE_URL`, and runs the tests in `backend/tests/integration`. To clean up the test database:

```bash
sudo -u postgres psql -c "DROP DATABASE shopora_test_db;"
```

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
