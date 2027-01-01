import { InjectQueue, Processor } from '@nestjs/bullmq'
import { Job, Queue } from 'bullmq'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

import { QueueName } from '@core/queues/jobs/types'
import { BaseProcessor } from '@core/queues/processors/base.processor'

import { ProductsClient } from '../clients/products.client'
import { OrderStatus } from '../entities/order.entity'
import { OrderRepository } from '../repositories/order.repository'

import { OrderJobType, OrderQueueName, ReserveStockJobData } from './orders-queues'

/** Asks Products for the stock of an order, after the person already has their answer */
@Processor(OrderQueueName.ORDERS)
export class OrdersProcessor extends BaseProcessor {
  constructor(
    private readonly orders: OrderRepository,
    private readonly products: ProductsClient,
    @InjectPinoLogger(OrdersProcessor.name)
    logger: PinoLogger,
    @InjectQueue(QueueName.DEAD_LETTER)
    deadLetterQueue: Queue
  ) {
    super(logger, deadLetterQueue)
  }

  /**
   * Can run more than once for one order: after a lost answer, or if this process stopped
   * between the two steps. Products then gives its first answer again.
   *
   * When every attempt failed the order stays pending. The stock may or may not be taken, and
   * only Products knows: running the job again from the dead-letter queue is always safe.
   */
  async process(job: Job<ReserveStockJobData>): Promise<void> {
    if (job.name !== OrderJobType.RESERVE_STOCK) throw new Error(`Unknown job: ${job.name}`)

    const order = await this.orders.findById(job.data.orderId, { bypassCache: true })
    if (order?.status !== OrderStatus.PENDING) return
    const { status, unitPriceCents } = await this.products.reserve(order)
    await this.orders.settle(
      order.id,
      status === 'reserved' ? OrderStatus.CONFIRMED : OrderStatus.REJECTED,
      unitPriceCents
    )
  }
}
