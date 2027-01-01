import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'

export enum OrderStatus {
  /** Saved; the stock is not reserved yet */
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  /** There was not enough stock, or no such product */
  REJECTED = 'rejected'
}

@Entity({ name: 'orders' })
@Index('IDX_ORDERS_USER_CREATED', ['userId', 'createdAt'])
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string

  /** The user's id in Kuybi. No foreign key: users live in another database. */
  @Column({ type: 'uuid' })
  userId: string

  /** The product's id in Products, which has its own database too */
  @Column({ type: 'uuid' })
  productId: string

  @Column({ type: 'integer' })
  quantity: number

  @Column({ type: 'varchar', length: 20, default: OrderStatus.PENDING })
  status: OrderStatus

  /** The price of one item when it was confirmed: a later price change must not alter the order */
  @Column({ type: 'integer', nullable: true })
  unitPriceCents: number | null

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date
}
