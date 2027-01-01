import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { RecordScope } from '@core/authorization'
import { CacheService } from '@core/cache/services/cache.service'
import { BaseRepository } from '@core/database/repositories/base.repository'

import { Order, OrderStatus } from '../entities/order.entity'

@Injectable()
export class OrderRepository extends BaseRepository<Order> {
  protected entityName = 'order'

  constructor(@InjectRepository(Order) repository: Repository<Order>, cacheService: CacheService) {
    super(repository, cacheService)
  }

  /** A page of the orders in `scope`, newest first */
  list(scope: RecordScope, page: number, limit: number): Promise<Order[]> {
    if (!scope.all && scope.anyOf.length === 0) return Promise.resolve([])
    return this.cached(this.buildCacheKey('list', JSON.stringify(scope), page, limit), () =>
      this.repository.find({
        where: scope.all ? {} : scope.anyOf,
        order: { createdAt: 'DESC', id: 'ASC' },
        skip: page * limit,
        take: limit
      })
    )
  }

  /** Ends the wait of a pending order; one that was settled already stays as it is */
  async settle(id: string, status: OrderStatus, unitPriceCents: number | null): Promise<void> {
    await this.repository.update({ id, status: OrderStatus.PENDING }, { status, unitPriceCents })
    await this.invalidateCacheByEntityId(id)
  }
}
