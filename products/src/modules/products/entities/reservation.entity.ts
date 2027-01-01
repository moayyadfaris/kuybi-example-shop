import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm'

export enum ReservationStatus {
  RESERVED = 'reserved',
  REJECTED = 'rejected'
}

/**
 * The answer that an order got, kept forever. The order's id is the primary key, so one order
 * can never take stock twice, however late its job comes back.
 */
@Entity({ name: 'reservations' })
export class Reservation {
  @PrimaryColumn({ type: 'uuid' })
  orderId: string

  /** No foreign key: an order for a product that does not exist gets, and keeps, an answer too */
  @Column({ type: 'uuid' })
  productId: string

  @Column({ type: 'integer' })
  quantity: number

  /** A rejection is kept as well: new stock must not go to an order that was already refused */
  @Column({ type: 'varchar', length: 20 })
  status: ReservationStatus

  /** The price of one item at that moment; null when rejected */
  @Column({ type: 'integer', nullable: true })
  unitPriceCents: number | null

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date
}
