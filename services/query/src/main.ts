import { createExcelKeyExchanger, createServiceCallerVerifier, verifierFromEnv } from '@datahub/auth';
import { cloudSqlOptionsFromEnv, connectCloudSql } from '@datahub/db';
import { metadataAccessToken, metadataIdToken, readSecret } from '@datahub/google';
import { start } from '@datahub/server';
import { buildApp } from './app.js';
import { createBigQuery } from './bigquery.js';
import { createCatalogue } from './catalogue.js';
import { hashKeyFrom } from './hash-key.js';
import { createGroupOf } from './identity.js';
import type { QueryDatabase } from './database.js';
import { createBeneath } from './preflight.js';
import { createRegistry } from './registry.js';
import { createStorage } from './preview.js';
import { createLenses } from './lenses.js';
import { createProjects } from './projects.js';
import { createQueries } from './queries.js';

const database = await connectCloudSql<QueryDatabase>(cloudSqlOptionsFromEnv('query'));
// The jobs run in the project of Data Hub, where the tables of its dbt projects are (DEC-SR-32).
const project = required('DATAHUB_BIGQUERY_PROJECT');
const bigquery = createBigQuery({ project, location: required('DATAHUB_BIGQUERY_LOCATION'), token: metadataAccessToken() });
const beneath = createBeneath(bigquery);
// The key of the hashes of Clearance, from Secret Manager, read only when a Source CTE hashes (DEC-PL-34, TR-SR-59).
const hashKeySecret = required('DATAHUB_CLEARANCE_HASH_KEY');
const accessToken = metadataAccessToken();

const verifier = verifierFromEnv();
const app = await buildApp({
  verifier,
  api: {
    queries: createQueries(database.db),
    projects: createProjects(database.db),
    lenses: createLenses(database.db),
    // What the User may see, asked with their own token (FR-SR-41); about the Lenses as query itself (DEC-PF-30).
    catalogue: createCatalogue(required('DATAHUB_CATALOGUE_URL'), fetch, metadataIdToken()),
    // Which tables Data Hub knows besides its Resources, for a power user's query, asked with their token (FR-SR-56).
    ...(process.env.DATAHUB_REGISTRY_URL ? { registry: createRegistry(process.env.DATAHUB_REGISTRY_URL) } : {}),
    bigquery,
    beneath,
    project,
    // The size and partitions of a Resource, from BigQuery without reading it (FR-SR-39).
    storage: createStorage(bigquery, beneath),
    // The two thresholds of a Lens itself, its size check, growth and daily check: 100 MB and 1 GB as start values
    // (DEC-SR-29). A query and a Preview run within the ranges of their User instead (runs.ranges).
    thresholds: {
      approve: Number(process.env.DATAHUB_QUERY_APPROVE_BYTES ?? 100_000_000),
      request: Number(process.env.DATAHUB_QUERY_REQUEST_BYTES ?? 1_000_000_000),
    },
    // Cloud Scheduler checks every Lens and query once a day, and catalogue what reads a Resource that changed
    // after a new Current Version, each with a Google ID token for query's own address (FR-LE-17, FR-SR-52).
    checkers: createServiceCallerVerifier({
      audience: required('DATAHUB_QUERY_URL'),
      serviceAccounts: [required('DATAHUB_SCHEDULER_SERVICE_ACCOUNT'), required('DATAHUB_CATALOGUE_SERVICE_ACCOUNT')],
    }),
    // Excel signs in with an Excel key, which identity exchanges for an Access Token (TR-PF-07, DEC-CH-06).
    excel: {
      exchanger: createExcelKeyExchanger({ identityUrl: required('DATAHUB_TOKEN_ISSUER'), idToken: metadataIdToken() }),
      verifier,
    },
    // How the User stands to a Group, for Runnable by on a Group they manage, asked with their own token (DEC-UX-462).
    groupOf: createGroupOf(required('DATAHUB_TOKEN_ISSUER')),
    hashKey: hashKeyFrom(
      () => readSecret(hashKeySecret, accessToken),
      (error) => app.log.warn({ err: error }, 'the key of the hashes of Clearance has no value yet: a Source CTE that hashes does not run'),
    ),
  },
});
app.addHook('onClose', () => database.close());
await start(app);

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}
