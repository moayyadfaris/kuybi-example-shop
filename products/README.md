# Products

The products, their stock, and which order reserved how much. Part of the
[example shop](../README.md).

| Path                                                          | What to look at                                      |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| `src/auth/permissions.ts`                                     | What people and the service `orders` may do here     |
| `src/modules/products/services/reservations.service.ts`       | Why an order takes its stock once                    |
| `src/modules/products/controllers/reservations.controller.ts` | A route for services only                            |
| `test/products.integration.spec.ts`                           | 20 orders for 5 items, and one order asking 10 times |

Made with `npm run create:service -- products --port 4061` in
[Kuybi](https://github.com/moayyadfaris/Kuybi). `src/core`, `src/shared` and `src/infrastructure` are Kuybi's
base, and `npm run update:service` replaces them: do not edit them.

## Test

The tests create and drop their own database, and need PostgreSQL and Redis, but no Kuybi:

```bash
cp .env.test.example .env.test     # then set the addresses
npm ci
npm test
```
