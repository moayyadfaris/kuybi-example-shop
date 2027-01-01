import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { Action } from '@core/authorization'
import { ServiceRoute } from '@core/service-auth'

import { Subject } from '../../../auth/permissions'
import { ReserveDto } from '../dto/reservation.dto'
import { Reservation } from '../entities/reservation.entity'
import { ReservationsService } from '../services/reservations.service'

/** For other services only: people get 401 here, whatever their role */
@ApiTags('reservations')
@Controller('v1/reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  // PUT, because the caller chooses the id: sending it twice means the same as once
  @Put(':orderId')
  @ServiceRoute({ action: Action.Create, subject: Subject.Reservation })
  @ApiOperation({ summary: 'Take the stock for an order, or learn that there is not enough' })
  reserve(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: ReserveDto
  ): Promise<Reservation> {
    return this.reservations.reserve(orderId, dto)
  }
}
