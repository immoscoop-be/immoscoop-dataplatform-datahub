<!--
IDs: TR-ED-NN. Every TR links what it realises.
-->

# EDA: technical requirements

| | |
| --- | --- |
| Realises | [EDA](../functional/15-eda.md) |
| Status | First build implemented ([DEC-ED-26](../functional/15-eda.md#dec-ed-26)) |
| Source of truth | This file |

## Requirements

<a id="tr-ed-01"></a>
### TR-ED-01 · A service eda keeps the EDAs in its own schema

**Status:** Implemented · **Realises:** [DEC-ED-26](../functional/15-eda.md#dec-ed-26), [FR-ED-02](../functional/15-eda.md#fr-ed-02), [FR-ED-06](../functional/15-eda.md#fr-ed-06), [FR-ED-32](../functional/15-eda.md#fr-ed-32), [FR-ED-33](../functional/15-eda.md#fr-ed-33)

`services/eda` is a backend service like the others ([TR-PF-11](00-platform.md#tr-pf-11)), with its own schema `eda` in the Postgres of Data Hub ([DEC-PF-29](00-platform.md#dec-pf-29)) and its own migrations. It has no access to BigQuery. Its tables:

- `edas`: one row per EDA, at most one per Resource (unique on `resource_id`): its status, `inProgress` or `explored`, who started it and when, and when it became Explored.
- `eda_probes`: the EDA-Probes added to an EDA, one row per EDA and EDA-Probe: the fields it is set on and its parameters, who added it and when.
- `eda_runs`: one row per run of an EDA-Probe: the fields and parameters it ran with, who ran it and when, the bytes it read and the ID of its run in the Query Log of query.
- `eda_results`: the result of a run per subject, the table as a whole (an empty subject) or a field: its numbers as JSON and Data Hub's reading, `expected`, `look` or `judge`.
- `eda_seen`: per EDA, EDA-Probe and subject, that who works on the EDA marked the result Seen, with who and when; taken away when it is unmarked ([FR-ED-32](../functional/15-eda.md#fr-ed-32)). It was `eda_readings` until the migration `0004-seen`, which kept every reading `expected` as Seen, with who gave it and when, and removed `known` and `problem` ([DEC-RC-45](../functional/05-resource-card.md#dec-rc-45)).

Every route needs the Access Token of a User whose Permission group holds `eda.use` ([TR-ED-06](#tr-ed-06)):

| Endpoint | Purpose |
| --- | --- |
| `GET /edas` | The EDAs of the Resources the User sees, each with its Resource, status and how many needed EDA-Probes are complete, for the panel ([FR-ED-03](../functional/15-eda.md#fr-ed-03)) |
| `POST /resources/{id}/eda` | Starts the EDA of a Resource the User sees at 3 · Confirmed or above: 409 when it has one, 422 below 3 ([FR-ED-02](../functional/15-eda.md#fr-ed-02)) |
| `GET /resources/{id}/eda` | The EDA with everything the tab Steps and the ladder show: its status, the EDA-Probes of its model type with their level, whether Data Hub runs them, added and complete, their last result, each with whether it is Seen and the Notes in force written from it (`seen`, `notes`: the strongest and how many, [FR-ED-33](../functional/15-eda.md#fr-ed-33)), what it covers per field and in its four places, and the best next step ([FR-ED-04](../functional/15-eda.md#fr-ed-04)); 404 without an EDA |
| `POST /resources/{id}/eda/probes/{probe}/runs` | Adds an EDA-Probe if it is not yet, with its fields and parameters, and runs it through query ([TR-ED-04](#tr-ed-04)); without fields, an EDA-Probe added runs again on the fields it is set on, and on its parameters unless others are given, so that a field taken out does not come back by itself ([TR-ED-14](#tr-ed-14)); with `runOn`, it runs on those of its fields only ([TR-ED-18](#tr-ed-18)); answers the EDA as `GET`, or what the Pre-flight asks: to approve, or that it cannot run |
| `POST /resources/{id}/eda/probes/{probe}/query` | Opens the SQL of an EDA-Probe in Query, as the User's own query in the Project of the EDA, for a field, all its fields or a finding ([TR-ED-13](#tr-ed-13)) |
| `PUT /resources/{id}/eda/probes/{probe}/seen` | Marks a result of its last run Seen, or no longer: `{ subject, seen }` ([FR-ED-32](../functional/15-eda.md#fr-ed-32)); 404 for a subject without a result. It changes nothing in catalogue. It took the place of `PUT …/readings` on 2026-12-05 |
| `DELETE /resources/{id}/eda/probes/{probe}/fields/{field}` | Takes a field out of an EDA-Probe added, with its mark Seen; the Notes written from its result stay ([TR-ED-14](#tr-ed-14)) |

For a Resource, eda asks catalogue with the token of the User whether the User sees it, and its Level, model type, fields with their types, Key Fields, the roles of its model type, its Grain fields, and the partition column of its table.

<a id="tr-ed-02"></a>
### TR-ED-02 · One catalogue of EDA-Probes, shared

**Status:** Implemented · **Realises:** [FR-ED-05](../functional/15-eda.md#fr-ed-05), [DEC-ED-11](../functional/15-eda.md#dec-ed-11), [DEC-ED-12](../functional/15-eda.md#dec-ed-12), [DEC-ED-17](../functional/15-eda.md#dec-ed-17), [DEC-ED-58](../functional/15-eda.md#dec-ed-58)

`@datahub/contracts/eda` holds the EDA-Probes of [the table](../functional/15-eda.md#eda-steps-and-eda-probes) for eda and the web app alike: per EDA-Probe its key, name, EDA-Step, place on the table (the rows, one column, two columns together, another Resource), its level per model type (`must`, `should`, `could`, or not offered) and whether Data Hub runs it yet. It also holds what an EDA-Probe applies to on a Resource, the fields a needed one must be set on to be complete, and the shapes of the answers of eda. In the first build Data Hub runs `grainHolds`, `nullsPerKeyField`, `volumeOverTime` and `distributionOfNumbers`, and since then `dateRange`, `distributionOfCategories`, `disguisedNulls` and `impossibleValues`; every other EDA-Probe is listed as coming and, needed, still counts ([OP-ED-09](../functional/15-eda.md#op-ed-09)).

A needed EDA-Probe is complete once a run of it covers what it applies to ([DEC-ED-21](../functional/15-eda.md#dec-ed-21)):

| EDA-Probe | Applies to |
| --- | --- |
| The Grain holds | The table, through its Grain fields; without recorded Grain fields it cannot run |
| Nulls per Key Field | Every Key Field |
| Volume over time, with empty periods, and Date range | The date its role names: when it happened, when it occurred, created at or as of when, the period of an aggregate. While no field holds it, they run on the dates added but are never complete ([DEC-ED-58](../functional/15-eda.md#dec-ed-58)) |
| Distribution of numbers | The numbers among the Key Fields |
| Impossible values | The Key Fields not mapped to an Entity, each once it has a rule ([DEC-ED-30](../functional/15-eda.md#dec-ed-30)) |

<a id="tr-ed-03"></a>
### TR-ED-03 · eda writes the SQL of an EDA-Probe, which returns aggregates only

**Status:** Implemented · **Realises:** [FR-ED-07](../functional/15-eda.md#fr-ed-07), [FR-ED-08](../functional/15-eda.md#fr-ed-08), [FR-ED-09](../functional/15-eda.md#fr-ed-09), [FR-ED-10](../functional/15-eda.md#fr-ed-10)

Per EDA-Probe that Data Hub runs, eda writes one `SELECT` over the table of the Resource, by its full name, from the fields it is set on, that returns aggregates only, never rows of the table; a table that requires a filter on its partition column gets one that keeps every partition. eda then turns the answer into the result per subject and Data Hub's reading, so that the numbers in the web app are those kept.

- **The Grain holds:** the rows; the Grain values; per number of rows a Grain value is on, 1, 2, 3 or 4 and more, how many Grain values; the rows with an empty Grain field; and the 5 Grain values on the most rows, above one. Expected when none is on more than one row and none is empty; look at this otherwise.
- **Nulls per Key Field:** the rows, and per field the rows where it is empty. Per field: expected without empty values; for you to judge with some; look at this with some in a field that holds a role of the model type ([DEC-ED-22](../functional/15-eda.md#dec-ed-22)).
- **Volume over time:** per date it is set on, per period of the unit of the date (a day, or the week from a Monday of the period of an aggregate), the rows and, for an aggregate or a fact, the sum of the field that adds up. eda adds up the blocks of 7, 14, 21 and 28 days from a Monday, leaving out a block with a period without rows and the current, incomplete one, and gives per unit the average, the standard deviation, P25, the median, P75, the lowest and the highest. Look at this with a period without rows between the first and the last; expected otherwise ([DEC-ED-23](../functional/15-eda.md#dec-ed-23)).
- **Distribution of numbers:** per field the rows with a value, the lowest, P25, the median, P75, P95, the highest and the mean, by `APPROX_QUANTILES`; a round bin width of 1, 2, 5, 10, 20, 25, 50 or 100 times a power of ten such that about twelve bins reach P95, or the width and tail the User gave; and the rows per bin, the tail in one bin. Always for you to judge ([DEC-ED-24](../functional/15-eda.md#dec-ed-24)).
- **Distribution of categories:** per field, the weight of each value, the sum of the number it weighs by or the rows, its 10 heaviest values, the number of values, the weight and number of the rest, the weight of the empty values, and how many values weigh less than 0.1% each; values of a field reach Claude only as results do ([TR-ED-10](#tr-ed-10)). Always for you to judge ([DEC-ED-33](../functional/15-eda.md#dec-ed-33)).
- **Date range:** per date, its first and last value; eda adds, in the time zone of Immoscoop, the periods between, the current period, how many periods the last is behind it, and, from the Resource Card, how many lie before its Reliable Since. Expected when the last is the current period or the one before; look at this otherwise ([DEC-ED-34](../functional/15-eda.md#dec-ed-34)).
- **Impossible values:** the rows, and per field the rows with a value, per rule the rows that break it, a row its condition leaves out not counting, and the rows that break any; the 5 values that break a rule on the most rows, by `APPROX_TOP_COUNT`; for a date its first and last day, for a number its lowest, median and highest, for a text how many values it holds and the 20 on the most rows. A row without a value breaks no rule. Expected when no row breaks a rule; look at this otherwise ([FR-ED-25](../functional/15-eda.md#fr-ed-25), [TR-ED-15](#tr-ed-15)).

<a id="tr-ed-04"></a>
### TR-ED-04 · query runs an EDA-Probe as the User

**Status:** Implemented · **Realises:** [FR-ED-06](../functional/15-eda.md#fr-ed-06), [DEC-ED-26](../functional/15-eda.md#dec-ed-26), [DEC-SR-32](../functional/04-stacks-and-resources.md#dec-sr-32)

query, the only service that reads data, gets `POST /resources/{id}/eda/runs` with `{ probe, sql, approve }` and the token of the User, from eda. It checks as for a query ([TR-SR-15](04-stacks-and-resources.md#tr-sr-15), [TR-SR-16](04-stacks-and-resources.md#tr-sr-16)) that the User holds `eda.use` and sees the Resource, that the SQL only reads its table, and what it reads in a dry run. Up to what the User's `runs.ranges` lets run freely it runs; up to what they may approve it runs with `approve`; otherwise it answers what the Pre-flight asks, and above the ranges it does not run, unless the User approves any run themselves ([DEC-PL-12](../functional/12-permissions-and-library-cards.md#dec-pl-12)): then it runs with `approve`, billed at most a tenth above what it reads; a Request for an EDA-Probe comes with [OP-ED-05](../functional/15-eda.md#op-ed-05). It runs as a job with a maximum on the bytes billed and the labels of the User and of an EDA run, keeps the run in the Query Log as a run of kind `eda`, one such query per User and Resource, apart from the queries of the panel of the User and of the History of the Resource, and never run as a query itself, and answers at most 10,000 rows with the bytes read and the ID of the run.

<a id="tr-ed-05"></a>
### TR-ED-05 · catalogue makes a Resource Explored when eda says so

**Status:** Implemented · **Realises:** [FR-ED-12](../functional/15-eda.md#fr-ed-12), [FR-MR-22](../functional/06-maturity-and-release.md#fr-mr-22), [DEC-MR-21](../functional/06-maturity-and-release.md#dec-mr-21)

When every needed EDA-Probe of an EDA is complete, eda sets it to `explored` and calls `POST /internal/resources/{id}/eda` of catalogue with `{ explored: true }`, with its Google ID token for catalogue's address, which catalogue checks against `DATAHUB_EDA_SERVICE_ACCOUNT`. catalogue keeps on the Resource that it is explored (a migration), so that a Resource at 3 · Confirmed becomes 4 · Explored and stays so whenever it recomputes the Level, and writes it in its Log (`RES-002`). `{ explored: false }`, when an EDA goes, takes it back to 3 · Confirmed with `MAT-021` and the Message of a Level that drops, cause `eda` ([MSG-RES-05](../functional/message-catalogue.md#msg-res-05)); in the first build no EDA goes.

*Note of 2026-12-02: eda asks catalogue in the same way, after a reading of Expected, to drop what was recorded on the Resource Card from that result, `POST /internal/resources/{id}/eda-drops` ([TR-SR-45](04-stacks-and-resources.md#tr-sr-45)).* *Note of 2026-12-05: no longer: Seen changes nothing in catalogue, and `eda-drops` is gone ([TR-SR-48](04-stacks-and-resources.md#tr-sr-48)).*

<a id="tr-ed-06"></a>
### TR-ED-06 · The Permission eda.use, on for Admin only

**Status:** Implemented · **Realises:** [FR-ED-01](../functional/15-eda.md#fr-ed-01), [DEC-PL-10](../functional/12-permissions-and-library-cards.md#dec-pl-10), [DEC-ED-25](../functional/15-eda.md#dec-ed-25)

*Built as the other Permissions: in the one catalogue ([TR-PL-03](12-permissions-and-library-cards.md#tr-pl-03)), carried by the Access Token ([TR-PL-05](12-permissions-and-library-cards.md#tr-pl-05)) and checked by every service ([TR-PL-06](12-permissions-and-library-cards.md#tr-pl-06)).*

`@datahub/contracts/permissions` gains `eda.use`, Explore Resources, in a part `eda` of its own after Lenses, without values: on in the starting group Admin, off in Business analyst and Lens user. identity's migration `0012-eda` sets it on in every Permission group that started as Admin and off in every other, as `0010-query-outside` did for `queries.outside` ([TR-SR-27](04-stacks-and-resources.md#tr-sr-27)). eda and query check it on every route; the web app shows the section EDA and Start the EDA only with it, and the Permission groups in Admin show it with its texts in English and Dutch.

<a id="tr-ed-07"></a>
### TR-ED-07 · The web app has the section EDA

**Status:** Implemented · **Realises:** [FR-ED-02](../functional/15-eda.md#fr-ed-02), [FR-ED-03](../functional/15-eda.md#fr-ed-03), [FR-ED-04](../functional/15-eda.md#fr-ed-04), [FR-ED-06](../functional/15-eda.md#fr-ed-06), [FR-ED-07](../functional/15-eda.md#fr-ed-07), [FR-ED-08](../functional/15-eda.md#fr-ed-08), [FR-ED-09](../functional/15-eda.md#fr-ed-09), [FR-ED-10](../functional/15-eda.md#fr-ed-10), [FR-ED-32](../functional/15-eda.md#fr-ed-32), [FR-ED-33](../functional/15-eda.md#fr-ed-33), [DEC-UX-325](../../design/principles.md#dec-ux-325)

The web app calls eda at its address (`DATAHUB_EDA_URL`) with the Access Token of the User, as it calls the other services. The section EDA, after Charts in the rail with the binoculars icon, its panel, the page of an EDA with its tabs, the tab Steps and the detail of the four EDA-Probes follow the screens [eda](../../design/screens/eda.html), [eda-probe](../../design/screens/eda-probe.html), [eda-probe-nulls](../../design/screens/eda-probe-nulls.html), [eda-probe-volume](../../design/screens/eda-probe-volume.html) and [eda-probe-distribution](../../design/screens/eda-probe-distribution.html); the Maturity of a Resource gets Start the EDA and its progress, as in [resource-overview](../../design/screens/resource-overview.html). The drawings of the EDA-Probes and their charts are Svelte components of their own, not charts of semgraph ([DEC-UX-325](../../design/principles.md#dec-ux-325)); a drawing comes in once, again on Replay, and stands still for whoever asks for reduced motion. Every text is in English and in Dutch.

<a id="tr-ed-08"></a>
### TR-ED-08 · eda runs on Cloud Run, without access to data

**Status:** Implemented · **Realises:** [DEC-ED-26](../functional/15-eda.md#dec-ed-26), [DEC-ED-03](../functional/15-eda.md#dec-ed-03)

eda is one of `local.services` in `infra/main.tf`, with its own service account that holds only what every service with a database holds, the Cloud SQL client role and its login to Postgres, and no role on BigQuery, and the addresses of query and catalogue (`DATAHUB_QUERY_URL`, `DATAHUB_CATALOGUE_URL`) and of identity (`DATAHUB_TOKEN_ISSUER`). catalogue gets the service account of eda (`DATAHUB_EDA_SERVICE_ACCOUNT`), and web the address of eda (`DATAHUB_EDA_URL`). A test in `infra/tests/` checks that eda holds no BigQuery role.

<a id="tr-ed-09"></a>
### TR-ED-09 · The web app has the list to add an EDA-Probe and the guide of an EDA

**Status:** Implemented · **Realises:** [FR-ED-04](../functional/15-eda.md#fr-ed-04), [FR-ED-13](../functional/15-eda.md#fr-ed-13), [FR-ED-14](../functional/15-eda.md#fr-ed-14), [DEC-UX-327](../../design/principles.md#dec-ux-327), [DEC-UX-328](../../design/principles.md#dec-ux-328)

The list to add an EDA-Probe is a sheet of the web app, as [eda](../../design/screens/eda.html) with `?list=open` draws it, read from `GET /resources/{id}/eda` and the catalogue of EDA-Probes in `@datahub/contracts/eda` ([TR-ED-02](#tr-ed-02)): what an EDA-Probe asks of a Resource is a text of the app per EDA-Probe, with the names of its fields filled in. The guide is a second flow of the one Flow Box component (`packages/ui`, `FlowBox.svelte`), beside the flow of publishing: the app keeps which flow is open, of which object, and whether it is minimized, nothing of it stored ([DEC-UX-306](../../design/principles.md#dec-ux-306)); one Flow Box at a time. Its steps are read from the EDA each time it changes; the step to do now is `next` of the EDA. On the tab Steps of its EDA the app shows it folded, as long as the User has not opened it there; elsewhere it shows it as the User left it. Every text is in English and in Dutch.

<a id="tr-ed-10"></a>
### TR-ED-10 · The MCP server reads and runs the EDA

**Status:** Implemented · **Realises:** [FR-ED-15](../functional/15-eda.md#fr-ed-15), [FR-ED-16](../functional/15-eda.md#fr-ed-16), [DEC-ED-29](../functional/15-eda.md#dec-ed-29), [DEC-UX-329](../../design/principles.md#dec-ux-329)

mcp calls eda at its address (`DATAHUB_EDA_URL`) with the token of the User, as it calls the other services, and lists the EDA tools only for a User with `eda.use`. `get_eda` answers the EDA of a Resource in words for Claude; `show_eda` shows it in the MCP App, a kind of its own in its one page, or, with `probe`, the last result of one EDA-Probe with the buttons of the User's reading, without running it; `run_eda_probe` runs an EDA-Probe through `POST /resources/{id}/eda/probes/{probe}/runs`, on its own fields and parameters unless others are given, and shows its result, or, when the Pre-flight asks for approval, a frame in which the User approves it, which runs it with `approve` through `run_eda_probe_approved`, a tool only the frame calls, as `run_query_approved` is. The reading of the User is given from the frame, through `PUT …/readings`, by `give_eda_reading`, a tool only the frame calls. The sentences of a result are made once by mcp, for Claude and the frame alike; examples of Grain values, which are values of the data, reach Claude only when the Permission group of the User lets results reach Claude. Infrastructure gives mcp `DATAHUB_EDA_URL`.

*Note of 2026-12-05: the button of the frame marks a result Seen, or no longer, through `PUT …/seen`, by `mark_eda_seen`, a tool only the frame calls; `give_eda_reading` is gone. `get_eda` says per result who marked it Seen and when, and the Notes in force written from it ([FR-ED-32](../functional/15-eda.md#fr-ed-32), [FR-ED-33](../functional/15-eda.md#fr-ed-33)).*

<a id="tr-ed-11"></a>
### TR-ED-11 · Every EDA-Probe runs on a selection of rows

**Status:** Implemented · **Realises:** [TR-ED-03](#tr-ed-03) · **Refs:** [OP-ED-12](../functional/15-eda.md#op-ed-12), [DEC-ED-35](../functional/15-eda.md#dec-ed-35)

A run takes a `selection`, `{ where: [conditions] }`: the whole table when it holds none, else the rows where every condition holds. A condition is `saysNothing` (no value, or a value of the lists of Disguised nulls of the EDA), `equals` or `range` (`from` inclusive, `before` exclusive). eda checks the conditions against the Resource before it writes any SQL (at most 10, each on a field of it, with values of the kind of that field; 400 otherwise), and writes every value through a literal of its kind that refuses anything else. One place writes the conditions, beside the filter that keeps every partition, so that each EDA-Probe writes the same SQL on fewer rows, and on the whole table exactly the SQL it wrote before. A run on a selection is kept with its selection, comes back as `run` beside the unchanged EDA, and neither adds its EDA-Probe, changes its setting, becomes its last run nor counts for complete. Every `RunView` says what it ran on. The web app shows a result through one component that takes the run and its selection, so that a result on a selection is shown as a result on the whole table is, with the selection named above it.

<a id="tr-ed-12"></a>
### TR-ED-12 · eda digs into a selection against the rest

**Status:** Implemented · **Realises:** [FR-ED-20](../functional/15-eda.md#fr-ed-20), [DEC-ED-36](../functional/15-eda.md#dec-ed-36) · **Refs:** [TR-ED-11](#tr-ed-11)

`POST /resources/{id}/eda/dig` takes a `selection` of at least one condition, checked as in [TR-ED-11](#tr-ed-11), and `approve`, and answers a `DigAnswer`: what it found, or what the Pre-flight asks, as a run of an EDA-Probe does. A condition can also be `empty`: the field holds no value. eda writes one `SELECT` of aggregates only: the rows selected and all rows; per period of the date the role of the model type names, in the unit Volume over time takes for it, the rows selected and all rows; per other Key Field that is a text, per value the rows selected and the rest, of which it keeps the values that differ most; per other Key Field that is a number, its median and mean among the selected rows and the rest. query runs it as the User as an EDA-Probe (`digInto`, TR-ED-04), so it reaches the Query Log as kind `eda`. Whether a difference could be chance is a test of two shares at a margin of 95%. The break over time is the period that splits the shares into a before and an after that differ the most, when one is at least twice the other and the difference is beyond chance at that margin, as in the drawn example of 36% of the rows before and 2% after. A dig is not kept: it changes nothing of the EDA, and the page runs it again when it opens.

<a id="tr-ed-13"></a>
### TR-ED-13 · eda opens the SQL of an EDA-Probe in Query, and query keeps it in the Project of the EDA

**Status:** Implemented · **Realises:** [DEC-ED-43](../functional/15-eda.md#dec-ed-43), [DEC-ED-44](../functional/15-eda.md#dec-ed-44), [DEC-ED-45](../functional/15-eda.md#dec-ed-45), [DEC-ED-46](../functional/15-eda.md#dec-ed-46), [DEC-ED-47](../functional/15-eda.md#dec-ed-47) · **Refs:** [TR-ED-03](#tr-ed-03), [TR-ED-11](#tr-ed-11), [TR-SR-33](04-stacks-and-resources.md#tr-sr-33)

`POST /resources/{id}/eda/probes/{probe}/query` of eda takes `OpenInQueryAsk` of `@datahub/contracts/eda`, `{ field?, finding?, again? }`: a field of the Resource, or none for all the fields of the EDA-Probe; a finding, `{ label, selection }`, its label of 1 to 200 characters and its selection of 1 to 10 conditions, checked against the Resource as in [TR-ED-11](#tr-ed-11); and `again`. What does not fit is 400, and so is a field of The Grain holds, which opens only for all its fields. The EDA-Probe must be added and have a last run on the whole table, on that field when one is given; otherwise eda answers 409, `not_added` or `not_run`, with a sentence that says what to do first.

eda writes the SQL as a run of the EDA-Probe writes it ([TR-ED-03](#tr-ed-03)): the fields of its last run, or the field alone; the parameters of its last run, for a field those of the last run on that field ([TR-ED-18](#tr-ed-18)); a field saying nothing by the lists of the Disguised nulls of the EDA; on the rows of the finding, or those of its last run. In front of it come comments for a person, each on one line:

- `-- From the EDA: <EDA-Probe> · <field, or all its fields>[, <finding>], as it ran on 2 Dec 2026`, the day of its last run in Brussels, for a field the day it last ran on that field;
- for a finding, `-- The finding: <label>. It reads only the rows where <its conditions in words>.`;
- for an EDA-Probe with settings, `-- Its settings then: …`, in words: the unit and the measure of Volume over time, the values that say nothing of Disguised nulls, the bins of Distribution of numbers, and what Distribution of categories weighs its values by;
- `-- Its columns:`, with what each column of its answer holds, written per EDA-Probe beside its SQL.

The first line of the SQL of an EDA-Probe, which names it for the Query Log, is left out. A name or a label in a comment is written on one line: a line break, a control character or a separator becomes a space, so that nothing of it becomes SQL. The name of the query is `<EDA-Probe> · <field>`, or the EDA-Probe alone for all its fields, with ` · <finding>` for a finding, cut to 120 characters; its question is one sentence per EDA-Probe of what it asks of its fields, with the finding after it, at most 500 characters.

eda posts it to query with the Access Token of the User: `POST /resources/{id}/eda/query`, with `EdaQueryRequest`, `{ origin, name, question, sql, again? }`, where `origin` is the `EdaOrigin`, `{ resource, probe, field, finding, ranAt }`. It answers `OpenInQueryAnswer`, `{ queryId, projectId, created }`, with 201 when the query was made now and 200 otherwise; what query refuses (403, 404) it passes on, and anything else query answers is 503. Opening runs nothing and changes nothing of the EDA.

query takes it from a User with `eda.use` and `queries.make`, each named in its 403, who sees the Resource (404 otherwise), and parses it strictly: `origin.resource` the Resource of the address, a name of 1 to 120 characters, a question of at most 500 and SQL of 1 to 100,000 (400 otherwise). Then, in one transaction:

1. The Project of the EDA: the live Project whose `eda_of` is the Resource, or a new one, named `EDA · <Display Name>`, cut to 80 characters, described as `The queries behind the EDA-Probes of <Display Name>`, made by the User. The User is put in it if they are not, without anyone adding them and without a Message. It is shared as any Project ([TR-SR-33](04-stacks-and-resources.md#tr-sr-33)); once deleted, the next query opened makes a new one.
2. The query, by its key: `<resource>:<probe>:<field>:<finding>`, the field empty for all its fields, the finding the SHA-256 of its selection as parsed, its keys in one order, empty without one. Found, it is answered whoever made it; else it is made: of the kind `query`, the User's own, reading that Resource, with its name, question, SQL and origin, at the end of the Project. Two at once make one, by the unique key.
3. With `again`, a query that was there takes the SQL and origin sent, and who changed its SQL last and when, as a change of its SQL by the User would, when the User writes it: theirs, or in a Project they are in. A query out of any Project goes back to the end of the Project of the EDA; one someone moved to another Project stays there.

Migration `0016-eda-queries` of query adds `projects.eda_of`, unique among the Projects not deleted, `queries.from_eda`, the `EdaOrigin`, and `queries.eda_key`, unique. `GET /queries/{id}` answers `fromEda`, null for any other query, which the web app says under its question as plain text ([DEC-ED-47](../functional/15-eda.md#dec-ed-47)); `GET /projects` and `GET /projects/{id}` answer `edaOf`, the Resource, null for any other Project.

<a id="tr-ed-16"></a>
### TR-ED-16 · eda runs Relationships hold against the list of each field

**Status:** Implemented · **Realises:** [FR-ED-26](../functional/15-eda.md#fr-ed-26), [DEC-ED-50](../functional/15-eda.md#dec-ed-50), [DEC-ED-51](../functional/15-eda.md#dec-ed-51), [DEC-ED-52](../functional/15-eda.md#dec-ed-52), [DEC-ED-54](../functional/15-eda.md#dec-ed-54), [DEC-ED-55](../functional/15-eda.md#dec-ed-55), [DEC-ED-56](../functional/15-eda.md#dec-ed-56), [DEC-ED-60](../functional/15-eda.md#dec-ed-60), [DEC-ED-61](../functional/15-eda.md#dec-ed-61), [DEC-ED-62](../functional/15-eda.md#dec-ed-62), [DEC-ED-63](../functional/15-eda.md#dec-ed-63), [DEC-ED-64](../functional/15-eda.md#dec-ed-64), [DEC-ED-65](../functional/15-eda.md#dec-ed-65), [DEC-ED-66](../functional/15-eda.md#dec-ed-66) · **Refs:** [TR-ED-03](#tr-ed-03), [TR-ED-04](#tr-ed-04), [TR-ED-13](#tr-ed-13), [DEC-RC-05](../functional/05-resource-card.md#dec-rc-05)

Relationships hold runs in eda. The lists of a field come from catalogue: `GET /resources/{id}/related` names, for each mapping of the Resource, the Resources the User sees that are mapped to the same identity, and for each of them its mapping kind, whether that field alone is its Grain, its Level and its model type. A list is one that carries the identity as `is`, the rows it is about; one that only groups by it, an aggregate, is not offered. eda proposes first the list whose Grain is that field alone, then the highest Level ([DEC-ED-50](../functional/15-eda.md#dec-ed-50)). The kind of relationship comes from what is recorded: the right side from the cardinality of the relation type in the Domain Model, as registry gives it, `either` counting as many; the left side one when the field alone is the Grain of the Resource, else many ([DEC-ED-62](../functional/15-eda.md#dec-ed-62)).

`GET /resources/{id}/eda/probes/relationshipsHold/lists` of eda answers, per field the EDA-Probe can be set on, its lists in that order, with the one proposed, and whether a list is there at all; a field without one the User sees answers none, and does not say whether another exists. The parameters of the EDA-Probe keep the list chosen per field, and the bounds of the groups of a many to many per field and side. A run covers a field only when it has a list; a field without one is left out of the run and stays not covered ([DEC-ED-60](../functional/15-eda.md#dec-ed-60)).

eda writes one `SELECT` that returns aggregates only ([TR-ED-03](#tr-ed-03)), over the whole history of the Resource and of each list, without a selection of rows, which query runs as the User with one Pre-flight for the Resource and its lists together ([TR-ED-04](#tr-ed-04), [DEC-ED-61](../functional/15-eda.md#dec-ed-61)). An empty value is not counted: it is left to Nulls per Key Field. Per field it returns:

- the rows with a value and how many values;
- the values on at least 2% of the rows, at most 8, each with its rows and the rows of the list it finds; the rest as the tail, with its values, rows and first 5 values ([DEC-ED-63](../functional/15-eda.md#dec-ed-63));
- the values that find no row in the list: how many, their rows, and the 5 on the most rows;
- the values that find two rows or more: how many and their rows;
- the rows of the list never pointed at: how many and the first 5;
- whether every value occurs once, so that a many to one is drawn as a one to one ([DEC-ED-62](../functional/15-eda.md#dec-ed-62), [DEC-ED-64](../functional/15-eda.md#dec-ed-64));
- for a many to many: the rows of each side grouped by how many links each has, at most 6 groups per side, each count its own group when there are 6 or fewer, otherwise ranges of about as many rows with round bounds, or the bounds the Owner gave; the links between each pair of groups; and how many rows of each side have no pair ([DEC-ED-56](../functional/15-eda.md#dec-ed-56), [DEC-ED-65](../functional/15-eda.md#dec-ed-65), [DEC-ED-66](../functional/15-eda.md#dec-ed-66)).

Its reading is expected when every value finds exactly one row, look at this when a value finds none or two; the rows never pointed at are for the Owner to judge. Open in Query opens, as for every EDA-Probe ([TR-ED-13](#tr-ed-13)), the SQL of a field, or of a finding: a value, the tail, the values without a row, those with two, the rows never pointed at, a group, a band between two groups, and the rows without a pair, which reads only the list of that side; a finding on a list the User no longer sees is refused as for a field not run.

Ask the Data Team on a field without a list sends the Request "A list of an Entity is asked for" ([MSG-RES-12](../functional/message-catalogue.md#msg-res-12)) to catalogue, `POST /resources/{id}/list-requests` with the field, its identity and the words of the User, on the Resource of the EDA, from the User to the Data Team, the Owner of the Resource told. catalogue answers 409 `not_mapped` for a field not mapped to that identity, and 409 `listed`, naming the Resource, when one the User sees lists it already; while one is open for the same writer, Resource and identity, waiting or accepted, it gives that one back. catalogue closes it itself once a list of that identity is there for its writer, a Resource they see other than the one the Request is on that carries the identity as `is` and is not an aggregate, and replies so ([MSG-RES-13](../functional/message-catalogue.md#msg-res-13)). Whether its writer sees one takes their own sight, which catalogue has only when they ask: it checks when its writer reads their Messages, the Message Centre, its number in the rail and the Messages on an object, and `closeListed` does the same wherever catalogue reads the lists for them ([DEC-ED-60](../functional/15-eda.md#dec-ed-60)).

<a id="tr-ed-17"></a>
### TR-ED-17 · eda runs a segment of Distribution of numbers on the bins of its number

**Status:** Implemented · **Realises:** [FR-ED-27](../functional/15-eda.md#fr-ed-27), [DEC-ED-68](../functional/15-eda.md#dec-ed-68), [DEC-ED-69](../functional/15-eda.md#dec-ed-69), [DEC-ED-70](../functional/15-eda.md#dec-ed-70), [DEC-ED-71](../functional/15-eda.md#dec-ed-71), [DEC-ED-72](../functional/15-eda.md#dec-ed-72), [DEC-ED-73](../functional/15-eda.md#dec-ed-73), [DEC-ED-75](../functional/15-eda.md#dec-ed-75) · **Refs:** [TR-ED-03](#tr-ed-03), [TR-ED-11](#tr-ed-11), [TR-ED-13](#tr-ed-13), [TR-ED-14](#tr-ed-14)

`@datahub/contracts/eda` holds a segment, `{ field, filter }`: the number it is a segment of, and a filter of one condition on another field of the Resource ([DEC-ED-68](../functional/15-eda.md#dec-ed-68)). A filter is `oneOf` or `notOneOf` some values of a text, at most 50; `range`, with `from`, `before` or both, a number or a day, `from` counted in and `before` not; `empty`; or `hasValue`. The conditions of a selection ([TR-ED-11](#tr-ed-11)) take the same three new kinds, `oneOf`, `notOneOf` and `hasValue`, at most 100 values, checked against the Resource as the others are; `notOneOf` keeps the rows without a value ([DEC-ED-69](../functional/15-eda.md#dec-ed-69)). The subject of a segment, of its result and of its reading, is its field and its filter in English words, such as `lead_count · lead_channel is partner`, at most 300 characters. A field name holds no space, so no subject of a segment is ever a field; changed, its filter makes another subject, which waits for Run again and for a reading of its own ([DEC-ED-72](../functional/15-eda.md#dec-ed-72)).

The parameters of Distribution of numbers keep the segments as `segments`, at most 20, in the order they were added. eda refuses a run with 400 when a segment is not one: its field is not a number the EDA-Probe is set on, its filter is on that number itself or on a field the Resource does not have, its kind does not fit that field (`oneOf` and `notOneOf` only on a text), it holds more than 50 values, or two segments have the same subject. A run keeps the parameters it ran with, so every segment kept has run, and the EDA-Probe is complete when every row it is set on, its segments among them, has run with its filter, as before ([DEC-ED-72](../functional/15-eda.md#dec-ed-72)). A segment without its filter stays in the web app and is not sent: Run again leaves it out ([DEC-ED-70](../functional/15-eda.md#dec-ed-70)).

The run reads the table once, in the one `SELECT` of Distribution of numbers ([TR-ED-03](#tr-ed-03)): beside the values of each number, the values of each segment, the value of its number where its filter holds and none elsewhere. A segment takes the width, the start and the tail of its number on all rows, so that the shapes compare; its rows, quantiles, mean, rows per bin and tail are its own ([DEC-ED-71](../functional/15-eda.md#dec-ed-71)). Its result is that of its number, with the segment in it, and it is always for you to judge, as its number is. A result of a segment no longer in the parameters does not show and does not count, as for a field taken out ([TR-ED-14](#tr-ed-14)).

`DELETE /resources/{id}/eda/probes/{probe}/fields/{field}` takes a segment by its subject as well: it goes from the parameters, its reading goes, and catalogue drops what was recorded from its result first, as for a field. Taking out a number takes its segments with it, and what was recorded from them ([DEC-ED-75](../functional/15-eda.md#dec-ed-75)).

Open in Query ([TR-ED-13](#tr-ed-13)) takes the subject of a segment as its field: it opens the SQL of its number with the filter added to the conditions of the rows it reads, with the width and the tail of its number in its last run, and its header says so; its key holds the subject. Open in Query for the whole EDA-Probe, with segments, opens one query over every row of the page: a row per number and bin, the rows of the number on all rows in `all_rows` and those of each segment in `segment_1`, `segment_2` and so on, each counted with its filter, which its header names ([DEC-ED-73](../functional/15-eda.md#dec-ed-73)).

The web app draws a segment as its own row under the rows of its number, its filter set in the window of a filter, which offers the values of a text through `POST /resources/{id}/eda/probes/impossibleValues/values` ([TR-ED-15](#tr-ed-15)). Its chart draws the share of its rows per bin, with the shape of all rows as a dotted line; its numbers stand beside those of all rows; its sentence and the conclusion of the run say it against all rows, a segment whose median lies within 15% of that of all rows being close to it. From a segment, the Known Gap that Known… proposes holds the rows of its filter where a Known Gap can hold them exactly: the values of a text it is, its empty rows, or the days of a range on a date, the day before `before` its last; for `notOneOf`, `hasValue` and a range of a number it proposes none. The MCP describes `segments` among the parameters of a run, and says a segment against all rows.

## Open points

None yet.

<a id="tr-ed-14"></a>
### TR-ED-14 · eda takes a field out of an EDA-Probe, and what was recorded from it drops

**Status:** Implemented · **Realises:** [DEC-ED-40](../functional/15-eda.md#dec-ed-40), [DEC-UX-386](../../design/principles.md#dec-ux-386), [DEC-UX-397](../../design/principles.md#dec-ux-397) · **Refs:** [DEC-ED-17](../functional/15-eda.md#dec-ed-17), [TR-SR-45](04-stacks-and-resources.md#tr-sr-45)

`DELETE /resources/{id}/eda/probes/{probe}/fields/{field}` of eda takes a field out of an EDA-Probe added to the EDA of a Resource, as Remove on the row of a field does, once the User confirmed it in the alert box ([DEC-UX-386](../../design/principles.md#dec-ux-386)). It needs `eda.use`, as every route of eda. eda answers 404 for an EDA-Probe that is none, a Resource the User does not see, a Resource without an EDA, or a field the EDA-Probe is not set on (`not_found`, "<EDA-Probe> is not set on <field>."); 409 `not_added` for an EDA-Probe that is not added; and 409 `grain` for The Grain holds, which is set on the fields of the grain, the Resource's own, and has no Remove ([DEC-UX-397](../../design/principles.md#dec-ux-397)).

eda first asks catalogue, as itself, to drop what was recorded from the result of that EDA-Probe and field, issues too, with the User as `by` and `reason: 'removed'` (`POST /internal/resources/{id}/eda-drops`, [TR-SR-45](04-stacks-and-resources.md#tr-sr-45)). When catalogue does not take it, eda answers 503 and changes nothing, so that the User can try again. Then, in one transaction, the row of the EDA-Probe in `eda_probes` is no longer set on that field; its parameters lose what they hold for that field alone, such as a width of a bin of Distribution of numbers given per field (`paramsWithout` of its runner); and the reading of its result goes from `eda_readings`, so that a result of that field run again later waits for a reading of its own. Its runs and their results stay in `eda_runs` and `eda_results`. An EDA-Probe left with no field stays added.

A last run counts and shows only the fields its EDA-Probe is still set on, with their results ([TR-ED-18](#tr-ed-18)); a result for the table as a whole stays, and a last run with no such field left is none. eda applies this when it reads the state of an EDA, so that the EDA it answers, as `GET` does, computes what it derives anew from it: whether each EDA-Probe is complete, the needed EDA-Probes, what it covers, the best next step, and the count kept for the panel; an EDA that is Explored stays Explored ([FR-ED-12](../functional/15-eda.md#fr-ed-12)). A reading of that field and Open in Query on it are refused as for a field the EDA-Probe did not run on ([TR-ED-13](#tr-ed-13)).

A run without fields runs on the fields the EDA-Probe is set on, also when parameters are given, so that a field taken out does not come back by itself; named again in `fields`, it comes back with a result of its own. An EDA-Probe left with no field runs again only on a field chosen: without one, eda answers 400, "Choose at least one field."

*Note of 2026-12-05: eda no longer asks catalogue to drop anything: the Notes written from a result stay ([FR-RC-44](../functional/05-resource-card.md#fr-rc-44)), so taking a field out never answers 503 for catalogue; its mark Seen goes from `eda_seen` in the same transaction ([FR-ED-32](../functional/15-eda.md#fr-ed-32), [TR-SR-48](04-stacks-and-resources.md#tr-sr-48)).*

<a id="tr-ed-15"></a>
### TR-ED-15 · eda runs Impossible values on the rules of each field

**Status:** Implemented · **Realises:** [FR-ED-25](../functional/15-eda.md#fr-ed-25), [DEC-ED-28](../functional/15-eda.md#dec-ed-28), [DEC-ED-30](../functional/15-eda.md#dec-ed-30), [DEC-ED-48](../functional/15-eda.md#dec-ed-48), [DEC-ED-49](../functional/15-eda.md#dec-ed-49), [DEC-ED-57](../functional/15-eda.md#dec-ed-57) · **Refs:** [TR-ED-02](#tr-ed-02), [TR-ED-03](#tr-ed-03), [TR-ED-11](#tr-ed-11), [OP-ED-31](../functional/15-eda.md#op-ed-31)

`@datahub/contracts/eda` holds the rules of Impossible values: not in the future, a Monday, not negative, not before a day, not below or above a number, not zero, a whole number, only these values, and any value can be true with its why for a text or a field that is neither a date nor a number ([DEC-ED-57](../functional/15-eda.md#dec-ed-57)), each rule with who gave it, Data Hub or the Owner, and an optional condition on another field, `unless` or `onlyWhen` it equals a value. The parameters of the EDA-Probe keep the rules per field; it also holds the rules Data Hub fills in for a field from its type and role ([FR-ED-25](../functional/15-eda.md#fr-ed-25)), and which rules a field of each kind can have. Impossible values runs in eda: it is set on the Key Fields not mapped to an Entity, and a run covers a field only once the field has a rule. A run asked while a field it is set on has none is refused with 409 `needs_rule`, naming the fields; a rule that does not fit the kind of its field, or a condition on a field the Resource does not have, with 400.

eda writes one `SELECT` that returns aggregates only ([TR-ED-03](#tr-ed-03)): per field the rows, the rows with a value, and per rule the rows that break it, a row the condition of the rule leaves out not counting; the 5 values that break a rule on the most rows, each with its rows; for a date its first and last value and its rows per day, or per week from a Monday for the period of an aggregate, as Volume counts them; for a number its lowest, median and highest and its rows per bin, as Distribution counts them; for a text its values found with their rows, the 20 most. For the rows that break a rule it returns the 5 combinations on the most rows of the value with the other Key Fields of the Resource and the date of its time role, each with its rows, and the first and last of that date on them; the result names a value another Key Field holds on all of them. Expected when no row breaks a rule; look at this otherwise. It runs on a selection of rows as every EDA-Probe does ([TR-ED-11](#tr-ed-11)).

`POST /resources/{id}/eda/probes/impossibleValues/values` of eda takes a `field` and `approve`, and answers the values of that field with their rows, the 50 most, and how many values more, read through query as the User with the Pre-flight of a run ([TR-ED-04](#tr-ed-04)); the window of a rule offers them for only these values. It changes nothing of the EDA.

<a id="tr-ed-18"></a>
### TR-ED-18 · eda runs an EDA-Probe on some of its fields, and keeps the last result of each

**Status:** Implemented · **Realises:** [DEC-ED-77](../functional/15-eda.md#dec-ed-77) · **Refs:** [DEC-ED-40](../functional/15-eda.md#dec-ed-40), [TR-ED-13](#tr-ed-13), [TR-ED-14](#tr-ed-14)

`POST /resources/{id}/eda/probes/{probe}/runs` takes `runOn`, a list of at least one field: the fields of the run it runs on now. eda sets the EDA-Probe on all the fields of the run, with its parameters for every field, and runs on those named in `runOn`, and on any field it was not set on yet, which has no result of its own; a run on a selection of rows runs on those named only. A field in `runOn` that the run is not set on is 400, and an empty or malformed `runOn` too. The Grain holds runs on the whole grain whatever `runOn` names. Impossible values waits for a rule, and Relationships hold looks for a list, only on the fields it runs on. A run without `runOn` runs on all its fields, as before. The run kept in `eda_runs` holds the fields it ran on; the row in `eda_probes` holds the fields it is set on.

The last run of an EDA-Probe is made when eda reads the state of an EDA, from its runs on the whole table, newest first: per subject, the result of the newest run that gave one while its EDA-Probe is still set on it ([TR-ED-14](#tr-ed-14)). A result for the table as a whole comes from the newest run on a field it is still set on; a segment from the newest run that had it, while it is set. Its fields are those of the runs it takes a result from that the EDA-Probe is still set on, in the order it is set on them, so that each field is covered by its own last run; its parameters are those the EDA-Probe is set on; its time, who ran it, what it read and its selection are those of the newest of those runs. Each result in `ResultView` carries `ran`, `{ at, by, bytes }` of the run it comes from. eda reads the results of all runs on the whole table without their data, and the data only of the runs it takes a result from.

A result is `outdated: true` when it was made with another value of a setting that holds for every field than the EDA-Probe is set on now, compared as eda reads it, a default as the value it stands for: the measure of Volume over time (`measureOf`), what Distribution of categories weighs by (`weighedByOf`) and the lists of Disguised nulls (`disguisedOf`). An outdated result still covers its field and keeps its reading. Open in Query of a field opens the SQL with the parameters of the last run on that field, and keeps its time as `ranAt` in its origin ([TR-ED-13](#tr-ed-13)); the web app says that a query opened from a field ran again since by the time of that field.

The web app sends from the page of a cell of edaV2 the fields the EDA-Probe is set on with that field, and `runOn` with that field, the Grain for The Grain holds. The cell shows when its own result ran, by whom and what it read; a cell with an outdated result has the state Changed since its run, in Not done yet and not counted on the tab, and its page makes Run again its main button. The tab EDA of a Resource opens only for who may explore it, as it shows only for them ([FR-ED-01](../functional/15-eda.md#fr-ed-01)): a link to it opens the Overview for anyone else.

<a id="tr-ed-19"></a>
### TR-ED-19 · The web app opens a query of edaV2 in the query sheet from the address, with the part it shares with the Query page

**Status:** Implemented · **Realises:** [FR-ED-29](../functional/15-eda.md#fr-ed-29), [FR-ED-30](../functional/15-eda.md#fr-ed-30), [DEC-ED-80](../functional/15-eda.md#dec-ed-80), [DEC-UX-421](../../design/principles.md#dec-ux-421), [DEC-UX-424](../../design/principles.md#dec-ux-424) · **Refs:** [TR-ED-13](#tr-ed-13), [TR-ED-18](#tr-ed-18)

The page of a cell of edaV2 carries the query open in the sheet in its address, `/resources/{id}/eda/{probe}/{field}?query={queryId}`. Investigate in Query, and Zoom into this on a finding of the result, ask eda for the query as [TR-ED-13](#tr-ed-13) has it, `POST /resources/{id}/eda/probes/{probe}/query` with the field, none for The Grain holds, or the field and the finding. The web app then replaces the address of the cell with the one that names the query answered, without a new entry in the history of the browser, and keeps for the sheet that this click runs it and whether eda made it now (`created`).

The query sheet shows while the address names a query and the User may make queries. It reads the query with `GET /queries/{id}` and, when its last run is done, the first page of that run; once the query is read, the click that opened it runs it, `POST /queries/{id}/runs` with its SQL and Parameters and `approve: false`, so that above 100 MB query refuses it with its Pre-flight and the result shows Approve and run, which runs it with `approve: true`. That run uses the click up: the same address, as the back of the browser gives it after Open in Query, shows the last run and runs nothing. A page of the last run that comes after a newer run is not shown. Close replaces the address with that of the cell. The current EDA keeps opening its queries on the Query page ([TR-ED-13](#tr-ed-13)).

The Query page and the query sheet share one part, `QueryPart` in `apps/web/client/src/lib/queryPart.svelte.ts`: the query, its SQL and Parameters, its Pre-flight, its run, its result and the windows of its Parameters, drawn by `QueryPartQuery` and `QueryPartResult`. It asks the page or the sheet to show the pane that answers an action: Run and Approve and run show the result, going to the line of an error the query. The Query page adds its History, its other set of Resources, finding tables and its Lenses. `Sheet` of `@datahub/ui` takes `large`, 70% of the window by `--sheet-width-query` and the whole width under 760 px, with actions of its own in its head and no foot; a `FloatingWindow` opened in a sheet stands above its backdrop, and its Escape does not reach the sheet.
