# White-Label Webshop (Neon + Auth + Roles)
# colors
- #771b34
- #c9a96e
- #faf8f5

```
keyID:003e7debfcbb57e0000000001
keyName:website
applicationKey:K003Go3MLXBhD+/vDa6iNP+xwXnHL6I
```

Fully working Next.js webshop backend with Neon Postgres:

- DB-backed storefront and account data
- Auth (register/login/logout) with HTTP-only JWT sessions
- Role-based access (`customer`, `admin`)
- Email verification flow
- Password reset flow
- Server-side cart + checkout
- Admin product CRUD + order status management
- Admin collection CRUD + broad dashboard layout

`lib/data.ts` is no longer used as a runtime data source.

## Environment

Create `.env`:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@YOUR-NEON-HOST/dbname?sslmode=verify-full
JWT_SECRET=replace-with-a-long-random-secret
COMPANY_CACHE_TTL_MS=900000
PROFILE_CACHE_TTL_MS=300000
SESSION_CACHE_TTL_MS=300000
```

Confirm the detected shop URL during setup or change it in **Admin → Settings**. Use HTTPS for the public store. For local development, HTTP on localhost is supported.

Existing installations can keep `APP_URL` or `NEXT_PUBLIC_APP_URL` until the shop URL is saved. While the database field is empty, the store reads `APP_URL` first and then `NEXT_PUBLIC_APP_URL`. Save the URL in **Admin → Settings** before removing these variables. The saved URL takes priority for payment callbacks, account links and SEO.

Use `sslmode=verify-full` for Neon/remote Postgres URLs to match upcoming `pg` SSL behavior.

Cache TTLs are in milliseconds. If omitted, the defaults are:

- `COMPANY_CACHE_TTL_MS=900000` (15 minutes)
- `PROFILE_CACHE_TTL_MS=300000` (5 minutes)
- `SESSION_CACHE_TTL_MS=300000` (5 minutes)

## Setup

```bash
npm install
npm run dev
```

`dev`, `build`, and `start` automatically run `npm run db:setup`. This applies the
complete schema, any future migrations, and the idempotent default seed. You can
also run `npm run db:setup` manually.

## Seed accounts

Password for both: `ChangeMe123!`

- `admin@example.com` (admin)
- `customer@example.com` (customer)

## Main routes

- Public: `/`, `/shop`, `/shop/[slug]`, `/collections/[slug]`
- Auth: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`
- Account (auth required): `/account/*`, `/cart`
- Admin (admin role required): `/admin`

## API routes

- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`
- Email verification: `/api/auth/verify-email`
- Password reset: `/api/auth/request-password-reset`, `/api/auth/reset-password`
- Account: `/api/account/profile`, `/api/account/addresses`, `/api/account/orders`, `/api/account/wishlist`, `/api/account/cart`, `/api/account/checkout`
- Admin: `/api/admin/products`, `/api/admin/orders`
- Admin: `/api/admin/stats`, `/api/admin/collections`, `/api/admin/products`, `/api/admin/orders`
- Products: `/api/products`

## Database workflow

- `db/schema.sql` is the full latest snapshot for fresh installs.
- `db/migrations/*.sql` are incremental changes for existing databases.
- When changing tables/columns:
  1. Add a new migration file in `db/migrations` (never edit old applied migrations).
  2. Update `db/schema.sql` to match the same final state.

## Notes

- Verification/reset links are stored in `email_outbox` and also returned in API responses in non-production mode for local testing.
