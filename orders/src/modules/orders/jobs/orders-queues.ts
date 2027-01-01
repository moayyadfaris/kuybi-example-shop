import { BullModule } from '@nestjs/bullmq'

import { OutboxJobOptions } from '@core/outbox'

export enum OrderQueueName {
  ORDERS = 'orders-queue'
}

export const OrderQueues = BullModule.registerQueue({ name: OrderQueueName.ORDERS })

export enum OrderJobType {
  RESERVE_STOCK = 'reserve-stock'
}

export interface ReserveStockJobData {
  orderId: string
}

/**
 * Tried 13 times with pauses of 2, 4, 8 ... seconds: for more than two hours. The default is 3
 * times within seconds, and a normal deployment of Products can take longer than that.
 */
export const RESERVE_STOCK_OPTIONS: OutboxJobOptions = {
  attempts: 13,
  backoff: { type: 'exponential', delay: 2_000 }
}
