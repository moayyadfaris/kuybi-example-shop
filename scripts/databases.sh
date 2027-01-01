#!/bin/sh
# PostgreSQL runs this once, when it starts with an empty volume
set -eu

create() {
  psql -v ON_ERROR_STOP=1 -v name="$1" -v password="$2" -U postgres <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"name";
-- By default every user may connect to every database
REVOKE ALL ON DATABASE :"name" FROM PUBLIC;
SQL
}

create kuybi "$KUYBI_DB_PASSWORD"
create products "$PRODUCTS_DB_PASSWORD"
create orders "$ORDERS_DB_PASSWORD"
