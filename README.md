# On-Storify

Zie [lokale installatie](docs/FASE-1.md), [lokale databasetests](docs/FASE-2.md), [winkelverbindingen](docs/FASE-3.md) en [lokale isolatietests](docs/FASE-4.md). Zie [superadmin en tenantbeheer](docs/FASE-5.md), [automatische winkelinstallatie](docs/FASE-6.md), [domeinbeheer](docs/FASE-7.md), [uitnodigingen en onboarding](docs/FASE-8.md), [betalingen, mail en bestanden](docs/FASE-9.md), [migraties en achtergrondtaken](docs/FASE-10.md), [acceptatie en herstel](docs/FASE-11.md), [lokale overstapproef](docs/FASE-12.md) en het [implementatieplan](docs/SHOPPILOT-MULTI-TENANT-PLAN.md).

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

- admin@example.test
  Wachtwoord: RB2ugbKXtRZ23aLFNZ38QILOVuo 