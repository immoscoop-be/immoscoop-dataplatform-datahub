# Definitions

| | |
| --- | --- |
| Status | First version, 2026-10-17 |
| Source of truth | This file, for the meaning of every Defined Term |

This document defines the terms that have a specific meaning in Data Hub. As in a contract, a **Defined Term is written with capitals** wherever it is used in that meaning, so that a reader always knows when a word refers to a definition: a Data Admin registers a Resource in a Collection, and the Owner publishes it.

## How Defined Terms are written

- **Capitals, singular and plural.** Resource, Resources; Data Admin, Data Admins; Owner Unit, Owner Units.
- **Only in the defined meaning.** The same word in its ordinary meaning stays lowercase: a software release, a signing key, the logs of a service, a business question.
- **Nouns, not verbs.** A Data Admin registers, the Owner publishes and confirms. The nouns are Registration, Publication and Confirmation.
- **Not defined, on purpose:** lineage, manifest, catalog (the dbt file), check, business, data. A Monitor is defined since 2026-11-07 ([Checks and monitoring](requirements/functional/08-checks-and-monitoring.md)). The names of the services (identity, catalogue, registry, query, web, mcp) are names, not Defined Terms, and stay lowercase. The words of the library metaphor (librarian, curator, catalogue card, accession register, reading room, …) explain Data Hub, they do not define it, and stay lowercase.
- **The runtime is written Node.js,** so that it is never confused with a Node.
- **dbt stays lowercase,** as its makers write it, also as a Defined Term: dbt, a dbt project, the description from dbt.
- **A new term is added here first,** then used with capitals everywhere.

## Defined Terms

