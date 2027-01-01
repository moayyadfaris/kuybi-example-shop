import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'

@Entity({ name: 'products' })
// The last line of defence: no mistake in the code can sell what is not there
@Check('CHK_PRODUCTS_STOCK', '"stock" >= 0')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column({ length: 200 })
  name: string

  @Column({ type: 'integer' })
  priceCents: number

  @Column({ type: 'integer' })
  stock: number

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date
}
