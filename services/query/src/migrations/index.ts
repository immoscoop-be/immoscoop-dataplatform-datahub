import type { Migration } from 'kysely/migration';
import * as queries from './0001-queries.js';
import * as parameters from './0002-parameters.js';
import * as previews from './0003-previews.js';
import * as lenses from './0004-lenses.js';
import * as lensUpkeep from './0005-lens-upkeep.js';
import * as lensWords from './0006-lens-words.js';
import * as lensDecisions from './0007-lens-decisions.js';
import * as hiddenQueries from './0008-hidden-queries.js';
import * as brokenQueries from './0009-broken-queries.js';
import * as throughClaude from './0010-through-claude.js';
import * as lensDeletion from './0011-lens-deletion.js';
import * as lensFields from './0012-lens-fields.js';
import * as projects from './0013-projects.js';
import * as edaRuns from './0014-eda-runs.js';
import * as projectArchive from './0015-project-archive.js';
import * as edaQueries from './0016-eda-queries.js';
import * as checkThrough from './0017-check-through.js';
import * as sourceCtes from './0018-source-ctes.js';

/** The migrations of query, by name; they run in the order of their names (TR-PF-09). */
export const migrations: Record<string, Migration> = {
  '0001-queries': queries,
  '0002-parameters': parameters,
  '0003-previews': previews,
  '0004-lenses': lenses,
  '0005-lens-upkeep': lensUpkeep,
  '0006-lens-words': lensWords,
  '0007-lens-decisions': lensDecisions,
  '0008-hidden-queries': hiddenQueries,
  '0009-broken-queries': brokenQueries,
  '0010-through-claude': throughClaude,
  '0011-lens-deletion': lensDeletion,
  '0012-lens-fields': lensFields,
  '0013-projects': projects,
  '0014-eda-runs': edaRuns,
  '0015-project-archive': projectArchive,
  '0016-eda-queries': edaQueries,
  '0017-check-through': checkThrough,
  '0018-source-ctes': sourceCtes,
};
