import { type Kysely, sql } from 'kysely';

/**
 * Clearance in catalogue (FR-PL-18 to FR-PL-32, TR-PL-14): what each holder sees of a Collection. It ships dark: a
 * Collection works as today until Clearance starts for it, once every field of its Resources has its Classification
 * confirmed (DEC-PL-25), and nothing reads these tables to decide what someone sees before then.
 *
 * - `classifications`: the Classifications of a Collection by their own name, `common` and `personal-data` among them
 *   (DEC-PL-19), each with whether it is personal data, its mask pattern and its hash.
 * - `field_classifications`: the Classification of each field of a Resource; null for a field made Not Offered on
 *   purpose. A field without a row is Not Offered too (DEC-PL-20); while its Resource is not confirmed, Data Hub
 *   suggests one.
 * - `clearance_confirmations`: the Resources whose Classifications their Owner confirmed (FR-PL-32).
 * - `clearances`: the Clearances of a Collection, `.owner` and `.datateam` among them, with their holders and lines as
 *   `@datahub/contracts/clearance` reads them; deleted ones stay, marked, for the Log.
 * - `collections.clearance_started_at`: when Clearance started for the Collection; null while it works as today.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('classifications')
    .addColumn('collection_id', 'uuid', (column) => column.notNull().references('collections.id'))
    .addColumn('name', 'text', (column) => column.notNull().check(sql`name ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(name) <= 60`))
    .addColumn('description', 'text', (column) => column.notNull().defaultTo('').check(sql`char_length(description) <= 500`))
    .addColumn('personal', 'boolean', (column) => column.notNull())
    .addColumn('mask', 'text', (column) => column.notNull().defaultTo('everything'))
    .addColumn('hash', 'text', (column) => column.notNull().defaultTo('own').check(sql`hash in ('own', 'linkable')`))
    // The fixed Google ID and name of who made it; null for Data Hub, which makes the fixed pair.
    .addColumn('created_by', 'text')
    .addColumn('created_by_name', 'text')
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('classifications_pkey', ['collection_id', 'name'])
    .execute();

  await db.schema
    .createTable('field_classifications')
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id'))
    .addColumn('field', 'text', (column) => column.notNull())
    // The own name of its Classification in the Collection of the Resource; null for Not Offered on purpose.
    .addColumn('classification', 'text')
    .addColumn('set_by', 'text')
    .addColumn('set_by_name', 'text')
    .addColumn('set_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('field_classifications_pkey', ['resource_id', 'field'])
    .execute();

  await db.schema
    .createTable('clearance_confirmations')
    .addColumn('resource_id', 'uuid', (column) => column.primaryKey().references('resources.id'))
    .addColumn('confirmed_by', 'text', (column) => column.notNull())
    .addColumn('confirmed_by_name', 'text', (column) => column.notNull())
    .addColumn('confirmed_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('clearances')
    .addColumn('id', 'uuid', (column) => column.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('collection_id', 'uuid', (column) => column.notNull().references('collections.id'))
    .addColumn('name', 'text', (column) => column.notNull().check(sql`name ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(name) <= 60`))
    .addColumn('automatic', 'text', (column) => column.check(sql`automatic in ('owner', 'datateam')`))
    // For people (Users, Groups, All Users) or for applications, never both (DEC-PL-16).
    .addColumn('for_applications', 'boolean', (column) => column.notNull().defaultTo(false))
    .addColumn('description', 'text', (column) => column.notNull().defaultTo('').check(sql`char_length(description) <= 500`))
    .addColumn('holders', 'jsonb', (column) => column.notNull().defaultTo(sql`'[]'::jsonb`).check(sql`jsonb_typeof(holders) = 'array'`))
    .addColumn('lines', 'jsonb', (column) => column.notNull().defaultTo(sql`'[]'::jsonb`).check(sql`jsonb_typeof(lines) = 'array'`))
    .addColumn('created_by', 'text')
    .addColumn('created_by_name', 'text')
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addColumn('updated_by_name', 'text')
    .addColumn('updated_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();
  // One live Clearance per name in a Collection; a deleted one leaves its name free.
  await sql`create unique index clearances_name on clearances (collection_id, name) where deleted_at is null`.execute(db);

  await db.schema.alterTable('collections').addColumn('clearance_started_at', 'timestamptz').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('collections').dropColumn('clearance_started_at').execute();
  await db.schema.dropTable('clearances').execute();
  await db.schema.dropTable('clearance_confirmations').execute();
  await db.schema.dropTable('field_classifications').execute();
  await db.schema.dropTable('classifications').execute();
}
