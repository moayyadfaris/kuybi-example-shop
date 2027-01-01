import { Matches } from 'class-validator'

import { ServiceEnvironment, validateService } from '@core/service-auth'

/** The variables this service reads: add the ones of your features here */
class Environment extends ServiceEnvironment {
  @Matches(/^https?:\/\/[^\s/]+/, {
    message: 'PRODUCTS_URL must be the http(s) address of Products'
  })
  PRODUCTS_URL = ''
}

export const validate = (config: Record<string, unknown>) => validateService(Environment, config)
