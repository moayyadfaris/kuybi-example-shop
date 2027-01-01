import { PaginationQueryDto } from '@shared/dto'
import { IsInt, IsUUID, Max, Min } from 'class-validator'

export class PlaceOrderDto {
  @IsUUID()
  productId: string

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity: number
}

export class ListOrdersQueryDto extends PaginationQueryDto {}
