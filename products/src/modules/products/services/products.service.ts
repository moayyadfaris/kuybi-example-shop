import { Injectable, NotFoundException } from '@nestjs/common'

import { IdempotentWork } from '@core/idempotency'

import {
  AddStockDto,
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductDto
} from '../dto/product.dto'
import { Product } from '../entities/product.entity'
import { ProductRepository } from '../repositories/product.repository'

@Injectable()
export class ProductsService {
  constructor(
    private readonly products: ProductRepository,
    private readonly idempotentWork: IdempotentWork
  ) {}

  list({ page = 0, limit = 50 }: ListProductsQueryDto): Promise<Product[]> {
    return this.products.list(page, limit)
  }

  async get(id: string): Promise<Product> {
    const product = await this.products.findById(id)
    if (!product) throw new NotFoundException('Product not found')
    return product
  }

  create(dto: CreateProductDto): Promise<Product> {
    return this.idempotentWork.once<Product, string>(
      'product',
      save =>
        this.products.transaction(
          async manager => {
            const product = await manager.save(Product, { ...dto })
            await save(manager, product.id)
            return product
          },
          { touched: [] }
        ),
      id => this.get(id)
    )
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    await this.get(id)
    const product = await this.products.update(id, dto)
    if (!product) throw new NotFoundException('Product not found')
    return product
  }

  /** Adds to what is there, so that it cannot undo a reservation made at the same moment */
  addStock(id: string, { quantity }: AddStockDto): Promise<Product> {
    return this.idempotentWork.once<Product, string>(
      'stock',
      save =>
        this.products.transaction(
          async manager => {
            const { affected } = await manager.increment(Product, { id }, 'stock', quantity)
            if (!affected) throw new NotFoundException('Product not found')
            await save(manager, id)
            return manager.findOneByOrFail(Product, { id })
          },
          { touched: [id] }
        ),
      () => this.get(id)
    )
  }
}
