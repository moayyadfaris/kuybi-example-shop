import { IsInt, IsUUID, Max, Min } from 'class-validator'

export class ReserveDto {
  @IsUUID()
  productId: string

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity: number
}
