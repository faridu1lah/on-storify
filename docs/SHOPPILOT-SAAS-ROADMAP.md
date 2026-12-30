# ShopPilot SaaS Roadmap

ShopPilot is a white-label webshop platform for creating and managing branded online stores. This roadmap intentionally excludes multi-tenancy.

## Existing foundation

- Storefront, product and collection management
- Customer accounts, addresses and wishlists
- Cart and checkout
- Mollie and cash-on-delivery payments
- Orders, invoices and shipment tracking numbers
- Discounts and shipping rules
- Page builder, menus and media management
- Email verification, password reset and two-factor authentication
- Store branding, languages and delivery-country settings

## Required additions

### 1. Security

- Rotate and remove exposed credentials from Git history
- Add secure secret management
- Add audit logging for administrative actions
- Review authorization, rate limits and webhook security
- Add dependency and vulnerability scanning

### 2. Commerce operations

- Returns, exchanges and refunds
- Partial refunds and order cancellation rules
- Fulfilment workflow and shipment-provider integrations
- Tax and VAT calculation, invoices and credit notes
- Payment reconciliation and dispute handling

### 3. Inventory and catalogue

- Stock per product variant, such as size and colour
- SKU, barcode and product-cost fields
- Inventory adjustment history
- Low-stock and out-of-stock notifications
- Bulk product import and export

### 4. Checkout reliability

- Idempotent checkout and payment requests
- Durable background jobs for emails and payment processing
- Automatic recovery of abandoned or failed payments
- Inventory reservation expiry
- Webhook retries and event history

### 5. Discounts and marketing

- Total and per-customer redemption limits
- First-order and customer-specific discounts
- Product, variant and customer-segment conditions
- Discount combination rules
- Gift cards and store credit
- Abandoned-cart and post-purchase emails

### 6. Team management

- Store owner and staff roles
- Granular permissions
- Staff invitations and account removal
- Administrative activity history

### 7. SaaS plans and billing

- Subscription plans and trials
- Plan-specific feature and usage limits
- Recurring billing and billing portal
- SaaS invoices and payment history
- Failed-payment reminders and grace periods

### 8. Reporting and growth

- Revenue, orders and average-order-value reports
- Product and collection performance
- Conversion funnel and cart-abandonment reporting
- Customer segments and repeat-purchase reporting
- SEO metadata, redirects and structured data
- Product feeds for search and social platforms

### 9. Integrations

- Public API and API-key management
- Outgoing webhooks
- Accounting integrations
- Shipping-carrier integrations
- Email-marketing integrations
- Data import and export

### 10. Compliance and reliability

- Cookie consent and consent records
- Customer data export and deletion
- Data-retention controls and legal-page templates
- Automated unit, integration and end-to-end tests
- CI/CD, monitoring, structured logs and error reporting
- Automated backups and tested restoration procedures

## Recommended implementation order

1. Security and automated tests
2. Reliable checkout, payments and background jobs
3. Returns, refunds, tax and variant inventory
4. Team roles and audit logs
5. SaaS plans and subscription billing
6. Reporting, marketing and integrations
7. Compliance, monitoring and recovery procedures

