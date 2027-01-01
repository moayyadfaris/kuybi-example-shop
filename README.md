# Kuybi example: a small shop

Three applications that work together: [Kuybi](https://github.com/moayyadfaris/Kuybi) signs people in,
**Products** has the stock, and **Orders** takes orders and reserves the stock for them. A person signs in
once and can use all three.

**Not finished.** It runs, and the last step is still to come:

| Step                                                              | State |
| ----------------------------------------------------------------- | ----- |
| Products and Orders, with their tables, permissions and tests     | Done  |
| Start everything with one command, behind one address             | Done  |
| Orders reserves stock in Products                                 | Done  |
| Tests that stop a part, kill a worker and replace a service       | Done  |
| This README: a walk through, and when separate services are wrong |       |

## Start it

You need only Docker, with about 2 GB of memory free. The first time takes some minutes.

```bash
./setup
```

It prints the addresses. Run it again at any time: it keeps the data. If a port is taken, choose others the
first time, for example `SHOP_PORT=4100 MAIL_PORT=8125 JAEGER_PORT=16786 ./setup`; later, change them in
`.env`.

## Test it

The tests use the running shop as a client does. They need Node.js 24.

```bash
node --env-file=.env --test --test-concurrency=1 "tests/*.test.mjs"
```

They take about two minutes, because some stop, kill and replace parts of the shop, and start them again.
They sign up two people, and leave their orders and test products in the shop. Kuybi allows five sign-ins
a minute, so a second run soon after the first waits up to a minute.

## Stop it

```bash
docker compose stop       # keeps the data
docker compose down -v    # deletes the data; then delete .env as well
```

The [design](https://github.com/moayyadfaris/Kuybi/blob/main/docs/planning/EXAMPLE_SHOP_DESIGN.md) explains
the choices.

Licensed under the [Apache License 2.0](LICENSE).
