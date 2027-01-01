# Orders

Who ordered what, and whether it was confirmed. Part of the [example shop](../README.md).

| Path                                            | What to look at                                   |
| ----------------------------------------------- | ------------------------------------------------- |
| `src/auth/permissions.ts`                       | People see their own orders; an admin sees all    |
| `src/modules/orders/services/orders.service.ts` | One order for each `Idempotency-Key`              |
| `test/orders.integration.spec.ts`               | The same order sent twice, and five times at once |

Made with `npm run create:service -- orders --port 4062` in
[Kuybi](https://github.com/moayyadfaris/Kuybi). `src/core`, `src/shared` and `src/infrastructure` are Kuybi's
base, and `npm run update:service` replaces them: do not edit them.

## Test

The tests create and drop their own database, and need PostgreSQL and Redis, but no Kuybi:

```bash
cp .env.test.example .env.test     # then set the addresses
npm ci
npm test
```
