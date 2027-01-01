import { Injectable, NotFoundException } from '@nestjs/common'

import { Action, asSubject, recordScope } from '@core/authorization'
import { IdempotentWork } from '@core/idempotency'
import { OutboxService } from '@core/outbox'
import { ServiceAbilities, ServiceUser } from '@core/service-auth'

import { Subject } from '../../../auth/permissions'
import { ListOrdersQueryDto, PlaceOrderDto } from '../dto/order.dto'
import { Order, OrderStatus } from '../entities/order.entity'
import {
  OrderJobType,
  OrderQueueName,
  RESERVE_STOCK_OPTIONS,
  ReserveStockJobData
} from '../jobs/orders-queues'
import { OrderRepository } from '../repositories/order.repository'

/** Columns that permission conditions may use (src/auth/permissions.ts) */
const SCOPE_COLUMNS = ['userId']

@Injectable()
export class OrdersService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly abilities: ServiceAbilities,
    private readonly outbox: OutboxService,
    private readonly idempotentWork: IdempotentWork
  ) {}

  /** Once for each Idempotency-Key: a repeat gets the order that the first request saved */
  place(dto: PlaceOrderDto, user: ServiceUser): Promise<Order> {
    return this.idempotentWork.once<Order, string>(
      'order',
      save =>
        this.orders.transaction(
          async manager => {
            const order = await manager.save(Order, {
              ...dto,
              userId: user.id,
              status: OrderStatus.PENDING,
              unitPriceCents: null
            })
            // In the same transaction: an order without its job would stay pending forever
            await this.outbox.enqueue<ReserveStockJobData>(
              {
                queue: OrderQueueName.ORDERS,
                name: OrderJobType.RESERVE_STOCK,
                data: { orderId: order.id },
                options: RESERVE_STOCK_OPTIONS
              },
              manager
            )
            await save(manager, order.id)
            return order
          },
          { touched: [] }
        ),
      id => this.get(id, user)
    )
  }

  /** The orders this user may read, by the same permissions that a single read checks */
  list({ page = 0, limit = 50 }: ListOrdersQueryDto, user: ServiceUser): Promise<Order[]> {
    const ability = this.abilities.createForUser(user)
    const scope = recordScope(ability, Action.Read, Subject.Order, SCOPE_COLUMNS)
    return this.orders.list(scope, page, limit)
  }

  /** 404 for someone else's order too, so that the answer does not reveal it exists */
  async get(id: string, user: ServiceUser): Promise<Order> {
    const order = await this.orders.findById(id)
    const ability = this.abilities.createForUser(user)
    if (!order || !ability.can(Action.Read, asSubject(Subject.Order, order))) {
      throw new NotFoundException('Order not found')
    }
    return order
  }
}