| Defined Term | Meaning | Defined in |
| --- | --- | --- |
| <a id="access-token"></a>**Access Token** | The short-lived signed token that identity issues to a User after login, carrying the identity, Groups and roles of the User. Every service validates it itself. | [TR-PF-02](requirements/technical/00-platform.md#tr-pf-02), [TR-PF-03](requirements/technical/00-platform.md#tr-pf-03) |
| <a id="action"></a>**Action** | What happens when a Rule fires, besides its Finding in the Log: tell the Owner, tell the Consumers, gather it in a digest, or Quarantine. A Rule has one or more, and all of them happen; who hears a Finding and how far it goes. | [DEC-CM-09](requirements/functional/08-checks-and-monitoring.md#dec-cm-09), [FR-CM-13](requirements/functional/08-checks-and-monitoring.md#fr-cm-13) |
| <a id="aggregate-table"></a>**Aggregate Table** | The result of the aggregation query of a Breakdown: one row per Segment value per bucket, with the level above and the total. Every Metric and Rule of the Breakdown works on it, and it is a Resource of its own. | [FR-CM-04](requirements/functional/08-checks-and-monitoring.md#fr-cm-04), [DEC-CM-18](requirements/functional/08-checks-and-monitoring.md#dec-cm-18) |
| <a id="anomaly"></a>**Anomaly** | A recorded deviation in the data of a Resource, with a period, a description of what happened, the impact on the figures and who recorded it. Part of the Known Behaviour; a Signal can become one. Proposed and not built; replaced by the [Issue](#issue), a type of Note, on 2026-12-05. | [DEC-DH-18](overview/data-hub.md#dec-dh-18), [FR-SR-30](requirements/functional/04-stacks-and-resources.md#fr-sr-30), [DEC-RC-42](requirements/functional/05-resource-card.md#dec-rc-42) |
| <a id="application"></a>**Application** | An app registered in Data Hub by the Data Team to read data permanently, such as the backend of the SEO pages or the agents' portal: with its Footprint, its key and the Feeds it may read once their Owners said yes. It lives in Admin. Not an app in general, nor the web app of Data Hub itself. | [DEC-AP-01](requirements/functional/18-applications.md#dec-ap-01), [DEC-AP-20](requirements/functional/18-applications.md#dec-ap-20) |
| <a id="artifact-set"></a>**Artifact Set** | The Artifacts of one successful run of a Source Job, with run ID, git SHA and timestamp. | [Artifact registry](requirements/functional/01-artifact-registry.md#terms) |
| <a id="artifacts"></a>**Artifacts** | `manifest.json` and `catalog.json`, the files dbt produces about a dbt project. Not to be confused with GCP's Artifact Registry, which holds the Docker images. | [The dbt Artifacts](overview/data-hub.md#the-dbt-artifacts) |
| <a id="beta-concept"></a>**Beta Concept** | A concept that business defines itself, such as buy session. It lives only in its own context in Data Hub and is at Level 0, Beta; whatever is built on it is Beta too. In Data Hub it is a Lens or a query, shared as one ([DEC-DH-70](overview/open-themes.md#dec-dh-70)). | [DEC-DH-61](overview/open-themes.md#dec-dh-61) |
| <a id="binding-rule"></a>**Binding Rule** | How a user of a user pool is matched to the rows of a Feed, such as `leads.company_id = agencies.company_id`: per Application and Feed, approved by the Owners. Data Hub has no row-level privileges; the Binding Rule slices only a delivery. | [DEC-AP-03](requirements/functional/18-applications.md#dec-ap-03), [DEC-AP-07](requirements/functional/18-applications.md#dec-ap-07) |
| <a id="breakdown"></a>**Breakdown** | One way a Monitor cuts its Resource: a time column, the size of a bucket and up to three Segments, such as daily by partner. It is one aggregation query on a schedule, with its own Aggregate Table, and holds Metrics. A Monitor has one or more. Data Hub derives it from how often, the period and the per an Owner chooses; the Owner does not build it as such. | [DEC-CM-03](requirements/functional/08-checks-and-monitoring.md#dec-cm-03), [DEC-CM-23](requirements/functional/08-checks-and-monitoring.md#dec-cm-23), [FR-CM-03](requirements/functional/08-checks-and-monitoring.md#fr-cm-03) |
| <a id="broken"></a>**Broken** | The state of a Lens, Report, feed or query that reads a Resource or a column that no longer exists. It cannot run, it carries a red dot wherever it is listed, and its Owner gets a Message; it works again by itself once everything it reads exists again. | [DEC-DH-67](overview/data-hub.md#dec-dh-67) |
| <a id="business-description"></a>**Business Description** | The description of a Resource, or of one of its fields, that its Owner or the Data Team writes in Data Hub. It stands next to the description from dbt and never replaces it; where there is none, the description from dbt stands alone. The description from dbt says how the data is made; the Business Description says what it represents and what it is used for ([DEC-RC-27](requirements/functional/05-resource-card.md#dec-rc-27)). | [DEC-RC-01](requirements/functional/05-resource-card.md#dec-rc-01) |
| <a id="catalogue"></a>**Catalogue** | Everything Data Hub offers to find and browse, layered from Resources through Lenses to Reports. Not to be confused with the catalogue service or with dbt's catalog. | [1. Catalogue management](overview/open-themes.md#1-catalogue-management) |
| <a id="change"></a>**Change** | A difference for one Node between a new Artifact Set and the previous Current Version: a description, logic, type or structural change, or a Node added or removed. | [Artifact registry](requirements/functional/01-artifact-registry.md#kinds-of-change) |
| <a id="chart-server"></a>**Chart Server** | The service semgraph of Data Hub, which draws charts by what they mean, following the chart language. Until its users have moved over, its former version on AWS keeps running too. | [DEC-DH-53](overview/data-hub.md#dec-dh-53), [DEC-DH-63](overview/data-hub.md#dec-dh-63) |
| <a id="collection"></a>**Collection** | A functional domain of Immoscoop, such as web visits, leads or agencies, in which Resources sit together under one Owner Unit. Anyone can create one, and it is private or public. Not a dataset in BigQuery. | [Collections](requirements/functional/03-collections.md) |
| <a id="compass"></a>**Compass** | The Learning Cards on how data works at Immoscoop: the landscape, the tooling, governance and processes. Orientation for everyone, not a step from easy to advanced. | [Learning](requirements/functional/16-learning.md#terms) |
| <a id="confirmation"></a>**Confirmation** | The declaration by the Owner that a Resource is correct: what it is and what it stands for, as its descriptions say. It makes no claim about the data inside it, which the EDA explores. Stored with the Fingerprint of that moment. The first Publication is the first Confirmation. A Confirmation does not expire. | [DEC-DH-39](overview/data-hub.md#dec-dh-39), [DEC-MR-07](requirements/functional/06-maturity-and-release.md#dec-mr-07), [FR-MR-08](requirements/functional/06-maturity-and-release.md#fr-mr-08) |
| <a id="consumer"></a>**Consumer** | A User of the Lenses and Reports built on a Resource. Data Hub knows them through the lineage of those Lenses and Reports. | [FR-LN-03](requirements/functional/07-log-and-notifications.md#fr-ln-03) |
| <a id="current-version"></a>**Current Version** | Per dbt project, the most recent fully processed Artifact Set; the rest of Data Hub works on it. | [Artifact registry](requirements/functional/01-artifact-registry.md#terms) |
| <a id="data-admin"></a>**Data Admin** | A User who registers and manages Resources: a member of the Role Group of the Data Team, and once Permission groups are built, a User whose Permission group has `resources.assign`. | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="data-team"></a>**Data Team** | The team that takes data in, describes it and makes it a Resource with an exposure in its dbt project. In Data Hub: the members of its Role Group. | [DEC-CO-03](requirements/functional/03-collections.md#dec-co-03) |
| <a id="date-field"></a>**Date Field** | The one date field of a Resource that its Reliable Since is read on: a field of type DATE, DATETIME or TIMESTAMP. Its table type gives it: the happened-at field of an `event`, the occurred-at field of a `fact`, the period of an `aggregate`, the created-at or updated-at field of a `state`. Its Owner may choose another, with a warning. An ordinary date field of a Resource stays lowercase. | [DEC-RC-29](requirements/functional/05-resource-card.md#dec-rc-29), [FR-RC-32](requirements/functional/05-resource-card.md#fr-rc-32) |
| <a id="dbt"></a>**dbt** | The tool in which the Data Team builds the tables of BigQuery from SQL models, in dbt projects. Data Hub follows those projects and reads their Artifacts; the description from dbt is what its dbt project says of a table or a field. Written lowercase, as its makers write it, also as a Defined Term. | [The dbt Artifacts](overview/data-hub.md#the-dbt-artifacts) |
| <a id="display-name"></a>**Display Name** | The readable, unique name of a Resource, as business sees it, for example "Agency purity". | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="domain-model"></a>**Domain Model** | The description of the entities of the business, maintained with Domain Hub and delivered to Data Hub as dbt Artifacts and as the overview the server of Colleciónes deploys ([FR-AR-15](requirements/functional/01-artifact-registry.md#fr-ar-15)). Data Hub describes the data; the Domain Model describes the business. | [Relation to existing work](overview/data-hub.md#relation-to-existing-work) |
| <a id="eda"></a>**EDA** | Exploratory data analysis: a function of Data Hub in which the Owner takes a Resource through a predefined set of EDA-Steps that explore its data, its gaps, its weight and its correctness. Completing the EDA-Steps makes a Resource Explored. It has three phases: EDA-Setup, EDA-Rerun and EDA-Revalidation. | [DEC-ED-01](requirements/functional/15-eda.md#dec-ed-01), [FR-MR-03](requirements/functional/06-maturity-and-release.md#fr-mr-03) |
| <a id="eda-probe"></a>**EDA-Probe** | One query of an EDA-Step that measures one aspect of the data of a Resource, on the fields it is set on: one field, a pair or group of fields, or the table as a whole. It gives a result per field, or per pair or group, such as the nulls of each Key Field. | [DEC-ED-09](requirements/functional/15-eda.md#dec-ed-09), [DEC-ED-17](requirements/functional/15-eda.md#dec-ed-17) |
| <a id="eda-profile"></a>**EDA-Profile** | The registered results of one run of the EDA-Probes of an EDA: a picture of the data of a Resource at that moment. The EDA-Setup gives the first; each EDA-Rerun gives a new one. Runs are compared on their EDA-Profiles, never on the table as it was. | [EDA](requirements/functional/15-eda.md#terms), [DEC-ED-18](requirements/functional/15-eda.md#dec-ed-18) |
| <a id="eda-rerun"></a>**EDA-Rerun** | Running the EDA-Probes of an EDA again, which gives a new EDA-Profile. Registering it is the whole re-evaluation. | [DEC-ED-06](requirements/functional/15-eda.md#dec-ed-06) |
| <a id="eda-revalidation"></a>**EDA-Revalidation** | Reconsidering the EDA-Setup of a Resource, triggered by a change to its table, by heavy use of fields the EDA does not include, or by other triggers still to decide. | [EDA](requirements/functional/15-eda.md#terms) |
| <a id="eda-setup"></a>**EDA-Setup** | The first phase of an EDA: applying it to a Resource, choosing which EDA, for which kind of table and which fields matter. It gives the EDA-Probes and the first EDA-Profile, and sets how often the EDA-Probes run again. | [EDA](requirements/functional/15-eda.md#terms) |
| <a id="eda-step"></a>**EDA-Step** | One part of a Resource that an EDA validates, such as its gaps or its weight. It holds EDA-Probes. | [DEC-ED-09](requirements/functional/15-eda.md#dec-ed-09) |
| <a id="edge"></a>**Edge** | A link in the lineage: one Node depends on another. | [Artifact registry](requirements/functional/01-artifact-registry.md#terms) |
| <a id="edition"></a>**Edition** | A version of a Feed, numbered from 1, frozen once an Application reads it: its query, fields, search keys and Minimum Volume. A Feed changes only by a new Edition. | [DEC-AP-14](requirements/functional/18-applications.md#dec-ap-14) |
| <a id="entity"></a>**Entity** | An entity of the Domain Model, such as an agency or an office. A Resource is linked to the Entities found in its lineage. | [FR-SR-23](requirements/functional/04-stacks-and-resources.md#fr-sr-23) |
| <a id="excel-key"></a>**Excel key** | The personal key with which one Excel workbook signs in to Data Hub, for one Lens, at an address of its own, in the name of its User. A User makes one on the page of the Lens, with Open in Excel, and sees it once; it lasts a year and can be stopped. A key made before is for every Lens. Formerly called Library Card. | [DEC-DH-79](overview/data-hub.md#dec-dh-79) |
| <a id="feed"></a>**Feed** | What an Application may read: made from a Query by an Owner Unit, as a Lens is, into a Collection it owns, and delivered prepared or live. A Lens is for people, a Feed for applications. The lowercase feed of Excel ([DEC-DH-46](overview/data-hub.md#dec-dh-46)) is not one. | [DEC-AP-19](requirements/functional/18-applications.md#dec-ap-19), [DEC-AP-08](requirements/functional/18-applications.md#dec-ap-08) |
| <a id="finding"></a>**Finding** | What a Rule gives when it fires: for one Segment value, or a list of them, in the Tone of the Rule. Not bad news by definition; not a Signal, which a User raises. | [DEC-CM-08](requirements/functional/08-checks-and-monitoring.md#dec-cm-08) |
| <a id="fingerprint"></a>**Fingerprint** | A set of hashes of the structure, the types and the descriptions of a Resource at a given moment, plus the checksum of its code. | [FR-SR-08](requirements/functional/04-stacks-and-resources.md#fr-sr-08) |
| <a id="flow-box"></a>**Flow Box** | A frame of the web app, docked on the right of the page, that takes a User through the steps of one flow: each step done or open, with what it asks, why and how, its Learning Card and the way to where it is done. It is a guide and writes nothing itself. The page narrows to make room, and it stays open on every page of Data Hub until it is closed. Its flows are describing and publishing a Resource, and setting up its EDA. | [DEC-UX-299](design/principles.md#dec-ux-299), [FR-MR-20](requirements/functional/06-maturity-and-release.md#fr-mr-20), [FR-ED-14](requirements/functional/15-eda.md#fr-ed-14) |
| <a id="footprint"></a>**Footprint** | What an Application declares when it registers: what it is, internal or external, how it authenticates its users and on which user pool, how it uses the data, prepared or live, how often, and that it knows the data is analytical and may come late. | [DEC-AP-03](requirements/functional/18-applications.md#dec-ap-03) |
| <a id="gap"></a>**Gap** | A [Note](#note) that says data is missing or incomplete, such as a field never stored for part of the rows: it would go away if the data were repaired. Open or closed. It takes the place of the [Known Gap](#known-gap). Not the EDA-Step Gaps, whose findings often become one. | [DEC-RC-37](requirements/functional/05-resource-card.md#dec-rc-37), [DEC-RC-40](requirements/functional/05-resource-card.md#dec-rc-40) |
| <a id="grain"></a>**Grain** | What one row of a Resource is: the fields that together identify each row, with one sentence, such as "one row per listing per day". No two rows have the same values in them. Data Hub takes it from a Colleciónes model or a `unique` test in dbt where it can; otherwise the Data Admin sets it when adding the Resource. A field of it is a Grain field, its values per row a Grain value. Not a Key Field, which is where a colleague starts. | [DEC-RC-07](requirements/functional/05-resource-card.md#dec-rc-07), [FR-CO-33](requirements/functional/03-collections.md#fr-co-33) |
| <a id="group"></a>**Group** | A set of Users kept in Data Hub, managed by another Group or by itself, with a name and a sentence on who is in it. An Owner Unit is a Group. A Group is who you work with; a Permission group is what you may do. Until 2026-11-10 a Group was a Google group of the own Workspace domain ([DEC-UM-10](requirements/functional/02-user-management.md#dec-um-10)). | [User management](requirements/functional/02-user-management.md#terms) |
| <a id="health-overview"></a>**Health Overview** | What a Monitor says about itself: Rules that never or always fire, Findings marked noise, and Segment values with too little data; for the review of the Owner with the Data Team. | [FR-CM-18](requirements/functional/08-checks-and-monitoring.md#fr-cm-18) |
| <a id="hidden-field"></a>**Hidden Field** | A field of a Resource that its Owner Unit or the Data Team keep out of Data Hub for every other User: not on its card, in its Preview, a query, a Lens, its EDA or through Claude. They see it, marked hidden, and show it again. A field the Resource stands on, its partition column, a Grain field, its Date Field, a field with a role of its model type or mapped to an Entity, is never hidden, nor is a Key Field. Every field of a new Resource starts hidden, and so does a field dbt adds later. Hidden in Data Hub only: dbt and BigQuery keep it. | [DEC-RC-46](requirements/functional/05-resource-card.md#dec-rc-46), [DEC-RC-47](requirements/functional/05-resource-card.md#dec-rc-47), [DEC-RC-48](requirements/functional/05-resource-card.md#dec-rc-48) |
| <a id="issue"></a>**Issue** | A [Note](#note) that says the data is wrong and needs fixing. Open, fixed or won't fix. A [Signal](#signal) can become one. | [DEC-RC-37](requirements/functional/05-resource-card.md#dec-rc-37), [DEC-RC-40](requirements/functional/05-resource-card.md#dec-rc-40), [DEC-RC-41](requirements/functional/05-resource-card.md#dec-rc-41) |
| <a id="key"></a>**Key** | The full name of the view of a Resource in BigQuery, `project.dataset.table`, in lower case; Data Hub keeps it in its own case too, for BigQuery ([DEC-SR-44](requirements/functional/04-stacks-and-resources.md#dec-sr-44)). | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="key-field"></a>**Key Field** | A field of a Resource that matters, marked on its Resource Card by its Owner or the Data Team: where a colleague starts. An EDA covers at least the Key Fields of its Resource, and for a Key Field mapped to an Entity also its relationship; a relationship matters when its field is a Key Field. Its Preview offers those that sort its rows to filter on. Not the key of the table, and not the Grain, which says what makes a row unique. | [DEC-SR-19](requirements/functional/04-stacks-and-resources.md#dec-sr-19), [DEC-ED-07](requirements/functional/15-eda.md#dec-ed-07), [DEC-RC-34](requirements/functional/05-resource-card.md#dec-rc-34), [DEC-ED-19](requirements/functional/15-eda.md#dec-ed-19) |
| <a id="known-behaviour"></a>**Known Behaviour** | The block on the Resource Card with the intended use, the pitfalls and the [Notes](#note) of a Resource. The Notes took the place of its Known Gaps and Anomalies on 2026-12-05. | [DEC-DH-18](overview/data-hub.md#dec-dh-18), [DEC-RC-12](requirements/functional/05-resource-card.md#dec-rc-12), [DEC-RC-42](requirements/functional/05-resource-card.md#dec-rc-42) |
| <a id="known-gap"></a>**Known Gap** | A structural gap in the data of a Resource, not an error in the strict sense: for example a field that was never stored for part of the rows. It is in the data itself: it would go away if the data were repaired. What stays true even when every row is right is a [Pitfall](#pitfall). Part of the Known Behaviour. Replaced by the [Gap](#gap), a type of Note, on 2026-12-05: the Known Gaps written before become Gaps. | [FR-RC-04](requirements/functional/05-resource-card.md#fr-rc-04), [DEC-RC-12](requirements/functional/05-resource-card.md#dec-rc-12), [DEC-RC-42](requirements/functional/05-resource-card.md#dec-rc-42) |
| <a id="learning-card"></a>**Learning Card** | One topic of the master learning plan, with a page in Data Hub in five steps, from Why now to You can now. A User marks it understood with "I understand it". | [DEC-LR-01](requirements/functional/16-learning.md#dec-lr-01), [DEC-LR-10](requirements/functional/16-learning.md#dec-lr-10), [FR-LR-01](requirements/functional/16-learning.md#fr-lr-01) |
| <a id="learning-centre"></a>**Learning Centre** | The section of Data Hub with every Learning Card, and a silent count of the cards a User has seen. Its philosophy and guiding principles are on a page of their own on Confluence. | [DEC-LR-04](requirements/functional/16-learning.md#dec-lr-04) |
| <a id="learning-level"></a>**Learning Level** | One of the four levels of the master learning plan, from easy to advanced: 1 User, 2 Data-aware user, 3 Data analyst, 4 Data owner and expert. Not to be confused with the Level of a Resource. | [DEC-LR-02](requirements/functional/16-learning.md#dec-lr-02) |
| <a id="lens"></a>**Lens** | A query with Parameters, made by business, without a type from a fixed list ([DEC-LE-06](requirements/functional/09-lenses.md#dec-le-06)). Deliberately not called a view. Its Level is the lowest Level of the Resources beneath it. | [Lenses](overview/data-hub.md#lenses) |
| <a id="level"></a>**Level** | The maturity level of a Resource, Lens or Report, from Beta (0) to Monitored (5); see [Levels](#levels). | [Maturity and release](requirements/functional/06-maturity-and-release.md) |
| <a id="library-card"></a>**Library Card** | No longer used: the former name of the Excel key ([DEC-DH-79](overview/data-hub.md#dec-dh-79)). | [DEC-DH-79](overview/data-hub.md#dec-dh-79) |
| <a id="log"></a>**Log** | Everything that happened to a Resource or a Collection, as Log Entries, including Changes deeper in the lineage. Not the technical logs of a service. | [Artifact registry](requirements/functional/01-artifact-registry.md#terms), [FR-SR-11](requirements/functional/04-stacks-and-resources.md#fr-sr-11) |
| <a id="log-catalogue"></a>**Log Catalogue** | The fixed list of all Log IDs. | [Log catalogue](requirements/functional/log-catalogue.md) |
| <a id="log-entry"></a>**Log Entry** | One line in a Log: a Log ID, the Resource, the parameters as JSON, the actor and the time. Never free text. | [FR-SR-11](requirements/functional/04-stacks-and-resources.md#fr-sr-11) |
| <a id="log-id"></a>**Log ID** | The fixed code of a kind of Log Entry, with a template and a list of parameters, for example `RES-001`. | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="mark"></a>**Mark** | What a User puts on a Message for themselves, to follow it up or to find it again, such as Follow up, Important or Starred. Only they see it, and it changes nothing of the Message. | [DEC-UX-360](design/principles.md#dec-ux-360) |
| <a id="message"></a>**Message** | What a User writes on an object in Data Hub, such as a Resource, a Lens or a query, to enrich its data and inform colleagues: a Question, Remark, Signal or Request on it, or a reply; or what Data Hub writes itself about an object, such as a changed description in dbt. It is never private and not a chat with a person, and it always carries its Subject. | [DEC-CV-01](requirements/functional/14-conversations.md#dec-cv-01), [DEC-LR-11](requirements/functional/16-learning.md#dec-lr-11) |
| <a id="message-catalogue"></a>**Message Catalogue** | The list of every type of Message, part of the source code: who sends it to whom and when, its texts, plain and laid out, in Dutch and English, the Learning Card that explains it and what it asks of whoever receives it. Its page in docs is generated from it. | [DEC-CV-07](requirements/functional/14-conversations.md#dec-cv-07), [Message catalogue](requirements/functional/message-catalogue.md) |
| <a id="message-id"></a>**Message ID** | The fixed code of a type of Message in the Message Catalogue, such as `MSG-RES-02`. Not a requirement ID or a Log ID. | [FR-CV-10](requirements/functional/14-conversations.md#fr-cv-10) |
| <a id="message-centre"></a>**Message Centre** | Where a User finds the Messages that concern them and what Data Hub tells them, for example the Data Admins on every Registration. | [FR-SR-10](requirements/functional/04-stacks-and-resources.md#fr-sr-10) |
| <a id="metric"></a>**Metric** | A number a Breakdown computes per Segment value per bucket: a base Metric from its aggregation query, such as a count or a null rate, or a derived Metric computed from those, such as a ratio or a z-score. It holds the Rules on it, or none, to look at. | [FR-CM-05](requirements/functional/08-checks-and-monitoring.md#fr-cm-05) |
| <a id="minimum-volume"></a>**Minimum Volume** | The fewest observations behind one aggregated value of a Feed before it is delivered, so that an average of two sales does not give away one house. | [DEC-AP-12](requirements/functional/18-applications.md#dec-ap-12) |
| <a id="monitor"></a>**Monitor** | What Data Hub watches on one Resource, set up by its Owner: its Breakdowns, with their Metrics, Rules and Actions. A Resource has one Monitor; a Lens has none. | [DEC-CM-02](requirements/functional/08-checks-and-monitoring.md#dec-cm-02), [DEC-CM-03](requirements/functional/08-checks-and-monitoring.md#dec-cm-03) |
| <a id="naming-convention"></a>**Naming Convention** | The rule for the names of Role Groups: `datahub-<role>@<domain>`. An Owner Unit needs no convention. | [User management](requirements/functional/02-user-management.md#naming-convention) |
| <a id="node"></a>**Node** | A model, seed, snapshot, source or exposure in the manifest of a dbt project, with its columns. | [Artifact registry](requirements/functional/01-artifact-registry.md#terms) |
| <a id="note"></a>**Note** | What the Owner Unit or the Data Team know about specific rows or fields of a Resource, written one at a time: its type, an [Observation](#observation), a [Gap](#gap) or an [Issue](#issue); its scope, which rows, as conditions on fields of the Resource that a query can use, and which fields it is about; a title and a body in Markdown; where it came from, the EDA, the web app or Claude; and its [Note Code](#note-code). Not a Message: a Message is a conversation, a Note documents the data. What holds for a Resource in general is its intended use or a [Pitfall](#pitfall). Part of the Known Behaviour. | [DEC-RC-37](requirements/functional/05-resource-card.md#dec-rc-37), [DEC-RC-38](requirements/functional/05-resource-card.md#dec-rc-38), [DEC-RC-42](requirements/functional/05-resource-card.md#dec-rc-42) |
| <a id="note-code"></a>**Note Code** | The code of a Note: the prefix of its type, `OBS`, `GAP` or `ISS`, and a number counted across Data Hub, such as `GAP-142`. A Note keeps its type and so its code for good; a code is never reused. Not a Log ID or a Message ID. | [DEC-RC-39](requirements/functional/05-resource-card.md#dec-rc-39), [DEC-UX-423](design/principles.md#dec-ux-423) |
| <a id="observation"></a>**Observation** | A [Note](#note) that says how the data is, without saying it is wrong. It has no status. | [DEC-RC-37](requirements/functional/05-resource-card.md#dec-rc-37), [DEC-RC-40](requirements/functional/05-resource-card.md#dec-rc-40) |
| <a id="operational-status"></a>**Operational Status** | Whether a Monitored Resource can be trusted now: healthy, a Finding in its Tone, or Quarantine. An axis of its own, next to the Level, which it never lowers. | [DEC-CM-11](requirements/functional/08-checks-and-monitoring.md#dec-cm-11), [FR-CM-26](requirements/functional/08-checks-and-monitoring.md#fr-cm-26) |
| <a id="owner"></a>**Owner** | The Owner Unit of the Collection a Resource is in. It vouches for the Collection and confirms its Resources. | [DEC-CO-04](requirements/functional/03-collections.md#dec-co-04) |
| <a id="owner-journey"></a>**Owner Journey** | The guided flow in which Claude takes the Owner of a Resource, step by step and always in the same order, from 2 · Described to its Publication, each step with its Learning Card. It is kept with the Resource, so it resumes in any conversation, for any member of the Owner Unit. In Data Hub, the Flow Box takes the Owner through its steps required to publish. | [DEC-CL-17](requirements/functional/17-claude.md#dec-cl-17), [FR-CL-30](requirements/functional/17-claude.md#fr-cl-30) |
| <a id="owner-unit"></a>**Owner Unit** | The Group that takes care of a Collection, chosen by whoever creates the Collection from the Groups they are in. | [DEC-CO-09](requirements/functional/03-collections.md#dec-co-09) |
| <a id="parameter"></a>**Parameter** | A functionally named and typed input of a Lens, for example `dateFrom`, that can be combined across Lenses. | [DEC-DH-11](overview/data-hub.md#dec-dh-11) |
| <a id="permission"></a>**Permission** | What a User may do in Data Hub, such as making queries or seeing every Collection: yes or no, or always on, with values that say how far it goes. Every Permission group holds every Permission. | [The Permissions](requirements/functional/12-permissions-and-library-cards.md#the-permissions) |
| <a id="permission-group"></a>**Permission group** | The set of Permissions a User has. Every User is in one; a new User gets the default. The Data Team gives it on Users, in Admin, and changes it on Permission groups. Not a Group: a Group is who you work with, a Permission group what you may do. | [DEC-PL-01](requirements/functional/12-permissions-and-library-cards.md#dec-pl-01) |
| <a id="pitfall"></a>**Pitfall** | A way to read a Resource wrongly that looks right, written on its Resource Card by its Owner: what a field means, what a figure counts, or when it is final. It is about how the data is read, its metadata, not about the data itself: it stays true even when every row is right. A gap in the data is a [Gap](#gap). It holds for the Resource in general; what holds for specific rows or fields is a [Note](#note). Part of the Known Behaviour. | [FR-RC-04](requirements/functional/05-resource-card.md#fr-rc-04), [DEC-RC-26](requirements/functional/05-resource-card.md#dec-rc-26) |
| <a id="pre-flight"></a>**Pre-flight** | What Data Hub shows before a query runs: the volume it will process, against the thresholds for approval and for a block. | [FR-SR-36](requirements/functional/04-stacks-and-resources.md#fr-sr-36), [FR-SR-37](requirements/functional/04-stacks-and-resources.md#fr-sr-37) |
| <a id="project"></a>**Project** | A set of queries a User works on, alone or with colleagues they share it with, with a name and a sentence on what it is for. Everyone in it may open, change and run its queries; while it is active, opened or holding the query that is open, its queries are the row on top of Query. Not a dbt project, nor a project of Google Cloud, which stay lowercase. | [Projects](design/principles.md#projects), [DEC-UX-282](design/principles.md#dec-ux-282) |
| <a id="promotion-loop"></a>**Promotion Loop** | Hardening a Beta Concept into a Resource, with the beta query as its specification. | [The promotion loop](overview/open-themes.md#3-the-promotion-loop) |
| <a id="publication"></a>**Publication** | The switch with which the Owner makes a Resource visible to everyone who sees its Collection: the whole company when the Collection is public. | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="quarantine"></a>**Quarantine** | The Action that reaches furthest: the whole Resource is no longer served until its Owner lifts it. | [DEC-CM-10](requirements/functional/08-checks-and-monitoring.md#dec-cm-10), [FR-CM-25](requirements/functional/08-checks-and-monitoring.md#fr-cm-25) |
| <a id="query-id"></a>**Query ID**, <a id="query-log"></a>**Query Log** | The Query Log keeps every query Data Hub executes, with a unique Query ID, the SQL, who ran it, when, the bytes processed and the Resources beneath it. Every output carries the Query ID of its query. Not the Log of a Resource. | [FR-LN-05](requirements/functional/07-log-and-notifications.md#fr-ln-05), [FR-LN-06](requirements/functional/07-log-and-notifications.md#fr-ln-06) |
| <a id="reaction"></a>**Reaction** | A Question, Remark or Signal that someone who may see a Resource leaves on it. | [DEC-SR-20](requirements/functional/04-stacks-and-resources.md#dec-sr-20) |
| <a id="reading-card"></a>**Reading Card** | A Learning Card that explains how to read one standard chart of the chart language, and the trap it avoids. Every standard chart links to its Reading Card. | [FR-LR-10](requirements/functional/16-learning.md#fr-lr-10) |
| <a id="question"></a>**Question**, <a id="remark"></a>**Remark** | The Reactions that ask something about a Resource, and that leave a remark or tip for others. | [Kinds of Reaction](requirements/functional/04-stacks-and-resources.md#kinds-of-reaction) |
| <a id="reader"></a>**Reader** | A User who sees an asset without being its Owner: of everything outside the Collections of their Owner Unit. | [DEC-DH-78](overview/data-hub.md#dec-dh-78) |
| <a id="refresh-token"></a>**Refresh Token** | The long-lived token, usable once, with which a client that signs in on behalf of a User (the server of the web app, or Claude) gets a new Access Token without a new login. Only identity accepts it; the other services never see it. | [DEC-PF-18](requirements/technical/00-platform.md#dec-pf-18), [TR-PF-25](requirements/technical/00-platform.md#tr-pf-25) |
| <a id="registration"></a>**Registration** | Making a table a Resource: an exposure with the tag `datahub` in its dbt project that depends on it. The Registrations together are the index of Data Hub. | [DEC-SR-22](requirements/functional/04-stacks-and-resources.md#dec-sr-22) |
| <a id="release"></a>**Release** | Making data available, in two steps that Data Hub enforces: from the Data Team to the Owner (Registration in a Collection), then from the Owner to everyone who sees the Collection (Publication). | [Release in two steps](overview/data-hub.md#release-in-two-steps) |
| <a id="reliable-since"></a>**Reliable Since** | The day from which the whole table of a Resource can be relied on, read on its Date Field, set by its Owner Unit or the Data Team with why not earlier; or from its first row. Rows before it stay, but are not to be read as reliable: a trend or a comparison starts there. A hole after that day, or in part of the rows, is a [Gap](#gap). | [DEC-RC-29](requirements/functional/05-resource-card.md#dec-rc-29), [FR-RC-31](requirements/functional/05-resource-card.md#fr-rc-31) |
| <a id="report"></a>**Report** | One or more Lenses around a question, with text and explanation, made by business. It shares its Parameters with its Lenses; its Level is the lowest Level of the Lenses in it. | [Reports](overview/data-hub.md#reports) |
| <a id="request"></a>**Request** | A Message that asks the Data Team for a decision on its object, such as accepting a very large Lens. It is waiting, accepted or refused, and its reply is the decision. | [DEC-CV-06](requirements/functional/14-conversations.md#dec-cv-06) |
| <a id="resource"></a>**Resource** | A registered table of a dbt project: one book on the shelves. | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="resource-card"></a>**Resource Card** | Everything Data Hub knows about one Resource, partly derived and partly kept by Data Hub itself. | [The Resource Card](overview/data-hub.md#the-resource-card) |
| <a id="role-group"></a>**Role Group** | A Google group that gave its members a role in Data Hub, such as `datahub-datateam@` for the Data Team. Since Permission groups, it gives none ([FR-PL-15](requirements/functional/12-permissions-and-library-cards.md#fr-pl-15)); since Groups are kept in Data Hub, Data Hub no longer reads it, and `datahub-datateam@` stays a Google group for Cloud SQL Studio and the e-mail to the Data Team. | [User management](requirements/functional/02-user-management.md#naming-convention) |
| <a id="rule"></a>**Rule** | A condition on one Metric that gives a Finding: a comparison and a threshold, with a Tone and one or more Actions, written once and evaluated for every Segment value. A Resource is Monitored with at least one active Rule. | [FR-CM-12](requirements/functional/08-checks-and-monitoring.md#fr-cm-12), [DEC-CM-12](requirements/functional/08-checks-and-monitoring.md#dec-cm-12) |
| <a id="run-status"></a>**Run Status** | Whether the last run of a job that builds a Resource succeeded, failed or skipped it, as dbt Cloud reports it, with the model that broke. | [FR-CM-01](requirements/functional/08-checks-and-monitoring.md#fr-cm-01) |
| <a id="segment"></a>**Segment** | A dimension a Breakdown cuts its Resource along, such as partner or region; every Metric and Rule of the Breakdown holds per value of it. | [FR-CM-07](requirements/functional/08-checks-and-monitoring.md#fr-cm-07) |
| <a id="signal"></a>**Signal** | A Reaction reporting that something seems odd about the data of a Resource. It goes to the Owner and the Data Team, and can become an [Issue](#issue). | [Resources](requirements/functional/04-stacks-and-resources.md#terms) |
| <a id="source-job"></a>**Source Job** | The one job in dbt Cloud, per dbt project and environment, whose Artifacts Data Hub uses: the merge build, which builds the project after a merge and also runs `dbt docs generate`. uat of Data Hub reads the merge builds of uat ([DEC-AR-09](requirements/functional/01-artifact-registry.md#dec-ar-09)). | [Artifact registry](requirements/functional/01-artifact-registry.md#terms) |
| <a id="stability"></a>**Stability** | Whether the data of a Resource is still settling or can change by nature, and from when it is final, for example "stable = D-3". The final term is still open. | [FR-RC-06](requirements/functional/05-resource-card.md#fr-rc-06), [OP-RC-04](requirements/functional/05-resource-card.md#op-rc-04) |
| <a id="stack"></a>**Stack**, **the Stacks** | No longer used ([DEC-DH-71](overview/data-hub.md#dec-dh-71)). It named a dataset in BigQuery with the mart views the Data Team released, `dbt_prod_stacks`; since a table becomes a Resource through an exposure on any model, there is no such dataset. Where older decisions say the Stacks, read: the tables that are Resources. | [DEC-DH-71](overview/data-hub.md#dec-dh-71) |
| <a id="subject"></a>**Subject** | What a Message is about: the kind of object, such as a Resource, a Lens or a query, and its ID. Data Hub sets it from where the Message is written, builds the link to it, and finds all Messages about an object by it. The same for every kind of object. | [DEC-CV-01](requirements/functional/14-conversations.md#dec-cv-01) |
| <a id="synchronisation"></a>**Synchronisation** | Pulling in the Groups a User is in from Google, when they sign in ([DEC-UM-08](requirements/functional/02-user-management.md#dec-um-08)). No longer done since Groups are kept in Data Hub ([DEC-UM-10](requirements/functional/02-user-management.md#dec-um-10)). | [User management](requirements/functional/02-user-management.md#terms) |
| <a id="synthetic-data"></a>**Synthetic Data** | Rows a Feed serves to the test key of an Application: its contract exactly, its fields, types, search keys and Minimum Volume, generated from its fields and the ranges and values its Owner Unit gives, never from real rows. Its Owner Unit can edit them. Every answer that holds it says so. | [DEC-AP-21](requirements/functional/18-applications.md#dec-ap-21), [DEC-AP-22](requirements/functional/18-applications.md#dec-ap-22) |
| <a id="tone"></a>**Tone** | The label an Owner gives a Rule, which sets how its Findings look: opportunity, informative, attention or problem. | [FR-CM-13](requirements/functional/08-checks-and-monitoring.md#fr-cm-13) |
| <a id="user"></a>**User** | Someone with an Immoscoop Google Workspace account who has logged in to Data Hub at least once. | [User management](requirements/functional/02-user-management.md#terms) |

Data Hub, Domain Hub, Colleciónes, Workspace and the names of products such as BigQuery are proper names and are capitalised as such.

<a id="maturity-levels"></a>

## Levels

The ladder itself is defined on [Maturity levels of data](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1361608858) (Confluence, Dutch). How a Resource rises and drops is specified in [Maturity and release](requirements/functional/06-maturity-and-release.md#rising-and-dropping). The names of the Levels are Defined Terms.

| Level | Name | Reached when |
| --- | --- | --- |
| 0 | <a id="beta"></a>**Beta** | Abstract: used within Data Hub, not formally existing. No Lens shows it: a Lens takes the lowest Level of its Resources ([DEC-DH-72](overview/open-themes.md#dec-dh-72)) |
| 1 | <a id="available"></a>**Available** | Registered; the description is incomplete |
| 2 | <a id="described"></a>**Described** | The table and at least one field have a description in dbt |
| 3 | <a id="confirmed"></a>**Confirmed** | The Owner has confirmed the Resource |
| 4 | <a id="explored"></a>**Explored** | Its EDA-Setup is complete: every EDA-Probe its model type must have is added and set on its fields |
| 5 | <a id="monitored"></a>**Monitored** | Its Monitor has at least one active Rule ([DEC-CM-12](requirements/functional/08-checks-and-monitoring.md#dec-cm-12)) |

## The library metaphor

Data Hub is explained as a library ([DEC-DH-01](overview/data-hub.md#dec-dh-01)). The mapping between the library and the Defined Terms is in [Data Hub as a library](overview/data-hub.md#data-hub-as-a-library). The library words themselves are not Defined Terms.

## Translation reference

The Confluence pages are in Dutch, and so were the session in which the [design](design/README.md) of the web app was made and the [workshops](workshops/2026-10-22-data-agents-and-governance.md). This table maps their vocabulary to the English used here, so that terms can be found in both places. Defined Terms appear with their capitals. It is the only place in this repository where Dutch is used on purpose.

| Confluence (Dutch) | Repository (English) |
| --- | --- |
| aanbevolen, verdieping, verplicht | recommended, in depth, required |
| aanvraag | Request |
| aanwinstenregister | accession register |
| access-as | access axis |
| afgeleide metriek, basismetriek | derived Metric, base Metric |
| actie (van een regel) | Action |
| aggregaattabel | Aggregate Table |
| app lens (werknaam), applicatieresource | Feed |
| applicatie (geregistreerd) | Application |
| Basis, Hiaten, Gewicht, Juistheid, Relaties tussen velden (de EDA-Steps) | Basis, Gaps, Weight, Correctness, Relations between fields |
| begrip, beta-begrip | concept, Beta Concept |
| bekend gedrag | Known Behaviour |
| bekende hiaten | Known Gaps |
| bekrachtigen, bekrachtiging | confirm, Confirmation |
| bereik (van een regel), escalatie | the Actions of a Rule |
| Beschikbaar, Beschreven, Bekrachtigd, Verkend, Bewaakt | Available, Described, Confirmed, Explored, Monitored |
| bericht | Message |
| berichtencentrum | Message Centre |
| beslisregel | decision rule |
| beslissing | decision |
| betrouwbaar sinds | Reliable Since |
| bibliothecaris | librarian |
| bronjob | Source Job |
| bucket, bucketgrootte | bucket, size of a bucket |
| businessbeschrijving | Business Description |
| connector, container (van app lenses) | Collection (a Feed sits in one, since there are no Docks) |
| datumveld (van een Resource) | Date Field |
| De Grain klopt, Datumbereik, Lege waarden per sleutelveld, Verkapte lege waarden, Volume in de tijd met lege periodes, Verdeling van getallen, Verdeling van categorieën (EDA-Probes) | The Grain holds, Date range, Nulls per Key Field, Disguised nulls, Volume over time with empty periods, Distribution of numbers, Distribution of categories |
| defect, werkt niet meer | Broken |
| Grain, grainveld, grainwaarde | Grain, Grain field, Grain value |
| footprint | Footprint |
| gehard, harden (een app lens) | hardened, prepared |
| koppelregel | Binding Rule |
| laat of nooit | late or never |
| minimumvolume | Minimum Volume |
| synthetische data | Synthetic Data |
| testsleutel, live sleutel | test key, live key |
| userpool | user pool |
| versie (van een app lens) | Edition |
| zegt niets (een waarde, Verkapte lege waarden) | says nothing |
| collectie | Collection |
| collectiebeheer en wieden | collection management and weeding |
| confidentialiteitsniveau | level of confidentiality |
| conservator | curator |
| consumenten | Consumers |
| controlecijfers | control figures |
| datateam | Data Team |
| definitie in businesstaal | definition in business language |
| denkniveau: herkennen, toepassen, beoordelen | thinking level: recognise, apply, judge |
| doe-opdracht, doe-vraag | try-it task, try-it question |
| domeinmodel | Domain Model |
| echt, kan toeval zijn (een verschil, Graaf erin) | real, could be chance |
| escalatieladder | ladder (several Rules on one Metric) |
| fiche, catalogusfiche | Resource Card, catalogue card |
| flow box | Flow Box |
| functionele regel | functional requirement |
| Gebruikersbeheer | User management |
| gesprek | conversation |
| gewicht van een lens | weight of a Lens |
| gezondheidsoverzicht | Health Overview |
| gids (van een EDA, in de Flow Box), Zet de gids klaar, Begeleid me | guide (of an EDA, in the Flow Box), Set up the guide, Guide me |
| graaf erin, graaf verder, verfijn (een selectie van rijen) | Dig into, Dig further, Narrow it |
| grafiekserver | Chart Server |
| grafiektaal | chart language |
| holle hoek | concave corner (flare) |
| huidige versie | Current Version |
| Ik heb het begrepen | "I understand it" |
| ingetrokken | withdrawn |
| inschrijving | Registration |
| interface-chrome | interface |
| kader | frame |
| kan-nu, opbrengst, keuzes (van "Je kan nu") | can now, gain, choices (of You can now) |
| kanalen | channels |
| kanttekeningen in de marge | margin notes |
| kompas | Compass |
| leerdoel, kern, misvatting | learning goal, core, misconception |
| leesbare naam | Display Name |
| leeskaart | Reading Card |
| leesvlak | reading surface |
| leeszaal | reading room |
| lens, lenzen | Lens, Lenses |
| lezerskaart | Excel key, formerly Library Card |
| markering | Mark |
| master-leerplan | master learning plan |
| maturiteitsicoon | maturity icon |
| melding | notification |
| melding (op een scherm) | alert |
| metriek | Metric |
| monitor | Monitor |
| naam (niet vertalen) | name (do not translate) |
| niveau (van het master-leerplan) | Learning Level |
| nuttig, ruis | useful, noise |
| onderwerp (van een bericht) | Subject |
| onderwerp (van het master-leerplan) | Learning Card |
| Onmogelijke waarden (EDA-Probe), een regel ervan, tenzij, enkel als (een voorwaarde op een ander veld), Elke waarde kan waar zijn (een regel ervan) | Impossible values, a rule of it, unless, only when (a condition on another field), Any value can be true (a rule of it) |
| ontsluiting, ontsluiten | Release, release |
| ontwerprichtlijnen | design principles |
| open punten | open points |
| open uitleen | general circulation |
| open vragen | open questions |
| operationele status | Operational Status |
| opheffen | dissolve |
| opportuniteit, informatief, aandacht, probleem | opportunity, informative, attention, problem |
| owner, owner unit (in the Dutch texts of the app) | Owner, Owner Unit |
| pre-flight | Pre-flight |
| project (van queries) | Project |
| promotielus | Promotion Loop |
| quarantaine | Quarantine |
| query-ID, SQL-log | Query ID, Query Log |
| randgevallen | edge cases |
| rechten | permissions |
| regel (van een monitor) | Rule |
| rekken | shelves |
| runstatus | Run Status |
| segment, segmentwaarde | Segment, Segment value |
| signaal (van een monitor) | Finding |
| signaal, opmerking, vraag | Signal, Remark, Question |
| signaalkleur | signal colour |
| sleutel | Key |
| sleutelveld | Key Field |
| snel pad, volledig pad | quick path, full path |
| stabiliteit | Stability |
| startscherm | start screen |
| steunt op | builds on |
| stille telling van bekeken kaarten | silent count of the cards seen |
| stroom | flow |
| taalprincipe | language principle |
| taalvoorkeur | language preference |
| tegel | tile |
| toegangsclassificatie | access classification |
| toon | Tone |
| uit te diepen | to be worked out |
| uitschuifpaneel | slide-out panel |
| uitsplitsing | Breakdown |
| valkuilen | Pitfalls |
| verborgen veld | Hidden Field |
| vergrootglas | magnifying glass |
| verhaal | story |
| verharden | harden |
| vertaalbestand | translation file |
| vingerafdruk | Fingerprint |
| voorspel, dan onthul | predict, then reveal |
| voortschrijdend | still settling |
| voortschrijdend gemiddelde | moving average |
| Waarom nu, Kernidee, Zie het, Check je begrip, Je kan nu | Why now, Core idea, See it, Check your understanding, You can now |
| warm-up | warm-up |
| wijziging | Change |
| wijzigings- en anomalielog | log of changes and Anomalies |
| Woordenlijst | Glossary |
| zin (tegenover naam) | sentence (as opposed to a name) |
