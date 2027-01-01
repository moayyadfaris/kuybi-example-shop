import { ConflictException, Injectable } from '@nestjs/common'
import { MoreThanOrEqual } from 'typeorm'

import { ReserveDto } from '../dto/reservation.dto'
import { Product } from '../entities/product.entity'
import { Reservation, ReservationStatus } from '../entities/reservation.entity'
import { ProductRepository } from '../repositories/product.repository'

@Injectable()
export class ReservationsService {
  constructor(private readonly products: ProductRepository) {}

  /**
   * Takes the stock for an order, or refuses it. Asking again gives the first answer.
   *
   * There is no Idempotency-Key here on purpose: Kuybi keeps those for a day, and a job can come
   * back later than that. The order's id as primary key holds forever.
   */
  reserve(orderId: string, { productId, quantity }: ReserveDto): Promise<Reservation> {
    return this.products.transaction(
      async manager => {
        // The row comes first: a second request for this order waits here until the first is
        // saved, and then finds its answer
        const { raw } = await manager
          .createQueryBuilder()
          .insert()
          .into(Reservation)
          .values({
            orderId,
            productId,
            quantity,
            status: ReservationStatus.REJECTED,
            unitPriceCents: null
          })
          .orIgnore()
          .returning('"orderId"')
          .execute()
        if (!(raw as unknown[]).length) {
          const first = await manager.findOneByOrFail(Reservation, { orderId })
          if (first.productId === productId && first.quantity === quantity) return first
          throw new ConflictException('This order has a reservation for something else')
        }

        // Check and change in one statement: two orders cannot both take the last item
        const taken = await manager.decrement(
          Product,
          { id: productId, stock: MoreThanOrEqual(quantity) },
          'stock',
          quantity
        )
        if (taken.affected) {
          // The row is locked by the change above, so this is the price at that moment
          const { priceCents } = await manager.findOneByOrFail(Product, { id: productId })
          await manager.update(
            Reservation,
            { orderId },
            { status: ReservationStatus.RESERVED, unitPriceCents: priceCents }
          )
        }
        return manager.findOneByOrFail(Reservation, { orderId })
      },
      { touched: [productId] }
    )
  }
}
