import { MigrationInterface, QueryRunner } from 'typeorm'

export class Initial1798799125366 implements MigrationInterface {
  name = 'Initial1798799125366'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(200) NOT NULL, "priceCents" integer NOT NULL, "stock" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_PRODUCTS_STOCK" CHECK ("stock" >= 0), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TABLE "reservations" ("orderId" uuid NOT NULL, "productId" uuid NOT NULL, "quantity" integer NOT NULL, "status" character varying(20) NOT NULL, "unitPriceCents" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_30ac98dc5f411b6847fb549a874" PRIMARY KEY ("orderId"))`
    )
    await queryRunner.query(
      `CREATE TABLE "idempotency_keys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "scope" character varying(300) NOT NULL, "key" character varying(255) NOT NULL, "requestHash" character varying(64) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'in_progress', "responseStatus" integer, "responseBody" jsonb, "work" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lockedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lockId" uuid NOT NULL DEFAULT uuid_generate_v4(), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_8ad20779ad0411107a56e53d0f6" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_idempotency_keys_expires_at" ON "idempotency_keys"  ("expiresAt") `
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_idempotency_keys_scope_key" ON "idempotency_keys"  ("scope", "key") `
    )
    await queryRunner.query(
      `CREATE TABLE "outbox_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "queue" character varying(100) NOT NULL, "jobName" character varying(100) NOT NULL, "payload" jsonb NOT NULL, "jobOptions" jsonb NOT NULL DEFAULT '{}', "traceContext" jsonb, "status" character varying(20) NOT NULL DEFAULT 'pending', "attempts" integer NOT NULL DEFAULT '0', "availableAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastError" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "dispatchedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_0171348f527c64b137e4d4f5b66" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_outbox_messages_pending" ON "outbox_messages"  ("availableAt") WHERE "status" = 'pending'`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_outbox_messages_pending"`)
    await queryRunner.query(`DROP TABLE "outbox_messages"`)
    await queryRunner.query(`DROP INDEX "public"."UQ_idempotency_keys_scope_key"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_idempotency_keys_expires_at"`)
    await queryRunner.query(`DROP TABLE "idempotency_keys"`)
    await queryRunner.query(`DROP TABLE "reservations"`)
    await queryRunner.query(`DROP TABLE "products"`)
  }
}
