import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'

import { GetUser, JwtAuthGuard } from '@core/auth'
import { AbilityGuard, Action, CheckAbility } from '@core/authorization'
import { Idempotent } from '@core/idempotency'
import { ServiceUser } from '@core/service-auth'

import { Subject } from '../../../auth/permissions'
import { ListOrdersQueryDto, PlaceOrderDto } from '../dto/order.dto'
import { Order } from '../entities/order.entity'
import { OrdersService } from '../services/orders.service'

@ApiTags('orders')
@ApiBearerAuth()
@Controller('v1/orders')
@UseGuards(JwtAuthGuard, AbilityGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @Idempotent()
  @CheckAbility({ action: Action.Create, subject: Subject.Order })
  @ApiOperation({ summary: 'Place an order; it is pending until the stock is reserved' })
  place(@Body() dto: PlaceOrderDto, @GetUser() user: ServiceUser): Promise<Order> {
    return this.orders.place(dto, user)
  }

  @Get()
  @CheckAbility({ action: Action.Read, subject: Subject.Order })
  @ApiOperation({ summary: 'List the orders you may read, newest first' })
  list(@Query() query: ListOrdersQueryDto, @GetUser() user: ServiceUser): Promise<Order[]> {
    return this.orders.list(query, user)
  }

  @Get(':id')
  @CheckAbility({ action: Action.Read, subject: Subject.Order })
  @ApiOperation({ summary: 'Get an order' })
  get(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: ServiceUser): Promise<Order> {
    return this.orders.get(id, user)
  }
}
