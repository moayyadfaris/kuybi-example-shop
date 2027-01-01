import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { CacheService } from '@core/cache/services/cache.service'
import { BaseRepository } from '@core/database/repositories/base.repository'

import { Product } from '../entities/product.entity'

@Injectable()
export class ProductRepository extends BaseRepository<Product> {
  protected entityName = 'product'

  constructor(
    @InjectRepository(Product) repository: Repository<Product>,
    cacheService: CacheService
  ) {
    super(repository, cacheService)
  }

  /** A page of the products, by name */
  list(page: number, limit: number): Promise<Product[]> {
    return this.cached(this.buildCacheKey('list', page, limit), () =>
      this.repository.find({
        order: { name: 'ASC', id: 'ASC' },
        skip: page * limit,
        take: limit
      })
    )
  }
}
