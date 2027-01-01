# Kuybi example: a small shop

**Not finished.** It will show how three applications work together: [Kuybi](https://github.com/moayyadfaris/Kuybi)
signs people in, **Products** has the stock, and **Orders** takes orders and reserves the stock for them.

| Step                                                              | State |
| ----------------------------------------------------------------- | ----- |
| Products and Orders, with their tables, permissions and tests     | Done  |
| Start everything with one command, behind one address             |       |
| Orders reserves stock in Products                                 |       |
| Tests that stop a part, repeat requests and replace a service     |       |
| This README: a walk through, and when separate services are wrong |       |

The [design](https://github.com/moayyadfaris/Kuybi/blob/main/docs/planning/EXAMPLE_SHOP_DESIGN.md) has the details.
Until the third step is done, an order stays `pending`.

Licensed under the [Apache License 2.0](LICENSE).
