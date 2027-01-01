import { Action } from '@core/authorization'
import { RolePermissions, ServicePermissions } from '@core/service-auth'

/** What permissions are about in this service */
export enum Subject {
  Order = 'Order'
}

const OWN = { userId: '${userId}' }

/**
 * What each role may do in this service. Kuybi decides who has a role; a role that is not
 * listed may do nothing here, and super-admin may do everything.
 */
export const permissions: RolePermissions<Subject> = {
  user: [
    { action: Action.Create, subject: Subject.Order },
    { action: Action.Read, subject: Subject.Order, conditions: OWN }
  ],
  admin: [
    { action: Action.Create, subject: Subject.Order },
    { action: Action.Read, subject: Subject.Order }
  ]
}

/** No other service calls this one */
export const servicePermissions: ServicePermissions<Subject> = {}
