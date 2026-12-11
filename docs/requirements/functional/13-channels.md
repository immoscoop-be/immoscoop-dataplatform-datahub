# Channels

| | |
| --- | --- |
| Domain | 13 of Data Hub · code `CH` |
| Status | To be specified |
| Source of truth | This file |
| Origin | Listed in the domain overview on Confluence; no page of its own yet (Confluence name: Kanalen) |

**Scope:** Data Hub itself, Claude as an MCP App, Excel and HTML reports. Applications that read data permanently have a domain of their own, [Applications](18-applications.md).

*Functional domain 13 of Data Hub. Overview of all domains: [Functional domains](README.md).*

## Decisions

- <a id="dec-ch-01"></a>**DEC-CH-01** · The web app of Data Hub carries every asset, in every screen designed in [`docs/design/`](../../design/README.md): how each is used there follows from those screens. *Decided on 2026-10-28, by Max ([OP-DH-12](../../overview/open-themes.md#op-dh-12)).*
- <a id="dec-ch-02"></a>**DEC-CH-02** · Claude, through the MCP of Data Hub, comes in version 2. Then every endpoint the services make available is gone over, to decide how the MCP answers it. Until then, what is written for Claude is kept, marked *Could, not in v1* ([Could: not in v1](../README.md#could-not-in-v1)). *Decided on 2026-10-28, by Max ([OP-DH-12](../../overview/open-themes.md#op-dh-12)).*
- <a id="dec-ch-03"></a>**DEC-CH-03** · Excel gets only the result of Lenses: data, never a visual, with the Parameters at their default values, worked out at every refresh ([DEC-DH-46](../../overview/data-hub.md#dec-dh-46)). Resources, queries and Reports do not go to Excel. *Decided on 2026-10-28, by Max ([OP-DH-12](../../overview/open-themes.md#op-dh-12)).*

- <a id="dec-ch-04"></a>**DEC-CH-04** · The documentation of how to use Data Hub is the Learning Cards it provides itself, in the Learning Centre. The web app links to the right card in context, with the marker on its system text ([FR-LR-33](16-learning.md#fr-lr-33), [FR-LR-37](16-learning.md#fr-lr-37)); no separate guide is written. *Decided on 2026-10-28, by Max ([OP-CH-01](#op-ch-01)), given as the answer to [OP-DH-28](../../overview/open-themes.md#op-dh-28), where it did not fit.*

- <a id="dec-ch-05"></a>**DEC-CH-05** · The HTML report is not a channel of version 1. It comes with Reports and their visualisations ([DEC-LE-08](09-lenses.md#dec-le-08)). *Decided on 2026-10-28, by Max ([OP-CH-03](#op-ch-03)).*
- <a id="dec-ch-06"></a>**DEC-CH-06** · *Changed on 2026-12-02 by [DEC-CH-07](#dec-ch-07): an Excel key is for one Lens and one workbook, made on the page of the Lens, and Excel reads the Lens as an OData feed at an address of its key.* Excel signs in with Basic: the e-mail of the User as user name, and an Excel key as password, so that the key travels in a header and never in the address. It gets at most 10,000 rows of a Lens per refresh; more is a structural export for the Data Team ([FR-CH-01](#fr-ch-01), [FR-CH-02](#fr-ch-02)). The page of a Lens has "Open in Excel", with its address and how to sign in ([DEC-UX-159](../../design/principles.md#dec-ux-159)). *Decided on 2026-10-31, by Max.*
- <a id="dec-ch-07"></a>**DEC-CH-07** · Excel reads a Lens as an OData feed, which Excel opens on Windows, on a Mac and on the web, signing in with Basic: the e-mail of the User as user name and an Excel key as password. An Excel key is for one Lens and one workbook: a User makes one on the page of the Lens, with "Open in Excel", as many as the workbooks that get it, and each key has an address of its own, so that Excel never sends the key of one workbook for another. No link opens Excel; the page says what to do. A key lasts a year, and stops at once when its Lens is deleted, when its User may no longer see the Lens, or can no longer sign in with Google; one Message a month lists the keys of a User that end the month after. My page lists every key of the User, with Stop all; keys are no longer made there. A key made before is for every Lens, at the address of [DEC-CH-06](#dec-ch-06), and keeps working until its end. What Excel gets stays as [DEC-CH-03](#dec-ch-03) and [DEC-CH-06](#dec-ch-06) say: the result with the Parameters at their defaults, at most 10,000 rows ([DEC-UX-380](../../design/principles.md#dec-ux-380)). This changes [DEC-CH-06](#dec-ch-06) and [DEC-DH-79](../../overview/data-hub.md#dec-dh-79). *Decided on 2026-12-02, by Max, on moving Excel to the Lens: "for each user, for each lens a key is generated alongside it's username and password", "one person, for one Lens, can use multiple Excels, and therefore multiple keys are required", "you provide a URL per key", "leave the link out. Then we should just design the screen in such a way that it's clear what needs to happen", and agreeing to a list of every key on My page with Stop all, one Message a month for the keys that end, and the older keys running out; after finding that Excel for Mac has no From Web but does open an OData Feed.*
- <a id="dec-ch-08"></a>**DEC-CH-08** · Every row of the OData feed of a Lens starts with two fields of Data Hub, whose names begin with `dataHub_meta_` so that they do not collide with the columns of a Lens: `dataHub_meta_Row`, its number, the key of the row, and `dataHub_meta_loadDateTime`, when Data Hub ran the Lens for that refresh, the same on every row, so that a workbook always shows how fresh its figures are. They keep these names; a column of the Lens with one of them gets a number. This changes the row number of [DEC-CH-07](#dec-ch-07), which was named `Row`. *Decided on 2026-12-02, by Max: "would it be possible to namespace the Row field? something like dataHub_meta_Row to avoid collission (not perfect but sufficiently good"; and "can you always add a secondary field being the loadeDateTime? a very common mistake".*

## Channels per asset

| Asset | Data Hub, the web app | Claude, through the MCP | Excel | HTML report | An Application |
| --- | --- | --- | --- | --- | --- |
| Resource | Every screen ([DEC-CH-01](#dec-ch-01)) | Version 2 ([DEC-CH-02](#dec-ch-02)) | No ([DEC-CH-03](#dec-ch-03)) | No | No: through a Feed |
| Query | Query ([FR-SR-41](04-stacks-and-resources.md#fr-sr-41)) | Version 2 | No | No | Made into a Feed ([DEC-AP-02](18-applications.md#dec-ap-02)) |
| Lens | Its page, a table ([DEC-LE-08](09-lenses.md#dec-le-08)) | Version 2 | Its result as data, default Parameters ([DEC-CH-03](#dec-ch-03)) | Not in v1 ([DEC-CH-05](#dec-ch-05)) | No: a Feed is made from the query |
| Report | When [Reports](10-reports.md) are specified | Version 2 | No | Not in v1 ([DEC-CH-05](#dec-ch-05)) | No |
| Learning Card | Its page and the floating window ([DEC-LR-08](16-learning.md#dec-lr-08)) | Version 2 | No | No | No |
| Feed | Its page, in its Collection ([DEC-AP-19](18-applications.md#dec-ap-19)) | Version 2 | No | No | Its Editions, prepared or live ([DEC-AP-08](18-applications.md#dec-ap-08)) |

## Already touched on elsewhere

Pointers to material this domain will build on, collected during the migration. They are navigation, not requirements of this domain.

- Claude through the MCP, endpoint by endpoint, in a domain of its own: [Claude](17-claude.md) ([DEC-CL-05](17-claude.md#dec-cl-05))
- Lenses and Reports as an MCP App in Claude: [DEC-DH-15](../../overview/data-hub.md#dec-dh-15)
- The steps of a Learning Card as an MCP App in Claude: [DEC-LR-08](16-learning.md#dec-lr-08), [FR-LR-26](16-learning.md#fr-lr-26)
- Excel through Power Query: [DEC-DH-46](../../overview/data-hub.md#dec-dh-46), [DEC-DH-47](../../overview/data-hub.md#dec-dh-47)
- Free SQL via Claude: [FR-SR-26](04-stacks-and-resources.md#fr-sr-26), [FR-SR-27](04-stacks-and-resources.md#fr-sr-27)
- Messages in Slack and through the MCP server, from the texts of the [Message catalogue](message-catalogue.md): [FR-CV-15](14-conversations.md#fr-cv-15)
- Delivery to registered Applications, through a Feed, with the consent of every Owner: [Applications](18-applications.md) ([DEC-DH-86](../../overview/data-hub.md#dec-dh-86))
- Open themes: [OP-DH-12](../../overview/open-themes.md#op-dh-12) (channels per asset), [OP-DH-36](../../overview/open-themes.md#op-dh-36) (Excel pilot)

## Requirements

*The requirements [FR-CH-01](#fr-ch-01) to [FR-CH-05](#fr-ch-05) come from the [workshop on data agents and governance of 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md). They are proposals, still to be validated, and therefore Proposed.*

<a id="fr-ch-01"></a>
### FR-CH-01 · No high-volume or frequent exports through Data Hub

**Status:** Proposed · **Source:** [REQ-DH-EXPORT](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-export) · **Screens:** [lens](../../design/screens/lens.html)

Large or frequent, structural exports do not run through Data Hub: not through the interface, not through the Excel or ODBC connection and not through Claude. Every export has a row limit.

*Note of 2026-10-29: the Preview of a Resource has no tile for an export ([DEC-UX-120](../../design/principles.md#dec-ux-120)).*

*Note of 2026-10-29, later: the result of a Lens has no download in v1 either ([DEC-LE-17](09-lenses.md#dec-le-17)).*

*Note of 2026-11-19: the result of a query in Query is copied as JSON or CSV up to its first 100 rows, its row limit ([FR-SR-70](04-stacks-and-resources.md#fr-sr-70)).*

*Note of 2026-11-23: delivery to a registered Application is not an export in this sense. It is permanent and structural, but every Owner involved says yes to it, and it is governed in [Applications](18-applications.md) ([DEC-DH-86](../../overview/data-hub.md#dec-dh-86)).*

<a id="fr-ch-02"></a>
### FR-CH-02 · A structural export goes to the Data Team

**Status:** Proposed · **Source:** [REQ-DH-EXPORT](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-export)

*Note of 2026-10-29: the Preview of a Resource no longer points to this route with a tile; which screen does is open with the Message Centre ([DEC-UX-120](../../design/principles.md#dec-ux-120)).*

Structural exports are for data from Level 2, Described. When business wants to export a Lens, a new concept, structurally, that goes back to the Data Team, which sets up the export from dbt or the Domain Model ([DEC-DH-44](../../overview/data-hub.md#dec-dh-44)). Above the row limit, Data Hub shows a clear message that points to that route.

*Note of 2026-11-23: delivery to a registered Application is not an export in this sense. It is permanent and structural, but every Owner involved says yes to it, and it is governed in [Applications](18-applications.md) ([DEC-DH-86](../../overview/data-hub.md#dec-dh-86)).*

<a id="fr-ch-03"></a>
### FR-CH-03 · Claude works through the MCP of Data Hub only

**Status:** Proposed · **Source:** [REQ-DH-MCP-SCOPE](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-mcp-scope)

Claude works with data through the MCP of Data Hub, not through an open BigQuery connector. The MCP sees only the Resources, Collections and Lenses the User has access to, with the same Pre-flights, thresholds and Query Log as Data Hub itself.

*Could, not in v1: set on 2026-10-28, by Max; Claude comes in version 2 ([DEC-CH-02](#dec-ch-02)).*

<a id="fr-ch-04"></a>
### FR-CH-04 · Documentation built into the interface and the MCP

**Status:** Proposed · **Source:** [REQ-DH-DOCS](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-docs)

The repository of Data Hub holds documentation that explains how everything works: assets, Levels, Collections and notifications. It is part of the interface: the web app and the MCP server refer to it in context, so that you get to know Data Hub by working with it.

*Note of 2026-10-28: the part for Claude comes in version 2 ([DEC-CH-02](#dec-ch-02)).*

*Note of 2026-10-28: that documentation is the Learning Cards ([DEC-CH-04](#dec-ch-04)).*

<a id="fr-ch-05"></a>
### FR-CH-05 · Every feature updates the documentation

**Status:** Proposed · **Source:** [REQ-DH-DOCS](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-docs)

Updating that documentation is part of every feature.

<a id="fr-ch-06"></a>
### FR-CH-06 · Charts, the gallery of semgraph

**Status:** Implemented · **Source:** [DEC-UX-182](../../design/principles.md#dec-ux-182) · **Screens:** [charts](../../design/screens/charts.html)

The web app shows under Charts every chart semgraph draws, grouped by the question it answers, so that a User sees which chart answers theirs ([DEC-UX-89](../../design/principles.md#dec-ux-89), [DEC-DH-64](../../overview/data-hub.md#dec-dh-64)). A chart opened shows its icon, name and the question it answers; its examples, each drawn by semgraph in the theme of the page, with the warning or the caution semgraph gives, or why it refuses one; and the questions it is for, what to use instead, what it needs and where a User meets it. All of it comes from semgraph, in the language of the User; the web app draws no chart itself ([DEC-PF-23](../technical/00-platform.md#dec-pf-23)).

<a id="fr-ch-07"></a>
### FR-CH-07 · A colleague gets a Lens in Excel from its page, with a key for each workbook

**Status:** Implemented · **Source:** Max, 2026-12-02 ([DEC-CH-07](#dec-ch-07), [DEC-UX-380](../../design/principles.md#dec-ux-380), [DEC-UX-381](../../design/principles.md#dec-ux-381)) · **Screens:** [lens](../../design/screens/lens.html), [my-page](../../design/screens/my-page.html), [admin-keys](../../design/screens/admin-keys.html)

On the page of a Lens, Open in Excel gives a colleague everything Excel needs: a key for that Lens and one workbook, with an address of its own, the user name and the key, each to copy, the key shown once, and the steps in Excel, on Windows, on a Mac and on the web. Excel gets the Lens as a table whose columns keep their types, with its Parameters at their defaults, at most 10,000 rows, in the name of the colleague. A colleague makes as many keys as workbooks, stops one on the Lens or on My page, and all at once on My page. A Lens that reads more than a run may without approval says that Excel cannot get it.

**Makes easy:** getting the result of a Lens into a workbook, also on a Mac, without leaving its page, and stopping one workbook without the others. **Makes hard:** a lost key that opens more than one Lens, a workbook that silently gets the rows of another key, and a refresh in Excel that spends without a person choosing it.

*Note of 2026-12-02: every row starts with `dataHub_meta_Row`, its number, and `dataHub_meta_loadDateTime`, when Data Hub ran the Lens for that refresh ([DEC-CH-08](#dec-ch-08)).*

## Open points

- [x] <a id="op-ch-01"></a>**OP-CH-01** · Decide where the documentation of [FR-CH-04](#fr-ch-04) lives and how it is served: as part of `docs/`, which describes what Data Hub must do, or as a guide of its own; and how the web app and the MCP server link to the right passage. *Raised while taking in the workshop of 2026-10-22.* *Decided on 2026-10-28, by Max: the Learning Cards in Data Hub are the documentation ([DEC-CH-04](#dec-ch-04)).*
- [x] <a id="op-ch-03"></a>**OP-CH-03** · Decide whether the HTML report is a channel of v1, and for which assets. Proposal: not in v1; it comes with Reports and their visualisations ([DEC-LE-08](09-lenses.md#dec-le-08)). *Raised on 2026-10-28, in the review of Max, which named Data Hub, Claude and Excel.* *Decided on 2026-10-28, by Max: not in v1 ([DEC-CH-05](#dec-ch-05)).*
- [ ] <a id="op-ch-02"></a>**OP-CH-02** · Design a page that tells a User how to connect Claude to Data Hub: the address of the MCP server, the steps in Claude, and what Claude can then do ([FR-CH-03](#fr-ch-03), [FR-CH-04](#fr-ch-04)). Today the address has to be asked for. *Raised on 2026-10-24, while checking the screens against the requirements.* *Could, not in v1: set on 2026-10-28, by Max; Claude comes in version 2 ([DEC-CH-02](#dec-ch-02)).*
- [ ] <a id="op-ch-04"></a>**OP-CH-04** · Decide whether Excel may run a Lens whose run with its defaults reads between 100 MB and 1 GB. On its page, its User approves such a run by running it ([DEC-SR-29](04-stacks-and-resources.md#dec-sr-29)); Excel cannot ask, so today it refuses such a Lens with why ([TR-LE-08](../technical/09-lenses.md#tr-le-08)). Proposal: keep refusing, so that no refresh in Excel spends without a person choosing it. *Raised on 2026-10-31, while building Excel.*

## Builds on

- [Workshop data agents and governance, 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md), and its [meeting notes](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1378746422) (Confluence, Dutch)
