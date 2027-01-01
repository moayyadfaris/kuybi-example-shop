import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { IdempotencyModule } from '@core/idempotency'

import { OrdersController } from './controllers/orders.controller'
import { Order } from './entities/order.entity'
import { OrderRepository } from './repositories/order.repository'
import { OrdersService } from './services/orders.service'

@Module({
  imports: [TypeOrmModule.forFeature([Order]), IdempotencyModule],
  controllers: [OrdersController],
  providers: [OrderRepository, OrdersService]
})
export class OrdersModule {}
