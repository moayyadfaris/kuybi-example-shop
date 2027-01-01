import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { IdempotencyModule } from '@core/idempotency'

import { ProductsController } from './controllers/products.controller'
import { ReservationsController } from './controllers/reservations.controller'
import { Product } from './entities/product.entity'
import { ProductRepository } from './repositories/product.repository'
import { ProductsService } from './services/products.service'
import { ReservationsService } from './services/reservations.service'

@Module({
  imports: [TypeOrmModule.forFeature([Product]), IdempotencyModule],
  controllers: [ProductsController, ReservationsController],
  providers: [ProductRepository, ProductsService, ReservationsService]
})
export class ProductsModule {}
