import { PartialType, PickType } from '@nestjs/swagger'
import { PaginationQueryDto } from '@shared/dto'
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator'

const MAX_STOCK = 1_000_000

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string

  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceCents: number

  @IsInt()
  @Min(0)
  @Max(MAX_STOCK)
  stock: number
}

// Without the stock: setting it would undo the reservations made meanwhile
export class UpdateProductDto extends PartialType(
  PickType(CreateProductDto, ['name', 'priceCents']),
  { skipNullProperties: false }
) {}

export class AddStockDto {
  @IsInt()
  @Min(1)
  @Max(MAX_STOCK)
  quantity: number
}

export class ListProductsQueryDto extends PaginationQueryDto {}
