# Claude

| | |
| --- | --- |
| Domain | 17 of Data Hub · code `CL` |
| Status | To be specified: Resources and queries first, the other assets chapter by chapter. Built on 2026-11-01, at the request of Max, ahead of version 2 |
| Version | 2: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)), so every requirement and open point in this file is *Could, not in v1* |
| Source of truth | This file |
| Origin | Asked by Max on 2026-10-29: the going-over of every endpoint that [DEC-CH-02](13-channels.md#dec-ch-02) foresees for version 2 |

**In one sentence:** Claude works with Data Hub through its MCP server, as the signed-in User: it finds, reads, previews, queries and helps describe what that User may, explains the concepts of Data Hub with its Learning Cards, and leaves what a person must see or decide to an MCP App in the conversation.

*Functional domain 17 of Data Hub. Overview of all domains: [Functional domains](README.md). Which asset reaches which channel is in [Channels](13-channels.md); this file works out the channel Claude, endpoint by endpoint, starting with Resources.*

In library terms: Claude is an assistant in the reading room who carries the library card of the reader who asked. It fetches only what that reader may borrow, reads out the catalogue card with its Level, and lets the reader sign for themselves wherever a signature is needed.

## Decisions

- <a id="dec-cl-01"></a>**DEC-CL-01** · Through the MCP, Claude does everything a User does with a Resource in Data Hub except the work of the Data Admin: it finds, reads, previews, describes, publishes, deprecates, marks changes seen and discusses. Adding Resources to a Collection, moving or removing them, recording their Grain and mappings, and the Resources without a Collection stay in the web app. *Decided on 2026-10-30, by Max.*
- <a id="dec-cl-02"></a>**DEC-CL-02** · Whether a tool answers Claude in text or shows the User an MCP App is decided per tool, in this file; Resources get both. *Decided on 2026-10-30, by Max ("mixed, to be worked out in the analysis").*
- <a id="dec-cl-03"></a>**DEC-CL-03** · Claude can list everything a User sees, not only find what shares words with a question. *Decided on 2026-10-30, by Max.*
- <a id="dec-cl-04"></a>**DEC-CL-04** · The MCP server comes with a how-to-use: what Claude can do in Data Hub for this User, and how to ask for it. *Decided on 2026-10-30, by Max.*
- <a id="dec-cl-05"></a>**DEC-CL-05** · Claude through the MCP is a domain of its own, this file, because it touches every asset; [Channels](13-channels.md) keeps the overview of which asset reaches which channel. *Decided on 2026-10-30: Max left the place to the analysis.*
- <a id="dec-cl-06"></a>**DEC-CL-06** · The rows of a Preview, and later of a query, go into the conversation with Claude, for every Resource the User sees: no Collection and no Level is kept from Claude. What the User may see, Claude may read for them. *Decided on 2026-10-31, by Max ([OP-CL-06](#op-cl-06)).* *Note of 2026-11-06: this holds for the Users whose Permission group says "in Claude"; others see a result in a card only, or not in Claude ([DEC-PL-05](12-permissions-and-library-cards.md#dec-pl-05), [FR-CL-28](#fr-cl-28)).*
- <a id="dec-cl-07"></a>**DEC-CL-07** · What the User approves, sends or publishes in Claude, they do with a button in the MCP App that only the MCP App can use, never Claude: "Approve and run" between 100 MB and 1 GB, the Request above 1 GB, and "Publish and confirm". Where the client cannot show an MCP App, Claude offers "Open in Data Hub" instead. *Decided on 2026-10-31, by Max ([OP-CL-02](#op-cl-02)).*
- <a id="dec-cl-08"></a>**DEC-CL-08** · The Log says when a change was made through Claude: "through Claude" next to the name of the User, for a Business Description, a deprecation, changes marked seen, a Message and a Publication in an MCP App, so that the Owner knows the words were drafted by Claude for that User. *Decided on 2026-10-31, by Max ([OP-CL-05](#op-cl-05)).*
- <a id="dec-cl-09"></a>**DEC-CL-09** · The how-to-use lives in Claude only; the web app gets none of its own for Claude. *Decided on 2026-10-31, by Max.*
- <a id="dec-cl-10"></a>**DEC-CL-10** · A Lens first: before Claude writes a new query, it looks for the Lenses on its Resources and offers one that answers the question, as a new query in Query does ([FR-SR-47](04-stacks-and-resources.md#fr-sr-47)). *Decided on 2026-11-01, by Max.*
- <a id="dec-cl-11"></a>**DEC-CL-11** · A query made through Claude, and a run of a query or a Preview through Claude, is marked so: the panel of Query labels it Claude, and the Query Log keeps where it came from. *Decided on 2026-11-01, by Max.*
- <a id="dec-cl-12"></a>**DEC-CL-12** · The Data Team can list the queries of everyone through Claude, with who ran them and their SQL, as it can in Query ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). *Decided on 2026-11-01, by Max.*
- <a id="dec-cl-13"></a>**DEC-CL-13** · The result of a query shows in an MCP App: the grid of Query, with "Open in Query". *Decided on 2026-11-01, by Max.*
- <a id="dec-cl-14"></a>**DEC-CL-14** · Claude analyses the rows it gets for the User ([DEC-CL-06](#dec-cl-06)), and does the work in SQL: it groups, counts and computes in the query, so that BigQuery does the work and Claude reads a small result, rather than paging through raw rows. That Data Hub has no exports ([FR-CH-01](13-channels.md#fr-ch-01)) limits what leaves Data Hub to be kept elsewhere, not what Claude may read to answer. *Decided on 2026-11-02, by Max, while trying the MCP: the rules in the server instructions had Claude hold back from analysing the data.* *Note of 2026-11-06: for a User whose Permission group shows results in Claude; in a card only or not in Claude, Claude gets no rows, and analyses only the shape of a result ([DEC-PL-05](12-permissions-and-library-cards.md#dec-pl-05), [FR-CL-28](#fr-cl-28)).*
- <a id="dec-cl-15"></a>**DEC-CL-15** · A query made through Claude keeps the mark Claude, also once its User goes on with it in Query, and each run says how it ran: through Claude or in the web app. identity says so in the Access Tokens it gives Claude, so that every service can tell. *Decided on 2026-11-02, by Max ([OP-CL-10](#op-cl-10)), asking for the label Claude on the queries that come from Claude.*
- <a id="dec-cl-16"></a>**DEC-CL-16** · Whenever Claude reads a Resource, with `get_resource` or `show_resource`, it gets the Summary of the Resource first, before the data of its card; and the MCP App of a Resource opens on that Summary, with Columns beside it, as the Overview opens on it in Data Hub. *Decided on 2026-11-04, by Max: "when I ask the MCP about a Resource, the MCP should receive the Summary of the Resource, as well as this Resource being made available in an MCP App".*
- <a id="dec-cl-17"></a>**DEC-CL-17** · Whoever wants to publish a Resource is led into the Owner Journey. In Claude, a request to publish, describe or take on a Resource starts the journey, and `publish_resource` offers no declaration while a step required to publish is open: its window lists the open steps, and Claude takes the Owner through them. In Data Hub the publication shows the same open steps, each with a link to its part of the Overview, and says that Claude takes the Owner through them; the catalogue refuses a Publication until they are done ([DEC-MR-15](06-maturity-and-release.md#dec-mr-15)). *Decided on 2026-11-15, by Max: "go, start the build, also please enforce users in the direction of the flow when they want to publish a resource".*
- <a id="dec-cl-18"></a>**DEC-CL-18** · The Owner Journey in Claude is calmer and says where it goes. Its first step says what the Owner is about to do and why, what they get on the way (the Learning Cards, behind their icon, and Data Hub one click away), the steps ahead, and that everything they write can be changed later, here or in Data Hub: only publishing is for good. Every step keeps an overview of the journey at hand, folded: where we are, what is done, what is still missing, what is required and what is optional. The Learning Cards of a step come folded, under "How can we help with this step?", one short line each with their icon and title, that unfolds to the core idea, what it gives and "Read the card" ([DEC-UX-271](../../design/principles.md#dec-ux-271) to [DEC-UX-273](../../design/principles.md#dec-ux-273)). It replaces the strip of [DEC-UX-261](../../design/principles.md#dec-ux-261). *Decided on 2026-11-17, by Max, after a session with business describing a Resource through Claude: "the cards are very large and overwhelming … I think we need some kind of folding states", "the flow kicks off by presenting to them what and why they are doing this", "where are we, what do we already have, what's still missing, what's really required, what's unnecessary", and "we need to point out that it isn't definitive, so they can always come back and change". The overview folded in Claude only, with optional steps shown as optional, was Claude's proposal, which Max agreed to.*
- <a id="dec-cl-19"></a>**DEC-CL-19** · Every link from Claude to Data Hub looks the same and leads to the spot: the mark of Data Hub, "Open … in Data Hub" with what it opens, and the arrow of a link that leaves; in a step of the Owner Journey it opens the part of the Overview, or the tab, that the step writes ([DEC-UX-274](../../design/principles.md#dec-ux-274)). *Decided on 2026-11-17, by Max: "What's really good in the flow is the fact that you always have the link to the Data Hub. It makes it very clear that you can switch between the environments … Maybe, always for the links, we add an icon to it." Linking to the exact spot was Claude's proposal, which Max agreed to.*
- <a id="dec-cl-20"></a>**DEC-CL-20** · Claude writes the Known Gaps of a Resource one by one, with their scope, as the web app does: a period, fields and rows where the gap holds ([FR-RC-24](05-resource-card.md#fr-rc-24)). Changing the text of a gap keeps its scope and who added it. The card tool no longer takes the Known Gaps as a list of texts. *Decided on 2026-11-17, by Max, who saw that "whenever gaps are being created through the MCP … it isn't filling in any of the" scopes; the tool for one gap at a time was Claude's proposal, which Max agreed to.*
- <a id="dec-cl-21"></a>**DEC-CL-21** · Claude runs a Lens, and its result shows in an MCP App with its Parameters as on the page of the Lens: Claude chooses their values from the question, and the User can change them in the MCP App and run it again, as in the Preview ([FR-CL-09](#fr-cl-09)). A query keeps the MCP App without an editor ([FR-CL-21](#fr-cl-21), [OP-CL-09](#op-cl-09)). *Decided on 2026-11-18, by Max: "the mcp server does not have the run lens function. Can you implement it pls? Also including the card"; on its Parameters: "Editable, like Preview".*
- <a id="dec-cl-22"></a>**DEC-CL-22** · Claude may suggest the Key Fields of a Resource and a Business Description for its fields, and shows them in one MCP App where the User ticks, edits and saves ([FR-CL-38](#fr-cl-38), [DEC-UX-281](../../design/principles.md#dec-ux-281)): one card for both, Key Fields and descriptions; a suggestion only for a field that has no Business Description, as a text on the card is kept; and to suggest, Claude reads the fields, their types, their descriptions from dbt, the Business Description and Grain of the Resource and, where it may, a small Preview of its rows: only when the Permission group of the User lets Claude read rows, and a Preview runs without an approval, up to 100 MB. Otherwise it suggests from the names and descriptions alone, and says so. Only the click of the User on "Save to Data Hub" writes, never Claude ([DEC-CL-07](#dec-cl-07)). *Decided on 2026-11-18, by Max: "when describing a resource trough the mcp, is it possible to 'ask claude' to do a suggestion on which fields to declare as important and create a description for each field BUT to visualize all this in a card and enable the user to check/uncheck fields as important and to 'edit' the description claude has suggested? I think this is much user friendly instead of typing it"; then, of the choices put to him: one card for both, Key Fields and descriptions; a suggestion only for a field without a description, as a text on the card is kept; and Claude may also read a small Preview of rows.*
- <a id="dec-cl-23"></a>**DEC-CL-23** · Claude sets up and manages a Project for the User: it makes one, makes queries in it, adds a query of the User to it or moves one there from another Project, takes one out, renames and describes it and orders its queries ([FR-CL-39](#fr-cl-39)). Sharing a Project with colleagues, taking someone out of it, leaving it and deleting it stay with the User in Data Hub: each tells or changes it for others ([FR-SR-65](04-stacks-and-resources.md#fr-sr-65), [FR-SR-66](04-stacks-and-resources.md#fr-sr-66)). *Decided on 2026-11-19, by Max: "add on the mcp the ability to add queries to a project (i want claude to do so)", and "when I analyze a project … there are a lot of queries that we need to run, and what I want is that, within this analysis, Claude is able to set up and manage an entire project"; of the tools put to him, all four: add or move a query, make a query in a Project, take a query out, make a new Project. Leaving sharing and deleting to the User is proposed.*
- <a id="dec-cl-24"></a>**DEC-CL-24** · Claude makes and runs a query in one call, still after the Lens check, which Data Hub enforces: making a query on Resources, with or without running it, first looks for a Lens on these Resources and the question, and a Lens that may answer comes back instead of a query, until the User wants their own ([FR-CL-41](#fr-cl-41), [DEC-CL-10](#dec-cl-10)). The run goes through the Pre-flight as every run, and above the free range only the User approves it, in the window ([DEC-CL-07](#dec-cl-07)). A query Claude makes stays a query of the User, in their panel of Query. *Decided on 2026-11-28, by Max: "I would agree to do create and run but it's imperative to always run check lens first", so "the only gain is to build and run in 1 step"; asked whether Data Hub enforces the Lens check: "Enforce it"; and where the queries of Claude land: "In the panel, as today".*

## Terms

| Term | Meaning |
| --- | --- |
| tool | One action the MCP server offers Claude, such as reading a Resource. Ordinary word |
| get tool, show tool | A tool that answers Claude in text, and a tool that shows the User an MCP App ([FR-CL-01](#fr-cl-01)). Ordinary words |
| MCP App | An interactive window in the conversation in Claude, drawn by Data Hub with the components of the web app ([DEC-DH-15](../../overview/data-hub.md#dec-dh-15)) and without its navigation ([DEC-LR-08](16-learning.md#dec-lr-08)). The name of an extension of MCP, not a Defined Term of Data Hub |
| server instructions | The text the MCP server gives Claude when it connects, which Claude keeps for the whole conversation. Ordinary words |

## How Claude works with Data Hub

1. **Connect.** The User adds Data Hub as a connector in Claude and signs in with Google through identity ([TR-PF-06](../technical/00-platform.md#tr-pf-06)). Claude stays connected for 30 days after its last use ([DEC-PF-18](../technical/00-platform.md#dec-pf-18)).
2. **Learn the house rules.** On connecting, Claude receives the server instructions: what Data Hub is, its concepts, and the rules of this file ([FR-CL-14](#fr-cl-14)).
3. **Ask.** The User asks in their own words. Claude picks the tools; each runs as the User, with their Access Token, and sees exactly what they see in the web app ([FR-CH-03](13-channels.md#fr-ch-03), [TR-PF-05](../technical/00-platform.md#tr-pf-05)).
4. **Answer.** Claude answers from what the tools return, names the Level of every Resource it uses, and links to its page in Data Hub.
5. **Show.** Where the User should see something rather than read about it, or must decide, a show tool opens an MCP App in the conversation.
6. **Decide.** Claude writes a change it prepared only after the User agrees to it. A change that cannot be undone, and the approval of a query that reads a lot, are given by the User in an MCP App, never by Claude.

## Resources through the MCP

Every endpoint around Resources, with the tool that answers it. Who may use a tool follows who may call its endpoint: Claude never sees or does more than the User ([FR-SR-31](04-stacks-and-resources.md#fr-sr-31)).

### Find

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "What can I see?" | `list_resources` | catalogue `GET /resources`, to add ([FR-CL-04](#fr-cl-04)) | Every User | Text |
| "Is there anything on leads?" | `search` | catalogue `GET /search` ([FR-CO-37](03-collections.md#fr-co-37)) | Every User | Text |

### Read

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "What is in Agency purity?" | `get_resource` | catalogue `GET /resources/:id`, query `GET /resources/:id/storage` | Whoever sees it | Text |
| "Show me Agency purity" | `show_resource` | The same | Whoever sees it | MCP App: the Resource Card ([FR-CL-07](#fr-cl-07)) |
| "Where does it come from?" | `get_resource_lineage` | catalogue `GET /resources/:id/lineage` | Whoever sees it | Text |
| "What can I join it with?" | `get_related_resources` | catalogue `GET /resources/:id/related` | Whoever sees it | Text |
| "What happened to it lately?" | `get_resource_log` | catalogue `GET /resources/:id/log` | Whoever sees it | Text |
| "Who queries it?" | `get_resource_queries` | query `GET /resources/:id/queries` | Owner Unit and Data Team ([DEC-SR-41](04-stacks-and-resources.md#dec-sr-41)) | Text |

### Look at the data

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Show me some rows of last week" | `preview_resource` | query `POST /resources/:id/preview/choices`, `…/preview/preflight`, `…/preview/runs` and `…/preview/requests` | Whoever sees it | MCP App: the Preview ([FR-CL-09](#fr-cl-09)) |
| "And the next 100?" | `get_result_page` | query `GET /runs/:ref/rows` | Who ran it | Text |

### Describe

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Write a Business Description for it" | `update_resource_card` | catalogue `PATCH /resources/:id` | Owner Unit and Data Team | Text, written after the User agrees ([FR-CL-10](#fr-cl-10)) |
| "Describe its fields" | `describe_fields` | catalogue `PUT /resources/:id/fields` | Owner Unit and Data Team | Text, written after the User agrees |
| "I've seen what changed" | `mark_changes_seen` | catalogue `POST /resources/:id/changes/seen` | Owner Unit and Data Team | Text, after the User agrees ([FR-CL-11](#fr-cl-11)) |

### Publish and deprecate

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Publish it" | `publish_resource` | catalogue `POST /resources/:id/publication` | A member of the Owner Unit ([FR-SR-16](04-stacks-and-resources.md#fr-sr-16)) | MCP App: the publication, which only the User completes ([FR-CL-12](#fr-cl-12)) |
| "Deprecate it, use X instead" | `deprecate_resource` | catalogue `PUT /resources/:id/deprecation` | Owner Unit and Data Team | Text, after the User agrees ([FR-CL-11](#fr-cl-11)) |
| "Take the deprecation away" | `undeprecate_resource` | catalogue `DELETE /resources/:id/deprecation` | Owner Unit and Data Team | Text, after the User agrees |

### Discuss

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Did anyone ask about this?" | `get_messages` | catalogue `GET /messages/on/resource/:id`, `GET /messages/:id` | Whoever sees it | Text |
| "Ask the Owner why March is missing" | `write_message` | catalogue `POST /messages` | Whoever sees it | Text, posted after the User agrees ([FR-CL-13](#fr-cl-13)) |
| "Answer that it is fixed" | `reply_to_message` | catalogue `POST /messages/:id/replies` | Whoever sees the Message | Text, posted after the User agrees |
| "What do I still have to follow up?" | `get_messages` | catalogue `GET /messages?mark=` | The User, their own marks | Text ([FR-CL-40](#fr-cl-40)) |
| "Flag this one to follow up" | `mark_message` | catalogue `PUT` and `DELETE /messages/:id/marks/:mark` | Whoever sees the Message, for themselves | Set or taken off when the User asks ([DEC-UX-367](../../design/principles.md#dec-ux-367)) |
| "Delete the Question I posted by mistake" | `delete_message` | catalogue `DELETE /messages/:id` | Its writer, the Owner Unit of its object, the Data Team | Deleted for everyone, after the User agrees ([DEC-CV-17](14-conversations.md#dec-cv-17)) |
| "The description of lead_source is wrong, tell the Data Team" | `report_description` | catalogue `POST /resources/:id/description-reports` | Who may write Messages on the Resource | A Request to the Data Team, or the waiting one joined, after the User agrees to the description, what is wrong and what it should say ([FR-CV-17](14-conversations.md#fr-cv-17), [DEC-CV-17](14-conversations.md#dec-cv-17)) |

### Concepts and how-to-use

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "What is a Lens?" | `explain` | The Learning Cards in `packages/learning` ([TR-LR-01](../technical/16-learning.md#tr-lr-01)) | Every User | Text, with the card ([FR-CL-15](#fr-cl-15)) |
| "Show me that card" | `show_learning_card` | The same | Every User | MCP App: the steps of the card ([FR-LR-26](16-learning.md#fr-lr-26)) |
| "What can you do in Data Hub?" | `how_to_use` | None: the MCP server itself, with the Permission group and Permissions of the User | Every User | Text; also a prompt in the menu of Claude ([FR-CL-16](#fr-cl-16)) |
| "Who am I in Data Hub?" | `who_am_i` | The Access Token | Every User | Text; built |

### Not through the MCP

| Endpoint | What it does | Why not |
| --- | --- | --- |
| catalogue `GET /resources?collection=none` | The Resources without a Collection | The work of the Data Admin ([DEC-CL-01](#dec-cl-01)) |
| catalogue `POST /collections/:id/resources`, `PUT` and `DELETE /resources/:id/collection` | Adding Resources to a Collection, moving and removing them ([FR-CO-31](03-collections.md#fr-co-31)) | The work of the Data Admin |
| catalogue `PUT /resources/:id/details`; registry `GET /nodes/:id/proposal`, `GET /domain-model` | The Grain, partition, cluster and mappings of a Resource | The work of the Data Admin |
| catalogue `POST /internal/resources`; registry `GET /internal/nodes/:id/lineage`, `POST /webhooks/dbt-cloud` | Calls between services and from dbt Cloud | No User calls them |
| registry `GET /projects`, `/runs`, `/nodes`, `/nodes/:id`, `/nodes/:id/lineage`, `POST /runs/:runId/reprocess` | The dbt projects, their runs and their Nodes | The plumbing of the Data Team, not the Resources |

Claude answers a question about these with where in Data Hub it happens and who does it ([FR-CL-03](#fr-cl-03)).

## Queries through the MCP

Free SQL over the Resources a User sees ([FR-SR-26](04-stacks-and-resources.md#fr-sr-26)), through the same endpoints as Query in the web app ([FR-SR-41](04-stacks-and-resources.md#fr-sr-41)). A query Claude makes is a query of the User: it is in their panel of Query at once, and they can go on with it there.

### Build a query

| Step | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| 1 · Find the Resources | `list_resources`, `search` | catalogue `GET /resources`, to add ([FR-CL-04](#fr-cl-04)); `GET /search` | Every User | Text |
| 2 · Know them: fields, partition, Grain, what joins | `get_resource`, `get_related_resources` | catalogue `GET /resources/:id`, `GET /resources/:id/related`; query `GET /resources/:id/storage` | Whoever sees them | Text |
| 3 · A Lens first | `suggest_lenses` | query `GET /lenses/suggestions` | Every User | Text ([FR-CL-17](#fr-cl-17)) |
| 4 · Make the query, after the Lens check | `create_query` | query `GET /lenses/suggestions`, `POST /queries` | Every User | Text ([FR-CL-18](#fr-cl-18), [FR-CL-41](#fr-cl-41)) |
| 4 to 6 in one call · Make and run it, after the Lens check | `create_and_run_query` | query `GET /lenses/suggestions`, `POST /queries`, `POST /queries/:id/runs` | Every User whose results reach Claude | MCP App: the result, or the Lens that may answer ([FR-CL-41](#fr-cl-41)) |
| 5 · Check it until it can run | `check_query` | query `POST /queries/:id/preflight` | Its author | Text ([FR-CL-19](#fr-cl-19)) |
| 6 · Run it | `run_query` | query `POST /queries/:id/runs`, `POST /queries/:id/requests`; catalogue `GET /requests` | Its author | MCP App: the result ([FR-CL-20](#fr-cl-20), [FR-CL-21](#fr-cl-21)) |
| 7 · Read further | `get_result_page` | query `GET /runs/:ref/rows` | Who ran it | Text |

### Find and change a query

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "What did I query last week?" | `list_queries` | query `GET /queries` | Every User their own; the Data Team everyone's ([DEC-CL-12](#dec-cl-12)) | Text ([FR-CL-23](#fr-cl-23)) |
| "Show me that query again" | `show_query` | query `GET /queries/:id`, `GET /runs/:ref/rows` | Its author and the Data Team | MCP App: the result ([FR-CL-21](#fr-cl-21)) |
| "What did it give before?" | `get_query` | query `GET /queries/:id`, `GET /queries/:id/runs` | Its author and the Data Team | Text |
| "Call it Partner share per week" | `update_query` | query `PATCH /queries/:id` | Its author | Text |

### Not through the MCP, for queries

| Endpoint | What it does | Why not |
| --- | --- | --- |
| query `PUT` and `DELETE /queries/:id/hidden` | Hiding a query from the panel of Query, and showing it again | A matter of the panel of Query |
| query `GET /queries/days` | How many queries each day holds | The periods and chips of the panel of Query |
| query and catalogue `/internal/…` | Calls between services and from Cloud Scheduler | No User calls them |

### Projects

A Project keeps the queries of one piece of work together ([FR-SR-63](04-stacks-and-resources.md#fr-sr-63)); Claude sets one up and keeps the queries of an analysis in it ([FR-CL-39](#fr-cl-39), [DEC-CL-23](#dec-cl-23)).

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Which projects am I in?" | `list_projects` | query `GET /projects` | Who may make queries | Text |
| "What is in Credit leads Q4?" | `get_project` | query `GET /projects/:id` | Who is in it | Text |
| "Set up a project for this analysis" | `create_project` | query `POST /projects` | Who may make queries | Text |
| "Make a query for it in the project" | `create_query` with `project` | query `POST /queries` | Who is in it | Text |
| "Put that query in the project" | `add_query_to_project` | query `GET /queries/:id`, `PUT /projects/:id/queries/:queryId` | Who is in it, for a query they write | Text |
| "Take it out of the project" | `remove_query_from_project` | query `DELETE /projects/:id/queries/:queryId` | Who is in it | Text |
| "Rename it", "put the funnel queries first" | `update_project` | query `PATCH /projects/:id`, `PUT /projects/:id/order` | Who is in it | Text |

| Endpoint | What it does | Why not through the MCP |
| --- | --- | --- |
| query `PUT` and `DELETE /projects/:id/members/:userId` | Sharing a Project with a colleague, taking someone out of it, and leaving it | It tells colleagues, and changes who works on it: the User does it on its page ([DEC-CL-23](#dec-cl-23)) |
| query `DELETE /projects/:id` | Deleting a Project for everyone in it | It is gone for all of them: the User does it on its page |

## Lenses through the MCP

A Lens answers a question that comes back ([DEC-CL-10](#dec-cl-10)): Claude offers it before it writes a query, reads what it asks, and runs it for the User with the values of their question. A run of a Lens is a run of the query of the User of that Lens, in their Query Log ([FR-LE-12](09-lenses.md#fr-le-12)), marked Claude ([FR-CL-22](#fr-cl-22)), within the same ranges as on the page of the Lens.

| The User asks | Tool | Endpoint | Who | Answer |
| --- | --- | --- | --- | --- |
| "Is there a Lens for this?" | `suggest_lenses` | query `GET /lenses/suggestions` | Every User | Text ([FR-CL-17](#fr-cl-17)) |
| "What does that Lens ask?" | `get_lens` | query `GET /lenses/:id` | Whoever sees the Lens | Text ([FR-CL-37](#fr-cl-37)) |
| "Run it for last week" | `run_lens` | query `POST /lenses/:id/runs` | Whoever sees the Lens | MCP App: the result ([FR-CL-36](#fr-cl-36)) |
| The button of the User, above 100 MB | `run_lens_approved` | query `POST /lenses/:id/runs`, approved | Whoever sees the Lens | MCP App: the result |

### Not through the MCP, for Lenses

| What | Why not |
| --- | --- |
| Making a Lens of a query, changing, updating and deleting it | The work of its Owner Unit, in the web app ([DEC-UX-27](../../design/principles.md#dec-ux-27)) |
| A Request to the Data Team on a Lens | Part of making a Lens, by its author, in the web app; one run of a Lens above 1 GB does not go to the Data Team |
| A Lens in Excel | Excel reads it itself, with an Excel key ([DEC-CH-06](13-channels.md#dec-ch-06)) |

## Requirements

<a id="fr-cl-01"></a>
### FR-CL-01 · A tool either informs Claude or shows the User

**Status:** Implemented · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html), [mcp-resource-preview](../../design/screens/mcp-resource-preview.html), [mcp-resource-publish](../../design/screens/mcp-resource-publish.html), [mcp-query](../../design/screens/mcp-query.html)

A get tool, and a tool that lists or searches, answers Claude in text with structured data, for Claude to reason with and to write its answer from. A show tool opens an MCP App with the same data for the User, when the User asks to see the object or must decide something; Claude gets a short account of what it showed. Where the client of the User cannot show an MCP App, a show tool answers in text with a link to the same place in Data Hub. This works out [DEC-CL-02](#dec-cl-02).

*Note of 2026-11-01, on building it: the MCP App is one page, with the values of `docs/design/tokens.css`, checked by a test; it is plain HTML rather than the components of `packages/ui`, which would need a build of their own for it ([DEC-PF-28](../technical/00-platform.md#dec-pf-28)).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-02"></a>
### FR-CL-02 · Claude sees what the User sees, and nothing it may not

**Status:** Implemented · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html)

Every tool runs as the signed-in User, with their Access Token, through the same endpoints as the web app. An object the User may not see answers as one that does not exist ([FR-CO-17](03-collections.md#fr-co-17), [FR-SR-31](04-stacks-and-resources.md#fr-sr-31)): Claude says it found nothing it may show, never that something exists but is hidden, and never guesses at what it might hold.

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-03"></a>
### FR-CL-03 · Claude says where in Data Hub what it cannot do happens

**Status:** Implemented · **Screens:** [mcp-resource-publish](../../design/screens/mcp-resource-publish.html)

When a User asks for what Claude has no tool for, the work of the Data Admin ([DEC-CL-01](#dec-cl-01)), or for what the User may not do, such as publishing a Resource of an Owner Unit they are not in ([FR-SR-16](04-stacks-and-resources.md#fr-sr-16)), Claude says what happens where and by whom, and links to the page in Data Hub. It does not look for another way to do it.

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-04"></a>
### FR-CL-04 · Everything a User sees, in one list

**Status:** Implemented

`list_resources` lists every Resource the User sees, by Collection: its Display Name, its Level, whether it is deprecated, and the first sentence of its description. For the Owner Unit and the Data Team it lists the Resources that are not published or are withdrawn too, marked so. It can be narrowed to one Collection. Unlike the search, it needs no words and has no limit of 20 ([FR-CO-37](03-collections.md#fr-co-37)). catalogue has no endpoint for it yet ([OP-CL-03](#op-cl-03)). This works out [DEC-CL-03](#dec-cl-03).

*Note of 2026-11-01, on building it: mcp lists them from `GET /collections` of catalogue, which gives the Resources the User sees in each Collection, so no new endpoint was needed ([OP-CL-03](#op-cl-03)); the first sentence of the descriptions comes when the list is narrowed to one Collection.*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-05"></a>
### FR-CL-05 · Every answer about a Resource names its Level and its state

**Status:** Implemented · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html), [mcp-resource-preview](../../design/screens/mcp-resource-preview.html), [mcp-resource-publish](../../design/screens/mcp-resource-publish.html), [mcp-query](../../design/screens/mcp-query.html)

Whenever Claude uses a Resource, in a list, an answer or a query, it names its Level ([DEC-MR-06](06-maturity-and-release.md#dec-mr-06)) and, when it is deprecated, why and what to use instead ([FR-SR-50](04-stacks-and-resources.md#fr-sr-50)). To its Owner Unit and the Data Team it also says when the Resource is not published or is withdrawn ([DEC-SR-26](04-stacks-and-resources.md#dec-sr-26)). Every tool returns these with the Resource, so Claude needs no second call for them.

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-06"></a>
### FR-CL-06 · Every answer about an object links to it in Data Hub

**Status:** Implemented · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html), [mcp-resource-preview](../../design/screens/mcp-resource-preview.html), [mcp-resource-publish](../../design/screens/mcp-resource-publish.html), [mcp-query](../../design/screens/mcp-query.html)

Each tool that returns an object returns the address of its page in Data Hub, at the tab that matches what was asked: Overview, Columns, Lineage, History or Preview. Claude gives it with its answer, and every MCP App carries "Open in Data Hub" in place of the navigation of Data Hub ([components](../../design/components.md)). *Note of 2026-11-17: every such link has one form, with the mark of Data Hub, and leads to the spot ([DEC-CL-19](#dec-cl-19)).*

*Note of 2026-11-01, on building it: the pages of the web app have no address per tab, so the link opens the page of the object.* *Note of 2026-11-17, on building [DEC-CL-19](#dec-cl-19): the page of a Resource now has an address per tab and per part of its Overview, such as `/resources/{id}/gaps`; the window of the Owner Journey links there, and the other MCP Apps to the tab they show.*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-07"></a>
### FR-CL-07 · Reading a Resource

**Status:** Implemented · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html)

`get_resource` gives Claude the Resource Card: its Display Name and Key, its Collection and Owner Unit, its Level and Publication; the description of the table and of every field, the Business Description and the one from dbt each marked with where it comes from ([FR-RC-18](05-resource-card.md#fr-rc-18)); the fields left out; its Grain, its partition and cluster columns with a sentence on how to query it cheaply, and its size ([FR-SR-39](04-stacks-and-resources.md#fr-sr-39)); its intended use, pitfalls, Known Gaps and since when it is reliable; its key fields and Parameters; and the changes since its last Confirmation ([FR-MR-12](06-maturity-and-release.md#fr-mr-12)). `show_resource` shows the same to the User as an MCP App, with its Overview and Columns.

*Note of 2026-11-04: `get_resource` gives the Summary of the Resource, in its order and with its weights ([FR-CL-25](#fr-cl-25)).* *Note of 2026-11-04: `show_resource` gives Claude the same Summary, and its MCP App opens on the Summary in place of the Overview ([FR-CL-26](#fr-cl-26)).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

*Note of 2026-11-20: the Resource Card has no Parameters any more ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*


<a id="fr-cl-08"></a>
### FR-CL-08 · Lineage, related Resources, Log and queries

**Status:** Implemented

`get_resource_lineage` gives the models up- and downstream of a Resource with their layers and projects, and which of them are Resources the User sees ([FR-SR-54](04-stacks-and-resources.md#fr-sr-54)). `get_related_resources` gives, for each mapped field, the other Resources the User sees that carry the same identity, so that Claude knows what to join on ([FR-RC-09](05-resource-card.md#fr-rc-09)). `get_resource_log` gives its Log, newest first ([FR-RC-05](05-resource-card.md#fr-rc-05)). `get_resource_queries` gives its Owner Unit and the Data Team the queries on it ([FR-SR-44](04-stacks-and-resources.md#fr-sr-44)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-09"></a>
### FR-CL-09 · A Preview in the conversation, with its Pre-flight

**Status:** Implemented · **Screens:** [mcp-resource-preview](../../design/screens/mcp-resource-preview.html)

`preview_resource` opens the Preview of a Resource as an MCP App: its Parameters and window as on its page ([FR-SR-38](04-stacks-and-resources.md#fr-sr-38)), the Pre-flight ([FR-SR-36](04-stacks-and-resources.md#fr-sr-36)) and the first page of 100 rows ([FR-SR-51](04-stacks-and-resources.md#fr-sr-51)). Claude chooses the Parameters from the question, and the User can change them in the MCP App. Up to 100 MB it runs at once, and Claude gets the rows as well, for every Resource the User sees ([DEC-CL-06](#dec-cl-06)). From 100 MB to 1 GB the MCP App shows what it reads, and it runs only once the User approves it there. Above 1 GB the MCP App offers to send a Request to the Data Team ([DEC-SR-29](04-stacks-and-resources.md#dec-sr-29), [MSG-QRY-01](message-catalogue.md#msg-qry-01)). Claude itself can neither approve a run nor send a Request ([DEC-CL-07](#dec-cl-07)). Every run goes into the Query Log ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)), and nothing is exported ([FR-CH-01](13-channels.md#fr-ch-01)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-10"></a>
### FR-CL-10 · Claude helps the Owner describe a Resource

**Status:** Implemented

For its Owner Unit and the Data Team, Claude can write what Data Hub keeps about a Resource: its Business Description and those of its fields, its intended use, pitfalls, Known Gaps, since when it is reliable, its key fields and Parameters ([FR-RC-15](05-resource-card.md#fr-rc-15), [FR-RC-16](05-resource-card.md#fr-rc-16)). Claude first shows what it will write, field by field, next to what is there now, and writes only after the User agrees; the Log names the User, through Claude ([DEC-CL-08](#dec-cl-08)). A Business Description of the table is written from Described on, as in the web app.

*Note of 2026-11-01, on building it: "through Claude" in the Log ([DEC-CL-08](#dec-cl-08)) is not built yet: the Access Token does not say through which client a User came, so catalogue cannot tell ([OP-CL-10](#op-cl-10)). The same holds for [FR-CL-11](#fr-cl-11), [FR-CL-12](#fr-cl-12) and [FR-CL-13](#fr-cl-13).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

*Note of 2026-11-20: Claude writes Key Fields, no Parameters ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*


<a id="fr-cl-11"></a>
### FR-CL-11 · Marking changes seen, deprecating and taking it back

**Status:** Implemented

For its Owner Unit and the Data Team, Claude can mark the changes since the last Confirmation seen ([FR-MR-12](06-maturity-and-release.md#fr-mr-12)), deprecate a published Resource with the reason of the User and, if any, what to use instead, and take the deprecation away again ([FR-SR-50](04-stacks-and-resources.md#fr-sr-50)). Claude first says what will change and who will see it, as a deprecation shows to everyone who sees the Resource, and acts only after the User agrees; the Log names the User, through Claude ([DEC-CL-08](#dec-cl-08)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-12"></a>
### FR-CL-12 · The Owner publishes in the MCP App, not Claude

**Status:** Implemented · **Screens:** [mcp-resource-publish](../../design/screens/mcp-resource-publish.html)

`publish_resource` opens the same publication as the page of the Resource ([FR-SR-49](04-stacks-and-resources.md#fr-sr-49)): who will see it once published, what Data Hub checked, that the User may publish it ([FR-SR-16](04-stacks-and-resources.md#fr-sr-16)) and that it is Described ([FR-SR-17](04-stacks-and-resources.md#fr-sr-17)), and the declaration with "Publish and confirm" ([DEC-UX-63](../../design/principles.md#dec-ux-63)). Only the click of the User publishes, on a button Claude cannot use ([DEC-CL-07](#dec-cl-07)), as a Publication cannot be undone ([DEC-SR-28](04-stacks-and-resources.md#dec-sr-28)); the Log says it was published through Claude ([DEC-CL-08](#dec-cl-08)). Claude can prepare it: check whether the Resource is ready, and say what is missing when it is not.

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-13"></a>
### FR-CL-13 · Messages on a Resource, through Claude

**Status:** Implemented

`get_messages` gives the Messages on a Resource with their replies, newest first, in their laid-out text ([FR-CV-04](14-conversations.md#fr-cv-04), [FR-CV-15](14-conversations.md#fr-cv-15)). `write_message` places a Question, Remark or Signal on it ([DEC-SR-20](04-stacks-and-resources.md#dec-sr-20)), and `reply_to_message` replies in a conversation. A Message is never private and reaches the Owner, and a Signal the Data Team ([DEC-CV-04](14-conversations.md#dec-cv-04)), so Claude first shows its kind and its exact text, and posts it under the name of the User only after the User agrees; its Log Entry says it came through Claude ([DEC-CL-08](#dec-cl-08)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-14"></a>
### FR-CL-14 · Claude knows the concepts of Data Hub from the start

**Status:** Implemented

The server instructions tell Claude what Data Hub is, its concepts in a sentence or two each, and the rules of this file, [FR-CL-02](#fr-cl-02) to [FR-CL-13](#fr-cl-13). The concepts are those a User meets: Collection and Owner Unit; Resource, its Level, Publication and Confirmation, deprecated and withdrawn; the Data Team; Query and the Pre-flight; Lens; Message; Learning Card and the Learning Centre. The sentences of each concept are the core idea of the Learning Card that explains it in the Compass, so that Claude and Data Hub say the same ([DEC-CH-04](13-channels.md#dec-ch-04)). The MCP server reads them from the Learning Cards in `packages/learning`, as the web app does ([TR-LR-01](../technical/16-learning.md#tr-lr-01)); which card explains which concept is [OP-CL-07](#op-cl-07).

*Note of 2026-11-02: the rules in the server instructions also include analysing in SQL ([FR-CL-24](#fr-cl-24), [DEC-CL-14](#dec-cl-14)), next to those of [FR-CL-02](#fr-cl-02) to [FR-CL-23](#fr-cl-23).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-15"></a>
### FR-CL-15 · Claude explains a concept with its Learning Card

**Status:** Implemented

`explain` gives, for a concept of Data Hub, a name such as `creditLead` ([FR-LR-37](16-learning.md#fr-lr-37)) or a term of the Glossary, the Learning Cards that explain it: their number and title, the core idea, what knowing it brings, and their address in the Learning Centre. Claude answers with the core idea and offers the card; `show_learning_card` shows its steps as an MCP App ([FR-LR-26](16-learning.md#fr-lr-26)). It lists only the cards that are written, as a pop-out does ([DEC-LR-28](16-learning.md#dec-lr-28)). Claude does not make up a definition of its own for a concept Data Hub explains.

*Note of 2026-11-01, on building it: `explain` reads the written cards of `packages/learning`; `show_learning_card`, the steps of a card as an MCP App ([FR-LR-26](16-learning.md#fr-lr-26)), is not built yet.*

*Note of 2026-11-12, after evaluating the learning-card skill: `explain` matched words as they were, in English only, so the reader's own question ("What do I need to do with this message?") found unrelated cards on "what" and "need", and "ownership" or a question in Dutch found none. It now matches word stems, leaves out common words in English and Dutch, and searches the Dutch of a card and the reader's question of its Why now too. The search lives in `packages/learning/src/explain.ts`, which `node scripts/learning-card.ts links` uses as well ([TR-LR-01](../technical/16-learning.md#tr-lr-01)).*

*Note of 2026-11-14: in prod `explain` offered draft cards too, with a link to a page the Learning Centre of prod does not show. It now offers in prod only the reviewed cards, as the web app does ([DEC-LR-25](16-learning.md#dec-lr-25)); both use `shownIn` of `packages/learning`.*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-16"></a>
### FR-CL-16 · How to use Data Hub with Claude

**Status:** Implemented

`how_to_use` tells the User what Claude can do for them in Data Hub, by what they may: every User finds, reads, previews, queries and discusses; the Owner Unit of a Collection also describes, publishes and deprecates its Resources. Each part comes with three example questions, and with what stays in the web app ([FR-CL-03](#fr-cl-03)). It is offered as a prompt in the menu of Claude, "Start with Data Hub", and Claude calls it when the User asks what it can do. This works out [DEC-CL-04](#dec-cl-04); it lives in Claude only ([DEC-CL-09](#dec-cl-09)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-17"></a>
### FR-CL-17 · A Lens first, then a query

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

Before Claude writes a new query, `suggest_lenses` gives the Lenses that use its Resources: first those on exactly these Resources, then those on these and more, only Lenses that run now ([FR-SR-47](04-stacks-and-resources.md#fr-sr-47), [DEC-SR-43](04-stacks-and-resources.md#dec-sr-43)), in each group those that share most words with the question first ([FR-SR-48](04-stacks-and-resources.md#fr-sr-48)). When one answers the question, Claude offers it, with what it shows and a link to it, and writes a query only when the User wants their own. Running a Lens through Claude is the chapter Lenses. This works out [DEC-CL-10](#dec-cl-10).

*Note of 2026-11-28: Data Hub enforces it, when Claude makes a query ([FR-CL-41](#fr-cl-41), [DEC-CL-24](#dec-cl-24)).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-18"></a>
### FR-CL-18 · Claude makes a query on the Resources it needs

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

`create_query` makes a query of the User, with a name, the question in the words of the User, and the 1 to 10 Resources it reads ([FR-SR-45](04-stacks-and-resources.md#fr-sr-45), [DEC-UX-73](../../design/principles.md#dec-ux-73)). It reads only those, so Claude chooses them before it writes the SQL; when it needs another Resource, it makes a new query started from this one, as Query does. The query is in the panel of Query of the User at once.

*Note of 2026-11-28: a Lens that may answer comes back instead of the query, until the User wants their own; `create_and_run_query` makes and runs it in one call ([FR-CL-41](#fr-cl-41), [DEC-CL-24](#dec-cl-24)).*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-19"></a>
### FR-CL-19 · Claude checks the SQL until it can run

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

`check_query` keeps the SQL and its Parameters, and gives the Pre-flight ([FR-SR-36](04-stacks-and-resources.md#fr-sr-36)): whether it can run, what it reads and in which range, how many partitions, what keeps it from running and what it warns about. Claude fixes what the Pre-flight names: a table outside the Resources of the query, a Parameter that is not defined ([DEC-UX-71](../../design/principles.md#dec-ux-71)), a filter a partition column requires ([DEC-SR-35](04-stacks-and-resources.md#dec-sr-35)), and what BigQuery refuses in its own words. Where the Pre-flight warns that a partition column is not filtered ([FR-SR-40](04-stacks-and-resources.md#fr-sr-40)), Claude adds a filter, unless the User needs every partition. Claude also follows what the Resource Card says, such as a week that is not complete yet. It never runs a query the Pre-flight says cannot run.

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-20"></a>
### FR-CL-20 · Claude runs a query within the same limits as Query

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

`run_query` runs the query as its author, with the checks of Query again, a byte limit and a label with the User ([FR-SR-27](04-stacks-and-resources.md#fr-sr-27), [FR-SR-41](04-stacks-and-resources.md#fr-sr-41)). Up to 100 MB it runs at once, and Claude gets the first 100 rows ([DEC-CL-06](#dec-cl-06)). From 100 MB to 1 GB the User approves it in the MCP App, and above 1 GB sends a Request to the Data Team there ([DEC-SR-29](04-stacks-and-resources.md#dec-sr-29), [DEC-CL-07](#dec-cl-07)). Once the Data Team accepted a Request, the query runs above 1 GB for its author, also after its SQL changed ([DEC-SR-36](04-stacks-and-resources.md#dec-sr-36)); while a Request waits, Claude says since when, and sends no second one. Every run goes into the Query Log with its Query ID ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-21"></a>
### FR-CL-21 · The result of a query in an MCP App

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

`run_query` and `show_query` show the result as an MCP App: the name and question of the query, the Resources it reads with their Level, the grid of Query with 100 rows a page read from the same run ([FR-SR-51](04-stacks-and-resources.md#fr-sr-51)), what it read, its Query ID, the SQL to look at, folded, and "Open in Query". The SQL and the Parameters are not edited in the MCP App: the User asks Claude, or goes on in Query ([OP-CL-09](#op-cl-09)). This works out [DEC-CL-13](#dec-cl-13).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-22"></a>
### FR-CL-22 · A query through Claude is marked so

**Status:** Implemented · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

A query made through Claude, and every run through Claude of a query or a Preview, is marked so ([DEC-CL-11](#dec-cl-11)): the panel of Query labels it Claude ([FR-SR-43](04-stacks-and-resources.md#fr-sr-43), [DEC-UX-74](../../design/principles.md#dec-ux-74)), so does the tab History of the Resources it reads ([FR-SR-44](04-stacks-and-resources.md#fr-sr-44)), and the Query Log keeps it. query keeps no such mark yet ([OP-CL-10](#op-cl-10)).

*Note of 2026-11-01: not built with the other tools; it needs the client in the Access Token, a mark in query and a label in the panel of Query ([OP-CL-10](#op-cl-10)).*

*Note of 2026-11-02, on building it: built as [TR-SR-24](../technical/04-stacks-and-resources.md#tr-sr-24) ([DEC-CL-15](#dec-cl-15)). The panel of Query and the tab History of a Resource label a query made through Claude "Claude"; the history of a query says "through Claude" of each run that ran so. A Preview and the runs of a Lens are no query of their own, so only their runs carry the mark.*

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-23"></a>
### FR-CL-23 · Finding a query again, and everyone's for the Data Team

**Status:** Implemented

`list_queries` lists the queries of the User, newest first, narrowed by a period or by words, each with what it ran on, how many runs it has, and whether it went to the Data Team ([FR-SR-43](04-stacks-and-resources.md#fr-sr-43)). `get_query` gives one with its SQL, Resources, Parameters, last runs, Request, whether it is Broken and the Lens made of it. `update_query` changes its name, question, SQL or Parameters, for its author. For the Data Team, `list_queries` also lists the queries of everyone, with who ran them and their SQL, as in Query ([DEC-CL-12](#dec-cl-12)); nobody else sees the queries of others ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

<a id="fr-cl-24"></a>
### FR-CL-24 · Claude analyses in SQL, and shows what answers

**Status:** Implemented

The server instructions tell Claude to analyse the rows it gets, and to do the work in SQL: to group, count, sum and compute rates in the query, so that BigQuery does it within the ranges of the Pre-flight ([DEC-SR-29](04-stacks-and-resources.md#dec-sr-29)) and Claude reads a small result, reading further pages with `get_result_page` only when the answer needs them. What Claude shows the User is what answers the question, never whole tables to copy elsewhere: Data Hub has no exports ([FR-CH-01](13-channels.md#fr-ch-01)). This works out [DEC-CL-14](#dec-cl-14). It holds where the Permission group of the User shows results in Claude; where it shows them in a card only, or not in Claude, the instructions say that Claude reads no rows, and Claude helps from the shape of the result ([FR-CL-28](#fr-cl-28)).

*Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
<a id="fr-cl-25"></a>
### FR-CL-25 · Claude reads the Summary of a Resource

**Status:** Implemented · **Source:** Max, 2026-11-04

`get_resource` gives Claude the Summary of the Resource ([FR-RC-19](05-resource-card.md#fr-rc-19)): its parts in the order of the Summary, each with its weight and what that weight asks of Claude ([DEC-RC-17](05-resource-card.md#dec-rc-17)). Read first holds in every answer about the Resource; Before you query decides how Claude writes its SQL; When interpreting results decides what Claude says a result means; Context is background. It holds the Business Description as Markdown and the curated Q&A of the Owner and the Data Team ([FR-RC-22](05-resource-card.md#fr-rc-22)), and leaves out a part with nothing in it, as the page does. The fields of every column stay as [FR-CL-07](#fr-cl-07) lists them.

<a id="fr-cl-26"></a>
### FR-CL-26 · The Summary first, also when the Resource is shown

**Status:** Implemented · **Source:** Max, 2026-11-04 ([DEC-CL-16](#dec-cl-16)) · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html)

`get_resource` and `show_resource` both give Claude the Summary of the Resource ([FR-CL-25](#fr-cl-25)) first: as the first text of the answer, and first in its data, before the card. The MCP App of `show_resource` opens on the Summary, every part in its order, numbered and with its weight, as the Overview of Data Hub shows it ([FR-RC-19](05-resource-card.md#fr-rc-19)), with Columns as its second tab; "Its fields" opens Columns, and "Open in Data Hub" stays at its foot ([FR-CL-06](#fr-cl-06)).

<a id="fr-cl-27"></a>
### FR-CL-27 · An MCP App fits a phone, and folds

**Status:** Implemented · **Source:** Max, 2026-11-04 ([DEC-UX-180](../../design/principles.md#dec-ux-180), [DEC-UX-181](../../design/principles.md#dec-ux-181)) · **Screens:** [mcp-resource](../../design/screens/mcp-resource.html), [mcp-resource-preview](../../design/screens/mcp-resource-preview.html), [mcp-resource-publish](../../design/screens/mcp-resource-publish.html), [mcp-query](../../design/screens/mcp-query.html)

Every MCP App of Data Hub reads well at the width of a phone, 360 px or less: it lays out its own width in one column, nothing in it is wider than its frame, a table of data scrolls in its own box, its tabs and buttons are at least 44 px high, and nothing is told only on hover. Every MCP App has a button at its top right that folds it to its head and unfolds it again.

<a id="fr-cl-28"></a>
### FR-CL-28 · A result reaches Claude as the Permission group of the User says

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-PL-05](12-permissions-and-library-cards.md#dec-pl-05), [DEC-UX-193](../../design/principles.md#dec-ux-193)) · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

The result of a query, a Preview or a Lens reaches Claude as `claude.results` of the Permission group of the User says. **In Claude:** Claude reads the rows and works on them, as [DEC-CL-06](#dec-cl-06) says. **In a card only:** the User sees the rows in the MCP App; Claude reads the shape of the result, its columns and their types, the number of rows, what it read, the Levels and the link, without any value, the values of the choices of a Preview included; the MCP App says that Claude does not read the rows. **Not in Claude:** Claude offers "Open in Data Hub". In a card only, the rows stay out of the conversation as long as Claude hides the tools only the MCP App calls; the User can still paste them in, and they still pass through Anthropic on their way to the MCP App. The MCP App says it in one line under the grid ([DEC-UX-193](../../design/principles.md#dec-ux-193)).


<a id="fr-cl-29"></a>
### FR-CL-29 · An answer of Claude carries the card of its situation

**Status:** Proposed · **Source:** Max, 2026-11-11 ([DEC-LR-32](16-learning.md#dec-lr-32))

A tool of the MCP server that answers about something in a situation that pushes a Learning Card ([FR-LR-42](16-learning.md#fr-lr-42)) carries that card in its answer: its number and title, its gain and its address in the Learning Centre, for the User the situation is for. A Resource not published yet carries 4.7.1 Owning a Resource for its Owner; a Message Data Hub wrote carries the card it names ([FR-LR-38](16-learning.md#fr-lr-38)); the Level, the Grain and the model type of a Resource carry the cards of their markers. The server instructions tell Claude to offer the card in one line, once per card in a conversation, and, when the situation asks the User to act, to say what to do and where in Data Hub, as Claude does not publish or approve for them. `explain` stays for a concept the User asks about ([FR-CL-15](#fr-cl-15)).

**Makes easy:** learning while working with Claude, without knowing which card to ask for. **Makes hard:** Claude answering around a situation that asks the User to act, and a User who only learns what they think of asking.

<a id="fr-cl-30"></a>
### FR-CL-30 · Claude takes the Owner through the Owner Journey

**Status:** Implemented · **Source:** Max, 2026-11-15 ([OP-CL-12](#op-cl-12), [DEC-CL-17](#dec-cl-17), [DEC-UX-261](../../design/principles.md#dec-ux-261)) · **Screens:** [owner-journey](../../design/screens/owner-journey.html)

The tool `guide_owner_journey` returns the Owner Journey of a Resource: its thirteen steps in their fixed order, from Start through Know the data, the Business Description, the Key Fields before the other fields, the intended use, the pitfalls, the Known Gaps and the day it is reliable since, the Parameters, the table type, Grain and mappings, and the open Questions and Signals, to reading the card back, publishing and what comes after. Each step says whether it is required to publish, needed for the EDA or advised ([DEC-MR-16](06-maturity-and-release.md#dec-mr-16)), whether it is done or open and what it misses, and names its Learning Cards; a card not written yet goes by its number only. The step that is next says what Claude tells the Owner, what it shows and what it asks, and which tool writes it. The journey is read from the Resource itself, never from the conversation: it resumes in any conversation, for any member of the Owner Unit. It also says whether the User may publish and describe the Resource. Each call shows the step in an MCP App: the progress over the steps, the step and its mark, what the Resource holds for it now, its Learning Cards as a strip with their core idea and gain, and the tool that writes it; "Read the card" asks Claude to show the whole card ([DEC-UX-261](../../design/principles.md#dec-ux-261), [FR-LR-26](16-learning.md#fr-lr-26)). The prompt `publish_a_resource` starts it. The server instructions tell Claude to take a User who wants to publish, describe or take on a Resource through the journey, one step at a time, to say where each proposal comes from, and to write a text only once the Owner agrees ([DEC-MR-17](06-maturity-and-release.md#dec-mr-17)).

*Note of 2026-11-20: Reliable Since becomes a step of its own, before the Known Gaps, which makes fourteen steps with Start ([DEC-MR-18](06-maturity-and-release.md#dec-mr-18), [OP-MR-09](06-maturity-and-release.md#op-mr-09)); Claude reads it on the Date Field of the Resource and proposes that field and the day from the data ([FR-RC-32](05-resource-card.md#fr-rc-32)).*

*Note of 2026-11-17: the window of each step is calmer: its overview folded, its Learning Cards folded under "How can we help with this step?" ([FR-CL-33](#fr-cl-33)), and the Known Gaps written one by one with their scope ([FR-CL-34](#fr-cl-34)).*

*Note of 2026-11-20: the journey has twelve steps after Start, numbered up to 12: its advised step 9, Parameters, is gone and the steps after it moved up one ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*

**Makes easy:** an Owner who has never published a Resource getting from 2 · Described to a card a colleague can trust, in one conversation or several. **Makes hard:** skipping a step, taking them in another order, and a journey that only lives in one conversation.

<a id="fr-cl-31"></a>
### FR-CL-31 · Claude records a step gone through, or that there is nothing to add

**Status:** Implemented · **Source:** Max, 2026-11-15 ([DEC-MR-16](06-maturity-and-release.md#dec-mr-16))

The tool `record_journey_step` records, for a User who may describe the Resource, that the Owner went through a step that writes nothing of its own (Know the data, the fields, the table type, Grain and mappings, the open Questions and Signals), or that there is nothing to add to the pitfalls, the Known Gaps or the Parameters. Data Hub keeps who and when, and writes it into the Log of the Resource ([FR-MR-18](06-maturity-and-release.md#fr-mr-18)). Claude records it only after the Owner said so.

*Note of 2026-11-20: "nothing to add" is no longer said of Parameters, which left the card ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*

*Note of 2026-11-21: nor of the Known Gaps, which are advised: Claude records that the Owner went through them ([DEC-MR-22](06-maturity-and-release.md#dec-mr-22)).*

**Makes easy:** a journey that remembers what the Owner already went through. **Makes hard:** Claude marking a step done that the Owner never saw.

<a id="fr-cl-32"></a>
### FR-CL-32 · The publication through Claude shows the steps still open

**Status:** Implemented · **Source:** Max, 2026-11-15 ([DEC-CL-17](#dec-cl-17), [DEC-MR-15](06-maturity-and-release.md#dec-mr-15)) · **Screens:** [mcp-resource-publish](../../design/screens/mcp-resource-publish.html)

`publish_resource` shows the publication with the same list as Data Hub ([FR-MR-17](06-maturity-and-release.md#fr-mr-17)). While a step required to publish is open, its window lists them and offers no declaration to tick, and its answer tells Claude to take the Owner through them with `guide_owner_journey`. Once they are done, the window reads the whole card back and the Owner ticks the declaration and publishes in it themselves ([DEC-CL-07](#dec-cl-07)); the declaration they ticked is kept with the Confirmation ([FR-MR-19](06-maturity-and-release.md#fr-mr-19)).

**Makes easy:** an Owner who asks Claude to publish ending up in the journey instead of at a refusal. **Makes hard:** publishing through Claude past what the web app would refuse.

<a id="fr-cl-33"></a>
### FR-CL-33 · The Owner Journey opens with what and why, keeps its overview at hand and folds its Learning Cards

**Status:** Implemented · **Source:** Max, 2026-11-17 ([DEC-CL-18](#dec-cl-18), [DEC-RC-27](05-resource-card.md#dec-rc-27)) · **Screens:** [owner-journey](../../design/screens/owner-journey.html)

The window of the Start step says what the Owner is about to do and why, what they get on the way (the Learning Cards behind their icon, the link to Data Hub, and that everything can be changed later except publishing), and shows the overview of the journey unfolded. Every other step shows the overview folded: the step it is, how many steps are done and how many required steps are still open; unfolded, each step with what the Resource holds for it, and whether it is required, needed for the EDA, or optional. The Learning Cards of a step are folded under "How can we help with this step?". At the steps Business Description and Fields, the ⓘ after the title of the window gives the definition of Business Description: what it represents and is used for, beside the description from dbt, which says how the data is made ([FR-LR-44](16-learning.md#fr-lr-44)); Claude says the same in its own words. What is in a field is not shown yet ([DEC-RC-28](05-resource-card.md#dec-rc-28)). It refines [FR-CL-30](#fr-cl-30).

**Makes easy:** an Owner who knows from the first step where the journey goes and that nothing but the publication is final, and who always sees where they are. **Makes hard:** a window so full that the step itself is lost, and an Owner who thinks a text, once written, is stuck.

<a id="fr-cl-34"></a>
### FR-CL-34 · Claude writes a Known Gap with its scope

**Status:** Withdrawn · **Source:** Max, 2026-11-17 ([DEC-CL-20](#dec-cl-20))

*Withdrawn on 2026-12-05: Claude writes Notes one at a time in place of Known Gaps, each with the conditions of its rows and the fields it is about ([FR-RC-47](05-resource-card.md#fr-rc-47)).*

The MCP server has tools to add, change and remove one Known Gap of a Resource, each with its scope: a period, the fields that are empty or unreliable in it, and the rows it holds for ([FR-RC-24](05-resource-card.md#fr-rc-24)). They write through the same routes as the web app, check the same rules, and keep who added a gap when its text or scope changes. `update_resource_card` no longer takes the Known Gaps. At the step Known Gaps of the Owner Journey, Claude proposes a scope for every gap it proposes, from what it found in the data, and the window shows the scope of each gap next to its text, as the Summary does ([FR-RC-25](05-resource-card.md#fr-rc-25)).

**Makes easy:** a gap written through Claude that the Summary, Columns and the EDA can place, as one written in the web app. **Makes hard:** a gap that loses its scope, or who added it, because Claude rewrote its text.

<a id="fr-cl-35"></a>
### FR-CL-35 · Claude tells a Known Gap from a Pitfall

**Status:** Implemented · **Source:** Max, 2026-11-17 ([DEC-RC-26](05-resource-card.md#dec-rc-26)) · **Screens:** [owner-journey](../../design/screens/owner-journey.html)

At the steps Pitfalls and Known Gaps of the Owner Journey, the ⓘ after the title of the window gives the definitions of both terms, which hold the test that tells them apart ([FR-LR-44](16-learning.md#fr-lr-44)): a Known Gap would go away if the data were repaired; a Pitfall stays true even when every row is right. When the Owner proposes a text that reads as the other one, Claude says so, with the test, and offers to write it there instead; the Owner decides.

**Makes easy:** a card where the gaps are in the data and the pitfalls in how it is read. **Makes hard:** a misreading filed as a gap, which nobody will ever repair, and a hole in the data filed as a pitfall, which nobody looks for in the data.

*Note of 2026-12-05: the test now tells a Gap, a Note, from a Pitfall; Claude offers to write a misplaced pitfall as a Note with `add_note`, and a Note that is a pitfall into the one text of the pitfalls ([FR-RC-47](05-resource-card.md#fr-rc-47), [FR-RC-48](05-resource-card.md#fr-rc-48)).*

<a id="fr-cl-36"></a>
### FR-CL-36 · Claude runs a Lens, with its result in an MCP App

**Status:** Implemented · **Source:** Max, 2026-11-18 ([DEC-CL-21](#dec-cl-21)) · **Screens:** [mcp-lens](../../design/screens/mcp-lens.html)

`run_lens` runs a Lens the User sees with the values Claude chose from the question, each by the name of its Parameter; a Parameter it leaves out keeps its default. It runs within the ranges of the User, as on the page of the Lens ([FR-LE-13](09-lenses.md#fr-le-13)): up to 100 MB at once; from 100 MB to 1 GB only once the User approves it with the button in the MCP App ([DEC-CL-07](#dec-cl-07)); above 1 GB not at all with these values, and nothing goes to the Data Team. A Lens that waits for the Data Team, was refused, stopped or is Broken does not run, and says why. The result shows as an MCP App: the name and question of the Lens, its Collection, the Resources it reads with their Level, its Parameters with the values of this run, which the User can change and run again, the grid with the description of each field on the head of its column and folded under it ([FR-LE-19](09-lenses.md#fr-le-19)), what it read, its Query ID and "Open the Lens in Data Hub". No SQL, as on the page of a Lens. A run the User starts in the MCP App is told to Claude. The rows reach Claude as `claude.results` of the Permission group of the User says ([FR-CL-28](#fr-cl-28)): in Claude, in a card only, or not in Claude, when `run_lens` gives the link to the Lens in Data Hub and runs nothing.

**Makes easy:** asking a question that comes back in plain words and getting the answer of the Lens made for it, for another period or channel in one change. **Makes hard:** a query of one's own where a Lens already answers the question, and a large run that nobody approved.

<a id="fr-cl-37"></a>
### FR-CL-37 · Claude reads a Lens before it runs it

**Status:** Implemented · **Source:** Max, 2026-11-18 ([DEC-CL-21](#dec-cl-21)) · **Screens:** [mcp-lens](../../design/screens/mcp-lens.html)

`get_lens` gives a Lens the User sees, as its tab About does: its name, question, what it shows and its steps; its Parameters, each with the name Users see, its kind, its default and, for a date, the day that default gives today, and the values a choice offers; its fields with their descriptions; the Resources it reads with their Level; whether it runs now, waits, was refused, stopped or is Broken; and its link. Claude chooses the values of a run from it, and tells the User what the Lens counts before it answers with it.

**Makes easy:** a run with the values the question means, and an answer that says what the Lens counts. **Makes hard:** a guess at the name of a Parameter, and a figure of a Lens read as something it does not count.

<a id="fr-cl-38"></a>
### FR-CL-38 · Claude suggests the Key Fields and the descriptions of the fields, the User decides in a card

**Status:** Implemented · **Source:** Max, 2026-11-18 ([DEC-CL-22](#dec-cl-22)) · **Screens:** [mcp-fields](../../design/screens/mcp-fields.html)

When the User describes the fields of a Resource they may describe, Claude suggests which fields are Key Fields and a Business Description for every field that has none, and shows them with `suggest_fields` in one MCP App: a row per field with its box "Key Field", its name, type and description from dbt, and its Business Description to edit, marked as suggested, on the card or edited ([DEC-UX-281](../../design/principles.md#dec-ux-281)). Nothing is written until the User clicks "Save to Data Hub" in the card, which writes the Key Fields and the descriptions as theirs, in the history with their name, with what the card showed as before: a field a colleague described meanwhile is not overwritten, and the card asks which text it keeps. Claude is told what was saved, and goes on, as at the steps Key Fields and Fields of the Owner Journey, where `guide_owner_journey` has Claude offer the card ([FR-CL-32](#fr-cl-32)). To suggest, Claude may read a small Preview of the Resource only where [DEC-CL-22](#dec-cl-22) lets it, and the card says what the suggestions are based on.

**Makes easy:** describing every field of a table in one go, by reading, ticking and correcting instead of typing. **Makes hard:** a suggestion saved unread over a text on the card, and a write the User did not click.

<a id="fr-cl-39"></a>
### FR-CL-39 · Claude sets up and manages a Project of the User

**Status:** Implemented · **Source:** Max, 2026-11-19 ([DEC-CL-23](#dec-cl-23))

For a User who may make queries, Claude lists the Projects they are in, reads one with its queries in their order and who is in it, and, where the User asks, sets one up for an analysis: it makes a Project with a name and a sentence on what it is for, makes its queries in it with `create_query`, an empty one too, at the end of its row, adds a query the User writes, renames and describes it, puts its queries in order and takes one out, which stays with whoever made it. A query is in one Project at most: adding it to another moves it, and Claude says so to the User before it does, naming the Project it leaves. A query locked to the User in a Project, as it reads a Resource they may not see, shows only what the page of the Project shows of it ([FR-SR-65](04-stacks-and-resources.md#fr-sr-65)). Every answer links to the page of the Project in Data Hub, where the User shares it with colleagues, leaves it or deletes it: Claude does none of these ([DEC-CL-23](#dec-cl-23)). A Project holds any number of queries ([DEC-SR-49](04-stacks-and-resources.md#dec-sr-49)).

**Makes easy:** keeping the many queries of one analysis together while Claude makes them, and finding them again in Data Hub under the name of that analysis. **Makes hard:** a query moved out of another Project without the User knowing, and colleagues added to or told about a Project by Claude rather than by the User.

<a id="fr-cl-40"></a>
### FR-CL-40 · Claude and the marks of the User on Messages

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-UX-367](../../design/principles.md#dec-ux-367))

Claude sees the marks of the User, Follow up, Important and Starred, on every Message it reads, and reads the Messages that hold one mark, such as what the User still has to follow up ([FR-CV-19](14-conversations.md#fr-cv-19)). It sets or takes off a mark on a Message only when the User asks for it; as a mark is the User's alone and changes nothing for anyone else, the words of the User are their agreement, and Claude does not first show what it writes, as it does for a change others see.

**Makes easy:** asking Claude what is still to be done, and marking a Message while talking about it. **Makes hard:** Claude sorting the Messages of the User on its own, and a mark that someone else sees.

<a id="fr-cl-41"></a>
### FR-CL-41 · Claude makes and runs a query in one call, after a Lens check it cannot skip

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-CL-24](#dec-cl-24), [DEC-UX-371](../../design/principles.md#dec-ux-371)) · **Screens:** [mcp-query](../../design/screens/mcp-query.html)

Once no Lens answers the question, Claude makes a query of the User and runs it in one call, `create_and_run_query`, where it took three: make it, check it, run it. Before a query is made on Resources, in this call and in `create_query`, Data Hub looks for the Lenses on exactly these Resources, and on these and more that share words with the question; when there is one, it comes back instead, and no query is made, until Claude says the User wants their own. When the Lenses cannot be read, no query is made. The run goes through the Pre-flight as every run: up to the free range it runs and shows its result, above it only the User approves it, or sends a Request to the Data Team, in the window; a query that cannot run is fixed with `check_query` and run with `run_query`. The query is in the panel of Query of the User. A User whose results do not reach Claude has no such call ([FR-CL-28](#fr-cl-28)).

**Makes easy:** an answer from a new query in one step, and a Lens offered every time one may answer. **Makes hard:** Claude writing a query where a Lens answers, by skipping or forgetting the check, and a run past the Pre-flight.

<a id="fr-cl-42"></a>
### FR-CL-42 · Claude finds a Resource with less to read

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-DH-85](../../overview/data-hub.md#dec-dh-85))

Finding the Resource for a question takes Claude two calls, and what they return is what it needs, not everything Data Hub knows. `search` gives the Resources and Lenses that best share words with the question, at most eight Resources and five Lenses, each with its Level, its Collection and the first sentence of its description, as `list_resources` does for one Collection; a Resource that shares only a common word does not come back. `get_resource` gives the Summary of the Resource, which holds everything that decides how to query it and read its result ([FR-CL-25](#fr-cl-25)), and its fields, one line each: name, type, partition or cluster column, and the Business Description, else the description from dbt. The whole Resource Card as data, which the work of an Owner needs, comes only when Claude reads the Resource for that work, before it changes it; the Owner Journey comes from its own tool ([FR-CL-30](#fr-cl-30)), and the mappings of the Domain Model and the old texts of the descriptions from dbt that changed come with neither.

**Makes easy:** Claude reaching the right Resource and its rules in two short reads, and leaving room in the conversation for the question itself. **Makes hard:** Claude reading the same Business Description three times, and a search answer of every Resource Data Hub holds.

<a id="fr-cl-43"></a>
### FR-CL-43 · Claude writes the texts about the data in English

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-DH-85](../../overview/data-hub.md#dec-dh-85))

What Claude writes about the data, the Business Description, intended use, pitfalls, Known Gaps, why a Resource is reliable since a day, the descriptions of fields and the texts of a Lens, it writes in English, whatever language the Owner speaks to it in; it shows it first and writes it once the User agrees, as every change ([FR-CL-10](#fr-cl-10)). When such a text is in Dutch, Claude offers its Owner an English version, and writes it only once they agree; the meaning stays theirs, word for word where it can. Messages Claude writes for the User stay in their language.

**Makes easy:** an Owner describing their data in Dutch to Claude and getting it in English, and the Dutch texts of before brought into English one Resource at a time. **Makes hard:** a text about the data in two languages, and a translation that changes what the Owner meant.

## Edge cases

<a id="ec-cl-01"></a>
### EC-CL-01 · A service of Data Hub does not answer

**Status:** Implemented

When catalogue, query or BigQuery does not answer, the tool says so, and Claude tells the User that Data Hub could not answer and to try again in a moment. It never answers from memory, nor from an earlier answer in the conversation as if that were current.

<a id="ec-cl-02"></a>
### EC-CL-02 · What the User may see changes during a conversation

**Status:** Implemented

Every tool reads anew, with the Access Token of that moment. Once identity renews it with other Groups ([DEC-PF-18](../technical/00-platform.md#dec-pf-18)), the next call answers as the User is now. Claude treats what it read earlier in the conversation as possibly out of date, and reads again before relying on it.

<a id="ec-cl-03"></a>
### EC-CL-03 · Someone else changes a Resource while Claude prepares a change

**Status:** Implemented

Just before it writes, Claude reads the Resource again. When what it would replace has changed since it showed its proposal, it shows the User the new text and asks again, so that it never overwrites the work of a colleague unseen.

<a id="ec-cl-04"></a>
### EC-CL-04 · A query of the User is Broken

**Status:** Implemented

When a Resource or a column a query reads no longer exists, its Pre-flight and the query say so ([FR-SR-52](04-stacks-and-resources.md#fr-sr-52), [FR-SR-53](04-stacks-and-resources.md#fr-sr-53)). Claude tells the User what is missing, and does not work around it by reading a table outside the Resources of the query.

<a id="ec-cl-05"></a>
### EC-CL-05 · The result of a run is no longer kept

**Status:** Implemented

BigQuery keeps a result for a limited time; a page asked after that answers that it is gone. Claude says so, and offers to run the query again, through the Pre-flight and its ranges like every run.

## Out of scope

- The work of the Data Admin ([DEC-CL-01](#dec-cl-01)): it stays in the web app.
- Collections; making, changing and deleting a Lens, including making a query a Lens (finding, reading and running one is in [Lenses through the MCP](#lenses-through-the-mcp)); the Message Centre and the Learning Centre: the next chapters of this file.
- Excel and the HTML report: [Channels](13-channels.md).

## Open points

- [ ] <a id="op-cl-01"></a>**OP-CL-01** · Confirm per tool whether it answers in text, in an MCP App or both, as proposed in [Resources through the MCP](#resources-through-the-mcp), once the MCP Apps of Resources are drawn: the Resource Card, the Preview and the publication. *Raised on 2026-10-30, in working out [DEC-CL-02](#dec-cl-02).* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [x] <a id="op-cl-02"></a>**OP-CL-02** · Decide how the User approves a Preview between 100 MB and 1 GB, sends a Request, and publishes in Claude: with a button in the MCP App that only the MCP App can use and Claude cannot, or with a question the MCP server asks through Claude. Proposal: the button in the MCP App; where the client cannot show one, "Open in Data Hub". *Raised on 2026-10-30.* *Decided on 2026-10-31, by Max: the button in the MCP App, as proposed ([DEC-CL-07](#dec-cl-07)).* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-03"></a>**OP-CL-03** · Decide the endpoint of the list of [FR-CL-04](#fr-cl-04): `GET /resources` of catalogue for everything the User sees, next to `collection=none` for the Data Team. Decide too whether the web app shows the same list, for example on the start screen of Collections. *Raised on 2026-10-30.* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-04"></a>**OP-CL-04** · Decide how a Preview through Claude shows in the panel of Query and the tab History of the Resource. A query of Claude is an item of its own ([DEC-UX-74](../../design/principles.md#dec-ux-74)); a Preview through Claude could be a run of the previews of the Resource by the User, labelled Claude. Proposal: that run, labelled Claude. *Raised on 2026-10-30.* *Note of 2026-11-01: that a run through Claude is labelled Claude is decided ([DEC-CL-11](#dec-cl-11)); what stays open is whether a Preview through Claude is a run of the previews of the Resource or an item of its own.* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [x] <a id="op-cl-05"></a>**OP-CL-05** · Decide whether the Log says that a change came through Claude: a Business Description, a deprecation, a Message. Proposal: yes, "through Claude" next to the name of the User, so that the Owner knows the words were drafted by Claude for that User. *Raised on 2026-10-30.* *Decided on 2026-10-31, by Max: yes, as proposed ([DEC-CL-08](#dec-cl-08)).* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [x] <a id="op-cl-06"></a>**OP-CL-06** · Decide whether the rows of a Preview, and later of a query, may go into the conversation with Claude, and so to Anthropic, for every Resource, or not for some Collections or Levels. [FR-CH-03](13-channels.md#fr-ch-03) has Claude work with data through the MCP, but does not say which data. *Raised on 2026-10-30.* *Decided on 2026-10-31, by Max: yes, for every Resource the User sees ([DEC-CL-06](#dec-cl-06)).* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-07"></a>**OP-CL-07** · The Learning Centre has no service yet. Decide where `explain` and the concepts in the server instructions read from until it has one, and which Compass cards the Data Team writes for the concepts of [FR-CL-14](#fr-cl-14). Proposal: the server instructions are built from the core ideas of those cards; until they exist, from the Defined Terms. *Raised on 2026-10-30.* *Note of 2026-10-31: the Learning Centre is built. Its cards are files in `packages/learning` ([TR-LR-01](../technical/16-learning.md#tr-lr-01)), and the section K5 Data Hub of the Compass holds K5.1 What a resource is and K5.2 The Level of a Resource ([DEC-LR-30](16-learning.md#dec-lr-30)); the MCP server reads them from there. What stays open is which cards the Data Team writes for the other concepts.* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-08"></a>**OP-CL-08** · Confirm that Claude gets the concepts of Data Hub in its server instructions ([FR-CL-14](#fr-cl-14)) and explains them with the Learning Cards ([FR-CL-15](#fr-cl-15)). *Raised on 2026-10-30, by Max: "shouldn't the MCP add what the concepts are: Collection, Resource, Lens, the Learning Centre with its cards linked?"* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-09"></a>**OP-CL-09** · Decide whether the MCP App of a result lets the User change the values of the Parameters and run again, as on the page of a Lens, or only shows the result ([FR-CL-21](#fr-cl-21)). Proposal: it only shows the result; a change goes through Claude or Query, so that the MCP App stays a window and does not become a second editor. *Raised on 2026-11-01.* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).* *Note of 2026-11-18: for a Lens decided by [DEC-CL-21](#dec-cl-21), its Parameters change in its MCP App; for a query it stays open.*
- [x] <a id="op-cl-10"></a>**OP-CL-10** · query keeps no mark of where a query or a run came from: a query is a query, a preview or a Lens ([FR-CL-22](#fr-cl-22)). Decide where the mark lives: on the query, where it was made, and on each run, how it ran. Proposal: both; a query made through Claude and continued in Query keeps the label Claude, and each run says how it ran. *Raised on 2026-11-01.* *Decided on 2026-11-02, by Max: both, as proposed ([DEC-CL-15](#dec-cl-15)).* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [ ] <a id="op-cl-11"></a>**OP-CL-11** · Decide whether Claude can run the steps of an analysis without showing their result. Today every run through Claude opens the grid in the conversation ([FR-CL-21](#fr-cl-21)), so an analysis in five queries shows five grids. Proposal: `run_query` gets a choice not to show, for a step Claude reads itself; the result the User asks to see, and every run that needs their approval or a Request, still opens the MCP App ([DEC-CL-07](#dec-cl-07)). Each run stays a run of the User in the Query Log, with its Query ID ([DEC-LN-01](07-log-and-notifications.md#dec-ln-01)). *Raised on 2026-11-02, by Max, while trying the MCP: Claude gets the rows ([DEC-CL-06](#dec-cl-06)), but an analysis in several steps fills the conversation with grids.* *Could, not in v1: Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*
- [x] <a id="op-cl-12"></a>**OP-CL-12** · Decide the Owner Journey: a guided flow in which Claude takes the Owner of a Resource from 2 · Described to its Publication, step by step, always in the same order, each step with its Learning Card. Drawn as a storyboard in [owner-journey](../../design/screens/owner-journey.html), from the brief of Max of 2026-11-15. Already decided: [DEC-MR-15](06-maturity-and-release.md#dec-mr-15), [DEC-MR-16](06-maturity-and-release.md#dec-mr-16), [DEC-MR-17](06-maturity-and-release.md#dec-mr-17) and [DEC-UX-261](../../design/principles.md#dec-ux-261). Proposal for the rest: one tool, `guide_owner_journey`, returns the steps with their state and the one that is next, from a definition of ready shared with the catalogue; the journey is kept with the Resource, so it resumes in any conversation, for any member of the Owner Unit; each step leaves a line in the Log; thirteen steps, the Key Fields before the fields, so that their Business Descriptions come first; a Business Analyst of the Owner Unit goes through every step and hands the publication over; eight Learning Cards to write, K5.12 The Owner Journey to K5.19 After publication, and 3.3.3 Reliable for which purpose extended for the intended use instead of a new card. *Raised on 2026-11-15, with the storyboard.* *Decided on 2026-11-15, by Max: "go, start the build", for the proposal as it stands; and that whoever wants to publish is led into the journey ([DEC-CL-17](#dec-cl-17)).*

## Builds on

- [Channels](13-channels.md), and [DEC-CH-02](13-channels.md#dec-ch-02) in particular
- [Data Hub overview](../../overview/data-hub.md): the same look in Claude ([DEC-DH-15](../../overview/data-hub.md#dec-dh-15))
- [Resources](04-stacks-and-resources.md), [Resource card](05-resource-card.md), [Maturity and release](06-maturity-and-release.md)
- [Conversations](14-conversations.md), [Learning](16-learning.md)
- The architecture of [mcp](../../architecture/services/mcp.md)
