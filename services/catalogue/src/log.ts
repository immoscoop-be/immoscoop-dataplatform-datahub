import { renderLog } from '@datahub/contracts/log';
import { LOG_CATALOGUE, type LogId } from '@datahub/contracts/log-catalogue';

/**
 * The Log IDs, from the Log Catalogue in @datahub/contracts. A Log Entry keeps the Log ID and its
 * parameters; the text is built only when it is read (DEC-SR-09, FR-SR-12).
 */
type LogIdAbout<About extends string> = { [Id in LogId]: (typeof LOG_CATALOGUE)[Id]['about'] extends About ? Id : never }[LogId];

/** The Log IDs that may stand in the Log of a Collection. */
export type CollectionLogId = LogIdAbout<'collection'>;

/** The Log IDs that may stand in the Log of a Resource. */
export type ResourceLogId = LogIdAbout<'resource'>;

/** The text of a Log Entry in English, for the routes that give it along with its Log ID and parameters. */
export function logText(logId: string, params: Record<string, string>): string {
  return renderLog(logId, params, 'en');
}

/**
 * The parameters that only the History of a Clearance reads (DEC-PL-42): its holders and lines as it was made, and
 * before and after a change, with the names of the Resources its lines name. Who may manage the Clearances of a
 * Collection reads them in that History; the Log of the Collection, which everyone who sees the Collection reads,
 * leaves them out, as it says only that a Clearance changed.
 */
const FOR_HISTORY: Readonly<Partial<Record<string, readonly string[]>>> = {
  'COL-016': ['holders', 'lines', 'resources'],
  'COL-017': ['before', 'after', 'resources'],
  'COL-018': ['before', 'after'],
};

/** The parameters of an entry as the Log of a Collection gives them: without those only the History of a Clearance reads. */
export function shownInLog(logId: string, params: Record<string, string>): Record<string, string> {
  const kept = FOR_HISTORY[logId];
  return kept ? Object.fromEntries(Object.entries(params).filter(([name]) => !kept.includes(name))) : params;
}
