import type { Holder } from '@datahub/contracts/clearance';
import type { IconName } from '@datahub/ui/foundations/icons.js';
import { t } from '@datahub/ui/foundations/texts.svelte.js';

/** Who a holder is, as identity tells it: its name; for a Group its members and who manages it, null when it manages itself. */
export interface HolderInfo {
  name: string;
  members?: number;
  managedBy?: string | null;
}

/** The key of a holder, the same for the same holder. */
export const holderKey = (holder: Holder): string => JSON.stringify(holder);

/** The icon of a holder (Holder chip): All Users the company, a Group, a User, an application, the Data Team. */
export function holderIcon(holder: Holder): IconName {
  if ('allUsers' in holder) return 'buildings-fill';
  if ('application' in holder) return 'plugs-connected-fill';
  if ('user' in holder) return 'user-fill';
  return holder.group === '.datateam' ? 'database-fill' : 'users-three-fill';
}

/** The name of a holder: All Users, the Data Team, the name of its Group or User, or the name of the application. */
export function holderName(holder: Holder, names: Readonly<Record<string, HolderInfo>>): string {
  if ('allUsers' in holder) return 'All Users';
  if ('application' in holder) return holder.application;
  if ('group' in holder && holder.group === '.datateam') return 'Data Team';
  return names[holderKey(holder)]?.name ?? ('group' in holder ? holder.group : holder.user);
}

/** What a holder is, under its name: its members, who manages a Group, an application. */
export function holderMeta(holder: Holder, names: Readonly<Record<string, HolderInfo>>, owner = false): string {
  if ('allUsers' in holder) return t('clearance.holder.allUsers');
  if ('application' in holder) return t('clearance.holder.application');
  if ('user' in holder) return t('clearance.holder.user');
  const info = names[holderKey(holder)];
  const parts = [
    owner ? t('clearance.holder.ownerUnit') : null,
    info?.members !== undefined ? t('clearance.holder.members', { count: info.members }) : null,
    !owner && info && info.managedBy !== undefined ? (info.managedBy === null ? t('clearance.holder.managesItself') : t('clearance.holder.managedBy', { group: info.managedBy })) : null,
  ].filter((part): part is string => part !== null);
  return parts.join(' · ');
}
