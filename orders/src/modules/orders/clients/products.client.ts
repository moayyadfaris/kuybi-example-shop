import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { ServiceCalls } from '@core/service-auth'

import { Order } from '../entities/order.entity'

export interface ReservationAnswer {
  status: 'reserved' | 'rejected'
  unitPriceCents: number | null
}

/** What Orders needs from Products. It calls as the service "orders", not as a person. */
@Injectable()
export class ProductsClient {
  private readonly url: string

  constructor(
    private readonly services: ServiceCalls,
    config: ConfigService
  ) {
    this.url = config.getOrThrow<string>('productsUrl')
  }

  /** Throws unless Products gave a clear answer: no answer does not mean no */
  async reserve({ id, productId, quantity }: Order): Promise<ReservationAnswer> {
    const response = await this.services.fetch(
      'products',
      `${this.url}/api/v1/reservations/${id}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, quantity })
      }
    )
    if (!response.ok) throw new Error(`Products answered ${response.status}`)
    const { data } = (await response.json()) as { data?: Partial<ReservationAnswer> }
    if (data?.status === 'reserved' && typeof data.unitPriceCents === 'number') {
      return { status: data.status, unitPriceCents: data.unitPriceCents }
    }
    if (data?.status === 'rejected') return { status: data.status, unitPriceCents: null }
    throw new Error('Products gave an answer that Orders does not understand')
  }
}
