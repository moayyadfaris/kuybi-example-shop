import { baseConfiguration } from '@core/config/configuration'
import { signInSettings } from '@core/service-auth'

/** The service's settings: add the ones of your features here */
export default () => ({
  ...baseConfiguration({
    name: 'products',
    database: 'products',
    port: 4061,
    logDir: './logs/products',
    namespace: 'products'
  }),
  signIn: signInSettings()
})
