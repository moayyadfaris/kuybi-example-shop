import { Product } from '@service/modules/products/entities/product.entity'
import { Reservation } from '@service/modules/products/entities/reservation.entity'

import { BASE_ENTITIES } from '@core/database/base-entities'

/** Every table of the service. Its own database: never point it at Kuybi's. */
export const ENTITIES = [...BASE_ENTITIES, Product, Reservation]
