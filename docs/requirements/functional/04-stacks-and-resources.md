# Resources

| | |
| --- | --- |
| Domain | 4 of Data Hub · code `SR` |
| Type | Working document |
| Tags | context, decision, governance |
| Area | Tooling, Technical |
| Status | Specified; edge cases and open points remain |
| Source of truth | This file |
| Migrated from | [ptditt - Tooling - Data Hub - Stacks en resources](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1371078741) (Confluence, Dutch), last modified 2026-10-17, migrated 2026-10-17 |
| Last decisions | 2026-10-19: a table becomes a Resource through an exposure with the tag `datahub` in its dbt project ([DEC-SR-22](#dec-sr-22) to [DEC-SR-27](#dec-sr-27)) |

**In one sentence:** the Data Team makes a table a Resource with an exposure tagged `datahub` in its dbt project, and adds it to a Collection in Data Hub; from then on Data Hub knows it, assesses its Level and keeps its Log, until the Owner publishes it to everyone who sees the Collection, who can then find, read, query and discuss it.

*Functional domain 4 of Data Hub. Overview of all domains: [Functional domains](README.md).*

In library terms: a book is only in the library once the librarian registers it. It then stands on a shelf, has a title, belongs to a collection and gets a catalogue card. Only when the curator releases it is it in general circulation.

## Decisions

- <a id="dec-sr-01"></a>**DEC-SR-01** · There is one Stack: the dataset `dbt_prod_stacks`. Because a Resource is registered with its full name, more Stacks can be added later without changing the model. *Note of 2026-10-19: a Resource no longer has to be in a Stack ([DEC-SR-23](#dec-sr-23)).*
- <a id="dec-sr-02"></a>**DEC-SR-02** · The Registration in Data Hub is the index. Being in a Stack is necessary, because the service account of Data Hub can only read there, but it is not enough: a view only exists for Data Hub once a Data Admin registers it. This replaces the earlier decision "the Stacks are the index". *Note of 2026-10-19: replaced by [DEC-SR-22](#dec-sr-22) and [DEC-SR-23](#dec-sr-23): the exposures in the dbt projects are the index.*
- <a id="dec-sr-03"></a>**DEC-SR-03** · Only a Data Admin registers Resources: a member of the Role Group of the Data Team from [User management](02-user-management.md). At Registration, the Data Admin chooses the Collection straight away. *Note of 2026-10-19: replaced by [DEC-SR-22](#dec-sr-22) and [DEC-SR-27](#dec-sr-27): the Data Team registers through the dbt project, and chooses the Collection afterwards in Data Hub.*
- <a id="dec-sr-04"></a>**DEC-SR-04** · A Resource has two identities: a Key, the full name `project.dataset.table`, and a Display Name, readable and unique, that the Data Admin chooses. *Note of 2026-10-19: the Display Name comes from the exposure ([DEC-SR-24](#dec-sr-24)).* *Note of 2026-10-30: the Key is in lower case; Data Hub also keeps the full name in its own case, for BigQuery ([DEC-SR-44](#dec-sr-44)).*
- <a id="dec-sr-05"></a>**DEC-SR-05** · At Registration, the Level is derived, and it is at most 2. A new Resource is not yet published, and therefore only visible to the Data Team and to the Owner of its Collection.
- <a id="dec-sr-06"></a>**DEC-SR-06** · Visibility depends on Publication, not on the Level. Publishing is a deliberate switch that the Owner flips. That way, a Resource does not disappear for those who use it every time the Level briefly drops. *Note of 2026-10-19: a published Resource is visible to everyone who sees its Collection, the whole company only when the Collection is public ([DEC-CO-12](03-collections.md#dec-co-12)).*
- <a id="dec-sr-07"></a>**DEC-SR-07** · The first Publication is only possible from Described, and is at once the first Confirmation: with it, the Resource rises to Confirmed. *Note of 2026-10-26: or over Described, where Business Descriptions cover every description dbt lacks ([DEC-MR-09](06-maturity-and-release.md#dec-mr-09)).* *Note of 2026-10-28: no longer over Described; only from Described ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)).*
- <a id="dec-sr-08"></a>**DEC-SR-08** · A published Resource stays published, even if its Level drops afterwards. The Owner then gets an alert, the lower Level is visible on the Resource Card and on every Lens and Report built on it, and the Owner confirms again without touching the Publication. *Note of 2026-12-12: one exception, a published Resource that moves to another Collection loses its Publication ([DEC-PL-44](12-permissions-and-library-cards.md#dec-pl-44)).* *Note of 2026-12-12: built as [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26), when it is taken out of its Collection.*
- <a id="dec-sr-09"></a>**DEC-SR-09** · The Log works with fixed Log IDs from a catalogue. Every Log Entry refers to a Log ID, with the extra parameters in a JSON field. The text is only built at display time from the template and the parameters, so that the Log stays compact and filterable.
- <a id="dec-sr-10"></a>**DEC-SR-10** · Search across names, descriptions and Log texts happens in Postgres itself: full-text search, complemented by trigrams for typos and half-remembered names. Semantic search with pgvector may follow later. A separate search engine is not needed.
- <a id="dec-sr-11"></a>**DEC-SR-11** · At Registration, Data Hub stores a Fingerprint of the Resource, as the basis for later comparisons.
- <a id="dec-sr-12"></a>**DEC-SR-12** · Every Registration sends a message to the Message Centre of the Data Admins.
- <a id="dec-sr-22"></a>**DEC-SR-22** · A table becomes a Resource through its dbt project: every table that an exposure with the tag `datahub` depends on, in the Current Version of a dbt project Data Hub follows, is a Resource. Registering is merging such an exposure, so the review of the dbt project is the review of the Registration, and the project itself shows what Data Hub exposes. Data Hub keeps no list of its own to type into. This replaces [DEC-SR-02](#dec-sr-02) and the Registration by a Data Admin in Data Hub of [DEC-SR-03](#dec-sr-03).
- <a id="dec-sr-23"></a>**DEC-SR-23** · The table does not have to be in a Stack: the exposure is enough. Every model, seed, snapshot or source the exposure depends on counts, as long as it is a table or view in BigQuery; an ephemeral model is not. This replaces the requirement of a Stack in [DEC-SR-01](#dec-sr-01) and [DEC-SR-02](#dec-sr-02). How Data Hub reads the data of these tables, for the Preview and for queries, is still open ([OP-SR-10](#op-sr-10)). *Note of 2026-10-26: how Data Hub reads these tables is decided ([DEC-SR-32](#dec-sr-32)).*
- <a id="dec-sr-24"></a>**DEC-SR-24** · How the exposures are written is up to how dbt is used: one exposure per Resource is recommended, and one exposure for several tables works too. The Display Name of a Resource is the `label` of an exposure that depends on that table alone, and otherwise the name of its Node. This replaces the Display Name chosen by a Data Admin of [DEC-SR-04](#dec-sr-04); the Key stays the full name of the table.
- <a id="dec-sr-25"></a>**DEC-SR-25** · Data Hub ignores the `owner` and the `maturity` of an exposure: the Owner comes from the Collection, the Level from the maturity ladder. Because dbt requires an `owner`, an exposure for Data Hub names the Data Team.
- <a id="dec-sr-26"></a>**DEC-SR-26** · A Resource on which no exposure with the tag `datahub` depends any more is withdrawn, not deleted. Only the Data Team and the Owner Unit of its Collection still see it, marked as withdrawn; it keeps its Collection, its Confirmations and its Log, and comes back as it was when an exposure depends on it again. A refactoring or a typo in the dbt project thus costs nothing. *Note of 2026-11-11: one without a Collection is not in the list of Resources without a Collection ([DEC-SR-45](#dec-sr-45)).*
- <a id="dec-sr-27"></a>**DEC-SR-27** · A new Resource has no Collection: only the Data Team sees it until it adds the Resource to a Collection in Data Hub ([FR-CO-14](03-collections.md#fr-co-14)). The Collection is chosen in Data Hub, never in the dbt project, because a Collection exists only in Data Hub ([DEC-CO-02](03-collections.md#dec-co-02)).
- <a id="dec-sr-28"></a>**DEC-SR-28** · An Owner cannot unpublish a Resource: once published, it stays available to whoever builds on it. Instead, the Owner and the Data Team can mark it deprecated, which discourages its use without hiding or blocking anything. *Decided on 2026-10-26, by Max ([OP-SR-05](#op-sr-05)).*
- <a id="dec-sr-29"></a>**DEC-SR-29** · What a query reads decides what happens, in three ranges, for every query, every preview and one run of a Lens that is made: up to 100 MB it runs freely; from 100 MB to 1 GB the User is warned and approves it; above 1 GB it goes to the Data Team, as a Request. These are start values, configurable, to be adjusted once there is experience with them. *Decided on 2026-10-26, by Max ([OP-SR-07](#op-sr-07)).*
- <a id="dec-sr-30"></a>**DEC-SR-30** · A preview, and a result in Query, shows its rows a page of 100 at a time. The query runs once; the next pages are read from the result of that run, which BigQuery does not bill again. *Decided on 2026-10-26, by Max ([OP-SR-07](#op-sr-07)).*
- <a id="dec-sr-31"></a>**DEC-SR-31** · Everyone who may see a Resource sees the queries on it: who, when, how and what it read. The SQL of a query is shown to whoever ran it, to the Owner Unit of the Resource for every query on what it owns, and to the Data Team, which sees all. *Decided on 2026-10-26, by Max ([OP-SR-13](#op-sr-13)).* *Note of 2026-10-29: only its Owner Unit and the Data Team see the queries on a Resource ([DEC-SR-41](#dec-sr-41)).*
- <a id="dec-sr-32"></a>**DEC-SR-32** · The service account of Data Hub may read every table in the GCP projects of the dbt projects it follows, granted in Terraform. It needs no curated Stack: every table an exposure with the tag `datahub` depends on can be read, wherever dbt puts it. Who sees what stays decided in Data Hub, by the Publication. *Decided on 2026-10-26, by Max ([OP-SR-10](#op-sr-10)).*
- <a id="dec-sr-33"></a>**DEC-SR-33** · A Resource holds plain fields only, never an array, a struct or JSON. When a model with such columns becomes a Resource, those columns are left out of it, and named as left out when it is added. Where a value inside one is needed, the Data Team adds it to the model in dbt as a field of its own, with the proper selector: the Data Team writes the query that outputs a field, and the Resource uses fields only. *Decided on 2026-10-28, by Max, in the review of [OP-AR-07](01-artifact-registry.md#op-ar-07).* *Note of 2026-10-28: bytes are left out too, and so are the fields inside a record; decided by Max while building part 2 of the [build order](../../design/build-order.md).*
- <a id="dec-sr-34"></a>**DEC-SR-34** · Data Hub takes the partition and cluster columns of a Resource, and whether a partition filter is required, from `partition_by`, `cluster_by` and `require_partition_filter` in the dbt manifest: of its own model, or, for a view, of the model beneath it through the lineage. The size and the number of partitions come from BigQuery. When a view derives the partition column instead of passing it through unchanged, Data Hub says so instead of promising savings. The Data Admin confirms them when adding the Resource and sets what cannot be derived ([FR-CO-34](03-collections.md#fr-co-34)). *Decided on 2026-10-28, by Max ([OP-SR-12](#op-sr-12)).*
- <a id="dec-sr-35"></a>**DEC-SR-35** · A query without a filter on the partition column of a Resource that requires one, in BigQuery or in Data Hub ([FR-CO-34](03-collections.md#fr-co-34)), cannot run. The Pre-flight says so in place of its numbers, names the partition column, and offers to add the filter. On a Resource that does not require one, the warning of [FR-SR-40](#fr-sr-40) stays. *Decided on 2026-10-28, by Max ([OP-SR-15](#op-sr-15)).*
- <a id="dec-sr-36"></a>**DEC-SR-36** · Accepting a Request to run a query above 1 GB ([DEC-SR-29](#dec-sr-29)) lets that User run that query above the limit: every run, also after its SQL changes, without an end date. Nobody else, and no other query. The Pre-flight keeps showing what it reads. A Request waits until the Data Team answers, without a timeout ([DEC-LE-15](09-lenses.md#dec-le-15)). *Decided on 2026-10-28, by Max ([OP-SR-17](#op-sr-17)).*
- <a id="dec-sr-37"></a>**DEC-SR-37** · A choice of a Parameter in a Preview lists at most 100 values of its column, read from the partitions the preview reads, in one small query that passes the Pre-flight and goes into the Query Log, as every query does. The partition column offers the last 1, 4 or 12 of its unit: days, weeks or months. *Decided on 2026-10-29, by Max ([OP-SR-22](#op-sr-22)).*
- <a id="dec-sr-38"></a>**DEC-SR-38** · The Pre-flight shows the partitions the whole query reads, where BigQuery gives them, and through which column when one of its Resources is partitioned; not per Resource, nor out of how many. A dry run says what the whole query reads and does not say it per table. *Decided on 2026-10-29, by Max ([OP-SR-23](#op-sr-23)).*
- <a id="dec-sr-39"></a>**DEC-SR-39** · In a Preview the partition column offers the newest 1, 4 or 12 partitions that hold rows, counted from the newest one, not back from today: for a weekly table partitioned by day, 1, 4 or 12 weeks. It refines [DEC-SR-37](#dec-sr-37). *Decided on 2026-10-29, by Max.*
- <a id="dec-sr-40"></a>**DEC-SR-40** · The query that reads the values of the choices of a Preview is kept in the Query Log with its own Query ID, but is not listed in the history of the previews of the Resource: that history lists only the previews the User asked for ([DEC-SR-37](#dec-sr-37)). *Decided on 2026-10-29, by Max.*
- <a id="dec-sr-41"></a>**DEC-SR-41** · Only the Owner Unit of a Resource and the Data Team see the queries on it, in its tab History, and they see their SQL; for everyone else the tab is not there. It replaces the first sentence of [DEC-SR-31](#dec-sr-31); who sees the SQL stays as DEC-SR-31 says, as the author of a query sees it in Query. *Decided on 2026-10-29, by Max ("hide the history for non-owners"; the Data Team sees every query already, [DEC-LN-01](07-log-and-notifications.md#dec-ln-01)).*
- <a id="dec-sr-42"></a>**DEC-SR-42** · The words of the question of a new query are matched against the name of a Lens, the question it answers, what it shows and its tags, and the shared words are marked in all four. It extends [FR-SR-48](#fr-sr-48), which names the name, the description and the tags. *Decided on 2026-10-29, by Max.*
- <a id="dec-sr-43"></a>**DEC-SR-43** · A new query offers only Lenses that run now: published, not stopped and not Broken. A Lens that waits for the Data Team, has stopped or is Broken is not offered to reuse ([FR-SR-47](#fr-sr-47)). *Decided on 2026-10-29, by Max.*
- <a id="dec-sr-44"></a>**DEC-SR-44** · A Resource keeps the full name of its table twice: as its Key, in lower case, and in its own case, as dbt writes the database, schema and table name of its Node. The Key knows the table again, also in the SQL of a query, whatever the case it is written in. What asks BigQuery for the table, shows the name or copies it takes the name in its own case, since BigQuery names are case-sensitive: `mrt_leadSources` is not `mrt_leadsources`. Until the next run of its Source Job brings it, a Resource has its Key as both. It refines [DEC-SR-04](#dec-sr-04). *Decided on 2026-10-30, by Max (a Preview asked BigQuery for a table in lower case that exists only in camel case).*
- <a id="dec-sr-45"></a>**DEC-SR-45** · A withdrawn Resource without a Collection is not in the list of Resources without a Collection ([FR-SR-35](#fr-sr-35)): it waits for nothing, as no exposure depends on it. It is held as [DEC-SR-26](#dec-sr-26) says, and the Data Team still opens it by its link; it is back in the list when an exposure with the tag `datahub` depends on it again. A withdrawn Resource in a Collection stays in its Collection, marked as withdrawn. It refines [DEC-SR-26](#dec-sr-26). *Decided on 2026-11-11, by Max (the nested models of the credits stopped being exposed in favour of their flat models, and would otherwise have waited for good).*
- <a id="dec-sr-46"></a>**DEC-SR-46** · A power user may query tables outside Data Hub: whose Permission group has `queries.outside` ([DEC-PL-09](12-permissions-and-library-cards.md#dec-pl-09)) reads in a query, besides its Resources, every table Data Hub knows that is no Resource, the models, seeds, snapshots and sources of the dbt projects it follows through their Source Jobs, and may start a query from SQL, without Resources. A table that is a Resource is read as that Resource, with its rules: Data Hub prefers the Resource to the table typed by hand, and a Resource the User may not see stays refused. A table of no dbt project Data Hub follows stays an error. A query that reads a table outside Data Hub cannot become a Lens ([DEC-LE-22](09-lenses.md#dec-le-22)). In Claude the same holds as in the web app. Only Admin has it to start; a group of power users is made in Admin. *Decided on 2026-11-13, by Max.* *Note of 2026-11-28: a table of no dbt project Data Hub follows no longer stays an error: BigQuery decides whether it exists, in the project of Data Hub ([DEC-SR-50](#dec-sr-50)).*

- <a id="dec-sr-47"></a>**DEC-SR-47** · A query is no longer only its maker's: in a Project, everyone in it may open, change and run it, each with their own rights, and a query that reads a Resource someone may not see stays locked to them ([FR-SR-65](#fr-sr-65), [DEC-UX-286](../../design/principles.md#dec-ux-286)). Outside a Project, a query is still its maker's, and seen by who sees the queries of others ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). *Decided on 2026-11-19, by Max: "a project can be shared amoung other users (we don't care if they have query rights but we signal it)" and "anybody who has access to the query has full edit privileges".*
- <a id="dec-sr-48"></a>**DEC-SR-48** · The Resources of a query change in it: adding or taking out a Resource changes the query, and starting a new query with the new set is no longer the required route ([FR-SR-67](#fr-sr-67), [DEC-UX-287](../../design/principles.md#dec-ux-287), [DEC-UX-289](../../design/principles.md#dec-ux-289)). Each run keeps the Resources it read. *Decided on 2026-11-19, by Max: "when adding a resource or table to a query, the 'start a new query' isn't the required route any more", and "it should be both buttons 'new query' or 'just add'".* *Note of 2026-12-11: with Source CTEs, adding a Resource adds its Source CTE, and taking one out takes its Source CTE out ([FR-SR-79](#fr-sr-79)).*
- <a id="dec-sr-49"></a>**DEC-SR-49** · A Project holds any number of queries: the limit of 50 goes, so that the queries of a whole analysis, many of them made by Claude, sit together in one Project ([FR-SR-63](#fr-sr-63), [FR-CL-39](17-claude.md#fr-cl-39)). Its row on top holds them all, the first ten with a key; the User's own flagged queries, in no Project, stay at 50 ([FR-SR-64](#fr-sr-64)). *Decided on 2026-11-19, by Max: "Now we've limited to 50 queries in a project. Remove the limit."; it replaces the limit of 50 of [OP-UX-96](../../design/principles.md#op-ux-96) for a Project.*
- <a id="dec-sr-50"></a>**DEC-SR-50** · In a power user's query BigQuery decides whether a table exists, no longer Data Hub: besides the tables Data Hub knows from the dbt projects it follows, whose Permission group has `queries.outside` reads any table BigQuery has in the project of Data Hub, such as a model that a job other than the Source Job built before registry knows it ([FR-SR-75](#fr-sr-75)). A table that is a Resource stays that Resource, with its rules; a table BigQuery does not have, or one in another project, stays an error; a query that reads such a table still cannot become a Lens, and the Query Log keeps which tables it read. In Claude the same holds as in the web app. It replaces "a table of no dbt project Data Hub follows stays an error" of [DEC-SR-46](#dec-sr-46). *Decided on 2026-11-28, by Max, after a query on a table a CI/CD job had built was refused: "when someone has the permission to run anything, the check if the table exists should be checked by bigquery not datahub"; asked how far it reaches, as the account of Data Hub may read every table of the project ([DEC-SR-32](#dec-sr-32)): "Any table in the project".*
- <a id="dec-sr-51"></a>**DEC-SR-51** · A query reads its Resources through Source CTEs that Data Hub writes, with what the query reads of each and in which form, from the Clearances of whoever runs it ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14)). Its SQL stays typed, and reads only Source CTEs, never the Key of a table. `queries.outside` stays, for the Data Admins, and reads past every Clearance ([DEC-PL-09](12-permissions-and-library-cards.md#dec-pl-09)). *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "idd basically it's a 'source-cte'"; "queries.outside should remain this is realy for data admins".*
- <a id="dec-sr-52"></a>**DEC-SR-52** · A query or a Lens runs whole or not at all: only when the Clearances of whoever runs it give every row and field what its Source CTEs ask; otherwise it does not run, and says why. No partial answer, no version per viewer. Data Hub checks it by reading the conditions of the Source CTEs, never by counting rows; rows not seen at all come in as a fixed condition, from the Clearance. Only the Source CTE counts: a condition written in the SQL is only SQL, and counts for nothing in who can run it, as a `count(*)` makes no totals. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "a lens is what it is and if a users does not have sufficient permissions he simply can't run it"; "b absolutely because we don't know the manipulatations of the rest of the query and therefor not the conclusions made"; "agree, read the conditions"; "we only look at the source, only if it is aggregated there we take it further"; on marking a condition in the SQL, "slim but arent we over engineering this? people can still think a bit no?".*
- <a id="dec-sr-53"></a>**DEC-SR-53** · A Source CTE asks a form per personal field: the most open its maker may see, which they may lower, and then get in that form too. Lowering is the only way to make a query or a Lens runnable for colleagues who see less. Runnable by names who cannot run it and what each of them gets, never the Clearance that holds them back, as that would tell which Clearances a colleague holds. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "yes, Kim may lower it to hashed, and this is the only way that kim can make the lens available for Piet"; on Runnable by, on the proposal of Claude, "Yes go, b and the sentence".*
- <a id="dec-sr-54"></a>**DEC-SR-54** · A result of before shows only to whoever could run that run now: the same check as running ([DEC-SR-52](#dec-sr-52)), on what that run asked, when its result is opened, in one's own History, on the run of a colleague in a Project, and later on a Lens. The run stays listed; only its rows are not shown, with why, and they come back once the Clearances give it again, while BigQuery keeps the result. Not masked after the fact: past the SQL, Data Hub no longer knows which column holds a field. It closes the back door of a Project ([FR-SR-65](#fr-sr-65)). *Decided on 2026-12-11, by Max, on the proposal of Claude: "b".*
- <a id="dec-sr-55"></a>**DEC-SR-55** · The queries of today are updated: with the release that brings Source CTEs, Data Hub turns each CTE it wrote for a Resource ([FR-SR-59](#fr-sr-59)) into a Source CTE with the fields the query reads of it, each as is, and its filter where the Row filter can say it; what it cannot say stays in the SQL, as SQL. As every field starts `common` ([DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32)), every query runs as before for whoever ran it; one that reads a field later put in `personal-data` follows [DEC-SR-52](#dec-sr-52) as any other. *Decided on 2026-12-11, by Max ([OP-SR-26](#op-sr-26)): "First of, everything in prod may be setup as common. The amount of fields that are pii is limited. Given these two facts, can we update the queries?"*
- <a id="dec-sr-56"></a>**DEC-SR-56** · Every query reads through Source CTEs, from the release that brings them, whether or not Clearance started in the Collection of its Resources. The Source CTE of a Resource whose Collection has no Clearance yet gives what a colleague sees of it today: its Hidden Fields Not Offered, every other field as it is, every row. *Decided on 2026-12-11, by Max ([OP-SR-27](#op-sr-27)): "all".*
- <a id="dec-sr-57"></a>**DEC-SR-57** · The fields of a Source CTE follow its SQL until its User chooses them: until then it asks each field of its Resource that the SQL names, and every field for `*`, so that a query of before and a new one run without a choice first. From the first time the User ticks a field or leaves one out on the line of its Resource, the choice is theirs and is kept with the query; a field the SQL then reads that the line does not choose is offered with Add it to its line, in one click ([FR-SR-80](#fr-sr-80), [FR-SR-86](#fr-sr-86)). *Decided on 2026-12-12, by Max, on the proposal raised in the build: "A idd" ([OP-SR-29](#op-sr-29)).*
- <a id="dec-sr-58"></a>**DEC-SR-58** · A Source CTE in totals may also count rows, and group a date field per day, per week or per month. Counting rows needs no grant of a field, as the smallest group is counted in rows anyway; a date field is grouped per day, week or month wherever the line in totals of its User lets them group by that field, as that is coarser than the field itself ([DEC-PL-23](12-permissions-and-library-cards.md#dec-pl-23), [FR-SR-82](#fr-sr-82)). *Decided on 2026-12-12, by Max, on the proposal of Claude: "A" ([OP-UX-177](../../design/principles.md#op-ux-177)).* *Note of 2026-12-12: a line in totals names no period of its own ([DEC-UX-457](../../design/principles.md#dec-ux-457)): a date field it lists is grouped as it is or per day, week or month, as the smallest group already keeps small groups out. The finest period a line could name for a date field, built with [TR-SR-69](../technical/04-stacks-and-resources.md#tr-sr-69), is taken out again.*
- <a id="dec-sr-59"></a>**DEC-SR-59** · How a query reads through its Source CTEs, after their build: (1) a converted query keeps the filter Data Hub wrote in its SQL until the Filter can say days counted from today ([FR-SR-81](#fr-sr-81)); then the filters it can say move into the Filter ([OP-SR-28](#op-sr-28)); (2) a query that does not run for one runner keeps nothing, no Log and no Message; Runnable by ([FR-SR-84](#fr-sr-84)) says who cannot run it ([OP-SR-30](#op-sr-30)); (3) every Source CTE also reads the pseudo-columns of the partitioning of its table, such as `_PARTITIONTIME`, never a column left out of the fields ([OP-SR-32](#op-sr-32)); (4) the check without a User reads only the shape of the Source CTEs; whether a query runs for someone is their own Pre-flight ([FR-SR-83](#fr-sr-83), [OP-SR-33](#op-sr-33)); (5) a CTE Data Hub wrote stays in a converted query, reading the Source CTE, as it never changes what the query answers ([OP-SR-34](#op-sr-34)); (6) once Clearance started for its Collection, a Lens reads what its Source CTEs ask and runs for whoever gets that, as Not Offered replaces the Hidden Field; before, the Sight names `before-clearance` as the Clearance that decides each form, shown as "before Clearance" ([FR-PL-23](12-permissions-and-library-cards.md#fr-pl-23), [OP-SR-35](#op-sr-35)). *Decided on 2026-12-12, by Max, on the proposals of Claude: "A ok, B yes good, D agree, E idd, F agree, G agree".* *Note of 2026-12-12: (3) is built as [TR-SR-74](../technical/04-stacks-and-resources.md#tr-sr-74): a Source CTE reads `_PARTITIONTIME` and `_PARTITIONDATE` only where the SQL names them, as BigQuery refuses a result column named so ([OP-SR-38](#op-sr-38)).* *Note of 2026-12-12, later: the Filter can say days counted from today since [DEC-SR-62](#dec-sr-62) ([TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77)), so by (1) the filters of converted queries would move into it now; they stay in their SQL until [OP-SR-42](#op-sr-42) is decided.*
- <a id="dec-sr-60"></a>**DEC-SR-60** · The Preview and the EDA-Probes of a Resource once Clearance exists: its Owner Unit and the Data Team see its Preview on the whole table, every field as it is; a colleague's Preview reads through the Source CTE of the Resource, each field in the form their Clearances give, as their queries do. Only its Owner Unit and the Data Team run the EDA-Probes of a Resource, on the whole table as it is. *Decided on 2026-12-12, by Max: "we just want to be sure that only the owner does it but this is and should be on the entire table", then, asked, colleagues get the Preview through their Clearances, and the EDA-Probes are for the Owner Unit and the Data Team ([OP-SR-31](#op-sr-31)).* *Note of 2026-12-12: built as [TR-SR-72](../technical/04-stacks-and-resources.md#tr-sr-72) and [TR-SR-73](../technical/04-stacks-and-resources.md#tr-sr-73). The Data Team is who holds `resources.assign`, as for `.datateam`; who runs the EDA-Probes is read as who holds `eda.use` and is in the Owner Unit or the Data Team. A colleague's Preview without a window where the partition column does not come as it is, and one that sees the Resource in totals only, are [OP-SR-39](#op-sr-39) and [OP-UX-193](../../design/principles.md#op-ux-193); what the EDA still shows a colleague is [OP-SR-40](#op-sr-40).*
- <a id="dec-sr-61"></a>**DEC-SR-61** · Who counts as a member for Runnable by stays as built ([TR-SR-64](../technical/04-stacks-and-resources.md#tr-sr-64)): a member whose account is no longer active is left out; who did not sign in yet counts, with the Groups they are in and the default Permission group, named by their address. *Decided on 2026-12-12, by Max, on the proposals of Claude: "all as proposed" ([OP-SR-36](#op-sr-36)).*
- <a id="dec-sr-62"></a>**DEC-SR-62** · A condition of a Filter on a Parameter or on a day counted from today ([FR-SR-81](#fr-sr-81)): before every check and every run, query turns it into the plain value of that run, the value of the Parameter, or today in Europe/Brussels minus the days, so that the check of Clearance and the SQL Data Hub writes stay as they are and every value goes to BigQuery as a query parameter; a Parameter in a Filter holds a value, never a function; Runnable by, Show SQL and the daily check use the values the query has now; a new query starts with its recent partitions in the Filter of its line, "90 days ago", in place of in its SQL ([FR-SR-59](#fr-sr-59), [DEC-SR-59](#dec-sr-59) (1)). How the User picks them is [DEC-UX-463](../../design/principles.md#dec-ux-463). *Decided on 2026-12-12, by Max, on the proposals of Claude: "all as proposed" ([OP-SR-37](#op-sr-37)).* *Note of 2026-12-12: built as [TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77); how the User picks them is drawn, not built ([DEC-UX-463](../../design/principles.md#dec-ux-463)). What the build chose beyond it is [OP-SR-41](#op-sr-41); the filters of converted queries stay in their SQL until [OP-SR-42](#op-sr-42) is decided.*
- <a id="dec-sr-63"></a>**DEC-SR-63** · A Source CTE reads a pseudo-column of the partitioning of its table only where the SQL that reads it names it, in rows, as built ([TR-SR-74](../technical/04-stacks-and-resources.md#tr-sr-74)): `select *` gives none, and a query that wants one in its result names it under another name. *Decided on 2026-12-12, by Max, on the proposals of Claude: "all as proposed" ([OP-SR-38](#op-sr-38)).*
- <a id="dec-sr-64"></a>**DEC-SR-64** · A colleague who gets the partition column of a Resource masked or hashed previews it without a window, as built ([TR-SR-72](../technical/04-stacks-and-resources.md#tr-sr-72)): a filter on the dates they do not get would tell them those dates, and a partition date is rarely personal; it is seen again if it happens. *Decided on 2026-12-12, by Max, on the proposals of Claude: "all as proposed" ([OP-SR-39](#op-sr-39)).*
- <a id="dec-sr-65"></a>**DEC-SR-65** · What the EDA still shows a colleague ([DEC-SR-60](#dec-sr-60)): the Level 4 · Explored and a Note written from a result of an EDA-Probe stay as they are; the lists of Relationships hold offer only the Resources the User explores; once Clearance started for its Collection, the EDA of a Resource reads every field for its Owner Unit and the Data Team, Hidden Fields included ([TR-ED-26](../technical/15-eda.md#tr-ed-26)). *Decided on 2026-12-12, by Max, on the proposals of Claude: "all as proposed" ([OP-SR-40](#op-sr-40)).* *Note of 2026-12-12: built as [TR-ED-27](../technical/15-eda.md#tr-ed-27). Still open from the build: the EDA-Setup also counts on the Hidden Fields once Clearance started ([OP-ED-69](15-eda.md#op-ed-69)); a User who explores but to whom catalogue does not give the Hidden Fields ([OP-ED-70](15-eda.md#op-ed-70)); and what the EDA says of a list the User sees but does not explore ([OP-ED-71](15-eda.md#op-ed-71)).*

Further decisions on using a Resource are under [Using a Resource](#using-a-resource).

## Terms

| Term | Meaning |
| --- | --- |
| Resource | A table of a dbt project that an exposure with the tag `datahub` depends on: one book on the shelves |
| Key | The full name of the table in BigQuery, `project.dataset.table` |
| Display Name | The readable, unique name of the Resource, as business sees it, for example "Agency purity" |
| Data Admin | A member of the Role Group of the Data Team, who registers and manages Resources |
| Publication | The switch with which the Owner makes a Resource visible to everyone who sees its Collection: the whole company when the Collection is public |
| Log ID | The fixed code of a kind of Log Entry, with a template and a list of parameters, for example `RES-001` |
| Fingerprint | A set of hashes of the structure, the types and the descriptions of a Resource at a given moment |
| Signal | A remark reporting that something seems odd about the data; it can grow into an Anomaly |

## Flow: registering a Resource

1. **Expose.** In the dbt project, the Data Team adds an exposure with the tag `datahub` that depends on the table, through a reviewed pull request ([DEC-SR-22](#dec-sr-22)).
2. **Run.** The next run of the Source Job of that project makes the exposure part of its Current Version in the [Artifact registry](01-artifact-registry.md).
3. **Register.** Data Hub finds the table under the exposure and registers it as a Resource, linked to its Node, with its Key and its Display Name.
4. **Describe.** The description of the table and its columns comes from the Artifacts.
5. **Assess.** The Level is derived: Available, or Described once dbt describes the table and at least one field ([DEC-MR-12](06-maturity-and-release.md#dec-mr-12)). Never higher.
6. **Take a Fingerprint.** Data Hub stores the hashes of structure, types and descriptions.
7. **Open the Log.** The first Log Entries are written: the Registration and the Level.
8. **Notify.** A message goes to the Message Centre of the Data Admins.
9. **Assign.** The Data Team adds the Resource to a Collection in Data Hub ([DEC-SR-27](#dec-sr-27)); the Owner of that Collection gets a Message ([DEC-CV-11](14-conversations.md#dec-cv-11)) and takes it from there.
10. **Withdraw.** When no exposure with the tag `datahub` depends on the table any more, its Resource is withdrawn and held ([DEC-SR-26](#dec-sr-26)).

## Flow: publishing a Resource

1. **Ready.** The Resource is at Described and visible to the Owner of its Collection.
2. **Publish.** The Owner checks the documentation and switches the Publication on. That is at once the first Confirmation: the Resource rises to Confirmed and is visible to the whole company.
3. **Change.** If a field changes later, the Level and the Publication stay. A warning on the Resource says what changed, and the Owner is told ([DEC-MR-08](06-maturity-and-release.md#dec-mr-08)).
4. **Seen.** The Owner or the Data Team marks the change as seen; no new Confirmation is needed.

## Using a Resource

Whoever may see a Resource can find it, read it, query it, help describe it and discuss it. What someone sees always follows the Publication: an unpublished Resource is only findable and readable for the Data Team and for the Owner.

- <a id="dec-sr-13"></a>**DEC-SR-13** · Finding works in three ways: searching on title, description, Collection and Owner; browsing per Collection; and navigating via the Domain Model. A search result shows title, description, Collection and Owner.
- <a id="dec-sr-14"></a>**DEC-SR-14** · The link with the Domain Model is derived from the manifest and the lineage, without manual work. Colleciónes gets no special treatment in this: it is part of the manifest like everything else. A Resource from dbt-prod thus finds its Entities via the models further along its lineage. A Resource without an Entity in its lineage stays findable via search and Collection.
- <a id="dec-sr-15"></a>**DEC-SR-15** · Reading a Resource happens in tabs: Overview, Columns, Lineage, EDA, History, Conversations and Preview. Usage, who uses the Resource in Lenses, Reports and feeds, comes later. *Note of 2026-10-26: there is no tab Conversations any more; the Messages on a Resource open from "Messages" in its header, as on every object ([DEC-UX-67](../../design/principles.md#dec-ux-67)).* *Note of 2026-10-28: the tabs are Overview, Columns, Lineage, History and Preview; no EDA in v1, and History lists the queries that used the Resource ([DEC-UX-90](../../design/principles.md#dec-ux-90)).*
- <a id="dec-sr-16"></a>**DEC-SR-16** · Querying comes in two flavours. Via Claude, it is free SQL, also across multiple Resources, with joins. In the interface there is only a preview of the first rows, no query builder: real questions need joins, and those belong with Claude and, later, with Lenses. *Note of 2026-10-28: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- <a id="dec-sr-17"></a>**DEC-SR-17** · When Claude queries on behalf of a User, Data Hub checks that every Resource in the query is visible to that User, and a limit on scanned bytes applies. Every query gets a label with the User. *Note of 2026-10-28: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- <a id="dec-sr-18"></a>**DEC-SR-18** · Executed queries are not stored in Data Hub in v1. BigQuery keeps its own job log for 180 days; query history may be added later. *Note of 2026-10-22: replaced by [DEC-LN-01](07-log-and-notifications.md#dec-ln-01): Data Hub keeps its own Query Log of every query.*
- <a id="dec-sr-19"></a>**DEC-SR-19** · The Owner and the Data Team can supplement the description on top of the Artifacts: intended use, pitfalls, Anomalies, key fields and Parameter fields. Every addition goes into the Log, with who made it.
- <a id="dec-sr-20"></a>**DEC-SR-20** · Everyone who may see a Resource can react to it. A Reaction has a type: a Question, a Remark or a Signal.
- <a id="dec-sr-21"></a>**DEC-SR-21** · A Signal reports that something seems odd about the data. It goes to the Owner and to the Data Team, and they can turn it into an Anomaly on the Resource Card, with a period and the impact.

### The tabs of a Resource

| Tab | What you read | v1 |
| --- | --- | --- |
| Overview | Table description, Display Name and Key, Collection and Owner, Level and Publication, freshness, Known Behaviour: intended use and pitfalls | Yes |
| Columns | Columns with description and type, relationships to other tables, and which fields serve as Parameters | Yes |
| Lineage | Where the Resource comes from, also across the boundary between dbt-prod and Colleciónes | Yes |
| EDA | The exploration by the Owner | Yes |
| History | The Log, filterable by kind: Changes, Level, Publication, incidents and Anomalies | Yes |
| Conversations | Questions, Remarks and Signals about the Resource | Yes |
| Preview | The first rows of the data | Yes |
| Usage | Which Lenses, Reports and feeds depend on the Resource | Later |

*Note of 2026-10-22: the detail page does not show freshness ([DEC-UX-07](../../design/principles.md#dec-ux-07)).*

### Kinds of Reaction

| Type | For | Who gets a notification |
| --- | --- | --- |
| Question | A question about the Resource, for example how to read a field | The Owner, and whoever is already in the conversation |
| Remark | A remark or tip for others | The Owner, and whoever is already in the conversation ([DEC-CV-09](14-conversations.md#dec-cv-09)) |
| Signal | Something seems odd about the data; it can become an Anomaly | The Owner and the Data Team |

## Requirements

<a id="fr-sr-01"></a>
### FR-SR-01 · Only Data Admins register, rename and deregister

**Status:** Withdrawn · **Confluence:** SR-01

Only Data Admins can register Resources, change their name and deregister them.

*Withdrawn on 2026-10-19: registering, renaming and deregistering happen in the dbt project, through exposures ([FR-SR-32](#fr-sr-32), [DEC-SR-22](#dec-sr-22)).*

<a id="fr-sr-02"></a>
### FR-SR-02 · A Registration needs a full name, a Display Name and a Collection

**Status:** Withdrawn · **Confluence:** SR-02

A Registration requires three things: the full name, a Display Name and a Collection.

*Withdrawn on 2026-10-19: the full name and the Display Name come from the dbt project ([FR-SR-32](#fr-sr-32), [FR-SR-33](#fr-sr-33)), and the Collection is chosen afterwards ([FR-SR-35](#fr-sr-35)).*

<a id="fr-sr-03"></a>
### FR-SR-03 · The view must be in a Stack and in the current Artifacts

**Status:** Withdrawn · **Confluence:** SR-03

The view must lie in a Stack on which the service account of Data Hub has read access, and must appear as a Node in the current Artifacts. Otherwise the Registration is refused, with the reason.

*Withdrawn on 2026-10-19: a Resource no longer has to be in a Stack, and being in the Current Version follows from the exposure ([FR-SR-32](#fr-sr-32), [DEC-SR-23](#dec-sr-23)).*

<a id="fr-sr-04"></a>
### FR-SR-04 · The Key is unique

**Status:** Implemented · **Confluence:** SR-04

The Key is unique: a view can only be registered once.

<a id="fr-sr-05"></a>
### FR-SR-05 · The Display Name is required, unique and can be changed

**Status:** Implemented · **Confluence:** SR-05

The Display Name is required and unique. It can be changed later; every change goes into the Log.

<a id="fr-sr-06"></a>
### FR-SR-06 · The description comes from the Artifacts

**Status:** Implemented · **Confluence:** SR-06 · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html), [resource-columns-edit](../../design/screens/resource-columns-edit.html), [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

The description comes from the Artifacts and is not retyped in Data Hub.

*Note of 2026-10-26: next to it, the Owner and the Data Team can write a Business Description, of the Resource and of each field ([DEC-RC-01](05-resource-card.md#dec-rc-01)); the description from dbt itself is still never edited in Data Hub.*

<a id="fr-sr-07"></a>
### FR-SR-07 · The Level at Registration is at most Described

**Status:** Implemented · **Confluence:** SR-07 · **Screens:** [resource-unassigned](../../design/screens/resource-unassigned.html)

At Registration, the Level is derived and is at most 2, Described. The Resource is then not yet published, and only visible to the Data Team and to the Owner of its Collection.

<a id="fr-sr-08"></a>
### FR-SR-08 · Store a Fingerprint at Registration

**Status:** Implemented · **Confluence:** SR-08

At Registration, a Fingerprint is stored: a hash of the structure (the column names), a hash of the types, a hash of the descriptions, and the checksum of the code from the manifest.

<a id="fr-sr-09"></a>
### FR-SR-09 · Open the Log at Registration

**Status:** Implemented · **Confluence:** SR-09 · **Screens:** [resource-unassigned](../../design/screens/resource-unassigned.html)

At Registration, the Log of the Resource starts with the entries for Registration, Collection and Level.

<a id="fr-sr-10"></a>
### FR-SR-10 · Notify the Data Admins of every Registration

**Status:** Implemented · **Confluence:** SR-10 · **Screens:** [messages](../../design/screens/messages.html)

Every Registration sends a message to the Message Centre of the Data Admins.

*Note of 2026-10-28: every Registration places the Message "A new Resource waits for a Collection" ([MSG-RES-01](message-catalogue.md#msg-res-01)) on the Resource ([TR-SR-09](../technical/04-stacks-and-resources.md#tr-sr-09)); the Message Centre that shows it to the Data Team comes with part 7 of the [build order](../../design/build-order.md).*

*Note of 2026-10-31, on checking what was built: the Data Team finds [MSG-RES-01](message-catalogue.md#msg-res-01) under For you in the Message Centre, built with part 7.*

<a id="fr-sr-11"></a>
### FR-SR-11 · Structure of a Log Entry

**Status:** Implemented · **Confluence:** SR-11 · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

A Log Entry consists of a Log ID, the Resource, the parameters as JSON, the actor (a person or Data Hub itself) and the timestamp. Free text is never stored.

<a id="fr-sr-12"></a>
### FR-SR-12 · Log IDs come from a fixed catalogue

**Status:** Implemented · **Confluence:** SR-12 · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The Log IDs are in a fixed catalogue (see the [Log catalogue](log-catalogue.md)). A new kind of Log Entry means a new Log ID, not free text.

<a id="fr-sr-13"></a>
### FR-SR-13 · Names, descriptions and Log texts are searchable

**Status:** Specified · **Confluence:** SR-13

The built texts of names, descriptions and Log Entries are searchable, by words and with tolerance for typos.

<a id="fr-sr-14"></a>
### FR-SR-14 · Deregistration keeps the Log and history

**Status:** Implemented · **Confluence:** SR-14

A deregistered Resource disappears from the index and from its Collection. Its Log and history are kept.

<a id="fr-sr-15"></a>
### FR-SR-15 · All texts in the app are in English

**Status:** Withdrawn · **Confluence:** SR-15

All texts in the app are in English: the interface, the names and the templates of the Log.

*Note of 2026-10-25: the language principle proposes Dutch and English sentences, with English names ([NFR-LOC-01](../non-functional/localisation.md#nfr-loc-01), [NFR-LOC-06](../non-functional/localisation.md#nfr-loc-06)); open in [OP-DH-43](../../overview/open-themes.md#op-dh-43).*

*Withdrawn on 2026-10-25: replaced by the language principle, decided by Max: names English, sentences Dutch by default with English available ([DEC-DH-65](../../overview/data-hub.md#dec-dh-65), [NFR-LOC-01](../non-functional/localisation.md#nfr-loc-01), [NFR-LOC-06](../non-functional/localisation.md#nfr-loc-06)).*

<a id="fr-sr-16"></a>
### FR-SR-16 · Only the Owner publishes

**Status:** Implemented · **Confluence:** SR-16 · **Screens:** [resource-publish](../../design/screens/resource-publish.html)

Only the Owner of the Collection can publish a Resource.

*Note of 2026-10-28, on building it: the Owner is a member of the Owner Unit of the Collection; the Data Team does not publish as such ([TR-SR-12](../technical/04-stacks-and-resources.md#tr-sr-12)).*

<a id="fr-sr-17"></a>
### FR-SR-17 · The first Publication, from Described, is the first Confirmation

**Status:** Implemented · **Confluence:** SR-17 · **Screens:** [resource-publish](../../design/screens/resource-publish.html)

The first Publication is only possible when the Resource is at Described. It is at once the first Confirmation: the Resource rises to Confirmed.

*Note of 2026-10-26: or over Described, where Business Descriptions cover every description dbt lacks ([DEC-MR-09](06-maturity-and-release.md#dec-mr-09)).* *Note of 2026-10-28: no longer over Described; only from Described ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)).*

<a id="fr-sr-18"></a>
### FR-SR-18 · Visibility depends only on Publication

**Status:** Withdrawn · **Confluence:** SR-18

Who sees the Resource depends only on the Publication: not published means visible to the Data Team and the Owner; published means visible to the whole company.

*Withdrawn on 2026-10-19: replaced by [FR-SR-31](#fr-sr-31), where the Collection decides who "everyone" is ([DEC-CO-12](03-collections.md#dec-co-12)).*

<a id="fr-sr-19"></a>
### FR-SR-19 · A published Resource stays published when its Level drops

**Status:** Implemented · **Confluence:** SR-19

A published Resource stays published when its Level drops. The Owner gets an alert, and the current Level is visible on the Resource Card and on every Lens and Report that depends on it.

*Note of 2026-10-28, on building it: the alert is the Message [MSG-RES-05](message-catalogue.md#msg-res-05), which the Message Centre shows with part 7 of the [build order](../../design/build-order.md); the Level shows on the Lenses and Reports when they are built ([TR-SR-13](../technical/04-stacks-and-resources.md#tr-sr-13)).*

*Note of 2026-12-12: one exception, a published Resource taken out of its Collection drops and loses its Publication ([DEC-PL-44](12-permissions-and-library-cards.md#dec-pl-44), [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26)).*

<a id="fr-sr-20"></a>
### FR-SR-20 · Reconfirm after a drop

**Status:** Withdrawn · **Confluence:** SR-20

After a drop, the Owner confirms again. Reconfirming changes nothing about the Publication.

*Note of 2026-10-26: withdrawn by Max. There is no reconfirmation; a change to the schema gives a warning ([DEC-MR-08](06-maturity-and-release.md#dec-mr-08)).*

<a id="fr-sr-21"></a>
### FR-SR-21 · Search on title, description, Collection and Owner

**Status:** Specified · **Confluence:** SR-21

Search covers title, description, Collection and Owner. A result shows those four, and only Resources the User may see.

<a id="fr-sr-22"></a>
### FR-SR-22 · Browse per Collection

**Status:** Implemented · **Confluence:** SR-22 · **Screens:** [collections-start](../../design/screens/collections-start.html)

Browsing per Collection shows the Resources of a Collection, with the colour and the icon of that Collection.

*Note of 2026-10-22: in the web app, a Collection unfolds to its Resources in the panel of Collections ([FR-CO-18](03-collections.md#fr-co-18)).*

*Note of 2026-10-31, on checking what was built: a Collection shows with its icon only, as it has no colour ([DEC-CO-23](03-collections.md#dec-co-23)).*

<a id="fr-sr-23"></a>
### FR-SR-23 · Derive the Entities from the manifest and the lineage

**Status:** Specified · **Confluence:** SR-23 · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The Entities of a Resource are derived from the manifest and the lineage, in the same way for every Resource. Via an Entity of the Domain Model, you find the Resources that are about it.

<a id="fr-sr-24"></a>
### FR-SR-24 · Read a Resource in tabs

**Status:** Implemented · **Confluence:** SR-24 · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

A Resource is read in the tabs Overview, Columns, Lineage, EDA, History, Conversations and Preview. History is filterable by kind of Log Entry.

*Note of 2026-10-26: there is no tab Conversations any more; the Messages on a Resource open from "Messages" in its header, as on every object ([DEC-UX-67](../../design/principles.md#dec-ux-67)).*

*Note of 2026-10-23: a tab Queries is proposed ([FR-SR-44](#fr-sr-44)).*

*Note of 2026-10-28: the tabs are Overview, Columns, Lineage, History and Preview; History lists the queries and Lenses that used the Resource, one row per query, and is not a list of Log Entries ([DEC-UX-90](../../design/principles.md#dec-ux-90), [OP-SR-18](#op-sr-18)).*

*Note of 2026-10-28, on building part 4: the tabs Overview, Columns and Lineage are built; History and Preview are there and come with Query, in part 5 of the [build order](../../design/build-order.md).*

<a id="fr-sr-25"></a>
### FR-SR-25 · The preview shows a limited number of rows

**Status:** Implemented · **Confluence:** SR-25 · **Screens:** [resource-preview](../../design/screens/resource-preview.html)

The Preview shows a limited number of first rows. There is no query builder in the interface.

*Note of 2026-10-23: SQL does come into the interface, in a section Query of its own ([FR-SR-41](#fr-sr-41)); the Preview itself stays without a query builder ([FR-SR-38](#fr-sr-38)).*

<a id="fr-sr-26"></a>
### FR-SR-26 · Free SQL via Claude, over visible Resources only

**Status:** Specified · **Confluence:** SR-26

Via Claude, a User can have free SQL executed over the Resources they may see. A query that touches a Resource they cannot see is refused.

*Note of 2026-10-23: Query is the other way, in the interface ([FR-SR-41](#fr-sr-41)).*

*Could, not in v1: set on 2026-10-28, by Max; Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-sr-27"></a>
### FR-SR-27 · A byte limit and a User label on every query

**Status:** Implemented · **Confluence:** SR-27

Every query gets a limit on scanned bytes and a label with the User. Executed queries are not stored in Data Hub in v1.

*Note of 2026-10-22: queries are stored after all, in the Query Log ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)).*

*Note of 2026-10-29, on building it: the limit is the second threshold, 1 GB, as `maximumBytesBilled`; the labels are `datahub-user`, the Google ID of the User, and `datahub-query`, the Query ID ([TR-SR-16](../technical/04-stacks-and-resources.md#tr-sr-16)).*

<a id="fr-sr-28"></a>
### FR-SR-28 · The Owner and the Data Team supplement the description

**Status:** Implemented · **Confluence:** SR-28 · **Screens:** [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html)

The Owner and the Data Team can supplement intended use, pitfalls, Anomalies, key fields and Parameter fields. Every addition goes into the Log.

*Note of 2026-10-28, on building it: Anomalies come with making a Signal an Anomaly, not in v1 ([FR-SR-30](#fr-sr-30)).*

<a id="fr-sr-29"></a>
### FR-SR-29 · React with a Question, a Remark or a Signal

**Status:** Implemented · **Confluence:** SR-29 · **Screens:** [learning-message](../../design/screens/learning-message.html), [resource-detail](../../design/screens/resource-detail.html), [resource-messages](../../design/screens/resource-messages.html)

Everyone who may see a Resource can react with a Question, a Remark or a Signal.

<a id="fr-sr-30"></a>
### FR-SR-30 · A Signal can become an Anomaly

**Status:** Specified · **Confluence:** SR-30

A Signal goes to the Owner and the Data Team, and they can turn it into an Anomaly on the Resource Card.

*Could, not in v1: set on 2026-10-28, by Max; making a Signal an Anomaly is left out of version 1.*

<a id="fr-sr-31"></a>
### FR-SR-31 · Visibility follows the Publication and the Collection

**Status:** Implemented · **Screens:** [collection-overview](../../design/screens/collection-overview.html), [resource-publish](../../design/screens/resource-publish.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

Who sees a Resource depends on its Publication and on its Collection. Not published: the Data Team and the members of the Owner Unit of its Collection. Published: everyone who sees its Collection ([FR-CO-17](03-collections.md#fr-co-17)), which for a public Collection is the whole company. A Resource without a Collection is visible only to the Data Team.

<a id="fr-sr-32"></a>
### FR-SR-32 · A table is registered through an exposure with the tag datahub

**Status:** Implemented · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

Every table, view or seed that an exposure with the tag `datahub` depends on, in the Current Version of a dbt project Data Hub follows, is a Resource, once: several exposures on one table make one Resource. A Node that builds nothing in BigQuery, such as an ephemeral model, is not. Data Hub registers a new one when the run that brings its exposure becomes the Current Version, and writes the Registration in its Log.

<a id="fr-sr-33"></a>
### FR-SR-33 · The Display Name comes from the exposure

**Status:** Implemented

The Display Name is the `label` of an exposure that depends on that table alone, and otherwise the name of its Node. When another Resource already has that Display Name, the name of the dbt project is added in brackets. A change of the label in the dbt project renames the Resource, and the change goes into its Log.

<a id="fr-sr-34"></a>
### FR-SR-34 · A Resource without exposure is withdrawn and held

**Status:** Implemented

When the Current Version of its dbt project has no exposure with the tag `datahub` on the table any more, the Resource is withdrawn: only the Data Team and the Owner Unit of its Collection still see it, marked as withdrawn. It keeps its Collection and its Log, and comes back as it was when an exposure depends on it again. Both go into its Log.

<a id="fr-sr-55"></a>
### FR-SR-55 · The Data Team sees every withdrawn Resource in Admin

**Status:** Implemented · **Source:** Max, 2026-11-12 ([DEC-UX-213](../../design/principles.md#dec-ux-213)) · **Screens:** [admin-withdrawn](../../design/screens/admin-withdrawn.html), [admin-permission-groups](../../design/screens/admin-permission-groups.html)

Admin has a tool Withdrawn, for whose Permission group opens it ([FR-PL-15](12-permissions-and-library-cards.md#fr-pl-15)): every Resource of the environment that no exposure with the tag `datahub` depends on any more ([FR-SR-34](#fr-sr-34)), also one without a Collection, which shows nowhere else ([DEC-SR-45](#dec-sr-45)). Each with its Display Name and Key, its dbt project, its Collection or none, its Level, and when and in which run it was withdrawn, the newest first; a search by name or Key and a filter by whether it is in a Collection. A row opens the Resource, where it can be taken out of its Collection.

**Makes easy:** finding back a Resource that a refactoring in dbt withdrew, and cleaning up the Collections it still sits in. **Makes hard:** losing track of what Data Hub still keeps once it shows nowhere else.

<a id="fr-sr-56"></a>
### FR-SR-56 · A power user queries tables outside Data Hub

**Status:** Implemented · **Source:** Max, 2026-11-13 ([DEC-SR-46](#dec-sr-46)) · **Screens:** [query](../../design/screens/query.html), [query-new](../../design/screens/query-new.html)

A User whose Permission group has `queries.outside` ([DEC-PL-09](12-permissions-and-library-cards.md#dec-pl-09)) may read in a query, besides its Resources, a table that Data Hub knows but that is no Resource: a model, seed, snapshot or source of a dbt project it follows through its Source Jobs, as the registry keeps it in its Current Version. They may also start a query from SQL, without Resources. Such a table shows next to the Resources of the query as "not a Resource", without Level, Owner or Publication; the Pre-flight measures it and the run reads it as any other, within the ranges of the User ([FR-SR-37](#fr-sr-37)), and the Query Log keeps which tables it read. A table that is a Resource is read as that Resource, with its rules ([DEC-UX-73](../../design/principles.md#dec-ux-73)), and a table of no dbt project Data Hub follows stays an error. A query that reads a table outside Data Hub cannot become a Lens ([DEC-LE-22](09-lenses.md#dec-le-22)). Claude, through the MCP server, does the same for such a User ([FR-CL-18](17-claude.md#fr-cl-18)).

**Makes easy:** a power user exploring raw and staging data, such as event tables, in Data Hub itself, measured and logged as every query, before it becomes a Resource. **Makes hard:** reading around a Resource, its Publication or its Owner, sharing a figure from unconfirmed data as a Lens, and reading tables of projects Data Hub does not follow.

*Note of 2026-11-13, on building it: registry tells query which tables it knows, with the token of the User ([TR-SR-27](../technical/04-stacks-and-resources.md#tr-sr-27)).*

*Note of 2026-11-14: the chip shows only the name of the table, its layer and that it is no Resource on a hover ([DEC-UX-243](../../design/principles.md#dec-ux-243)); a double-click on its name shows what dbt and BigQuery know of it ([FR-SR-62](#fr-sr-62)).*

*Note of 2026-11-28: a table of no dbt project Data Hub follows is read too, when BigQuery has it in the project of Data Hub ([FR-SR-75](#fr-sr-75), [DEC-SR-50](#dec-sr-50)).*

<a id="fr-sr-57"></a>
### FR-SR-57 · Info on a selected word explains what it names

**Status:** Implemented · **Source:** Max, 2026-11-13 ([DEC-UX-221](../../design/principles.md#dec-ux-221)), 2026-11-30 ([DEC-UX-372](../../design/principles.md#dec-ux-372)) · **Screens:** [query](../../design/screens/query.html)

In the editor of Query, a double-click on a word of the SQL only selects it, as in any editor. When the selection is a word Data Hub explains, a small button "Info" at the end of its line opens what it names, and only a click on it does: on a Parameter of the query, its window, where it is changed; on an `@name` that is no Parameter, the window that defines it; on the name of a Resource the User sees, its Summary ([FR-RC-19](05-resource-card.md#fr-rc-19)), with a way to its page; on a field of the Resources of the query, its type, whether it is a partition or cluster column, and its descriptions, the Business Description next to the one from dbt ([FR-RC-18](05-resource-card.md#fr-rc-18)), once for each Resource of the query that holds it. The query stays as it is, and any other word has no Info. Each word Info explains has a dotted line under it.

**Makes easy:** reading what a Resource is, how to query it and what a field means, at the moment of writing SQL on it, without leaving the query, and selecting a name to copy or change it without anything opening. **Makes hard:** writing SQL on a field or a Resource without knowing what it means, and losing the query to look it up.

*Note of 2026-11-30: a double-click opened what a word names until Max found it got in the way of selecting a name; Info on the selection replaced it ([DEC-UX-372](../../design/principles.md#dec-ux-372)).*

*Note of 2026-11-13, on building it: the editor finds these words in the syntax of the SQL, and the window of a Resource reads its Summary as its page does ([TR-SR-28](../technical/04-stacks-and-resources.md#tr-sr-28)).*

*Note of 2026-11-14: for a power user, the name of a table outside Data Hub and its columns are explained too ([FR-SR-62](#fr-sr-62)).*

<a id="fr-sr-58"></a>
### FR-SR-58 · A power user finds a table outside Data Hub

**Status:** Implemented · **Source:** Max, 2026-11-13 ([DEC-UX-224](../../design/principles.md#dec-ux-224)) · **Screens:** [query](../../design/screens/query.html)

On a query, a User with `queries.outside` ([FR-SR-56](#fr-sr-56)) finds a table Data Hub knows outside the Resources of the query: by its name or the words of its description, narrowed by its layer and its project. Each table shows its layer, project, dataset and description from dbt, and unfolds to its columns, each with its type and description. The tables that are no Resource are picked one or more at once and come into the SQL of the query as CTEs ([FR-SR-59](#fr-sr-59)); a Resource starts a new query with it, under its own rules ([DEC-UX-73](../../design/principles.md#dec-ux-73)). What the search covers is [OP-UX-81](../../design/principles.md#op-ux-81).

**Makes easy:** a power user finding the right staging or source table, and what is in it, without leaving the query or knowing its full name by heart. **Makes hard:** reading a raw table where a Resource exists, which the search names as a Resource, and guessing at a table name that the Pre-flight then refuses.

*Note of 2026-11-19: a Resource found there is added to this query, or starts a new one ([FR-SR-67](#fr-sr-67), [DEC-SR-48](#dec-sr-48)).* *Note of 2026-12-11: once Source CTEs ship, a Resource found there comes in as a Source CTE, and a table as a CTE ([FR-SR-79](#fr-sr-79)).* *Note of 2026-12-12: on a query that reads through Source CTEs, Find a table is under Add a Resource, the last of the lines of its Resources ([DEC-UX-454](../../design/principles.md#dec-ux-454), [TR-SR-71](../technical/04-stacks-and-resources.md#tr-sr-71)).*

<a id="fr-sr-59"></a>
### FR-SR-59 · What is added to a query comes in as CTEs at its start

**Status:** Implemented · **Source:** Max, 2026-11-13 ([DEC-UX-225](../../design/principles.md#dec-ux-225)) · **Screens:** [query](../../design/screens/query.html)

Resources added to a query, which start a new query ([DEC-UX-73](../../design/principles.md#dec-ux-73)), and tables outside Data Hub a power user adds ([FR-SR-58](#fr-sr-58)) are picked one or more at once, a query keeping 1 to 10 Resources. Each comes into the SQL as a CTE at its start, named after its table and unique in the query, selecting its fields and filtering on its recent partitions, as the SQL of a new query does; the CTEs already there, and the rest of the SQL, stay as they were. Before they are added, the User sees which CTEs come.

**Makes easy:** adding several sources in one step, each ready to join, read with a filter on its partitions from the start. **Makes hard:** a table named deep inside the SQL that nobody sees is read, and a first run that reads every partition of a table just added.

*Note of 2026-11-13, on building it: query writes the CTEs, and registry finds the tables it knows with their columns ([TR-SR-29](../technical/04-stacks-and-resources.md#tr-sr-29)).*

*Note of 2026-12-11: once Source CTEs ship ([FR-SR-79](#fr-sr-79)), a Resource added comes in as a Source CTE, a special line at the top of the SQL, no longer as a CTE in it; a table outside Data Hub still comes in as a CTE.*

*Note of 2026-12-12: a Source CTE Data Hub makes for a Resource, in a new query, for a Resource added or in a query started from another, reads its recent partitions through its Filter, its partition column "on or after 90 days ago", no longer through a filter in the SQL ([DEC-SR-62](#dec-sr-62), [TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77)). A table partitioned on a pseudo-column keeps the filter in its SQL. That 90 days now stands for every unit of partition, where the SQL looked 28 days back for a partition per day and 24 hours for one per hour, is [OP-SR-41](#op-sr-41) (1).*

<a id="fr-sr-60"></a>
### FR-SR-60 · A User flags queries to work on several side by side

**Status:** Withdrawn · **Source:** Max, 2026-11-13 ([DEC-UX-236](../../design/principles.md#dec-ux-236), [DEC-UX-241](../../design/principles.md#dec-ux-241))

A User flags a query, theirs or one they may read, to keep it in a row on top of every screen of Query: at most ten, in the order they were flagged, which dragging a tab changes ([OP-UX-84](../../design/principles.md#op-ux-84)). "Flag this query" is in that row itself, while fewer than ten are flagged; the × on a tab unflags it, and the query stays open as it is ([DEC-UX-241](../../design/principles.md#dec-ux-241)). Cmd+1 to Cmd+0, Ctrl on Windows and Linux, open the first to the tenth on those screens, and elsewhere stay the browser's ([OP-UX-86](../../design/principles.md#op-ux-86)). A flagged query stays as the User left it while they work in another, a run still going included, until the browser tab closes or reloads; its tab shows a run going, a result or a failure not seen yet, and Broken ([OP-UX-85](../../design/principles.md#op-ux-85)). The flags follow the User to every computer they sign in on. On a flagged query, the quick window goes to the next and the previous one, round the row.

**Makes easy:** working on several questions at once, letting a long run go on in one query while writing another, and coming back to each as it was. **Makes hard:** losing a query among the many in the panel, and losing what was typed or run by going to another query.

*Note of 2026-11-14: with no query flagged the row is not shown, and the quick window flags the first ([DEC-UX-253](../../design/principles.md#dec-ux-253)).*

*Note of 2026-11-19: the row holds the queries of the Project the User works in, or their flagged queries, up to 50, the first ten with a key ([FR-SR-64](#fr-sr-64)).*

*Withdrawn on 2026-11-20: there are no flagged queries; a query is kept on top by being in a Project, and the row holds the active Project ([FR-SR-72](#fr-sr-72), [DEC-UX-316](../../design/principles.md#dec-ux-316)).*

<a id="fr-sr-61"></a>
### FR-SR-61 · The quick window does the commands of a query, and goes anywhere

**Status:** Implemented · **Source:** Max, 2026-11-13 ([DEC-UX-237](../../design/principles.md#dec-ux-237), [DEC-UX-239](../../design/principles.md#dec-ux-239), [DEC-UX-240](../../design/principles.md#dec-ux-240)) · **Screens:** [query](../../design/screens/query.html)

Cmd+Shift+P or Cmd+K, Ctrl on Windows and Linux, opens the quick window anywhere in Data Hub ([OP-UX-87](../../design/principles.md#op-ux-87)). On a query it lists first what can be done to it now, a command for every button of the page that does something to it ([DEC-UX-239](../../design/principles.md#dec-ux-239)): Show info, when the cursor in the SQL is on a field, a Parameter or the name of a Resource, which opens what a double-click on it opens ([DEC-UX-238](../../design/principles.md#dec-ux-238)); Run, with what it reads, as Cmd+Enter does: above 100 MB it puts the focus on the button that approves it, and above 1 GB it opens the Request to the Data Team; Add the partition filter when the Pre-flight misses one; Make it a Lens or Update the Lens; Flag or Unflag; Rename this query; Fold all; Format the SQL; Add a Parameter; Add a Resource; Remove a Resource, which starts a new query without it; Add a table for a User with `queries.outside`; New query from this one; Lenses on these Resources; Show the history or the result; Copy the Query ID; Hide or Show again; and the view; then the flagged queries and Go to. Every other screen lists its commands first in the same way, from the buttons, tabs and parts it shows, such as Query this Resource, Show its Columns or Add a Lens to a Collection ([DEC-UX-240](../../design/principles.md#dec-ux-240)). Typed, it searches those and the Resources, Collections, Lenses, the User's own queries and the Learning Cards that the User may see ([OP-UX-88](../../design/principles.md#op-ux-88)). Empty, it lists first what the User did from it in this session; Cmd+1 to Cmd+9 highlight the first nine rows, and Enter does the one highlighted ([DEC-UX-242](../../design/principles.md#dec-ux-242)). What the User may never do is not listed; what they cannot do right now is greyed, with why.

**Makes easy:** doing what a query needs from the keyboard, and reaching a Resource, Lens or query by a few letters of its name. **Makes hard:** hunting through panels and pages for a button, approving a large run without pressing the button that says what it reads, and finding through the quick window anything the User may not see.

*Note of 2026-11-14: the commands of Data Hub also hold Hide or Show the panel, and on Query Refresh the queries ([DEC-UX-254](../../design/principles.md#dec-ux-254)); Messages has its views, Mark all as read, Close and Reopen ([DEC-UX-255](../../design/principles.md#dec-ux-255)); and going somewhere puts the cursor in the search of the screen that opens ([DEC-UX-256](../../design/principles.md#dec-ux-256)).*

*Note of 2026-11-14: on a Resource it holds Add a Remark and Add a Signal, which open its Messages on that kind with the cursor in the text ([DEC-UX-257](../../design/principles.md#dec-ux-257)), and on its Overview Add or Update the Business Description, Update the intended use, Update the pitfalls, Add a key field, Add a Parameter and Add a Known Gap ([DEC-UX-258](../../design/principles.md#dec-ux-258)).*

<a id="fr-sr-62"></a>
### FR-SR-62 · A power user reads what Data Hub knows of a table outside it

**Status:** Implemented · **Source:** Max, 2026-11-14 ([DEC-UX-247](../../design/principles.md#dec-ux-247), [OP-UX-89](../../design/principles.md#op-ux-89)) · **Screens:** [query](../../design/screens/query.html)

In the SQL of a query, a User with `queries.outside` ([FR-SR-56](#fr-sr-56)) selects the name of a table outside Data Hub that the query reads and clicks its Info ([DEC-UX-372](../../design/principles.md#dec-ux-372)), or asks Show info with the cursor on it, and sees what Data Hub knows of it, without leaving the query: its description, layer and project from dbt; from BigQuery at that moment, whether it is a table, a view, a materialized view or an external table, how it is partitioned and whether BigQuery requires a filter on its partition column, its cluster columns, its size, rows, partitions and last change, and its full name to copy; and its columns, partition and cluster columns first, nested fields under their parent, each with its type from BigQuery and its description from dbt, or from BigQuery where dbt has none. A double-click on a field of such a table shows its type and description at the word. When BigQuery does not answer, the User sees what dbt knew at its last run, said as such. Only a table Data Hub knows, and only for such a User; Data Hub reads its metadata, never its rows, and BigQuery bills nothing for it. Such a table has no page in Data Hub, no Owner and no Level ([DEC-UX-220](../../design/principles.md#dec-ux-220)).

**Makes easy:** a power user knowing how to read a staging or source table, its partition column first, what its columns hold and whether it is a view over something larger, at the moment of writing SQL on it. **Makes hard:** a full scan of a table whose partitioning nobody looked up, guessing at what a raw column means, and learning through Data Hub about tables of projects it does not follow.

*Note of 2026-11-14, on building it: query reads it from registry and from BigQuery by its metadata ([TR-SR-31](../technical/04-stacks-and-resources.md#tr-sr-31)).*

*Note of 2026-11-28: a table only BigQuery knows shows what BigQuery knows of it, without anything from dbt ([FR-SR-75](#fr-sr-75), [DEC-UX-368](../../design/principles.md#dec-ux-368)).*

<a id="fr-sr-63"></a>
### FR-SR-63 · A User works on queries together in a Project

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-282](../../design/principles.md#dec-ux-282), [DEC-UX-285](../../design/principles.md#dec-ux-285), [OP-UX-92](../../design/principles.md#op-ux-92), [OP-UX-93](../../design/principles.md#op-ux-93)) · **Screens:** [query](../../design/screens/query.html), [query-project](../../design/screens/query-project.html)

A User makes a Project, a set of queries with a name and a sentence on what it is for, and puts queries in it: from the row on top with "Add to a project", which also makes a new one, or from the quick window. A query is in one Project at most; adding it to another moves it ([OP-UX-93](../../design/principles.md#op-ux-93)). The panel of Query lists the Projects the User is in above the history, each with how many queries and who is in it, and its search looks through Projects and queries together. A Project has a page: its name and what it is for, changed in place; its queries in their order, each with its key, what it reads, who made it and its last run; who is in it; Share; New query; Work in it; Leave it and Delete it.

**Makes easy:** keeping the queries of one piece of work together, finding them again by the name of that work, and coming back to all of them at once. **Makes hard:** a piece of work scattered over the history, and the same query counted in two pieces of work.

*Note of 2026-11-19, later: a Project holds any number of queries ([DEC-SR-49](#dec-sr-49)), and Claude sets one up and keeps its queries in it ([FR-CL-39](17-claude.md#fr-cl-39)).*

*Note of 2026-12-01: the page of a Project is its head and then its queries: who is in it shows in Share, no longer as a list on the page, and it has no breadcrumb, line of facts or heading over its queries ([DEC-UX-377](../../design/principles.md#dec-ux-377)).*

*Note of 2026-11-20: a query goes into a Project, changes Project or leaves one with the Project button on the query ([FR-SR-73](#fr-sr-73)); the page of a Project is the first tab of its row, and has no Work in it ([FR-SR-72](#fr-sr-72)).*

<a id="fr-sr-64"></a>
### FR-SR-64 · The row on top holds what the User works in, more than ten

**Status:** Withdrawn · **Source:** Max, 2026-11-19 ([DEC-UX-282](../../design/principles.md#dec-ux-282), [DEC-UX-283](../../design/principles.md#dec-ux-283), [DEC-UX-284](../../design/principles.md#dec-ux-284), [OP-UX-94](../../design/principles.md#op-ux-94), [OP-UX-95](../../design/principles.md#op-ux-95), [OP-UX-96](../../design/principles.md#op-ux-96))

The row on top of Query holds the queries of the Project the User works in, or, in none, their own flagged queries ([FR-SR-60](#fr-sr-60)); a switch at its start names which and changes it. The User works in one Project at a time, or none, kept with their settings on every computer, and it changes only when they choose ([OP-UX-94](../../design/principles.md#op-ux-94)). In a Project, flagging a query adds it to the Project, and unflagging removes it. The row holds up to 50 queries: the first ten keep Cmd+1 to Cmd+0, any further one has no key, and "All 14" at its end lists them all ([OP-UX-96](../../design/principles.md#op-ux-96)). *Note of 2026-11-19, later: in a Project the row holds all its queries, with no limit; only the flagged queries stay at 50 ([DEC-SR-49](#dec-sr-49)).* *Note of 2026-11-20: the panel puts the Project the User works in first, with Close project, which stops working in it; a new query is in no Project unless it is made in one ([DEC-UX-295](../../design/principles.md#dec-ux-295)).* The order of a Project is one for everyone in it ([OP-UX-95](../../design/principles.md#op-ux-95)). The row has no button for the quick window.

**Makes easy:** switching from one piece of work to another with all its queries at hand, and saying "Cmd+3" to a colleague in the same Project. **Makes hard:** losing the keys of the queries that matter most to a long row, and a row that changes under the User without their choosing.

*Withdrawn on 2026-11-20: the User no longer works in a Project; the row holds the Project that is active, which follows what is open ([FR-SR-72](#fr-sr-72), [DEC-UX-317](../../design/principles.md#dec-ux-317)).*

<a id="fr-sr-65"></a>
### FR-SR-65 · A Project is shared, and everyone in it has every right on its queries

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-286](../../design/principles.md#dec-ux-286), [OP-UX-97](../../design/principles.md#op-ux-97), [OP-UX-98](../../design/principles.md#op-ux-98), [OP-UX-99](../../design/principles.md#op-ux-99), [OP-UX-101](../../design/principles.md#op-ux-101)) · **Screens:** [query-project](../../design/screens/query-project.html)

Anyone in a Project shares it with colleagues of Immoscoop who have signed in, and takes them out. Everyone in it opens, changes and runs its queries, adds and removes queries, changes their order, renames, describes, shares and deletes it ([DEC-SR-47](#dec-sr-47)). A query runs with the rights of whoever runs it: their Pre-flight thresholds, their approval and their Request. A colleague whose Permission group does not let them make or run queries can be added, and is marked "cannot run queries": they read the queries and their SQL but do not change, run, add or remove one ([OP-UX-98](../../design/principles.md#op-ux-98)). A query that reads a Resource someone in the Project may not see is locked to them: its name, who made it, its last run and which Resource they may not see, never its SQL or rows ([OP-UX-97](../../design/principles.md#op-ux-97)). Whoever is added or taken out gets a Message ([MSG-QRY-03](message-catalogue.md#msg-qry-03), [MSG-QRY-04](message-catalogue.md#msg-qry-04)).

**Makes easy:** working on the same queries as a team, each running them as far as their own rights go. **Makes hard:** reading through a colleague's Project what one's own access does not allow, and changing a query without its runs keeping what each one read and who ran it.

<a id="fr-sr-66"></a>
### FR-SR-66 · A query is removed from a Project, and a Project left or deleted

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-291](../../design/principles.md#dec-ux-291), [OP-UX-100](../../design/principles.md#op-ux-100), [OP-UX-106](../../design/principles.md#op-ux-106)) · **Screens:** [query-project](../../design/screens/query-project.html)

"Remove from project", on every query of the page of a Project, and the × on its tab, take a query out of the Project without asking, with Undo; it stays with whoever made it, found again in the history of Query ([OP-UX-106](../../design/principles.md#op-ux-106)). A User leaves a Project: the others keep it, with the queries the leaver made in it; the last one to leave deletes it. Anyone in a Project deletes it for everyone, with an optional reason: its queries stay with whoever made them, the others lose them, and each gets a Message ([MSG-QRY-05](message-catalogue.md#msg-qry-05)). A deleted Project says by whom, when and why ([OP-UX-100](../../design/principles.md#op-ux-100)).

**Makes easy:** tidying a Project as the work moves on, and closing it when the work is done. **Makes hard:** losing a query by removing it, and deleting the work of others without them knowing.

<a id="fr-sr-67"></a>
### FR-SR-67 · Adding or taking out a Resource changes the query

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-287](../../design/principles.md#dec-ux-287), [DEC-UX-289](../../design/principles.md#dec-ux-289), [OP-UX-102](../../design/principles.md#op-ux-102)) · **Screens:** [query](../../design/screens/query.html)

Adding a Resource or a table to a query, or taking a Resource out, offers two buttons side by side: "Just add", or "Just take it out", which changes this query, and "New query", which starts another with the new set and leaves this one as it was ([DEC-SR-48](#dec-sr-48)). Changed in place, the query keeps its name, question, result and history; its next run reads the new set, each run keeps the Resources it read, and a run that read another set than the one before says what changed ([OP-UX-102](../../design/principles.md#op-ux-102)). Each Resource added comes as a CTE at the start of the SQL ([FR-SR-59](#fr-sr-59)); taking out one the SQL still reads warns that it then is an error. A query reads ten Resources at most.

**Makes easy:** growing a query as the question grows, without a trail of nearly equal queries. **Makes hard:** losing track of what an earlier run read, and changing a query by accident when another was meant.

<a id="fr-sr-68"></a>
### FR-SR-68 · New query in a Project is an empty query

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-290](../../design/principles.md#dec-ux-290), [OP-UX-105](../../design/principles.md#op-ux-105)) · **Screens:** [query-project](../../design/screens/query-project.html), [query](../../design/screens/query.html)

"New query" on the page of a Project makes an empty query in it and opens it at once: named "New query" and the date, renamed in place, at the end of the row of the Project, with no Resources yet, an empty editor, and Run waiting for a Resource. It skips the screen of a new query and its Lenses ([FR-SR-47](#fr-sr-47)); once a Resource is added, the Lenses on its Resources show on top of it, as on any query ([OP-UX-105](../../design/principles.md#op-ux-105)).

**Makes easy:** starting the next query of a piece of work in one click, where the work is. **Makes hard:** an empty query outside any Project, and running a query before it says what it reads.

<a id="fr-sr-69"></a>
### FR-SR-69 · Every command of Projects is in the quick window

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-288](../../design/principles.md#dec-ux-288), [OP-UX-104](../../design/principles.md#op-ux-104)) · **Screens:** [query](../../design/screens/query.html), [query-project](../../design/screens/query-project.html)

The quick window, Cmd+Shift+P or Cmd+K, holds every command of Projects ([FR-SR-61](#fr-sr-61)): on a query, in a Project, Add this query to it or Remove this query from it, Move it there from another, Work in another project, Stop working in it, Open its page and Share it; in none, Flag or Unflag, Add this query to a project and Work in a project; New project on every screen of Query; on the page of a Project, Work in it or Stop, Share it, New query in it, Rename it, Change the order of its queries, Leave it and Delete it. It finds the Projects the User is in.

**Makes easy:** working in Projects from the keyboard. **Makes hard:** a Project command that only the mouse reaches.

*Note of 2026-11-19, later: the quick window also starts a new query in each Project, and a blank one for a power user ([FR-SR-71](#fr-sr-71)).*

*Note of 2026-11-20: with no flagged queries and no Project to work in, the quick window holds on a query Add to project, or Change project and Remove from project; New project; each Project as a place to go to; and on the details of a Project Share it, New query in it, Rename it, Change the order, Leave it and Delete it ([FR-SR-73](#fr-sr-73)).*

<a id="fr-sr-70"></a>
### FR-SR-70 · The first 100 rows of a result are copied as JSON or CSV

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-292](../../design/principles.md#dec-ux-292), [DEC-UX-294](../../design/principles.md#dec-ux-294)) · **Screens:** [query](../../design/screens/query.html)

In the upper right corner of the result of a query in Query, a menu button opens a menu whose "Copy as JSON" and "Copy as CSV" put the first 100 rows of the result shown on the clipboard, with the names of its fields, whichever page shows, and a toast says how many of how many rows were copied. JSON is a list with an object a row, numbers, true and false, lists and records as JSON, and a NUMERIC as text; CSV has a header row, a comma between values, quotes where a value needs them and an empty value for null. The quick window has both, as commands of the query ([FR-SR-61](#fr-sr-61)). Nothing beyond the first 100 rows is copied: the rest is read page by page in Data Hub, and a structural export goes to the Data Team ([FR-CH-01](13-channels.md#fr-ch-01), [FR-CH-02](13-channels.md#fr-ch-02)). The Preview of a Resource and the result of a Lens are not copied this way ([DEC-UX-120](../../design/principles.md#dec-ux-120), [DEC-LE-17](09-lenses.md#dec-le-17)).

**Makes easy:** taking a handful of rows into a message, a test or a script, in a format a tool reads, without retyping them. **Makes hard:** moving a whole table out of Data Hub by the clipboard, and a copy that loses digits or the names of its fields.

<a id="fr-sr-71"></a>
### FR-SR-71 · The quick window starts a new query, blank for a power user and in each Project

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-UX-293](../../design/principles.md#dec-ux-293)) · **Screens:** [query](../../design/screens/query.html)

On every screen, the quick window offers, to who may make queries: "New query", which opens the screen of a new query, to choose its Resources with the Lenses on them first ([FR-SR-47](#fr-sr-47)); and "New query in" each Project the User is in, the one they work in first, which makes an empty query at the end of its row, opens it at once and makes it the Project they work in ([FR-SR-68](#fr-sr-68)). Only to a power user ([FR-SR-56](#fr-sr-56)), it also offers "New blank query": an empty query in no Project, named "New query" and the date, without Resources, opened at once, for SQL on the tables Data Hub knows or to add a Resource to.

**Makes easy:** starting the next query from the keyboard, where the work is. **Makes hard:** a blank query outside any Project for a User whose query must start from Resources and the Lenses on them.

*Note of 2026-11-20: New query in a Project opens the query in it, so that Project is active ([FR-SR-72](#fr-sr-72)).*

<a id="fr-sr-72"></a>
### FR-SR-72 · The active Project follows what is open, its details first in its row

**Status:** Implemented · **Source:** Max, 2026-11-20 ([DEC-UX-316](../../design/principles.md#dec-ux-316), [DEC-UX-317](../../design/principles.md#dec-ux-317), [DEC-UX-319](../../design/principles.md#dec-ux-319)) · **Screens:** [query](../../design/screens/query.html), [query-project](../../design/screens/query-project.html), [query-new](../../design/screens/query-new.html)

A Project is active while its details or one of its queries is open: a click on a Project in the panel or the quick window opens its details, and a query of a Project opened from the row, the panel, the history or a link makes that Project active. Opening a query in no Project, or starting a new query that is not made in the Project, leaves none active; taking the open query out of the Project opens its details, so it stays active. While a Project is active, the row on top of every screen of Query holds a tab for its details, without a key, and then its queries in the one order of everyone in it, the first ten with Cmd+1 to Cmd+0 (Ctrl on Windows and Linux), any further one without a key, behind "All 14". With none active there is no row. There are no flagged queries: a query is kept on top only by being in a Project, and the flags of before are taken away. A query of the row stays as the User left it while they are in another, a run still going included; its tab shows a run going, a result or a failure not seen yet, and Broken. Nothing activates or deactivates a Project but what is open, and nothing is kept for it.

**Makes easy:** being in the right piece of work by opening one of its queries, and having its other queries and its details one key or one click away. **Makes hard:** working in a Project that has nothing to do with the query on screen, and a second way to keep queries on top beside Projects.

*Note of 2026-11-28: taking the open query out of its Project opens the details of that Project, which stays active ([DEC-UX-370](../../design/principles.md#dec-ux-370)).*

<a id="fr-sr-73"></a>
### FR-SR-73 · Every query has a Project button

**Status:** Implemented · **Source:** Max, 2026-11-20 ([DEC-UX-318](../../design/principles.md#dec-ux-318)) · **Screens:** [query](../../design/screens/query.html)

In the head of every query, a menu button "Project" offers what fits it: in no Project, Add to project; in one, Change project and Remove from project. Add and Change open a sheet with the Projects the User is in, the one the query is in left out, and New project with its name; the query goes to the end of the row of the Project chosen, leaving the one it was in, and that Project is then active. Remove takes the query out at once, and it stays with whoever made it, in their history. Add and Change are for who writes the query; Remove for anyone in its Project. The quick window holds the same.

**Makes easy:** putting the query on screen into a piece of work, or moving it to another, from where it is. **Makes hard:** a query in two Projects at once, and moving a query someone else writes.

<a id="fr-sr-74"></a>
### FR-SR-74 · A User archives a Project out of their panel

**Status:** Implemented · **Source:** Max, 2026-11-26 ([DEC-UX-354](../../design/principles.md#dec-ux-354), [DEC-UX-355](../../design/principles.md#dec-ux-355), [DEC-UX-356](../../design/principles.md#dec-ux-356), [DEC-UX-358](../../design/principles.md#dec-ux-358), [DEC-UX-359](../../design/principles.md#dec-ux-359)) · **Screens:** [query-projects](../../design/screens/query-projects.html), [query-project](../../design/screens/query-project.html), [query](../../design/screens/query.html)

A User archives a Project they no longer work on, from the head of its page, on hover in the panel of Query or from the quick window, at once and without asking. It leaves their panel and nobody else's: the others in it keep it, are not told, and its queries work and run as before. Under the Projects in the panel, a quiet line "All projects", with how many are archived, opens a page with every Project the User is in, In your panel, Archived and All, opening on All, where "Back in your panel" puts one back. An archived Project can still be opened, from that page, a link or a query of it in the history: it is active while it is open, its row on top then but never in the panel, from which archiving takes it at once, also from its own page; its page says when the User archived it, and it stays archived. Claude sees when the User archived a Project in list_projects.

**Makes easy:** a short panel of the work going on now, and finding finished work again in one place. **Makes hard:** losing a Project by archiving it, and archiving it away from colleagues who still work in it.

<a id="fr-sr-75"></a>
### FR-SR-75 · A power user's query reads any table BigQuery has in the project

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-SR-50](#dec-sr-50), [DEC-UX-368](../../design/principles.md#dec-ux-368), [DEC-UX-369](../../design/principles.md#dec-ux-369)) · **Screens:** [query](../../design/screens/query.html)

In a query of a User with `queries.outside` ([FR-SR-56](#fr-sr-56)), a table that Data Hub does not know from a dbt project it follows is no longer refused for that: BigQuery says whether the project of Data Hub has it, and if so the query reads it as a table outside Data Hub, measured by the Pre-flight within the ranges of the User and kept in the Query Log. Such a table, for instance a model that a job other than the Source Job built, which registry learns only at the next run of that Source Job, shows next to the Resources of the query as a table outside Data Hub that dbt does not know, or not yet; what Data Hub shows of it, its columns and their descriptions, comes from BigQuery alone ([FR-SR-62](#fr-sr-62)). A table BigQuery does not have, or one in another project, keeps the query from running and says so. A query that reads one cannot become a Lens ([DEC-LE-22](09-lenses.md#dec-le-22)); Claude does the same for such a User.

**Makes easy:** a power user querying a table the moment it is built, without waiting for the next run of the Source Job, and exploring any table of the project in Data Hub, measured and logged as every query. **Makes hard:** a query refused for a table that exists, a figure from such a table shared as a Lens, and reading a table of another project.

<a id="fr-sr-35"></a>
### FR-SR-35 · A new Resource waits for a Collection

**Status:** Implemented · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

A new Resource has no Collection. Until the Data Team adds it to one, only the Data Team sees it, in a list of Resources without a Collection.

*Note of 2026-11-11: a withdrawn Resource is not in that list ([DEC-SR-45](#dec-sr-45)).*

<a id="fr-sr-36"></a>
### FR-SR-36 · A Pre-flight before every query

**Status:** Implemented · **Source:** [REQ-DH-PREFLIGHT](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-preflight) · **Screens:** [lens](../../design/screens/lens.html), [query](../../design/screens/query.html), [resource-preview](../../design/screens/resource-preview.html)

Before every query, Data Hub shows a Pre-flight with the volume it will process, in MB or GB.

*Note of 2026-10-29, on building it: every query of Query passes it, from a dry run of BigQuery while typing pauses ([TR-SR-16](../technical/04-stacks-and-resources.md#tr-sr-16)); a preview and a Lens show theirs when they are built, in part 5 and part 6 of the [build order](../../design/build-order.md).*

<a id="fr-sr-37"></a>
### FR-SR-37 · Approval above one threshold, a block above another

**Status:** Implemented · **Source:** [REQ-DH-PREFLIGHT](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-preflight) · **Screens:** [lens](../../design/screens/lens.html), [query](../../design/screens/query.html)

Above X GB, the User has to approve a query explicitly; above Y GB, the query is blocked. X and Y are configurable.

*Note of 2026-10-26: X is 100 MB and Y 1 GB, as start values; above Y a query is not blocked but goes to the Data Team, as a Request ([DEC-SR-29](#dec-sr-29)).*

*Note of 2026-10-29, on building part 5: approving between the two thresholds is built ([TR-SR-16](../technical/04-stacks-and-resources.md#tr-sr-16)); the Request above 1 GB comes in the second piece of part 5, and the Data Team decides it with the Message Centre, in part 7 of the [build order](../../design/build-order.md).*

*Note of 2026-10-29, on building the second piece of part 5: above 1 GB the query is sent to the Data Team from the bar of the Pre-flight and does not run until a Request of its author is accepted; then it runs above the limit, also after its SQL changes ([DEC-UX-116](../../design/principles.md#dec-ux-116), [DEC-SR-36](#dec-sr-36), [TR-SR-18](../technical/04-stacks-and-resources.md#tr-sr-18)). Until the Message Centre, in part 7, nobody can accept one, so nobody runs a query above 1 GB.*

<a id="fr-sr-38"></a>
### FR-SR-38 · The Parameters of a Resource choose the rows of its Preview

**Status:** Implemented · **Source:** [the design of the Preview](../../design/principles.md#preview), 2026-10-23 · **Screens:** [resource-preview](../../design/screens/resource-preview.html)

The Preview offers a choice per Parameter of the Resource, such as the weeks or the lead source, to choose which first rows it shows. Choosing is picking values, not typing SQL. The partition column of a partitioned Resource is always one of them, with a recent range chosen by default, so that a preview reads only the partitions it shows: in BigQuery, a `LIMIT` alone lowers nothing that is read. Every preview is a query: it passes the Pre-flight ([FR-SR-36](#fr-sr-36)) and its result carries its Query ID ([FR-LN-06](07-log-and-notifications.md#fr-ln-06)).

*Note of 2026-10-29: a choice lists at most 100 values of its column, from the partitions the preview reads; the partition column offers the last 1, 4 or 12 of its unit ([DEC-SR-37](#dec-sr-37)).*

*Note of 2026-10-29, later: the partition column offers its newest 1, 4 or 12 partitions that hold rows ([DEC-SR-39](#dec-sr-39)); the query that reads the values of the choices is in the Query Log, not in the history of the previews ([DEC-SR-40](#dec-sr-40)).*

*Note of 2026-10-29, on building the third piece of part 5: the Preview offers its partition column, its first cluster column and the Parameters of its Card that are text, a number, a date or yes or no, up to six; a preview runs as a query of its own per User and Resource, by itself up to 100 MB, and goes to the Data Team above 1 GB ([TR-SR-19](../technical/04-stacks-and-resources.md#tr-sr-19)). It has no export ([DEC-UX-120](../../design/principles.md#dec-ux-120)).*

*Note of 2026-11-20: a Resource has no Parameters of its own any more; its Preview offers its Key Fields of text or yes/no, no identifier, to choose by ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*

*Note of 2026-12-12: the Owner Unit and the Data Team preview the whole table, every field as it is; a colleague's Preview reads the Source CTE of the Resource, each field in the form their Clearances give it on every row they see, the rest left out ([DEC-SR-60](#dec-sr-60), [TR-SR-72](../technical/04-stacks-and-resources.md#tr-sr-72)). Their window needs the partition column as it is, or a pseudo-column ([OP-SR-39](#op-sr-39)); their choices are the fields they get as it is. A colleague who sees the Resource in totals only has nothing to preview ([OP-UX-193](../../design/principles.md#op-ux-193)).*

*Note of 2026-12-12, later: a colleague's Preview names the form of a column they get masked or hashed in its head, says in one line why it has no window, and tells one who sees the Resource in totals only so, with Open in Query, which opens a new query on it in totals ([DEC-UX-466](../../design/principles.md#dec-ux-466), [TR-SR-76](../technical/04-stacks-and-resources.md#tr-sr-76)); one who gets no field of it reads the words of the tab Columns ([OP-UX-196](../../design/principles.md#op-ux-196)).*


<a id="fr-sr-39"></a>
### FR-SR-39 · A Resource shows how it is partitioned and clustered

**Status:** Implemented · **Source:** Max, 2026-10-23 · [design](../../design/principles.md#detail-page-of-a-resource) · **Screens:** [resource-detail](../../design/screens/resource-detail.html), [resource-preview](../../design/screens/resource-preview.html)

The page of a Resource shows its partition column and the unit of its partitions, the number of partitions, its cluster columns in their order, and its size, with a sentence on how to query it cheaply. Its columns are marked as the partition or a cluster column. Claude gets the same through the MCP, so that it filters on them too. For a Resource that is a view, these are of the table beneath it ([OP-SR-12](#op-sr-12)).

*Note of 2026-10-28, on building part 4: the page shows the partition column and its unit, the cluster columns in their order, and how to query it cheaply; its size and number of partitions come from BigQuery with Query, in part 5 of the [build order](../../design/build-order.md).*

*Note of 2026-10-29, on building the third piece of part 5: the size and number of partitions come from BigQuery, for a view from the table beneath it partitioned on the same column ([TR-SR-20](../technical/04-stacks-and-resources.md#tr-sr-20)). Claude gets them through the MCP with version 2.*

<a id="fr-sr-40"></a>
### FR-SR-40 · The Pre-flight counts the partitions and warns without a partition filter

**Status:** Implemented · **Source:** Max, 2026-10-23 · [design](../../design/principles.md#query) · **Screens:** [lens](../../design/screens/lens.html), [lens-new](../../design/screens/lens-new.html), [lens-new-context](../../design/screens/lens-new-context.html), [query](../../design/screens/query.html), [resource-preview](../../design/screens/resource-preview.html)

The Pre-flight ([FR-SR-36](#fr-sr-36)) says, per Resource, how many of its partitions a query reads and through which column, and calls its volume "at most" where clustering can make the real read lower. A query on a partitioned Resource without a filter on its partition column gets a warning, with what it would read with one.

*Note of 2026-10-28: where the Resource requires a partition filter, the query is blocked instead ([DEC-SR-35](#dec-sr-35)).*

*Note of 2026-10-25: a Resource can require a partition filter, because BigQuery requires one or because the Data Admin set it ([FR-CO-34](03-collections.md#fr-co-34)). A query without one then does not run at all; how the Pre-flight treats it is [OP-SR-15](#op-sr-15).*

*Note of 2026-10-29, on building part 5: built are the warning without a filter, with what the query reads with one on the recent partitions, the block where the Resource requires one, and "at most" in the volume ([TR-SR-16](../technical/04-stacks-and-resources.md#tr-sr-16)); how many partitions each Resource reads is [OP-SR-23](#op-sr-23).*

*Note of 2026-10-29: the partitions are those of the whole query, not per Resource ([DEC-SR-38](#dec-sr-38)).*

*Note of 2026-10-29, on building the third piece of part 5: the Pre-flight shows the partitions of the whole query, and the Preview how many of all of them it reads ([DEC-SR-38](#dec-sr-38)).*

<a id="fr-sr-41"></a>
### FR-SR-41 · Query, a section for SQL over everything the User may see

**Status:** Implemented · **Source:** [DEC-UX-17](../../design/principles.md#dec-ux-17) · **Screens:** [query](../../design/screens/query.html), [resource-history](../../design/screens/resource-history.html), [resource-preview](../../design/screens/resource-preview.html)

Data Hub has a section Query, next to Collections, in which a User writes SQL over every Resource they may see, and later Lenses. A query that touches a Resource they cannot see is refused, as through Claude ([FR-SR-26](#fr-sr-26)). Every query passes the Pre-flight, with its thresholds ([FR-SR-36](#fr-sr-36), [FR-SR-37](#fr-sr-37)), gets a byte limit and a label ([FR-SR-27](#fr-sr-27)), and its result carries its Query ID ([FR-LN-06](07-log-and-notifications.md#fr-ln-06)). From the page of a Resource, "Query this resource" opens Query with it.

*Note of 2026-10-27: a query reads only its own Resources; a table outside them is an error, and another set of Resources is another query ([DEC-UX-73](../../design/principles.md#dec-ux-73)).*

*Note of 2026-11-13: a power user may also read tables Data Hub knows that are no Resource ([FR-SR-56](#fr-sr-56), [DEC-SR-46](#dec-sr-46)).*

*Note of 2026-10-29, on building it: Query, its panel, a new query and the page of a query, reading only its own Resources ([TR-SR-15](../technical/04-stacks-and-resources.md#tr-sr-15) to [TR-SR-17](../technical/04-stacks-and-resources.md#tr-sr-17)); Lenses come with part 6 of the [build order](../../design/build-order.md), Claude in version 2.*

*Note of 2026-11-19: another set of Resources no longer has to be another query: adding or taking out a Resource changes the query, or starts a new one ([FR-SR-67](#fr-sr-67), [DEC-SR-48](#dec-sr-48)).*

<a id="fr-sr-42"></a>
### FR-SR-42 · The editor formats and suggests

**Status:** Implemented · **Source:** Max, 2026-10-23 · [design](../../design/principles.md#query) · **Screens:** [query](../../design/screens/query.html)

The SQL editor in Query formats the SQL on request, and suggests while typing: the Resources the User may see, their columns and the Parameters, the partition and cluster columns first and marked as such.

*Note of 2026-10-29: the editor suggests only the columns of the Resources of the query, and the Parameters ([DEC-UX-73](../../design/principles.md#dec-ux-73)); the suggestion that is selected shows the type of its field and its descriptions ([DEC-UX-115](../../design/principles.md#dec-ux-115), [OP-SR-20](#op-sr-20)).*

<a id="fr-sr-43"></a>
### FR-SR-43 · The panel of Query lists the queries that ran

**Status:** Implemented · **Source:** [DEC-UX-20](../../design/principles.md#dec-ux-20) · **Screens:** [query](../../design/screens/query.html), [query-new](../../design/screens/query-new.html)

The panel of Query lists the queries a User ran, through Query, a preview or Claude, newest first and grouped by day. The Data Team can also list everyone's, with who ran them and their SQL; nobody else sees the queries of others ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). Each query shows whether it ran on Resources or on a Lens, its name, what it ran on, what it read, and whether it was approved or blocked, and opens in Query with a click.

*Note of 2026-10-27: one item per query, not per run; every run is a variation in the history of its query ([DEC-UX-74](../../design/principles.md#dec-ux-74)).*

*Note of 2026-10-29, on building part 5: the panel lists the queries of the User, and everyone's for the Data Team, one item per query by the day of its last run, with what it ran on, how many runs and when; its last runs, and whether it was approved or went to the Data Team, come in the second piece of part 5 of the [build order](../../design/build-order.md).*

*Note of 2026-10-29, on building the second piece of part 5: the query that is open unfolds to its last runs, and a query that went to the Data Team is labelled so, or "Accepted" once it is ([DEC-UX-74](../../design/principles.md#dec-ux-74), [DEC-UX-116](../../design/principles.md#dec-ux-116)). The previews of a Resource come with the third piece, and the queries of Claude with Claude.*

*Note of 2026-10-29, on building the third piece of part 5: the previews of a Resource by a User are one query in the panel, marked "Preview" ([TR-SR-19](../technical/04-stacks-and-resources.md#tr-sr-19)).*

*Note of 2026-10-30: the panel groups them per day in this week, per week back to the first of last month, then per month, and reads a period only when it is opened; previews, the queries of Lenses and hidden queries show only when they are ticked in the filter next to the search ([DEC-UX-150](../../design/principles.md#dec-ux-150)), and a User hides a query for themselves alone ([DEC-UX-137](../../design/principles.md#dec-ux-137), [DEC-UX-138](../../design/principles.md#dec-ux-138), [DEC-UX-139](../../design/principles.md#dec-ux-139)).*

*Note of 2026-10-31, on checking what was built: built as the notes above say; the queries of Claude come with Claude, in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

*Note of 2026-11-19: above the history, the Projects the User is in, searched together with the queries ([FR-SR-63](#fr-sr-63)); a query of a Project is seen by everyone in it ([DEC-SR-47](#dec-sr-47)).*

<a id="fr-sr-44"></a>
### FR-SR-44 · The page of a Resource lists the queries on it

**Status:** Implemented · **Source:** [DEC-UX-19](../../design/principles.md#dec-ux-19) · **Screens:** [resource-history](../../design/screens/resource-history.html)

The page of a Resource has a tab Queries with every query that ran on it: when, who, through what, what it read and its Query ID, and a few numbers over the last 30 days. The SQL of a query is shown only to whoever ran it and to the Data Team ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). Who sees the list is open ([OP-SR-13](#op-sr-13)).

*Note of 2026-10-26: everyone who may see the Resource sees the list; the SQL also shows to the Owner Unit of the Resource ([DEC-SR-31](#dec-sr-31)).*

*Note of 2026-10-28: in the tab History, one row per query or Lens, with its runs and last run ([DEC-UX-90](../../design/principles.md#dec-ux-90)).*

*Note of 2026-10-28, later: a row has no Query ID; the numbers on top are the queries of the last 30 days, how many of them are Lenses, and how many colleagues ran them, as [resource-history](../../design/screens/resource-history.html) shows ([OP-SR-18](#op-sr-18)).*

*Note of 2026-10-29: only the Owner Unit of the Resource and the Data Team see the tab History, and they see the SQL of its queries ([DEC-SR-41](#dec-sr-41)).*

*Note of 2026-10-29, on building the third piece of part 5: the tab History lists every query with a run on the Resource, newest run first, with the numbers of the last 30 days; Lenses count from part 6 of the [build order](../../design/build-order.md) ([TR-SR-21](../technical/04-stacks-and-resources.md#tr-sr-21)).*

*Note of 2026-10-29, on building part 6a: a Lens is one row, made by its author, with the runs of every User, and the numbers on top count the Lenses ([TR-LE-03](../technical/09-lenses.md#tr-le-03)).*

<a id="fr-sr-45"></a>
### FR-SR-45 · Every query has a name

**Status:** Implemented · **Source:** [DEC-UX-21](../../design/principles.md#dec-ux-21) · **Screens:** [query](../../design/screens/query.html), [query-new](../../design/screens/query-new.html)

A new query starts with its name, before its SQL. Data Hub suggests one from where the query starts: its Resources and the date, or for a Lens the name of the Lens. It suggests no other names. The name can be changed later; a query without a name cannot be run.

*Note of 2026-10-29, on building part 5: a query has its name from the start, suggested from its Resources and the date; changing it later has no screen yet ([OP-UX-42](../../design/principles.md#op-ux-42)).*

*Note of 2026-10-29, later: a click on the name or the question above the editor edits it in place ([DEC-UX-119](../../design/principles.md#dec-ux-119)).*

*Note of 2026-10-29, on building the third piece of part 5: who made a query changes its name and question in place; a name stays required ([TR-SR-17](../technical/04-stacks-and-resources.md#tr-sr-17)).*

<a id="fr-sr-46"></a>
### FR-SR-46 · "Query" on the page of a Resource starts a new query on it

**Status:** Implemented · **Source:** [DEC-UX-21](../../design/principles.md#dec-ux-21) · **Screens:** [query-new](../../design/screens/query-new.html), [resource-detail](../../design/screens/resource-detail.html)

The page of a Resource has a button "Query". It opens Query with a new query: the Resource as its source, its name suggested ([FR-SR-45](#fr-sr-45)), and its SQL starting with a filter on the partition column ([FR-SR-39](#fr-sr-39)).

<a id="fr-sr-47"></a>
### FR-SR-47 · A new query first shows the Lenses on its Resources

**Status:** Implemented · **Source:** [DEC-UX-22](../../design/principles.md#dec-ux-22) · **Screens:** [query](../../design/screens/query.html), [query-new](../../design/screens/query-new.html)

While a User names a new query and chooses its Resources, Data Hub shows the Lenses they may see that already use those Resources: a Lens only when the User may use every Resource beneath it ([DEC-CO-16](03-collections.md#dec-co-16)). First the Lenses on exactly these Resources, then those on these Resources and more; within each, ranked by the words they share with the question of the query ([FR-SR-48](#fr-sr-48)). Each Lens shows what it shows, its Resources, its maker, its use and its Level, and can be used straight away. Starting an own query stays possible, as the alternative.

*Note of 2026-10-29: a Lens shows no count of its use in v1 ([OP-SR-21](#op-sr-21)); when no Lens uses the Resources, the new query says so ([DEC-UX-114](../../design/principles.md#dec-ux-114)).*

*Note of 2026-10-29, on building part 5: until Lenses are built, in part 6 of the [build order](../../design/build-order.md), a new query says that no Lens uses its Resources ([DEC-UX-114](../../design/principles.md#dec-ux-114)).*

*Note of 2026-10-29: only Lenses that run now are offered ([DEC-SR-43](#dec-sr-43)).*

*Note of 2026-10-29, on building part 6c: built as [TR-LE-07](../technical/09-lenses.md#tr-le-07); the query page shows the same Lenses in a sheet, and the sheet of a new set says how many use it.*

<a id="fr-sr-48"></a>
### FR-SR-48 · The question of a new query finds Lenses by their words

**Status:** Implemented · **Source:** [DEC-UX-23](../../design/principles.md#dec-ux-23) · **Screens:** [query](../../design/screens/query.html), [query-new](../../design/screens/query-new.html)

A new query has a question: what the User wants to know, in a sentence. Its words are matched against the name, the description and the tags of the Lenses ([FR-LE-06](09-lenses.md#fr-le-06)), deterministically, with the full-text search of Postgres in the English configuration ([Search](#search)): common words such as "the" and "a" are left out, and words count by their stem, so that "sessions" matches "session". The Lenses that share most words come first, and the shared words are marked in their name, description and tags.

*Note of 2026-10-29: the question of a Lens counts too ([DEC-SR-42](#dec-sr-42)).*

*Note of 2026-10-29, on building part 6c: built as [TR-LE-07](../technical/09-lenses.md#tr-le-07). The typos and half-remembered names of [Search](#search) are not needed for a question, and are left for the search of the start screen of Collections, in part 6d.*

*Note of 2026-10-29, on building part 6d: the search of the start screen of Collections matches words the same way ([TR-CO-06](../technical/03-collections.md#tr-co-06)). Typos and half-remembered names, by trigrams ([Search](#search)), are not built yet, for a new query nor for the start screen.*

<a id="fr-sr-49"></a>
### FR-SR-49 · Publishing says who will see the Resource and asks for the Confirmation

**Status:** Implemented · **Source:** Max, 2026-10-24 · [design](../../design/principles.md#publishing-and-confirming) · **Screens:** [resource-publish](../../design/screens/resource-publish.html)

The Owner publishes a Resource from its page. Before they do, Data Hub shows who will see it once published ([FR-SR-31](#fr-sr-31)), and what it checked: that they may publish it ([FR-SR-16](#fr-sr-16)) and that the Resource is Described ([FR-SR-17](#fr-sr-17)) and its steps required to publish are done ([FR-MR-17](06-maturity-and-release.md#fr-mr-17)). When it is not Described, publishing is not possible, and Data Hub names the columns without a description. As the first Publication is the first Confirmation, the Owner confirms in the same step, with the declaration that the Resource is correct: what it is and what it stands for ([DEC-MR-07](06-maturity-and-release.md#dec-mr-07)). They tick the declaration right next to the button that publishes; until it is ticked, the button stays off.

*Note of 2026-10-26: the control figures and since when the data is reliable are no longer asked here; a Confirmation makes no claim about the data ([DEC-MR-07](06-maturity-and-release.md#dec-mr-07)). Since when the data is reliable stays on the Resource Card ([FR-RC-13](05-resource-card.md#fr-rc-13)).*

*Note of 2026-10-26: when the Resource is not Described, the sheet names what dbt lacks and whether a Business Description covers it; once every gap is covered, publishing is possible, and the Resource is Confirmed with a mark ([FR-MR-13](06-maturity-and-release.md#fr-mr-13)).*

*Note of 2026-10-28: replaced by [DEC-MR-10](06-maturity-and-release.md#dec-mr-10): a Resource without its descriptions from dbt stays at 1 · Available and cannot be published; a Business Description covers no gap ([OP-SR-19](#op-sr-19)).*

<a id="fr-sr-50"></a>
### FR-SR-50 · A Resource can be marked deprecated

**Status:** Implemented · **Source:** Max, 2026-10-26 ([OP-SR-05](#op-sr-05)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html), [resource-deprecate](../../design/screens/resource-deprecate.html), [resource-detail](../../design/screens/resource-detail.html)

The Owner and the Data Team can mark a published Resource deprecated: its use is discouraged. The mark shows wherever the Resource appears, on the Lenses and Reports built on it and for Claude. It hides nothing and blocks nothing, and it can be taken away again. Every mark and its removal go into the Log.

*Note of 2026-10-28, on building it: the mark shows on the page of the Resource, in the panel and on the page of its Collection; the Lenses, Reports and Claude show it when they are built ([TR-SR-14](../technical/04-stacks-and-resources.md#tr-sr-14)).*

*Note of 2026-11-04: the Owner Unit and the Data Team mark it, and take the mark away, in the Danger zone of its Overview, which explains what it does first ([DEC-UX-176](../../design/principles.md#dec-ux-176)).*

<a id="fr-sr-51"></a>
### FR-SR-51 · A result shows 100 rows a page

**Status:** Implemented · **Source:** Max, 2026-10-26 ([OP-SR-07](#op-sr-07)) · **Screens:** [lens](../../design/screens/lens.html), [query](../../design/screens/query.html), [resource-preview](../../design/screens/resource-preview.html)

A preview, and the result of a query in Query, shows its rows 100 at a time, with how many rows there are in all and a way to the next and the previous page. Turning a page reads the next rows of the same run; it runs no query again ([DEC-SR-30](#dec-sr-30)).

*Note of 2026-10-29, on building part 5: built for a result in Query, from the job of its run ([TR-SR-16](../technical/04-stacks-and-resources.md#tr-sr-16)); the preview follows with its tab.*

*Note of 2026-10-31, on checking what was built: the Preview pages its result 100 rows at a time too.*

<a id="fr-sr-52"></a>
### FR-SR-52 · Data Hub finds what is Broken, and what works again

**Status:** Implemented · **Source:** [DEC-DH-67](../../overview/data-hub.md#dec-dh-67), [DEC-DH-68](../../overview/data-hub.md#dec-dh-68)

Data Hub looks for Broken assets at three moments:

1. **After every new Current Version** of a dbt project, for each Resource it withdraws or brings back ([FR-SR-34](#fr-sr-34)) and each Resource with a field removed, renamed or back ([FR-AR-12](01-artifact-registry.md#fr-ar-12)).
2. **Once a day**, for each Resource whose table is not found in BigQuery, or is found again. This also catches a table dropped outside dbt.
3. **When a run, a Pre-flight or a Preview fails** because a table or a column is not found.

For each Resource found, Data Hub takes from its database what reads it ([DEC-DH-68](../../overview/data-hub.md#dec-dh-68)) and does a dry run of each Lens, feed and query: one that fails on a missing table or column becomes Broken, with what is missing; one that was Broken and now succeeds works again. A Report follows its Lenses. A dry run reads nothing and costs nothing. Every change of state goes into the Log of the asset (`BRK-001`, `BRK-002` in the [Log catalogue](log-catalogue.md)) and into its Message ([MSG-LEN-05](message-catalogue.md#msg-len-05), [MSG-QRY-02](message-catalogue.md#msg-qry-02), [MSG-RPT-01](message-catalogue.md#msg-rpt-01)).

*Note of 2026-10-29: for Lenses, the first and third moment are built first, the second, right after a new Current Version, later ([DEC-LE-20](09-lenses.md#dec-le-20)).*

*Note of 2026-10-31: the three moments are built for Lenses and queries ([TR-SR-23](../technical/04-stacks-and-resources.md#tr-sr-23)); feeds and Reports follow them when they are built. The second moment dry-runs every Lens and query rather than first looking for the tables that are gone, which finds a missing column too. What goes missing later does not join a Message yet ([OP-SR-25](#op-sr-25)).*

<a id="fr-sr-53"></a>
### FR-SR-53 · A query that reads what no longer exists is Broken

**Status:** Implemented · **Source:** [DEC-DH-67](../../overview/data-hub.md#dec-dh-67) · **Screens:** [query](../../design/screens/query.html)

A Broken query cannot run: Run is off, and a callout on top of it names what no longer exists. It carries a red dot in the panel of Query and in the Queries of a Resource ([FR-SR-43](#fr-sr-43), [FR-SR-44](#fr-sr-44)). Who made it gets a Message ([MSG-QRY-02](message-catalogue.md#msg-qry-02)). Its SQL can still be opened, copied and changed; a change that runs makes it work again, as does the return of what it reads.

*Note of 2026-10-31: the callout names the day Data Hub found it, not the dbt run ([OP-SR-24](#op-sr-24)).*


<a id="fr-sr-54"></a>
### FR-SR-54 · The lineage of a Resource is walked one step at a time

**Status:** Implemented · **Source:** Max, 2026-10-28 · [design](../../design/principles.md#detail-page-of-a-resource) · **Screens:** [resource-lineage](../../design/screens/resource-lineage.html)

The tab Lineage shows the Resource in the middle, always, with its direct upstream and downstream models, across the dbt projects Data Hub follows ([FR-AR-08](01-artifact-registry.md#fr-ar-08)). A click on one adds its own next models beside it, a column further out. Data Hub never shows the whole lineage at once.

<a id="fr-sr-76"></a>
### FR-SR-76 · A Run that did not run says why, in place of the result

**Status:** Implemented · **Source:** Max, 2026-11-30 ([DEC-UX-373](../../design/principles.md#dec-ux-373)) · **Screens:** [query](../../design/screens/query.html)

When a User runs a query and it does not run, because the check before the run finds an error in its SQL, or a read above what runs at once, the result of the query says why instead of showing the result of the run before: the error of BigQuery with its line and a way to that line, or that it waits for the User's approval, or for the Data Team. The result of the last run stays a click away, in its history. The reason stays until the next Run. A Run that did not run is no run: its history keeps nothing of it.

**Makes easy:** seeing at once that the last Run gave nothing and why, and getting to the line that is wrong. **Makes hard:** reading the result of an older run as the answer to the SQL just changed, and copying it on.

<a id="fr-sr-77"></a>
### FR-SR-77 · Find and replace in the SQL of a query

**Status:** Implemented · **Source:** Max, 2026-12-01 ([DEC-UX-376](../../design/principles.md#dec-ux-376), [DEC-UX-378](../../design/principles.md#dec-ux-378)) · **Screens:** [query](../../design/screens/query.html)

With the cursor in the SQL of a query, the shortcut the User knows from the browser finds in the whole query, also in the lines out of view or folded away: it goes from match to match, says how many there are and which one it is on, and replaces one match or all of them, each undone in one step. Elsewhere on the page the shortcut finds in the page, as the browser does. On a query the User only reads, it finds and does not replace.

**Makes easy:** renaming a column or a CTE throughout a long query, and finding everywhere a field is used. **Makes hard:** missing a use on a folded or scrolled-away line, which the find of the browser does not see, and changing a query one may only read.

<a id="fr-sr-78"></a>
### FR-SR-78 · A link opens the quick window searching

**Status:** Implemented · **Source:** Max, 2026-12-02 ([DEC-UX-379](../../design/principles.md#dec-ux-379)) · **Screens:** [query](../../design/screens/query.html)

A link to any page of Data Hub can ask the quick window to search: the page opens, then the quick window with the words of the link typed in and what it finds, also after signing in first. It does nothing by itself; the User does a row. Once open, the link's request is gone from the address, so that reloading or going back does not open it again.

**Makes easy:** reaching anything in Data Hub from a link in a document, a Message or Slack, or from a search engine of the browser, in a few words. **Makes hard:** a link that does something in Data Hub without the User choosing it, and a window that keeps opening on every reload.

<a id="fr-sr-79"></a>
### FR-SR-79 · A query reads its Resources through Source CTEs

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-51](#dec-sr-51), [DEC-UX-443](../../design/principles.md#dec-ux-443)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

Each Resource of a query is a Source CTE that Data Hub writes before the SQL of the query, with what the query reads of it: its fields ([FR-SR-80](#fr-sr-80)), its Filter ([FR-SR-81](#fr-sr-81)) and whether it reads rows or totals ([FR-SR-82](#fr-sr-82)). The SQL of the query, typed as today, reads the Source CTEs by their names, never the Key of a table: it is the only SQL its User writes, and its line 1 is their first line. A Source CTE gives only what the Clearances of whoever runs the query give ([FR-PL-23](12-permissions-and-library-cards.md#fr-pl-23)), worked out by the one function of Clearance ([DEC-PL-24](12-permissions-and-library-cards.md#dec-pl-24)). A Resource added to the query comes in as a Source CTE; taking it out takes its Source CTE out. A table outside Data Hub, for a User with `queries.outside`, still comes in as a CTE in the SQL, and reads past every Clearance ([DEC-PL-09](12-permissions-and-library-cards.md#dec-pl-09)).

**Makes easy:** seeing at the top of a query what it reads of each Resource, written for its User.
**Makes hard:** reading a Resource past its Clearances by naming its table.

*Note of 2026-12-11: query reads every query and Lens through Source CTEs, as [TR-SR-56](../technical/04-stacks-and-resources.md#tr-sr-56) to [TR-SR-61](../technical/04-stacks-and-resources.md#tr-sr-61), queries of before converted as they are read ([TR-SR-58](../technical/04-stacks-and-resources.md#tr-sr-58)); the editor shows only the SQL of the User until the screen query-sources is built.*

*Note of 2026-12-11: the screen query-sources is built in the web app: each Source CTE is a line at the top of the SQL editor, folded by default, with Add a Resource as the last line and line 1 the User's first. The rest of the line "Reads only" stays on a row of its own above the lines ([OP-UX-178](../../design/principles.md#op-ux-178)).*

*Note of 2026-12-12: the row of its own above the lines is gone ([DEC-UX-454](../../design/principles.md#dec-ux-454), [TR-SR-71](../technical/04-stacks-and-resources.md#tr-sr-71)): the Lenses on its Resources stand in the row of the title, and for a User with `queries.outside` Add a Resource opens a list with A Resource, Find a table and the tables outside Data Hub the query reads; what the build chose beyond the drawing is open as [OP-UX-191](../../design/principles.md#op-ux-191).*

*Note of 2026-12-12: a Source CTE also reads the pseudo-columns of the partitioning of its table, `_PARTITIONTIME` and `_PARTITIONDATE`, as they are whatever the Clearance, where the SQL names them ([DEC-SR-59](#dec-sr-59), [TR-SR-74](../technical/04-stacks-and-resources.md#tr-sr-74), [OP-SR-38](#op-sr-38)).*

<a id="fr-sr-80"></a>
### FR-SR-80 · A Source CTE chooses its fields, each personal one in a form

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-53](#dec-sr-53), [DEC-UX-444](../../design/principles.md#dec-ux-444)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

A Source CTE reads the fields its User chooses, from those their Clearances give them; a field Not Offered is not there, and one not cleared for them shows greyed, with why. A field of a personal Classification is asked in a form: as is, masked or hashed, or left out, starting at the most open the User may see. The User may lower it, never raise it above what they may see. What a Source CTE asks is what the query asks of whoever runs it ([FR-SR-83](#fr-sr-83)).

**Makes easy:** lowering a personal field so that colleagues who see less can run the query.
**Makes hard:** a query that asks more than its maker sees; a personal field reaching a result without anyone choosing its form.

*Note of 2026-12-11: a Source CTE keeps a form per field ([TR-SR-57](../technical/04-stacks-and-resources.md#tr-sr-57)); until the fields are chosen in the editor, they follow the SQL ([OP-SR-29](#op-sr-29)).*

*Note of 2026-12-11: the line of a Resource shows its fields as words, and a personal field its form, a word that opens the list of as is, masked and hashed, each with its example, a form above what the User may see greyed with why; lowering it is kept at once. Ticking fields, leave it out, and a field not cleared greyed in that list wait on [OP-SR-29](#op-sr-29), as query works the fields out from the SQL.*

*Note of 2026-12-12: built as [DEC-SR-57](#dec-sr-57) decided. The word field at the end of the fields opens every field the User is offered, to tick or untick, a field not cleared for them greyed with why: none of their Clearances gives it, a Clearance blocks it, or it is not on every row the line reads; a field Not Offered is not there. A tick asks the field in the most open form the User gets; the form of a personal field offers Leave it out; the last field of a line stays. The first tick or leave it out makes the fields the User's choice, kept with the query as `chosen` and no longer following the SQL ([TR-SR-68](../technical/04-stacks-and-resources.md#tr-sr-68)); until then a field the SQL names is asked as it is.*

<a id="fr-sr-81"></a>
### FR-SR-81 · The Filter of a Source CTE is a Row filter, with Parameters and days counted from today

**Status:** Specified · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-UX-445](../../design/principles.md#dec-ux-445)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

A Source CTE filters its rows with the Row filter, one condition a line, read as a sentence: its recent partitions to start with, as a new query has them today ([FR-SR-59](#fr-sr-59)), then values. A condition may compare with a Parameter of the query, or with a day counted from today, such as 90 days ago. A Parameter says in which Filter it is used. Who can run the query is read from these conditions ([FR-SR-83](#fr-sr-83)).

**Makes easy:** filtering a Resource at its source, readable without SQL, with a Parameter of the query in it.
**Makes hard:** a first run that reads every partition of a Resource; a filter only the SQL knows of, which then counts for nothing in who can run it.

*Note of 2026-12-11: the line of a Resource shows its Filter as the Row filter, changed there and kept on the query, with values typed or picked as on the Row filter of a Resource. A Parameter and a day counted from today as values are not built yet: the Source CTE, how query writes it and the Row filter need them first.*

*Note of 2026-12-12: still not built: how a User picks either value is not drawn ([OP-UX-186](../../design/principles.md#op-ux-186)), and what such a condition means for who can run, and when a day is counted, waits on [OP-SR-37](#op-sr-37).*

*Note of 2026-12-12, later: built ([TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77)): a condition compares with a Parameter or a day counted from today, kept on the query and turned into the plain value of each run before every check and run ([DEC-SR-62](#dec-sr-62)); who can run is read from those values; a new line starts with its recent partitions in its Filter; the line shows both values as tokens, removable with their condition, and the tile of a Parameter says in which Filter it is used. Not built yet, so still Specified: picking either value on the line, drawn in [query-sources](../../design/screens/query-sources.html) for Max ([DEC-UX-463](../../design/principles.md#dec-ux-463), [OP-UX-199](../../design/principles.md#op-ux-199)). Until then a day counted from today comes only with a new line, and either value through the API of query.*

<a id="fr-sr-82"></a>
### FR-SR-82 · A Source CTE reads rows or totals

**Status:** Specified · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-PL-23](12-permissions-and-library-cards.md#dec-pl-23), [DEC-SR-52](#dec-sr-52), [DEC-UX-448](../../design/principles.md#dec-ux-448)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

A Source CTE reads rows, or totals. In totals it names the fields to group by and the measures per field, each named for the SQL, within what the line in totals of its User allows ([FR-PL-24](12-permissions-and-library-cards.md#fr-pl-24)), and says the smallest group, as its Clearance sets it. For a User who sees the Resource only in totals, rows is not offered, with why. A personal field in a measure carries no form: only a number leaves the Source CTE, counted on the real value inside it. Only the Source CTE makes totals: a `count(*)` in the SQL makes none. Groups under the smallest group are left out, and the result says how many.

**Makes easy:** a team counting in a query of its own what it may not read row by row.
**Makes hard:** reading single rows through totals that the SQL works out from rows.

*Note of 2026-12-11: the line of a Resource shows rows or totals, Group by and Measures in words, read only, and for a User who sees the Resource only in totals that rows is not theirs, with why; changing it waits on [OP-UX-177](../../design/principles.md#op-ux-177).*

*Note of 2026-12-12: a Source CTE in totals may also count rows and group a date field per day, week or month ([DEC-SR-58](#dec-sr-58)); how the Aggregate is changed on the line is decided as [DEC-UX-453](../../design/principles.md#dec-ux-453), to be drawn before it is built.*

*Note of 2026-12-12: drawn in [query-sources](../../design/screens/query-sources.html) (`?q=sofie-field`, `?q=sofie-measure`, `?q=totals`); what the drawing chose beyond [DEC-UX-453](../../design/principles.md#dec-ux-453) is open as [OP-UX-181](../../design/principles.md#op-ux-181).*

*Note of 2026-12-12: built as [DEC-UX-453](../../design/principles.md#dec-ux-453) and [DEC-SR-58](#dec-sr-58) decided ([TR-SR-69](../technical/04-stacks-and-resources.md#tr-sr-69), [TR-SR-70](../technical/04-stacks-and-resources.md#tr-sr-70)): the line changes rows to totals and back, and Group by and Measures with "field" and "measure"; what the build chose beyond the drawing is open as [OP-UX-189](../../design/principles.md#op-ux-189) and [OP-UX-190](../../design/principles.md#op-ux-190). It stays Specified: the result does not say yet how many groups under the smallest group were left out.*

<a id="fr-sr-83"></a>
### FR-SR-83 · A query runs whole or not at all, and says why

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-52](#dec-sr-52), [DEC-UX-447](../../design/principles.md#dec-ux-447)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

A query or a Lens runs only when the Clearances of whoever runs it give every row and field what its Source CTEs ask. Data Hub checks it before every run, by reading the conditions of the Source CTEs, never by counting rows; a condition written in the SQL counts for nothing. Rows someone does not see at all come into the Source CTE as a fixed condition, from their Clearance. A query that does not run for its User shows as a Broken query: it names the field that asks more than they see now, offers to lower it, and Run is off. It is never lowered for them, as that would change what it answers.

**Makes easy:** trusting that an answer is the whole answer, the same for everyone who can run it.
**Makes hard:** an answer that silently leaves out what its runner may not see; a query that changes what it answers when its maker's Clearances change.

*Note of 2026-12-11: the check before every Pre-flight and run is built as [TR-SR-61](../technical/04-stacks-and-resources.md#tr-sr-61), and the callout of the web app names the field and the form its runner gets; offering to lower it follows with the screen query-sources.*

*Note of 2026-12-11: built with the screen query-sources: the callout of a Broken query offers Lower it to the form its runner gets, applied in one click, the form word of the field carries a warning, and the bar names the field with the same way to lower it. When it stopped running and what changed is not said ([OP-UX-179](../../design/principles.md#op-ux-179)).*

*Note of 2026-12-12: a personal field a Source CTE in totals groups by is lowered as a field of rows is; a date grouped per a period is read as it is inside the Source CTE, and only its period leaves ([TR-SR-69](../technical/04-stacks-and-resources.md#tr-sr-69)).*

<a id="fr-sr-84"></a>
### FR-SR-84 · Runnable by says who of a Group can run a query

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-53](#dec-sr-53), [DEC-UX-446](../../design/principles.md#dec-ux-446)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

From the quick window, Runnable by opens a slide-in: a Group is picked, and it says how many of its members can run the query as it stands, who cannot and what each of them gets, without the Clearance that holds them back. It offers the lowering that would let them all run, applied in one click, with the sentence that its User too then gets the field in that form. A Lens made from the query runs under the same rule.

**Makes easy:** making a query a whole team can run, before sharing it in a Project or making it a Lens.
**Makes hard:** learning the Clearances of a colleague, such as being among the Externals, through a query.

*Note of 2026-12-11: not built with the screen query-sources: it needs the members of a Group from identity, what the Clearances give each of them from catalogue, and a way in query to work it out, none of which exist yet.*

*Note of 2026-12-12: built as drawn, from the quick window: identity gives the members of a Group ([TR-SR-64](../technical/04-stacks-and-resources.md#tr-sr-64)), catalogue what each of them gets ([TR-SR-65](../technical/04-stacks-and-resources.md#tr-sr-65)), and query checks each as a run is checked, naming no Clearance ([TR-SR-66](../technical/04-stacks-and-resources.md#tr-sr-66)). The lowering is offered as drawn, for one field of one line of a query the User writes; when more must be lowered it waits on [OP-UX-184](../../design/principles.md#op-ux-184), so it stays Specified. Which Groups it offers is [OP-UX-185](../../design/principles.md#op-ux-185), who counts as a member [OP-SR-36](#op-sr-36).*

*Note of 2026-12-12: built in full with [DEC-UX-462](../../design/principles.md#dec-ux-462), so Implemented: several fields are lowered in one sentence and one button, Lower them; where no lowering lets every member run, and on a query the User does not write, it says so without a button; it offers the Groups the User is in and those they manage, and every Group to the Data Team ([TR-SR-75](../technical/04-stacks-and-resources.md#tr-sr-75)). Who counts as a member stays as built ([DEC-SR-61](#dec-sr-61)). What the drawing does not say is built as [OP-UX-195](../../design/principles.md#op-ux-195).*

<a id="fr-sr-85"></a>
### FR-SR-85 · Show SQL shows what Data Hub sends to BigQuery

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-UX-446](../../design/principles.md#dec-ux-446)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

From the quick window, Show SQL opens a slide-in with the SQL that runs, read only: the Source CTEs Data Hub writes for its User, then the SQL of the query, with two columns of line numbers, BigQuery's and the User's. A form with a row condition shows as its condition per row.

**Makes easy:** a power user checking exactly what runs, and copying it.
**Makes hard:** a query whose real SQL nobody can see; changing what Data Hub writes by hand.

*Note of 2026-12-11: query gives that SQL as [TR-SR-63](../technical/04-stacks-and-resources.md#tr-sr-63); the slide-in follows with the screen query-sources.*

*Note of 2026-12-11: built with the screen query-sources: Show SQL in the quick window opens the slide-in, read only, with both columns of line numbers and Copy; a query that does not run for its User says why in place of the SQL.*

<a id="fr-sr-86"></a>
### FR-SR-86 · An error shows on the line the User wrote

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-UX-447](../../design/principles.md#dec-ux-447)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

An error is caught before a run, so the last result stays and Run is off. An error in the SQL of the User, from the Pre-flight, is marked on its word and said in the bar at the foot of the query, with the User's line number, BigQuery's less the lines of the Source CTEs, and BigQuery's message after it. A field the SQL reads that its Source CTE does not choose offers to add it there. An error in a Source CTE, found by Data Hub, shows on the line of its Resource, unfolded, in one sentence with how to put it right, and in the bar. A run that fails at BigQuery anyway shows as today ([FR-SR-76](#fr-sr-76)).

**Makes easy:** finding an error on the line one wrote, and the one-click fix for a field not chosen.
**Makes hard:** line numbers that point into SQL the User never wrote; losing the last result to a typo.

*Note of 2026-12-11: BigQuery's line numbers come back as the User's ([TR-SR-60](../technical/04-stacks-and-resources.md#tr-sr-60)), which the editor marks as before; offering to add a field and the error on the line of a Source CTE follow with the screen query-sources.*

*Note of 2026-12-11: an error in a Source CTE now unfolds its line and shows there in one sentence, with a tag on the folded line, and in the bar. Offering to add a field the SQL reads waits on [OP-SR-29](#op-sr-29): as long as query works the fields out from the SQL, there is no field the line does not choose.*

*Note of 2026-12-12: once the User chose the fields of a line ([DEC-SR-57](#dec-sr-57)), a field the SQL reads that the line does not choose is named by the Pre-flight with its place on the lines of the User ([TR-SR-68](../technical/04-stacks-and-resources.md#tr-sr-68)): the editor marks its word, the bar says "Line 2: opted_in is not among the fields of Credit lead funnel." with Add it to its line and BigQuery's words small after it, and the reason a Run did not run offers it too. Add it to its line asks it in the most open form the User gets; a field not cleared for them is said without it. The word BigQuery refuses is now marked in the editor for every error it places on the lines of the User.*

<a id="fr-sr-87"></a>
### FR-SR-87 · A result of before shows only to whoever could run that run now

**Status:** Implemented · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-54](#dec-sr-54), [DEC-UX-449](../../design/principles.md#dec-ux-449)) · **Screens:** [query-sources](../../design/screens/query-sources.html)

A result kept from an earlier run, in the History of the User, on the run of a colleague in a Project, and later on a Lens, shows its rows only when the Clearances of whoever opens it give everything that run asked: the check of [FR-SR-83](#fr-sr-83), on what that run asked. Otherwise the run stays listed, with when, who ran it, its SQL and its values, and says why its rows are not shown; they come back once the Clearances give it again, while BigQuery keeps the result.

**Makes easy:** History and Projects working as before for everyone whose Clearances did not change.
**Makes hard:** reading, through a colleague's run or one's own of this morning, what one's Clearances do not give now.

*Note of 2026-12-11: query keeps what each run asked and shows its rows only so, as [TR-SR-62](../technical/04-stacks-and-resources.md#tr-sr-62); the run saying why in History follows with the screen query-sources.*

*Note of 2026-12-11: built with the screen query-sources: a result whose rows are not shown says in one line what that run asked more than its User sees now, in the query and in its preview. History says so in quiet words only for a run whose rows were asked in that visit: for every run it needs the list of runs from query to say it.*

*Note of 2026-12-12: the list of runs now says it for every run of its User ([TR-SR-67](../technical/04-stacks-and-resources.md#tr-sr-67)), and History shows it as drawn, after the time of the run, with the eye crossed out, before its rows are asked. The rows of a run open only to who ran it, so a colleague in a Project sees none of them; a Lens keeps no runs to open yet.*

## Log Catalogue

The first draft of the Log Catalogue started on this page. Because it spans all domains, it now lives in its own file: [Log catalogue](log-catalogue.md).

## Search

| What | How | When |
| --- | --- | --- |
| Word search | Full-text search in Postgres, with the English configuration and `unaccent` | Now |
| Typos and half-remembered names | Trigrams in Postgres (`pg_trgm`) | Now |
| Search by meaning, also for Claude | Embeddings with pgvector | Later |

## Edge cases

<a id="ec-sr-01"></a>
### EC-SR-01 · The view is not (yet) in the Artifacts

**Status:** Withdrawn

The Registration is refused. After the next prod run, the Data Admin can try again.

*Withdrawn on 2026-10-19: a Registration starts from the Artifacts themselves, so this cannot happen any more ([FR-SR-32](#fr-sr-32)).*

<a id="ec-sr-02"></a>
### EC-SR-02 · A registered view disappears from the Artifacts

**Status:** Withdrawn

The Resource gets a Log Entry and is flagged as missing. It is not deregistered automatically; the Data Admin decides.

*Withdrawn on 2026-10-19: replaced by [FR-SR-34](#fr-sr-34): the Resource is withdrawn and held, and comes back when its exposure does.*

<a id="ec-sr-03"></a>
### EC-SR-03 · A view is renamed in BigQuery

**Status:** Specified · **Source:** Max, 2026-10-28 ([OP-SR-09](#op-sr-09))

The Data Admin links the new full name to the existing Resource, so that it keeps its ID, Log and Confirmations.

*Note of 2026-10-19: with Registration through exposures, the Resource of the old name is withdrawn and the new name becomes a new Resource without Collection ([FR-SR-34](#fr-sr-34), [FR-SR-35](#fr-sr-35)); linking the two is still to be built.*

<a id="ec-sr-04"></a>
### EC-SR-04 · A second Stack is added

**Status:** Withdrawn

The service account of Data Hub gets read access to it, via Terraform. After that, views from that Stack can be registered like any other.

*Withdrawn on 2026-10-19: a Resource no longer has to be in a Stack ([DEC-SR-23](#dec-sr-23)); reading its data is [OP-SR-10](#op-sr-10).*

<a id="ec-sr-05"></a>
### EC-SR-05 · A table read through a view requires a filter that the view does not name

**Status:** Implemented · **Source:** Max, 2026-11-18, a query of a view of `colleciones_dbt` whose Pre-flight failed

A query reads a view whose tables beneath require a filter on their partition column, such as the views over the atomic events of Snowplow. Its own SQL filters on that column, so BigQuery would run it; but to learn which tables the view reads, Data Hub looks at the view as a whole, without that filter, and BigQuery refuses that look. Data Hub then looks again with an empty filter on the column BigQuery names, one column at a time, so the Pre-flight still knows what the query reads. When even that does not tell, the Pre-flight says that Data Hub cannot tell which tables the view reads, with what BigQuery said, and the query does not run: never an error of the service that leaves the screen waiting ([TR-SR-15](../technical/04-stacks-and-resources.md#tr-sr-15)).

**Makes easy:** querying a view over tables that guard their partitions, as the SQL already filters as it should.
**Makes hard:** a query that reads tables Data Hub could not check.

<a id="ec-sr-06"></a>
### EC-SR-06 · The Clearances of a User change while a query is open

**Status:** Specified · **Source:** prototype 3 of Clearance, designed with Max and agreed on 2026-12-11 ([DEC-SR-52](#dec-sr-52), [DEC-SR-54](#dec-sr-54))

Who can run a query is checked at every run, from the Clearances at that moment, not from those of the Pre-flight shown before: a query that ran this morning may not run this afternoon, and says why ([FR-SR-83](#fr-sr-83)). A run that is under way when they change finishes; its result shows only if the check of a result of before passes when it is shown ([FR-SR-87](#fr-sr-87)).

## Out of scope

How the Level evolves after Registration ([Maturity and release](06-maturity-and-release.md)), managing Collections ([Collections](03-collections.md)), the Message Centre and notifications ([Log and notifications](07-log-and-notifications.md)), fetching and comparing the Artifacts ([Artifact registry](01-artifact-registry.md)), and working out conversations and their notifications ([Conversations](14-conversations.md)).

## Open points

- [x] <a id="op-sr-01"></a>**OP-SR-01** · Agree a convention for the Display Names of Resources. *Note of 2026-10-19: the Display Name is the `label` of the exposure ([DEC-SR-24](#dec-sr-24)), so the convention applies to those labels.* *Decided on 2026-10-28, by Max: agreed; the convention for Display Names is the one for the `label` of an exposure ([DEC-SR-24](#dec-sr-24)).*
- [ ] <a id="op-sr-02"></a>**OP-SR-02** · Complete the [Log catalogue](log-catalogue.md), with the Log IDs from the other domains.
- [x] <a id="op-sr-03"></a>**OP-SR-03** · Work out what happens to Lenses and Reports when their Resource is deregistered. *Decided on 2026-10-28, by Max: they become Broken until it comes back ([DEC-DH-67](../../overview/data-hub.md#dec-dh-67), [FR-SR-52](#fr-sr-52)).*
- [x] <a id="op-sr-04"></a>**OP-SR-04** · Work out the Message Centre of the Data Admins in the domain [Log and notifications](07-log-and-notifications.md). *Done on 2026-10-28, by Max: covered by the one Message Centre of every User ([DEC-UX-29](../../design/principles.md#dec-ux-29)) and the Message "A new Resource waits for a Collection" to the Data Team on every Registration ([FR-SR-10](#fr-sr-10)).*
- [x] <a id="op-sr-05"></a>**OP-SR-05** · Later: work out whether an Owner can unpublish a Resource, and what then happens to the Lenses and Reports of colleagues that depend on it. *Decided on 2026-10-26, by Max: an Owner cannot unpublish; a Resource can be marked deprecated instead ([DEC-SR-28](#dec-sr-28), [FR-SR-50](#fr-sr-50)).*
- [x] <a id="op-sr-06"></a>**OP-SR-06** · Work out how Resources are read, found, described and commented on.
- [x] <a id="op-sr-07"></a>**OP-SR-07** · Decide the limit on scanned bytes and the number of rows in the Preview. *Note of 2026-10-22: decide together with the thresholds X and Y of the Pre-flight ([FR-SR-37](#fr-sr-37)).* *Note of 2026-10-23: and the two thresholds that check the making of a Lens ([FR-LE-08](09-lenses.md#fr-le-08)).* *Decided on 2026-10-26, by Max: 100 MB, 1 GB and pages of 100 rows ([DEC-SR-29](#dec-sr-29), [DEC-SR-30](#dec-sr-30)).*
- [x] <a id="op-sr-08"></a>**OP-SR-08** · Later: query history in Data Hub, and the Usage tab. *Note of 2026-10-22: the Query Log keeps every query ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)); the Usage tab remains open.* *Note of 2026-10-23: a history per User ([FR-SR-43](#fr-sr-43)) and per Resource ([FR-SR-44](#fr-sr-44)) are proposed.* *Note of 2026-10-28: the Usage tab is usage reporting, which is not part of v1 ([DEC-DH-75](../../overview/data-hub.md#dec-dh-75)); the history of queries stays.* *Done on 2026-10-28, by Max: the history of queries is specified per User ([FR-SR-43](#fr-sr-43)) and per Resource ([FR-SR-44](#fr-sr-44)); the Usage tab is not in v1 ([DEC-DH-75](../../overview/data-hub.md#dec-dh-75)).*
- [x] <a id="op-sr-09"></a>**OP-SR-09** · Confirm or adjust the edge cases above. *Decided on 2026-10-28, by Max: confirmed; [EC-SR-03](#ec-sr-03) is Specified, the others were already withdrawn.*
- [x] <a id="op-sr-10"></a>**OP-SR-10** · Decide how Data Hub reads the data of Resources outside the Stacks, for the Preview and for queries: read access for its service account on those datasets, or the tables of Resources always in a Stack after all ([DEC-SR-23](#dec-sr-23)). *Raised on 2026-10-19.* *Decided on 2026-10-26, by Max: Data Hub reads every table in the projects it follows ([DEC-SR-32](#dec-sr-32)).*
- [x] <a id="op-sr-11"></a>**OP-SR-11** · Decide whether the page of a Resource gets a Query tab with SQL. Max asked on 2026-10-23 for a preview and a query on the page of a Resource. [FR-SR-25](#fr-sr-25) keeps a query builder out of the interface, and [FR-SR-26](#fr-sr-26) sends free SQL through Claude. The [Preview](../../design/principles.md#preview) stays within that: Parameters, no SQL. A Query tab was designed first, as a proposal: SQL on this Resource, with the Pre-flight and its thresholds. Decide which of the two, and if the Query tab: for whom, and whether it replaces or joins free SQL through Claude. *Raised on 2026-10-23.* *Decided on 2026-10-23: SQL comes into the interface, in a section Query of its own rather than a tab of a Resource ([DEC-UX-17](../../design/principles.md#dec-ux-17), [FR-SR-41](#fr-sr-41)); Claude stays the other way.*
- [x] <a id="op-sr-12"></a>**OP-SR-12** · Decide how Data Hub finds the partition and cluster columns of a Resource. A Resource is a view in the Stacks: it has no partitions of its own, and a filter on it reads fewer partitions of the table beneath only when the view passes the partition column through unchanged. Proposal: take `partition_by`, `cluster_by` and `require_partition_filter` from the dbt manifest of the model beneath the view, through the lineage, and the size and the number of partitions from BigQuery; when the view derives the column, say so instead of promising savings. *Raised on 2026-10-23.* *Note of 2026-10-25: the Data Admin confirms them when adding the Resource, and sets what cannot be derived ([FR-CO-34](03-collections.md#fr-co-34)).* *Decided on 2026-10-28, by Max: as proposed ([DEC-SR-34](#dec-sr-34)).*
- [x] <a id="op-sr-13"></a>**OP-SR-13** · Decide who sees the queries of others: on a Resource ([FR-SR-44](#fr-sr-44)) and under "All" in the panel of Query ([FR-SR-43](#fr-sr-43)). *Note of 2026-10-23: "All" in the panel is for the Data Team only ([DEC-UX-20](../../design/principles.md#dec-ux-20)); what remains is the tab Queries of a Resource, where the same rule would show a colleague only their own queries and the numbers.* The Query Log is readable only by the Data Team and whoever ran a query ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). Max asked on 2026-10-23 for an "All" in the panel of Query, next to your own. Proposal: every User sees the queries of others on what they may see, with who, when, how and what it read, but not their SQL. *Raised on 2026-10-23.* *Decided on 2026-10-26, by Max: everyone sees who, when, how and what it read; the SQL shows to its author, the Owner Unit of the Resource and the Data Team ([DEC-SR-31](#dec-sr-31)).*
- [ ] <a id="op-sr-14"></a>**OP-SR-14** · Work out what follows "Make it an anomaly" on a Signal ([FR-SR-30](#fr-sr-30)): how the Anomaly shows on the Resource Card and in its History ([FR-RC-04](05-resource-card.md#fr-rc-04), [FR-RC-05](05-resource-card.md#fr-rc-05)), who resolves it, and when it is closed. The link is in the Messages on a Resource; what it leads to is not designed. *Raised on 2026-10-24, while checking the screens against the requirements.* *Could, not in v1: set on 2026-10-28, by Max; making a Signal an Anomaly is left out of version 1 ([FR-SR-30](#fr-sr-30)).*
- [x] <a id="op-sr-15"></a>**OP-SR-15** · Decide how the Pre-flight treats a query without a partition filter on a Resource that requires one ([FR-CO-34](03-collections.md#fr-co-34)): BigQuery refuses such a query when the table beneath requires it, and the Data Admin can require it in Data Hub too. Proposal: the Pre-flight blocks it, names the partition column, and offers to add the filter, instead of the warning of [FR-SR-40](#fr-sr-40). *Raised on 2026-10-25, while designing how a Resource is stored.* *Decided on 2026-10-28, by Max: as proposed ([DEC-SR-35](#dec-sr-35)).*
- [x] <a id="op-sr-16"></a>**OP-SR-16** · Work out what marking a Resource deprecated holds ([FR-SR-50](#fr-sr-50)): whether it asks for a reason and what to use instead, how it shows in search, on a Lens and for Claude, and whether a new Lens can still be built on it. Proposal: a reason is asked, what to use instead is optional; a label next to the Level, wherever the Level shows; a new Lens on it is possible, with a warning. *Raised on 2026-10-26, in the review of Max.* *Decided on 2026-10-28, by Max, with the design: a reason, what to use instead, the chip wherever the Level shows, and a new Lens with a warning ([DEC-UX-101](../../design/principles.md#dec-ux-101)).*
- [x] <a id="op-sr-17"></a>**OP-SR-17** · Work out the Request to run a query above 1 GB ([DEC-SR-29](#dec-sr-29)): what accepting it allows, one run or the query as it is, and for how long; whether a change to its SQL needs a new Request; and its timeout, as for a Lens ([OP-LE-10](09-lenses.md#op-le-10)). The Message Catalogue has the Request ([MSG-QRY-01](message-catalogue.md#msg-qry-01)) and its decision ([MSG-CNV-05](message-catalogue.md#msg-cnv-05)). *Raised on 2026-10-28, while making the Message Catalogue.* *Decided on 2026-10-28, by Max: accepting lets that User run that query above the limit ([DEC-SR-36](#dec-sr-36)).*
- [x] <a id="op-sr-18"></a>**OP-SR-18** · The tabs of a Resource: [FR-SR-24](#fr-sr-24) still names the tabs EDA and Conversations and a History filterable by kind of Log Entry, and [FR-SR-44](#fr-sr-44) a Query ID on every row, as does the subsection [Queries](../../design/principles.md#queries) of the design, with how many queries filter on the partition column and Claude as a way a query ran. The tabs are Overview, Columns, Lineage, History and Preview, and History is one row per query, without its Query ID ([DEC-UX-90](../../design/principles.md#dec-ux-90), [resource-history](../../design/screens/resource-history.html)). Proposal: FR-SR-24, FR-SR-44 and the subsection Queries follow DEC-UX-90 and the screen. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-28, by Max: as proposed.*
- [x] <a id="op-sr-19"></a>**OP-SR-19** · The second note of [FR-SR-49](#fr-sr-49) says publishing is possible once a Business Description covers every column dbt does not describe, through [FR-MR-13](06-maturity-and-release.md#fr-mr-13), which is withdrawn: a Resource without its descriptions from dbt cannot be published ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)). Proposal: a note that DEC-MR-10 replaces it. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-28, by Max: as proposed.*
- [x] <a id="op-sr-20"></a>**OP-SR-20** · [FR-SR-42](#fr-sr-42) has the editor suggest the Resources the User may see, while a query reads only its own Resources and the editor suggests only theirs ([DEC-UX-73](../../design/principles.md#dec-ux-73)). Proposal: FR-SR-42 follows DEC-UX-73. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-29, by Max: as proposed; the suggestion that is selected also shows the type of its field and its descriptions ([DEC-UX-115](../../design/principles.md#dec-ux-115)).*
- [x] <a id="op-sr-21"></a>**OP-SR-21** · [FR-SR-47](#fr-sr-47) shows each Lens with its use, [query-new](../../design/screens/query-new.html) shows how often each was used this month, and the tab About of [lens](../../design/screens/lens.html) how many people ran it; usage reporting is not part of v1 ([DEC-DH-75](../../overview/data-hub.md#dec-dh-75)). Proposal: no count of use or of colleagues in v1. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-29, by Max: no count of use on the Lenses of a new query nor on the tab About of a Lens; the numbers on top of the tab History of a Resource stay, as they count its own list ([OP-SR-18](#op-sr-18)).*
- [x] <a id="op-sr-22"></a>**OP-SR-22** · Where the values of a choice in a Preview come from ([FR-SR-38](#fr-sr-38)): reading them is a query of its own. Proposal: a choice lists at most 100 values of its column, read from the partitions the preview reads in one small query that passes the Pre-flight and goes into the Query Log; the partition column offers the last 1, 4 or 12 of its unit. *Raised on 2026-10-28, while proposing part 5 of the [build order](../../design/build-order.md).* *Decided on 2026-10-29, by Max: as proposed ([DEC-SR-37](#dec-sr-37)).*
- [x] <a id="op-sr-23"></a>**OP-SR-23** · [FR-SR-40](#fr-sr-40) has the Pre-flight say per Resource how many of its partitions a query reads. A dry run of BigQuery says what the whole query reads, and at most how many partitions in all; it does not say it per table, and the filters of a query cannot be taken apart to ask it per Resource. Proposal: the Pre-flight shows the partitions of the whole query where BigQuery gives them, and through which column when one Resource is partitioned, as built; the number per Resource and of how many is left out. *Raised on 2026-10-29, while building part 5 of the [build order](../../design/build-order.md).* *Decided on 2026-10-29, by Max: as proposed, the total only ([DEC-SR-38](#dec-sr-38)).*
- [ ] <a id="op-sr-24"></a>**OP-SR-24** · [DEC-UX-160](../../design/principles.md#dec-ux-160) has the callout of a Broken query name what no longer exists "since which dbt run". query knows the day it found it: after a new Current Version that is the day of the dbt run, but the daily check and a failed Pre-flight find it on their own day, and a table dropped outside dbt has no dbt run at all. Proposal: the callout and the Message name the day Data Hub found it, as the Broken Lens does ([FR-LE-17](09-lenses.md#fr-le-17)); this is built so. *Raised on 2026-10-31, while building [FR-SR-53](#fr-sr-53).*
- [ ] <a id="op-sr-25"></a>**OP-SR-25** · The Messages on a Broken query and Lens ([MSG-QRY-02](message-catalogue.md#msg-qry-02), [MSG-LEN-05](message-catalogue.md#msg-len-05)) say "what goes missing later joins it", and their parameter `missing` is a list. A Broken query or Lens keeps only the first thing it found missing, as BigQuery names one per dry run, and its Message names that one; a column comes with every Resource the query reads, as BigQuery does not say of which. Proposal: keep one per Message as built, and drop "what goes missing later joins it" from both; or, to keep it, dry-run again after removing what was found, which BigQuery does not offer for a column. *Raised on 2026-10-31, while building [FR-SR-52](#fr-sr-52).*
- [x] <a id="op-sr-26"></a>**OP-SR-26** · **Existing queries, once Clearance starts for a Collection.** A query of today reads the Key of a table, in the CTE Data Hub wrote for it ([FR-SR-59](#fr-sr-59)); once Clearance starts for its Collection ([DEC-PL-25](12-permissions-and-library-cards.md#dec-pl-25)), such a query would read past its Clearances. [DEC-PL-25](12-permissions-and-library-cards.md#dec-pl-25) says that existing queries follow later. Proposal: a query that reads the Key of a Resource whose Collection has Clearance no longer runs, and shows as a Broken query that offers to turn that CTE into a Source CTE, keeping its fields, and its filter where the Row filter can say it. To decide before Clearance starts for any Collection. *Raised on 2026-12-11, in the takeover of prototype 3 of Clearance.* *Decided on 2026-12-11 as [DEC-SR-55](#dec-sr-55) and [DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32), by Max.*
- [x] <a id="op-sr-27"></a>**OP-SR-27** · **Which queries read through Source CTEs.** Every query from the release that brings them, or only those on Resources of a Collection where Clearance has started ([DEC-PL-25](12-permissions-and-library-cards.md#dec-pl-25))? Proposal: every query, so that there is one way to query; the Source CTE of a Resource whose Collection has no Clearance yet gives what a colleague sees of it today. *Raised on 2026-12-11, in the takeover of prototype 3 of Clearance.* *Decided on 2026-12-11 as [DEC-SR-56](#dec-sr-56), by Max: "all".*
- [x] <a id="op-sr-28"></a>**OP-SR-28** · **The filter of a converted query stays in its SQL.** [DEC-SR-55](#dec-sr-55) turns the filter of a CTE Data Hub wrote into the Filter of its Source CTE where the Row filter can say it. The conversion keeps every filter in the SQL, as SQL, and its Source CTE reads every row ([TR-SR-58](../technical/04-stacks-and-resources.md#tr-sr-58)): the filter Data Hub wrote is on days counted from today, which the Row filter of the contracts cannot say yet ([FR-SR-81](#fr-sr-81)), and while every field is `common` ([DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32)) it changes nothing in who can run it; BigQuery still reads only the partitions the SQL filters on. Proposal: keep so until the Filter of [FR-SR-81](#fr-sr-81) is built, then move into it the filters it can say. *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-29"></a>**OP-SR-29** · **The fields of a Source CTE follow its SQL until the User chooses them.** Until the fields are chosen as [FR-SR-80](#fr-sr-80) has it, a Source CTE asks each field of its Resource that the SQL names as a word, as it is, and every field for `*` ([TR-SR-57](../technical/04-stacks-and-resources.md#tr-sr-57)). A word that names a field only by chance, such as an alias, asks it too, which can keep the query from running for a colleague who does not get that field. Proposal: keep so until the fields are chosen in the editor; from then on they are the choice of the User, and the SQL only offers to add one it reads ([FR-SR-86](#fr-sr-86)). *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-57](#dec-sr-57)).*
- [x] <a id="op-sr-30"></a>**OP-SR-30** · **A query Broken for one runner is not kept.** Once Clearance started, a query that asks more than its runner gets is Broken for them alone ([FR-SR-83](#fr-sr-83)): the answer says so, and nothing is kept, no Log and no Message ([TR-SR-61](../technical/04-stacks-and-resources.md#tr-sr-61)), as its maker or a colleague may still run it. Proposal: keep so; Runnable by ([FR-SR-84](#fr-sr-84)) says who cannot run it. *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-31"></a>**OP-SR-31** · **A Preview and an EDA-Probe still read past Source CTEs.** [DEC-SR-56](#dec-sr-56) has every query read through Source CTEs; the Preview of a Resource and the runs of an EDA-Probe read its table as before, a Preview through the visible fields of a colleague ([TR-SR-53](../technical/04-stacks-and-resources.md#tr-sr-53)). An EDA-Probe runs for who holds `eda.use`, but a Preview for everyone who sees the Resource. Proposal: next, a Preview reads through the Source CTE of its Resource for whoever runs it, each field in the form they get; the EDA-Probes stay as they are. *Raised during the build of the query side of Clearance on 2026-12-11.* *Note of 2026-12-12: Max does not take the proposal: "well no we just want to be sure that only the owner does it but this is and should be on the entire table". Who that is, and whether it holds for the Preview, the EDA-Probes or both, is being asked.* *Decided on 2026-12-12, by Max: the Owner Unit and the Data Team see the whole table, a colleague's Preview follows their Clearances, and the EDA-Probes are for the Owner Unit and the Data Team ([DEC-SR-60](#dec-sr-60)).*
- [x] <a id="op-sr-32"></a>**OP-SR-32** · **A column that is no field is not read through a Source CTE.** A Source CTE reads the fields of a Resource: a column left out of them and the pseudo-columns of BigQuery, such as `_PARTITIONTIME`, are not there, so a query that read one no longer runs. Proposal: every Source CTE reads the pseudo-columns of the partitioning of its table too, never a column left out of the fields. *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-33"></a>**OP-SR-33** · **The check without a User reads the shape of the Source CTEs.** The daily check and the check after a new Current Version ([FR-SR-52](#fr-sr-52)) have no runner: they dry-run each Source CTE with the fields it asks, masked and hashed as text, without its Filter ([TR-SR-61](../technical/04-stacks-and-resources.md#tr-sr-61)). They find a table or a field that is gone, never whether a colleague can still run it. Proposal: keep so; whether a query runs for someone is their own Pre-flight ([FR-SR-83](#fr-sr-83)). *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-34"></a>**OP-SR-34** · **A CTE Data Hub wrote stays in a converted query.** [DEC-SR-55](#dec-sr-55) turns each CTE Data Hub wrote for a Resource ([FR-SR-59](#fr-sr-59)) into its Source CTE. As the User may have changed that CTE, the conversion keeps it in the SQL, reading the Source CTE in place of the Key, which then takes the next free name, such as `leads_2` ([TR-SR-58](../technical/04-stacks-and-resources.md#tr-sr-58)): the query answers the same, with one CTE more. Proposal: keep so, as it never changes what a query answers; the User may take that CTE out. *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-35"></a>**OP-SR-35** · **A Lens and Hidden Fields once Clearance started.** Before Clearance, a Lens reads no Hidden Field whoever runs it, also for its Owner Unit ([DEC-RC-50](05-resource-card.md#dec-rc-50), [TR-SR-61](../technical/04-stacks-and-resources.md#tr-sr-61)). Once Clearance started for its Collection, catalogue names no Hidden Field: a Lens reads what its Source CTEs ask, as any query, and runs for whoever gets that. Proposal: so, as Not Offered replaces the Hidden Field ([FR-PL-21](12-permissions-and-library-cards.md#fr-pl-21)); the Sight of before Clearance names `before-clearance` as the Clearance that decides each form ([FR-PL-23](12-permissions-and-library-cards.md#fr-pl-23)), shown as "before Clearance" where a form names its Clearance. *Raised during the build of the query side of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-59](#dec-sr-59)).*
- [x] <a id="op-sr-36"></a>**OP-SR-36** · **Who counts as a member for Runnable by.** A Group keeps its members by address ([FR-UM-15](02-user-management.md#fr-um-15)): some did not sign in yet, some left the company and their account is no longer active. Built ([TR-SR-64](../technical/04-stacks-and-resources.md#tr-sr-64)): a member whose account is no longer active is left out, as they run nothing; who did not sign in yet counts, worked out with the Groups they are in and the default Permission group they get at their first sign-in, and is named by their address. To decide: so, or leave out who did not sign in yet, or show them apart. *Raised during the build of Runnable by ([FR-SR-84](#fr-sr-84)) on 2026-12-12.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-61](#dec-sr-61)).*
- [x] <a id="op-sr-37"></a>**OP-SR-37** · **What a condition on a Parameter, or on a day counted from today, means for who can run.** [FR-SR-81](#fr-sr-81) lets a condition of a Filter compare with a Parameter of the query or with a day counted from today, and who can run the query is read from its conditions ([FR-SR-83](#fr-sr-83)). The Row filter of a Clearance has neither, and the check compares the conditions of a Source CTE with the rows a Clearance gives. Open: whether the check reads the values of each run, so that Kim, who sees the leads in Flanders only, runs "region is @region" with Flanders and not with Wallonia, and with which values Runnable by, Show SQL and the daily check then work; in which time zone a day is counted, and from which moment of it for a TIMESTAMP field; which Parameters a condition takes, a value only or also a function, a period with "between" and several values with "is one of"; and whether a new query then starts with its recent partitions in the Filter of its line, as "90 days ago", in place of in its SQL ([FR-SR-59](#fr-sr-59)). Proposal: before every check and every run, query turns such a value into the plain value of that run, the value of the Parameter or today in Europe/Brussels minus the days, so that the check of Clearance and the SQL Data Hub writes stay as they are and every value goes to BigQuery as a query parameter; a Parameter in a Filter holds a value, never a function; Runnable by, Show SQL and the daily check use the values the query has now. Not built until decided, with [OP-UX-186](../../design/principles.md#op-ux-186). *Raised during the build of the query-sources screen on 2026-12-12.* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-62](#dec-sr-62)).*
- [x] <a id="op-sr-38"></a>**OP-SR-38** · **A pseudo-column only where the SQL names it.** [DEC-SR-59](#dec-sr-59) (3) has every Source CTE read the pseudo-columns of the partitioning of its table. BigQuery refuses a column of a result named `_PARTITIONTIME` or `_PARTITIONDATE`, so a Source CTE that always carried them would stop every `select *` over it. Built ([TR-SR-74](../technical/04-stacks-and-resources.md#tr-sr-74)): a Source CTE reads a pseudo-column only where the SQL that reads it names it as a word, in rows, never in totals; `select *` gives none, and a query that wants one in its result names it under another name, `_PARTITIONTIME as loaded_at`. Tested on the SQL Data Hub writes, not yet against BigQuery itself; a refusal there shows in the Pre-flight. Proposal: keep so. To decide: whether so, or whether a Source CTE always carries them under names of its own. *Raised on 2026-12-12, in the build of [DEC-SR-59](#dec-sr-59).* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-63](#dec-sr-63)).*
- [x] <a id="op-sr-39"></a>**OP-SR-39** · **A colleague's Preview without a window.** The window of a Preview filters on the partition column, so that it reads only the partitions it shows ([FR-SR-38](#fr-sr-38)). Where a colleague gets that column masked or hashed, a filter on it outside the Source CTE no longer reads its dates. Built ([TR-SR-72](../technical/04-stacks-and-resources.md#tr-sr-72)): their Preview then reads without a window and unsorted, so it reads every partition, needs approval or a Request when the table is large, and does not run at all where the table requires a filter on its partition. A pseudo-column of the partitioning always comes as it is, so a table partitioned on one keeps its window. Proposal: put the window in the Filter of the Source CTE of the Preview, on the dates as they are, once the Filter can say it ([FR-SR-81](#fr-sr-81)), if the check of Clearance lets a colleague filter on a field they get hashed or masked. To decide: whether so, or whether the Preview keeps no window for them. *Raised on 2026-12-12, in the build of [DEC-SR-60](#dec-sr-60).* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-64](#dec-sr-64)).*
- [x] <a id="op-sr-40"></a>**OP-SR-40** · **What the EDA still shows a colleague.** [DEC-SR-60](#dec-sr-60) keeps the EDA-Probes, and what they found, to the Owner Unit and the Data Team. Built ([TR-SR-73](../technical/04-stacks-and-resources.md#tr-sr-73)): eda and query refuse anyone else every route of the EDA of a Resource, and the web app shows them the page of the Resource as to a User without `eda.use`. Left as it was, as the simplest: (1) the Level 4 · Explored, which everyone sees ([FR-ED-01](15-eda.md#fr-ed-01)); (2) a Note written from a result of an EDA-Probe, which shows as any Note to who sees its fields, and its link to that result, which leads a colleague to the Overview of the Resource; (3) the list of lists of Relationships hold, which offers every Resource related to it, also one the User does not explore and that is then refused; (4) eda leaves the Hidden Fields out of the EDA for everyone, also for the Owner Unit and the Data Team ([TR-ED-26](../technical/15-eda.md#tr-ed-26)), where [DEC-SR-60](#dec-sr-60) says the whole table. Proposal: keep (1) and (2); offer in (3) only the Resources the User explores; let (4) read every field for the Owner Unit and the Data Team once Clearance started for the Collection. To decide: whether so. *Raised on 2026-12-12, in the build of [DEC-SR-60](#dec-sr-60).* *Decided on 2026-12-12, by Max: as proposed ([DEC-SR-65](#dec-sr-65)).*
- [ ] <a id="op-sr-41"></a>**OP-SR-41** · **Choices built for a condition on a Parameter or a day counted from today.** [DEC-SR-62](#dec-sr-62) is built as [TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77), with these choices it leaves open, each the simplest: (1) every new line on a Resource partitioned on a date field starts with "on or after 90 days ago", whatever the unit of its partitions, where the SQL of before looked 28 days back for a partition per day, 24 hours for one per hour, 3 months per month and a year per year: a table partitioned per day reads about three times as many partitions in its first run, one per hour ninety times as many; (2) a table partitioned on a pseudo-column, such as `_PARTITIONTIME`, keeps the filter in the SQL of a new query, as before, as the Filter names fields only; (3) a condition names a Parameter by the @name its SQL gives it, so a period `@since` gives its start as `since_from` and its end as `since_to`; (4) a Parameter of several values goes only in is one of and is none of, elsewhere the query does not run; (5) a value of a Parameter that is none of the type of its field, such as a text for a number, keeps the query from running, as a Parameter that is gone or holds a function does; (6) a `DATETIME` is compared on its day as it is, a `TIMESTAMP` on its day in Europe/Brussels. Proposal: keep (2) to (6); for (1), start a table partitioned per hour at "1 day ago" and keep 90 days for the other units. To decide: how far back a new line looks, per unit of partition. *Raised on 2026-12-12, in the build of [DEC-SR-62](#dec-sr-62).*
- [ ] <a id="op-sr-42"></a>**OP-SR-42** · **The filter of a converted query, now that the Filter can say days counted from today.** [DEC-SR-59](#dec-sr-59) (1) keeps the filter Data Hub wrote in the SQL of a converted query until the Filter can say days counted from today, then moves into the Filter the filters it can say. Since [DEC-SR-62](#dec-sr-62) it can. Built: nothing moves; every query of before keeps its SQL and its Source CTEs as they are, and only a new line starts with its window in its Filter ([TR-SR-77](../technical/04-stacks-and-resources.md#tr-sr-77)). Moving changes queries of colleagues without them doing anything: a filter Data Hub wrote, such as `created_at >= timestamp_sub(current_timestamp(), interval 28 day)`, can be told only while it is still as written, and the Filter counts whole days in Brussels, where that filter counts hours back from now. Proposal: move it in one go only where it is still exactly as Data Hub wrote it, as "on or after 28 days ago" with its own number of days, taking it out of the SQL, and leave every other filter in the SQL. To decide: whether the filters of queries of before move now, and if so so. *Raised on 2026-12-12, in the build of [DEC-SR-62](#dec-sr-62).*

## Builds on

- [Data Hub overview](../../overview/data-hub.md)
- [Artifact registry](01-artifact-registry.md)
- [Collections](03-collections.md)
- [Maturity levels of data](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1361608858) (Confluence, Dutch)
