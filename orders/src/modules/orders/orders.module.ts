import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { IdempotencyModule } from '@core/idempotency'
import { OutboxModule } from '@core/outbox'
import { QueuesModule } from '@core/queues/queues.module'
import { ServiceCallsModule } from '@core/service-auth'

import { ProductsClient } from './clients/products.client'
import { OrdersController } from './controllers/orders.controller'
import { Order } from './entities/order.entity'
import { OrdersProcessor } from './jobs/orders.processor'
import { OrderQueues } from './jobs/orders-queues'
import { OrderRepository } from './repositories/order.repository'
import { OrdersService } from './services/orders.service'

@Module({
  imports: [TypeOrmModule.forFeature([Order]), IdempotencyModule, OutboxModule, OrderQueues],
  controllers: [OrdersController],
  providers: [OrderRepository, OrdersService]
})
export class OrdersModule {}

/** Imported only by the worker: a processor starts taking jobs once it exists */
@Module({
  imports: [TypeOrmModule.forFeature([Order]), QueuesModule, OrderQueues, ServiceCallsModule],
  providers: [OrderRepository, ProductsClient, OrdersProcessor]
})
export class OrdersJobsModule {}
