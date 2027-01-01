import { Action } from '@core/authorization'
import { RolePermissions, ServicePermissions } from '@core/service-auth'

/** What permissions are about in this service */
export enum Subject {
  Product = 'Product',
  Reservation = 'Reservation'
}

/**
 * What each role may do in this service. Kuybi decides who has a role; a role that is not
 * listed may do nothing here, and super-admin may do everything.
 */
export const permissions: RolePermissions<Subject> = {
  user: [{ action: Action.Read, subject: Subject.Product }],
  admin: [{ action: Action.Manage, subject: Subject.Product }]
}

/**
 * What other services may do on routes with @ServiceRoute, by their name in Kuybi. Orders may
 * take stock, and nothing else.
 */
export const servicePermissions: ServicePermissions<Subject> = {
  orders: [{ action: Action.Create, subject: Subject.Reservation }]
}
