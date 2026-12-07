# registry

| | |
| --- | --- |
| Kind | Backend service on Cloud Run |
| Code | `services/registry` |
| Schema | `registry` |
| Domains | [Artifact registry](../../requirements/functional/01-artifact-registry.md) |

**In one sentence:** registry is the accession register: it fetches the dbt Artifacts after every prod run, keeps them, turns them into Nodes, columns, Edges and tests, and works out what changed.

## Responsibilities

- Fetching and storing the Artifacts of the Source Jobs: [FR-AR-01](../../requirements/functional/01-artifact-registry.md#fr-ar-01) to [FR-AR-06](../../requirements/functional/01-artifact-registry.md#fr-ar-06)
- Processing into Nodes, columns, Edges and tests, across both dbt projects: [FR-AR-07](../../requirements/functional/01-artifact-registry.md#fr-ar-07) to [FR-AR-09](../../requirements/functional/01-artifact-registry.md#fr-ar-09)
- Search by name, free text and lineage: [FR-AR-10](../../requirements/functional/01-artifact-registry.md#fr-ar-10)
- Comparing versions and following Changes downstream: [FR-AR-11](../../requirements/functional/01-artifact-registry.md#fr-ar-11), [FR-AR-12](../../requirements/functional/01-artifact-registry.md#fr-ar-12). registry knows the lineage and the tables under the exposures tagged `datahub`; catalogue knows the Resources on them. registry therefore hands over each Change with the tables of Resources it reaches and their distance, and catalogue writes the Log Entries ([TR-AR-14](../../requirements/technical/01-artifact-registry.md#tr-ar-14), [TR-SR-22](../../requirements/technical/04-stacks-and-resources.md#tr-sr-22)).
- Fetching and processing a run again manually: [FR-AR-14](../../requirements/functional/01-artifact-registry.md#fr-ar-14)
- The dbt projects Data Hub follows and their Source Jobs, which a Data Admin sets on the page Webhooks only ([DEC-AR-10](../../requirements/functional/01-artifact-registry.md#dec-ar-10)), and every delivery of the webhook with what registry did: [FR-AR-18](../../requirements/functional/01-artifact-registry.md#fr-ar-18), [FR-AR-19](../../requirements/functional/01-artifact-registry.md#fr-ar-19)
- Telling catalogue which tables the exposures tagged `datahub` make Resources, after every new Current Version: [FR-SR-32](../../requirements/functional/04-stacks-and-resources.md#fr-sr-32), built as [TR-AR-08](../../requirements/technical/01-artifact-registry.md#tr-ar-08)

In the proposal this service was called ingest, as a Cloud Run job. It became a service because catalogue, query and mcp need to read Nodes and lineage from it, and [DEC-PF-05](../../requirements/technical/00-platform.md#dec-pf-05) forbids reading its schema directly. The processing itself still runs as a job ([DEC-PF-20](../../requirements/technical/00-platform.md#dec-pf-20)).

## How a run comes in

1. A Source Job finishes in dbt Cloud, which calls `POST /webhooks/dbt-cloud`, signed with the shared secret ([TR-AR-01](../../requirements/technical/01-artifact-registry.md#tr-ar-01)).
2. registry checks the signature, records the run once as a pending Artifact Set when it comes from a Source Job, starts the job `datahub-registry-ingest` and answers. It keeps every delivery, with what it did with it ([TR-AR-13](../../requirements/technical/01-artifact-registry.md#tr-ar-13)).
3. The job fetches `manifest.json` and `catalog.json`, stores them unchanged in the artifact bucket ([TR-AR-02](../../requirements/technical/01-artifact-registry.md#tr-ar-02)), normalises them ([TR-AR-03](../../requirements/technical/01-artifact-registry.md#tr-ar-03)), reads from BigQuery the columns of the tables the catalog lacks, such as the models the default selector of the dbt project leaves out of `dbt docs generate` ([TR-AR-15](../../requirements/technical/01-artifact-registry.md#tr-ar-15)), and makes the set the Current Version in the same transaction ([TR-AR-04](../../requirements/technical/01-artifact-registry.md#tr-ar-04)).

## API

| Endpoint | Purpose |
| --- | --- |
| `POST /webhooks/dbt-cloud` | A finished run, from dbt Cloud; public, protected by its signature ([TR-AR-01](../../requirements/technical/01-artifact-registry.md#tr-ar-01)) |
| `GET /projects` | Each dbt project with its Current Version ([TR-AR-05](../../requirements/technical/01-artifact-registry.md#tr-ar-05)) |
| `GET /runs` | The latest runs, with their status and error |
| `GET /nodes?q=&type=` | Search Nodes by name, also with a typo, and by free text in descriptions and columns ([TR-AR-05](../../requirements/technical/01-artifact-registry.md#tr-ar-05)) |
| `GET /nodes/{id}` | One Node with what Colleciónes built it from, its columns with their meta, and its tests ([TR-AR-06](../../requirements/technical/01-artifact-registry.md#tr-ar-06)) |
| `GET /nodes/{id}/lineage?direction=&depth=` | Lineage upstream or downstream, across both projects ([TR-AR-06](../../requirements/technical/01-artifact-registry.md#tr-ar-06)) |
| `GET /nodes/{id}/proposal` | The Grain, model type, storage and mappings Data Hub proposes for the Resource on a Node, when it is added to a Collection ([TR-AR-10](../../requirements/technical/01-artifact-registry.md#tr-ar-10)) |
| `GET /internal/nodes/{id}/lineage?direction=` | The lineage around a Resource, for catalogue only, with a Google ID token: names, kinds, layers and projects of the models ([TR-AR-11](../../requirements/technical/01-artifact-registry.md#tr-ar-11)) |
| `GET /internal/relation-types` | The relation types of the Domain Model with their cardinality, `one`, `many` or `either`, inverses included, for catalogue only, with a Google ID token: what Relationships hold reads the kind of a relationship from; 503 when the collector does not answer ([TR-ED-16](../../requirements/technical/15-eda.md#tr-ed-16)) |
| `GET /internal/tables/columns?project=&dataset=&table=` | The column types of a table from its schema in BigQuery, never a row, for catalogue only, with a Google ID token, for a Resource whose fields lack their types ([TR-AR-16](../../requirements/technical/01-artifact-registry.md#tr-ar-16)) |
| `GET /known-tables?relations=` | For a power user, with their token and `queries.outside`: which of these tables a dbt project Data Hub follows has, with its full name in its own case, its layer, its cluster columns, how dbt makes it and whether it is a Resource ([TR-SR-27](../../requirements/technical/04-stacks-and-resources.md#tr-sr-27)) |
| `GET /known-tables/search?q=&layer=&project=` | For a power user, with their token and `queries.outside`: the tables Data Hub knows by words, layer and project, with their description and columns ([TR-SR-29](../../requirements/technical/04-stacks-and-resources.md#tr-sr-29)) |
| `GET /domain-model` | The Domain Model in use, read from the collector at that moment: its release, the relation types a field can map to, and every identity ([TR-AR-09](../../requirements/technical/01-artifact-registry.md#tr-ar-09)) |
| `POST /runs/{id}/reprocess` | Fetch and process a run again ([TR-AR-07](../../requirements/technical/01-artifact-registry.md#tr-ar-07)) |
| `GET /admin/source-jobs` | Per dbt project its Source Job, who set it and when, its last Artifact Set, and the address of the webhook ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `GET /admin/dbt-projects` | The dbt projects of the dbt Cloud account, each saying whether Data Hub follows it ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `GET /admin/source-jobs/{project}/jobs` | The jobs of a dbt project in dbt Cloud, by environment, each saying whether it can be its Source Job ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `POST /admin/source-jobs` | Follows a dbt project with a job as its Source Job, from its next run ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `PUT /admin/source-jobs/{project}` | Makes a job the Source Job of the dbt project, from the next run ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `DELETE /admin/source-jobs/{project}` | Stops following a dbt project; its Resources stay as they are ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12)) |
| `GET /admin/deliveries` | The deliveries of the webhook of the last 30 days, with what registry did, and how many call for a look ([TR-AR-13](../../requirements/technical/01-artifact-registry.md#tr-ar-13)) |

Every route but the webhook needs an Access Token whose Permissions allow it: reading with `resources.assign`, the Webhooks tool of Admin or seeing all; Webhooks and reprocessing a run with the Webhooks tool of Admin ([TR-PL-06](../../requirements/technical/12-permissions-and-library-cards.md#tr-pl-06)); before, the role of the Data Team ([OP-AR-05](../../requirements/functional/01-artifact-registry.md#op-ar-05)). *Note of 2026-10-28: the lineage around a Resource is readable for everyone who may see that Resource ([DEC-AR-06](../../requirements/functional/01-artifact-registry.md#dec-ar-06)), through catalogue, which checks who may see it and asks registry as itself ([TR-AR-11](../../requirements/technical/01-artifact-registry.md#tr-ar-11)).*

## Data

The dbt projects Data Hub follows with their Source Jobs, which a Data Admin sets, and the deliveries of the webhook of the last 30 days ([TR-AR-12](../../requirements/technical/01-artifact-registry.md#tr-ar-12), [TR-AR-13](../../requirements/technical/01-artifact-registry.md#tr-ar-13)). Artifact Sets with their status and error, Nodes, columns, Edges, tests and Changes, the last four for the Current Version and the one before it ([TR-AR-04](../../requirements/technical/01-artifact-registry.md#tr-ar-04)). A Node of Colleciónes keeps its Entity, action, strategy and layer, and every column its meta, where Colleciónes says what it maps to ([FR-AR-16](../../requirements/functional/01-artifact-registry.md#fr-ar-16), [DEC-AR-07](../../requirements/functional/01-artifact-registry.md#dec-ar-07)). The files themselves, unchanged, in the artifact bucket per project and per run, kept for good.

## Talks to

The dbt Cloud Admin API, for the artifacts of a run and the jobs and environments of a dbt project; the artifact bucket; the BigQuery API, for the schema of a table the catalog lacks ([TR-AR-15](../../requirements/technical/01-artifact-registry.md#tr-ar-15)); and catalogue, with the service identity: after every new Current Version, the tables under the exposures tagged `datahub`, with their columns and the checksum of their code ([TR-AR-08](../../requirements/technical/01-artifact-registry.md#tr-ar-08)), and the Changes since the previous Current Version with the tables they reach ([TR-AR-14](../../requirements/technical/01-artifact-registry.md#tr-ar-14)).

The collector of Colleciónes, `GET /domain-model/immoscoop` at `https://colleciones-eventos.immoscoop.be`, its public API, for the whole contract of the Domain Model in use, read each time it is needed ([DEC-AR-04](../../requirements/functional/01-artifact-registry.md#dec-ar-04), [TR-AR-09](../../requirements/technical/01-artifact-registry.md#tr-ar-09)). The routes are below.

### The Domain Model API

The collector serves the Domain Model it validates events against, read in real time ([DEC-AR-05](../../requirements/functional/01-artifact-registry.md#dec-ar-05)). There is no authentication, as for its `/info` and `/healthz`.

| Environment | Base URL |
| --- | --- |
| prod | `https://colleciones-eventos.immoscoop.be` |
| uat | `https://colleciones-eventos.uat.immoscoop.be` |

| Route | What it answers |
| --- | --- |
| `GET /domain-model` | Which model is loaded, its version, release and npm package, counts, the domains (`domain@version`) and an index of every Entity. Not enough for registry: it holds no identifiers |
| `GET /domain-model/:model` | The whole contract: every Entity in detail, with the contexts, event groups, actors, the prose per domain, and the vocabulary of actions, relation types and datatypes. registry reads this one, with its release ([TR-AR-09](../../requirements/technical/01-artifact-registry.md#tr-ar-09)) |
| `GET /domain-model/:model/entities` | The index of Entities: per Entity its domain, identifiers, actions, counts and whether it has a state schema |
| `GET /domain-model/:model/entities/:entity` | One Entity in full, with the names of its events (`email.click`, …) |
| `GET /domain-model/:model/entities/:entity/actions/:action` | One action, the smallest thing the model declares |

`:model` is `immoscoop`; another name answers 404 with the model the collector does serve. Two parameters are off by default, and only the exact string `true` turns them on: `?schemas=true` adds the JSON Schemas an event is validated against (on the contract, an Entity and an action), and `?customArgs=true`, on an action only, says which `cc_dm_*` key each reference, attribute and identifier of that action carries. The read routes came with the server release rc1.0.43, `customArgs` with rc1.0.44. On 2026-11-03, prod and uat both ran `@compilacion/colleciones-domain-model` 0.0.70: model `immoscoop` 0.1.0, with 11 domains, 49 Entities, 103 events, 66 contexts, 21 event groups and 4 actors.

**Data Hub only reads, with GET.** `POST /domain-model/:model` and `POST /web/domain-model/:model` share these paths and are where events come in; registry never sends anything there.

## Permissions

See [TR-PF-11](../../requirements/technical/00-platform.md#tr-pf-11): Cloud SQL client, write access to the artifact bucket, the dbt Cloud token and the webhook secret from Secret Manager, starting its ingest job, which runs under the same service account, and BigQuery Metadata Viewer on the project, for the schemas of the tables a catalog lacks ([TR-AR-15](../../requirements/technical/01-artifact-registry.md#tr-ar-15)).
