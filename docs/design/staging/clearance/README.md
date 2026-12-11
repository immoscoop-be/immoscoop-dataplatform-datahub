# Clearance

**Status:** Draft · **Agreed:** – · **Prototype:** [clearances.html](clearances.html) · **Concept:** [concept.html](concept.html)

Who sees which data of a Collection, and in which form, in every Preview, query, Lens, Excel feed, in Claude and in applications: the answer to [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01), confidentiality and personal data. Max and Claude worked out the concept in an interview from 2026-12-08 to 2026-12-10; [concept.html](concept.html) is its version 6.1, with the model, the rules, how it is built and what is still open. The prototypes follow it, one at a time, each with screenshots:

1. **The Clearances of a Collection:** [clearances.html](clearances.html), drawn on 2026-12-10.
2. Classifications, and labelling the fields of a Resource: to come.
3. A query that reads through source CTEs: the rows of its Resources above the SQL, Runnable by, errors on the right line. To come.
4. The smaller ones: publishing a Resource (the Clearances that reach it, the question about aggregate lines), a Lens that does not run, adding a member to a Group, Roles. To come.
5. Check a User or application: to come.

The example is Credit leads, of the Credit team, as on the [page of a Collection](../../screens/collection-overview.html). Placeholder data only.

Switches of [clearances.html](clearances.html):
- `?cl=sales-be`: a Clearance held by a Group, with a row condition (the default);
- `?cl=changed`: the same with a change not saved yet, its sentence in the edit bar, and the menu of the fields open;
- `?cl=confirm`: personal data opening to All Users, with the alert box;
- `?cl=marketing`: an aggregate line, with its lists;
- `?cl=owner` and `?cl=datateam`: the two automatic Clearances;
- `?cl=crm-sync`: a Clearance for an application;
- `?cl=new`: a new Clearance, from a template;
- `?cl=first`: a Collection without Clearances of its own yet.

The theme follows the system, as on every screen.

## What Max decided

The decisions of the concept, as [concept.html](concept.html) lists them under Decided so far, with Max's words where he gave them.

### The model

