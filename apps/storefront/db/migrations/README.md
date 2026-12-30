# Migrations

Rules:

1. Never edit an already-applied migration file.
2. Add a new `NNNN_description.sql` file for each schema/data change.
3. Keep files ordered by filename (`0001_`, `0002_`, ...).
4. For every migration, also update `db/schema.sql` so fresh installs match latest state.

Run:

```bash
npm run db:migrate
```
