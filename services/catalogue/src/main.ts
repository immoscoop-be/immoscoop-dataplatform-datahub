import { createServiceCallerVerifier, verifierFromEnv } from '@datahub/auth';
import { cloudSqlOptionsFromEnv, connectCloudSql } from '@datahub/db';
import { metadataAccessToken, metadataIdToken, readSecret } from '@datahub/google';
import { start } from '@datahub/server';
import { buildApp } from './app.js';
import { createCollections } from './collections.js';
import type { CatalogueDatabase } from './database.js';
import { createGroupMoves, createGroupOf, createGroupRunners, createIdentity, createMovements, createPeople, createPeopleRunners, createTestUsers } from './identity.js';
import { createLearning } from './learning.js';
import { createMail } from './mail.js';
import { createMessages } from './messages.js';
import { createNotifications } from './notifications.js';
import { createQueryService } from './query.js';
import { createRegistry } from './registry.js';
import { createRequests } from './requests.js';
import { createClearances } from './clearances.js';
import { createSources } from './sources.js';
import { createNotes } from './notes.js';
import { createResources } from './resources.js';
import { createSlackAddresses } from './slack-addresses.js';
import { createSlack, slackTokenFrom } from './slack.js';

const database = await connectCloudSql<CatalogueDatabase>(cloudSqlOptionsFromEnv('catalogue'));
// identity issues the Access Tokens, so its address is the issuer (TR-PF-02).
const identityUrl = required('DATAHUB_TOKEN_ISSUER');

const idToken = metadataIdToken();
const catalogueUrl = required('DATAHUB_CATALOGUE_URL');

// Notifications by e-mail through the SMTP relay of Workspace, which knows Data Hub by the fixed address its
// traffic leaves from (DEC-PF-31), and in Slack with the bot token from Secret Manager (DEC-LN-05).
const slackToken = required('DATAHUB_SLACK_BOT_TOKEN');
const accessToken = metadataAccessToken();
const slack = createSlack(
  slackTokenFrom(
    () => readSecret(slackToken, accessToken),
    (error) => app.log.warn({ err: error }, 'the Slack bot token has no value yet: notifications go by e-mail alone'),
  ),
);
const notifications = createNotifications(database.db, {
  people: createPeople(identityUrl, idToken),
  mail: createMail({ host: required('DATAHUB_SMTP_HOST'), port: Number(process.env.DATAHUB_SMTP_PORT ?? 587), from: required('DATAHUB_MAIL_FROM') }),
  slack,
  webUrl: required('DATAHUB_WEB_URL'),
  // The Data Team by its address, and in Slack the Users who get the Messages for the Data Team (TR-PL-08).
  dataTeam: { email: required('DATAHUB_DATA_TEAM_EMAIL'), permission: 'messages.dataTeam' },
});

const collections = createCollections(database.db);
// The lineage around a Resource and the relation types, asked as catalogue with a Google ID token for registry (DEC-AR-06).
const registry = createRegistry(required('DATAHUB_REGISTRY_URL'), idToken);
// The kind of a relationship of the EDA reads the cardinality of its relation type from registry (DEC-ED-62).
const resources = createResources(database.db, { relationTypes: () => registry.relationTypes() });
const app = await buildApp({
  verifier: verifierFromEnv(),
  // The address by which Data Hub finds a User in Slack, confirmed with a code sent there (FR-LN-07).
  slack: { addresses: createSlackAddresses(database.db, slack) },
  notifications: {
    notifications,
    // Cloud Scheduler starts a delivery round with a Google ID token for catalogue's own address.
    schedulerCallers: createServiceCallerVerifier({ audience: catalogueUrl, serviceAccounts: [required('DATAHUB_SCHEDULER_SERVICE_ACCOUNT')] }),
  },
  api: {
    collections,
    identity: createIdentity(identityUrl),
    resources,
    notes: createNotes(database.db),
    // Clearance ships dark: it decides what someone sees of a Collection only once it started there (DEC-PL-25).
    clearances: createClearances(database.db, (id) => resources.lockedFields(id)),
    // Test from one User asks identity for their Groups, as catalogue with a Google ID token (DEC-PL-35).
    testUsers: createTestUsers(identityUrl, idToken),
    // Movements asks identity who joined or left the Groups that hold the Clearances of a Collection (FR-PL-30).
    movements: createMovements(identityUrl, idToken),
    // Runnable by asks identity for the members of a Group the same way, for query (FR-SR-84).
    groupRunners: createGroupRunners(identityUrl, idToken),
    // What members get through a Group: how the User stands to it, with their own Access Token, and what it changes
    // for colleagues, from their Groups, as catalogue with a Google ID token (FR-PL-34).
    groupOf: createGroupOf(identityUrl),
    peopleRunners: createPeopleRunners(identityUrl, idToken),
    sources: createSources(database.db),
    // registry tells the exposed tables with a Google ID token for catalogue's own address (TR-SR-01).
    serviceCallers: createServiceCallerVerifier({
      audience: catalogueUrl,
      serviceAccounts: [required('DATAHUB_REGISTRY_SERVICE_ACCOUNT')],
    }),
    registry,
    requests: createRequests(database.db),
    messages: createMessages(database.db),
    // query tells about its Lenses with a Google ID token for catalogue's own address (DEC-PF-30).
    lensCallers: createServiceCallerVerifier({
      audience: catalogueUrl,
      serviceAccounts: [required('DATAHUB_QUERY_SERVICE_ACCOUNT')],
    }),
    // identity tells about the Excel key of a User the same way (FR-PL-03).
    keyCallers: createServiceCallerVerifier({
      audience: catalogueUrl,
      serviceAccounts: [required('DATAHUB_IDENTITY_SERVICE_ACCOUNT')],
    }),
    // eda says whether the EDA-Setup of a Resource is complete the same way (TR-ED-05).
    edaCallers: createServiceCallerVerifier({
      audience: catalogueUrl,
      serviceAccounts: [required('DATAHUB_EDA_SERVICE_ACCOUNT')],
    }),
    learning: createLearning(database.db),
    // After a new Current Version, query checks what reads the Resources that changed, asked as catalogue (FR-SR-52).
    query: createQueryService(required('DATAHUB_QUERY_URL'), idToken),
  },
});
app.addHook('onClose', () => database.close());
await start(app);

// The Owner Units of Google become Groups of Data Hub once (FR-UM-20, TR-UM-04): told to identity at every start,
// tried again a few times while identity is not up yet. identity changes nothing for a Group that exists.
void (async () => {
  const move = createGroupMoves(identityUrl, idToken);
  for (const wait of [0, 10_000, 60_000, 300_000, 1_800_000]) {
    await new Promise((resolve) => setTimeout(resolve, wait).unref());
    try {
      const moved = await move(await collections.ownerUnits());
      if (moved.length) app.log.info({ moved }, 'Owner Units moved from Google to Groups of Data Hub');
      return;
    } catch (error) {
      app.log.warn({ err: error }, 'identity did not take the Owner Units yet; trying again');
    }
  }
})();

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}