- **CL-D1 · Confidentiality is the work picked up now.** It covers personal data. One account reads ([DEC-SR-32](../../../requirements/functional/04-stacks-and-resources.md#dec-sr-32)), and everyone goes through Data Hub, people and applications alike: an application is a query run for it, under Clearances as a person is.
- **CL-D2 · Group is *with*, Role is *do*, Clearance is *see*.** Permission group is renamed Role. Every User has one Role, so Roles never contradict. `catalogue.see`, private and public, and the Hidden Field move into Clearance; Roles keep only actions.
- **CL-D3 · The Owner hands out the Clearances of their own data, without approval.** Every edit is in the Log, whoever makes it; the Data Team is told when personal data opens to a new Clearance or application. Max: *"if you can edit, you can edit"*.
- **CL-D4 · A Clearance belongs to one Collection,** reaches only its Resources, and is named after it: `credit-leads.sales-be`. The name follows a renamed Collection; a Resource that moves leaves its Clearances behind.
- **CL-D5 · Two automatic Clearances, nothing else.** `.owner`, held by the members of the Owner Unit through the Group, grants view on everything, and its Owner can narrow it. `.datateam` is fixed and never capped. There is no `.everyone`.
- **CL-D6 · `clearances.manage`, a Permission of the Role:** all Clearances (Admin), those of owned Collections, or none. Narrowing `.owner` never takes away who may edit.
- **CL-D7 · Holders.** A Clearance has its holders, and every line applies to all of them. It is for people (Users, Groups, All Users) or for applications, never both. There is no "every application".
- **CL-D8 · All Users is picked explicitly; the first Clearance is offered as templates.** Every save says in one sentence what it changes, and asks to confirm only when personal data opens to All Users or to an application. Max: *"M ok"*.
- **CL-D9 · Publication is the gate:** a Clearance reaches a Resource only once it is published.
- **CL-D10 · Classifications, per Collection, by its Owner,** each saying whether it is personal data; a new Collection starts with `‹collection›.other-personal-data` (CL-D34). A Classification holds its mask pattern and its hash: *own*, which matches only within the Collection, or *linkable*, shared across Data Hub. Max: *"the owner chooses there are simply to hashes he/she can pick from"*.
- **CL-D11 · A field is not offered, not personal, or a Classification.** Every new field is not offered until it is labelled; only `.owner` and `.datateam` see it. Max, on the Hidden Field: *"this is basically 'not offered'"*. It stays live until Clearance ships, and is Withdrawn in the same release. The fields a Resource stands on keep [DEC-RC-47](../../../requirements/functional/05-resource-card.md#dec-rc-47), with no extra rules.
- **CL-D12 · The Owner decides what a Group sees of their data; whoever manages the Group decides who is in it.** Each sees what the other decided.

### Lines and the result

- **CL-D13 · A line grants, blocks or aggregates, on resource · rows · fields.**
  - A grant gives a form: view › masked › hashed.
  - A block is a ceiling: at most masked, at most hashed, or nothing.
  - `*` works in any segment; `except` in grants only; a field by its name, and a row filter, only on a line of one Resource (CL-D38); otherwise fields go through Classifications or personal data.
  - The resource segment replaces the ticks on a Resource; `*` includes Resources added later.
- **CL-D14 · Per row first, then per field.** The result is the more closed of the most open grant and the most closed ceiling (blocks and aggregate lines). No grant: not seen. `.datateam` is never capped. A field can so come in different forms on different rows, each such row saying so in its meta. Max: *"why not c? she gets emails of flanders unmasked and other masked?"*, then *"agreed, c with meta code"*.
- **CL-D15 · A ceiling held through one Group caps a grant held through another, and it shows:** the manager of the Group sees what a new member loses, each field of a query names the Clearance that decided its form, and the Owner has Check a User or application. Max: *"G yes idd"*.

### Only in totals

- **CL-D16 · An aggregate line is per line, on one named Resource.** Max: *"it is better to apply it per line/resource reusing the agggregation is I think very difficult because you need to specify exact fields from a resource"*, and *"the aggregation is only possible on resource.filter.\*"*.
  - It is a ceiling: its holders see that Resource, or those rows, only in totals.
  - It lists the smallest group k, the fields to group by, the measures per field (count, count distinct, sum, average) and the fields to filter on; anything not listed is not possible.
  - Grouping and measures also need the field through a grant. Max: *"you can only run the aggretion if you have access on the fields"*.
- **CL-D17 · k is 5 by default, and adjustable.** Max: *"k adjustable but 5 is a good default"*. Groups under k are left out, and the query says how many; k counts rows.
- **CL-D18 · A query in totals fits one aggregate line as a whole.** Max: *"i think one line as a hole is sufficient, mixing wil get complex both on input as wel as on evaluation"*.
- **CL-D19 · Differencing is accepted:** no ban on `where not`, and every run in totals is in the Log the Owner sees. Max: *"C accept idd"*.
- **CL-D20 · Publishing a Resource asks about the aggregate lines of the others:** "Marketing sees the other Resources of Credit leads only in totals. This one too?" Max: *"good design we like it !!"*.

### Queries and Lenses (prototype 3)

- **CL-D21 · A query reads its Resources through source CTEs** that Data Hub writes; the SQL stays typed and reads only source CTEs, never a table Key. Max: *"idd basically it's a 'source-cte'"*. `queries.outside` stays, for Data Admins only, and reads past every Clearance ([DEC-PL-09](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-09)). Max: *"queries.outside should remain this is realy for data admins"*.
- **CL-D22 · One collapsible row per Resource above the SQL editor:** closed, its name and a few tags; open, its fields with their forms, its filter and its aggregate. Max: *"for each resource, a row, collapsable, when closed the resource name (and maybe some details like aggregated or filtered...) when openned the form containing the parameters"*. The rows scroll away with the query: *"scrolling down the query does NOT leave the rows on top"*.
- **CL-D23 · Runnable by and Show SQL are in the quick menu only.** Runnable by opens a slide-in: pick a Group, and it works out who can run it. Max: *"what you do is open a slide-in, you select a group and it starts calculmating"*, and *"accesable trough the quick menu only do not take screen realestate"*.
- **CL-D24 · A source CTE asks a form per field:** the most open you may see, which you may lower; lowering is the only way to make a query or Lens runnable for colleagues who see less. Max: *"yes, Kim may lower it to hashed, and this is the only way that kim can make the lens available for Piet"*.
- **CL-D25 · A query or Lens runs only when the Clearances of whoever runs it give every row and field what its source CTEs ask.** Otherwise it does not run, and says why. No partial answers, no version per viewer. Max: *"a lens is what it is and if a users does not have sufficient permissions he simply can't run it"*, and *"b absolutely because we don't know the manipulatations of the rest of the query and therefor not the conclusions made"*.
- **CL-D26 · Checked by reading the conditions, not by counting rows.** Max: *"agree, read the conditions"*. A Lens's Parameters offer only the values the runner may see; conditions in the SQL below do not count; rows not seen at all come in as a fixed condition, "from your Clearance".
- **CL-D27 · Only the source counts for totals.** Max: *"we only look at the source, only if it is aggregated there we take it further"*.
- **CL-D28 · An error is shown on the line you wrote:** BigQuery's position, less the lines Data Hub put before it. An error inside a source CTE shows on its Resource's row, in words.

### Meta

- **CL-D29 · Every row has `meta`, codes only.** Max: *"the meta, only codes, if we have other info besides code we make a code for it"*. Its Notes (GAP-26), BEFORE-RELIABLE-SINCE or FROM-RELIABLE-SINCE, and MASKED-, HASHED- or NOT-SEEN-‹FIELD›. A field not seen at all on a row is empty. Max: *"empty with a meta code, same as masked"*. Notes never leave rows out.
- **CL-D30 · What a code means is in `‹name›_meta`,** a CTE Data Hub writes inline from its own data, only when the Resource has codes.
- **CL-D31 · In totals, meta lists each code with its number of rows,** a number under k as "< 5". Max: *"we need the codes that live in. the aggregation as amounts"*.

### How it is built

- **CL-D32 · One pure function, in a shared package,** works out each field's form per row condition; the source CTE, Check a User and the sentence on saving all use it. It gets a large table of tests, and its result is cached per runner and Resource. Max: *"agreed, worry 1 is gone (putting a lot of trust into you purely due to the number of tests :))"*. In BigQuery a line with rows `*` gives a fixed form; only a line with a row condition becomes a CASE.
- **CL-D33 · Migration:** today's public Collections get a Clearance held by All Users granting what colleagues see today; private ones get none. Existing queries come later. Max: *"usage is limited so no worries"*.

### Prototype 1

- **CL-D34 · The starter Classification is called other personal data,** `‹collection›.other-personal-data`: the catch-all for personal fields without a Classification of their own. "All personal data" in a line means every Classification that is personal data, this one included. Max: *"1 ok"*.
- **CL-D35 · The page is for whoever may change it:** the Owners whose Role holds `clearances.manage` for the Collection, and the Data Admins. Max: *"the owners who have a role containing a proper clearance edit or a data admon"*.
- **CL-D36 · A Clearance has both:** the summary Data Hub writes from its lines, and a description its Owner writes. Max: *"data hub and owner"*.
- **CL-D37 · The head of a Collection links to its Clearances,** in the place of Private or Public today. Max: *"a link to the clearances"*.
- **CL-D38 · A row filter only on a line of one Resource.** On a line on Every Resource, Rows is every row, and says why: a Resource may lack the field, or have two that fit. Sales BE so gets a line per Resource, each with `region` is Flanders. Max, on the prototype: *"this is not possible, the row filter only on a spercific resource"*.
- **CL-D39 · No "What it reaches" on a Clearance; a test page instead.** Max: *"what it reaches, let's remove, i want a test page"*. What the test page is, is CL-Q7.

## Prototype 1, the Clearances of a Collection

What [clearances.html](clearances.html) draws, as a proposal until Max agrees. Max: *"still open we will need to iterate cause very complex"*.

- **CL-P1 · A page of its own, "Who sees Credit leads".** It is reached from the head of the Collection, in the place of Private or Public today, and from the quick window. Its head has Check a User or application (prototype 5), and the Classifications and the fields not offered yet (prototype 2).
- **CL-P2 · The Clearances in a list, one opened beside it,** as Permission groups are. The list has two parts, People and Applications, and is ordered `.owner`, `.datateam`, then A to Z. Each Clearance shows its name, a summary Data Hub writes from its lines, its holders, and *automatic* or *fixed*.
- **CL-P3 · The opened Clearance.**
  - Its name, the Collection part grey and fixed, and a description its Owner may write: why it exists.
  - For: people or applications.
  - Held by: its holders as chips, with Add a holder. The holder of `.owner` follows the Owner Unit and is locked.
  - Last changed, with a link to the Log.
- **CL-P4 · A line is a card.** Its verb and form are on top: Grant view, Block at most masked, Aggregate only totals. Resource, Rows and Fields are labelled rows under it, each a choice that opens on a click.
  - Rows is the Row filter ([row-filter.html](../../screens/row-filter.html)), read as its sentence: "`region` is Flanders". On a line on Every Resource it is a fixed "Every row", with "a row filter needs one Resource" beside it (CL-D38).
  - An aggregate line has its lists in the same card: smallest group, group by, measures, filter on, each a row of chips with a +. A sentence under them says what comes from where.
  - Lines have no order, as the result does not depend on it.
- **CL-P5 · The menu of the fields:**
  - Every field;
  - Every field, except…;
  - All personal data, with its number of Classifications;
  - the Classifications of the Collection, each with its number of fields.

  A note says that a field by its name goes only on a line of one Resource.
- **CL-P6 · What it reaches today:** withdrawn, CL-D39.
- **CL-P7 · Saving.**
  - Changes are marked, and the edit bar carries the sentence of what saving changes, as on Permission groups ([DEC-UX-189](../../principles.md#dec-ux-189)).
  - When personal data opens to All Users or to an application, Save opens the alert box ([DEC-UX-386](../../principles.md#dec-ux-386)). It names the Classifications and fields that open, and says that the Data Team is told.
  - Its icon is in the signal colour, not the urgent one: it opens, it does not remove.
- **CL-P8 · A new Clearance:**
  - a name after the fixed `credit-leads.`;
  - For people or applications;
  - Start from one of three: the whole company without personal data, one Group without personal data, or empty.

  The first Clearance of a Collection says that nobody but the Owner Unit and the Data Team sees it yet.
- **CL-P9 · Delete is at the foot.** It says that its holders lose what it gives at once. `.owner` and `.datateam` have no Delete; `.datateam` has no choices at all.

## Open questions

CL-Q1 to CL-Q4 are decided: CL-D34 to CL-D37.

- **CL-Q5 · Fields on a line on Every Resource.** Max: *"\*. Disallows row level as wel as field level specifications both for the same reason, we don't know the fields so we can assign limits"*. Rows are decided (CL-D38), and field names already need one Resource. Open: do Classifications and all personal data stay allowed there? Claude proposes yes, as a field reaches nobody but `.owner` and `.datateam` before it is labelled; without them the template for the whole company needs a line per Resource, and a block on Every Resource, such as Externals', misses new Resources.
- **CL-Q6 · Except on a Resource:** Every Resource, except… in grant lines, as Every field, except… is.
- **CL-Q7 · The test page:** Check a User or application (prototype 5), opened from a Clearance with its holders filled in, or a test of its own on each Clearance?

## What it changes in the docs

Once agreed, the builder:

- **Closes the open point.** [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01) is decided by this design, and is no longer Could and outside v1. Its starting points from the workshop are replaced by Clearances and Classifications per Collection: a level per Resource set in dbt, and taken at its highest downstream.
- **Adds the Defined Terms** Clearance, Classification, Role and not offered to [definitions.md](../../../definitions.md), with their Dutch terms. Permission group becomes Role in the Defined Terms, [FR-PL-05](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-05) to [FR-PL-11](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-11), [Permission groups](../../screens/admin-permission-groups.html) and the principles.
- **Moves seeing out of the Role.** The Permission "What they see" (`catalogue.see`) and private and public on a Collection move into Clearance:
  - the head of the [page of a Collection](../../screens/collection-overview.html);
  - "Who sees it" on [Edit more](../../screens/collection-edit.html);
  - the requirements of Collections on visibility.
- **Ends the Hidden Field.** It becomes not offered ([DEC-RC-46](../../../requirements/functional/05-resource-card.md#dec-rc-46) to [DEC-RC-48](../../../requirements/functional/05-resource-card.md#dec-rc-48)), live until Clearance ships, then Withdrawn in that release.
- **Changes the Query requirements** for source CTEs in prototype 3: [FR-SR-58](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-58), [FR-SR-59](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-59), [DEC-UX-249](../../principles.md#dec-ux-249) and [DEC-SR-48](../../../requirements/functional/04-stacks-and-resources.md#dec-sr-48).
- **Keeps** [DEC-PL-09](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-09), `queries.outside` for Data Admins, which now also says that it reads past every Clearance.
- **Adds a screen** in `docs/design/screens/` for this page, with its requirements and decisions, and a command in the quick window of a Collection.

Still open, for later: how the result shows meta; manipulations next to Notes; existing queries; the event architecture of the backend; an application as a concept; knowing that a Resource exists apart from seeing its data, and asking for a Clearance ([OP-CO-13](../../../requirements/functional/03-collections.md#op-co-13)).
