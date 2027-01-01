import { Order } from '@service/modules/orders/entities/order.entity'

import { BASE_ENTITIES } from '@core/database/base-entities'

/** Every table of the service. Its own database: never point it at Kuybi's. */
export const ENTITIES = [...BASE_ENTITIES, Order]
