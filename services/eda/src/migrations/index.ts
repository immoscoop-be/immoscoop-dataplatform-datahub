import type { Migration } from 'kysely/migration';
import * as edas from './0001-edas.js';
import * as selection from './0002-selection.js';
import * as valuesWithoutAMatch from './0003-values-without-a-match.js';
import * as seen from './0004-seen.js';
import * as gapsInNulls from './0005-where-gaps-cluster.js';
import * as runRows from './0006-run-rows.js';
import * as startOver from './0007-start-over.js';

/** The migrations of eda, by name; they run in the order of their names (TR-PF-09). */
export const migrations: Record<string, Migration> = {
  '0001-edas': edas,
  '0002-selection': selection,
  '0003-values-without-a-match': valuesWithoutAMatch,
  '0004-seen': seen,
  '0005-where-gaps-cluster': gapsInNulls,
  '0006-run-rows': runRows,
  '0007-start-over': startOver,
};
