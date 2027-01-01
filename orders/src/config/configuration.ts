import { baseConfiguration } from '@core/config/configuration'
import { signInSettings } from '@core/service-auth'

/** The service's settings: add the ones of your features here */
export default () => ({
  ...baseConfiguration({
    name: 'orders',
    database: 'orders',
    port: 4062,
    logDir: './logs/orders',
    namespace: 'orders'
  }),
  signIn: signInSettings(),
  /** The address of Products, without /api */
  productsUrl: (process.env.PRODUCTS_URL ?? '').replace(/\/+$/, '')
})
