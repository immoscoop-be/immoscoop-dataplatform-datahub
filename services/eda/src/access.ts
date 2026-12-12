import { can, explores as exploresResource, NO_PERMISSIONS, type Permissions } from '@datahub/contracts';
import type { Who } from '@datahub/contracts/eda';
import type { FastifyReply, FastifyRequest } from 'fastify';

/** The Permissions of the User from their Access Token (TR-PL-06); without one, none. */
export const permissionsOf = (request: FastifyRequest): Permissions => request.user?.permissions ?? NO_PERMISSIONS;

/** Whether the User may explore Resources (`eda.use`, TR-ED-06, DEC-ED-25). */
export const explores = (request: FastifyRequest): boolean => can(permissionsOf(request), 'eda.use');

/**
 * Whether the User explores a Resource whose Collection has this Owner Unit (DEC-SR-60): they hold `eda.use` and are in
 * that Owner Unit or in the Data Team. Without a Collection, the Data Team only.
 */
export const exploresIn = (request: FastifyRequest, ownerUnit: string | null): boolean =>
  exploresResource({ groups: request.user?.groups ?? [], permissions: permissionsOf(request) }, ownerUnit);

/**
 * A User who holds `eda.use` but is neither in the Owner Unit of the Resource nor in the Data Team (DEC-SR-60): 403 without
 * a Permission, as no Permission they could be given makes them explore it.
 */
export const NOT_EXPLORER = { error: 'forbidden', message: 'Only its Owner Unit and the Data Team explore a Resource and read its EDA.' };

/** A refusal for want of `eda.use`: 403 with the key the User needs (TR-ED-06, TR-PL-06). */
export const forbidden = (reply: FastifyReply, message: string): FastifyReply => reply.code(403).send({ error: 'forbidden', message, permission: 'eda.use' });

/** The User, by the fixed Google ID and their name now. */
export const whoOf = (request: FastifyRequest): Who => ({ id: request.user?.sub ?? '', name: request.user?.name || request.user?.email || '' });
