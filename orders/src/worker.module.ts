import { Module } from '@nestjs/common'

import { workerModules } from '@core/app/base-modules'

import configuration from './config/configuration'
import { validate } from './config/validation'
import { DatabaseModule } from './database/database.module'
import { OrdersJobsModule } from './modules/orders/orders.module'

/** Root module of the service's worker (worker.ts): add your features' jobs to the list */
@Module({
  imports: workerModules({ configuration, validate, database: DatabaseModule }, [OrdersJobsModule])
})
export class WorkerModule {}
