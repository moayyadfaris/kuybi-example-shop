# Kuybi example: a small shop

Three applications that work together. [Kuybi](https://github.com/moayyadfaris/Kuybi) signs people in,
**Products** has the stock, and **Orders** takes orders and reserves the stock for them.

It shows what is hard about separate services, and its tests cause the problems for real: they stop a
service, kill a worker halfway and replace a container. One order stays one order, and its stock is taken
once.

```mermaid
flowchart LR
  person([Person]) --> proxy[HAProxy]
  proxy -- "/api/v1/products" --> products[Products]
  proxy -- "/api/v1/orders" --> orders[Orders]
  proxy -- "other /api" --> kuybi[Kuybi]
  orders -- job --> worker[Orders worker]
  worker -- "reserve, as the service orders" --> products
  worker -. "its own token" .-> kuybi
```

## Do you need separate services?

**This shop does not.** It would be better as one Kuybi with two modules, products and orders. Then a
single database transaction takes the stock and saves the order, and the person gets the final answer at
once.

|                        | One Kuybi with two modules              | This repository                                                     |
| ---------------------- | --------------------------------------- | ------------------------------------------------------------------- |
| Applications to run    | Kuybi and its worker                    | Kuybi, Products, Orders, and two workers                            |
| Databases              | 1                                       | 3                                                                   |
| Placing an order       | One transaction, and a final answer     | Saved as `pending`; a job asks Products, and the answer comes later |
| What can go wrong      | The transaction fails, nothing is saved | Products is down, an answer is lost, a worker stops halfway         |
| A change in both parts | One commit, one deployment              | Two deployments in the right order, and both versions must fit      |
| A new version of Kuybi | One update                              | One for each application                                            |
| A mistake in Products  | Can take down everything                | Orders are still accepted                                           |
| Deploying Products     | Deploys everything                      | Deploys only Products                                               |

Separate services pay off when Products has its own team, its own release schedule, or a very different
load. If none of these is true today, start with modules. Keep them apart in the code, and you can still
move one out later.

## Start it

You need only Docker, with about 2 GB of memory free. The first time takes some minutes.

```bash
./setup
```

It makes the passwords, the signing key, the databases, an admin and three products, and prints the
addresses. Run it again at any time: it keeps the data. If a port is taken, choose others the first time,
for example `SHOP_PORT=4100 MAIL_PORT=8125 JAEGER_PORT=16786 ./setup`; later, change them in `.env`.

## Try it

Sign in to Kuybi. The token works for ten minutes, in all three applications:

```bash
. ./.env
API=http://localhost:$SHOP_PORT/api/v1

TOKEN=$(curl -s $API/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"admin@kuybi.dev\",\"password\":\"$ADMIN_PASSWORD\"}" |
  sed 's/.*"accessToken":"\([^"]*\)".*/\1/')
```

Products never saw the password, and accepts the token:

```bash
curl -s $API/products -H "Authorization: Bearer $TOKEN"
```

Order two of the first product in that list. The answer comes at once, and says `pending`:

```bash
PRODUCT=$(curl -s $API/products -H "Authorization: Bearer $TOKEN" |
  sed 's/^[^[]*\[{"id":"\([^"]*\)".*/\1/')

curl -s $API/orders -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: my-first-order' -d "{\"productId\":\"$PRODUCT\",\"quantity\":2}"
```

Run the last command again: you get the first answer again, with the same `id`, and not a second order. It
still says `pending`, because it is the saved answer. Ask for your orders to see what happened since:

```bash
curl -s $API/orders -H "Authorization: Bearer $TOKEN"
```

The order is `confirmed`, and has the price.

Now stop Products and order once more, with a new key:

```bash
docker compose stop products

curl -s $API/orders -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: my-second-order' -d "{\"productId\":\"$PRODUCT\",\"quantity\":1}"
```

The order is accepted and waits. Start Products, and look again after some seconds. The longer Products was
stopped, the longer the pause until the next try:

```bash
docker compose start products
curl -s $API/orders -H "Authorization: Bearer $TOKEN"
```

To see an order as one trace, open Jaeger at `http://localhost:16686`, choose the service `orders-worker` and
the operation `process orders-queue`. It goes from the request, through the worker, to the stock in Products.

## One order through the code

Most files in `products/` and `orders/` are Kuybi's base, which `create:service` put there. The shop itself
is small, and this is the part worth reading.

### 1. The proxy chooses the service

[haproxy.cfg](haproxy.cfg) sends each path to one service, so clients know one address. It closes the paths
that only services use. It does not check who you are. Every service does that itself, so a wrong rule
here gives nobody more rights.

### 2. Orders checks the token and the permission

Kuybi signs tokens with a private key. Orders gets the public key from Kuybi and checks the signature
itself, so no request has to ask Kuybi.

What a role may do is decided in each service. In
[orders/src/auth/permissions.ts](orders/src/auth/permissions.ts) a `user` may place orders and read their
own. Someone else's order gives `404`, as if it did not exist.

**The price:** after a person signs out or loses a role, their token still works here until it expires, at
most ten minutes later.

### 3. Orders saves the order and its job together

`place` in [orders.service.ts](orders/src/modules/orders/services/orders.service.ts) saves three things in
one transaction: the order, the job that will reserve the stock, and the `Idempotency-Key`. So there is
never an order without its job, and a repeated request finds the first order.

Then it answers. It does not wait for Products, so Products can be down.

### 4. The worker asks Products, as itself

The job runs in another process, maybe an hour later, when the person's token has long expired. So
[products.client.ts](orders/src/modules/orders/clients/products.client.ts) calls with a token of its own,
which says "I am the service `orders`".

Products gives that service one permission, to reserve stock, in
[products/src/auth/permissions.ts](products/src/auth/permissions.ts). People cannot use that route, not
even an admin. Only the worker has the secret; the Orders API, which the internet can reach, does not.

### 5. Products takes the stock once

[reservations.service.ts](products/src/modules/products/services/reservations.service.ts) is the heart of
the example. The id of the order is the primary key of the reservation, so a job that comes a second time
gets the first answer. The stock is checked and lowered in one statement, so two orders cannot both take the
last item.

A refusal is saved too. Otherwise a job that comes back after new stock arrived could take stock for an
order that was already rejected.

**Why not an `Idempotency-Key` here as well?** Kuybi forgets those after a day, which is fine for a person
who presses a button twice. A job can come back later than that. Use the key for clients, and a rule in the
table for what must hold forever.

### 6. Orders saves the answer

[orders.processor.ts](orders/src/modules/orders/jobs/orders.processor.ts) sets the order to `confirmed` or
`rejected`. No answer is not a "no": then the job fails and is tried again, with pauses that double, for
more than two hours ([orders-queues.ts](orders/src/modules/orders/jobs/orders-queues.ts)).

After the last try the order stays `pending`, because Orders does not know whether the stock was taken and
must not guess. The job waits in the dead-letter queue, and someone has to look. Running it again is always
safe, because of step 5.

## What happens when something fails

Each line is a test that causes the failure in the running shop:

| Failure                                        | Result                                                       |
| ---------------------------------------------- | ------------------------------------------------------------ |
| The same request arrives ten times at once     | One order                                                    |
| Twelve orders arrive at once for five items    | Five confirmed, seven rejected, no stock left                |
| Products is stopped                            | Orders are accepted, and confirmed once it is back           |
| The worker is killed after the stock was taken | One reservation; the order is confirmed about a minute later |
| Kuybi is stopped                               | People who signed in still order, until their token expires  |
| The container of Products is replaced          | Orders keep arriving, and none is lost                       |

They are in [tests/shop.test.mjs](tests/shop.test.mjs) and
[tests/failures.test.mjs](tests/failures.test.mjs), and use the shop as a client does. They need Node.js 24:

```bash
node --env-file=.env --test --test-concurrency=1 "tests/*.test.mjs"
```

They take about two minutes, sign up two people, and leave their orders and test products in the shop.
Kuybi allows five sign-ins a minute, so a run soon after another waits up to a minute.

## Change one service

Change something in `products/`, then build and replace only that service:

```bash
docker compose up -d --build --no-deps --wait products
```

If you added a migration, build the image and run the migration before you replace the service:

```bash
docker compose build products
docker compose run --rm --no-deps products node dist/database/scripts/run-migrations.js
docker compose up -d --no-deps --wait products
```

For a moment the old version then runs with the new tables, so the migration must fit both. The same is true
for the call from Orders: change Products so that it accepts the old and the new request, and change Orders
after that.

Each service has its own tests and README: [products](products/README.md), [orders](orders/README.md).

## Before you run something like this for real

This shop runs on one computer and leaves out what depends on yours:

- **Two copies of each service.** There is one here, so replacing Orders means that no order can be placed for
  some seconds. While Products is replaced, orders can wait for it, but nobody can read the products.
- **HTTPS**, for clients at the proxy and between machines. The services talk plain HTTP here, which is right
  only inside one private network.
- **Backups**, of three databases and the signing key. Redis holds waiting jobs, so it must write to disk.
- **Someone who sees** the dead-letter queue. An order that failed for two hours waits there.
- **Real email.** Here a mailbox at `http://localhost:8025` catches everything.

## Stop it

```bash
docker compose stop       # keeps the data
docker compose down -v    # deletes the data; then delete .env as well
```

## More

- [Microservices with Kuybi](https://kuybi.dev/docs/guides/microservices) and
  [calls between services](https://kuybi.dev/docs/guides/service-calls): how to build your own
- [The design of this example](https://github.com/moayyadfaris/Kuybi/blob/main/docs/planning/EXAMPLE_SHOP_DESIGN.md):
  what was considered, and why it is like this

Licensed under the [Apache License 2.0](LICENSE).
