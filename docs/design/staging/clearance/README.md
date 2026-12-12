# Clearance

**Status:** Agreed in part · **Agreed:** 2026-12-11, the model and prototypes 1 to 3, taken over the same day; prototype 4 still to draw · **Screens:** [collection-clearances](../../screens/collection-clearances.html), [collection-clearance](../../screens/collection-clearance.html), [collection-classification](../../screens/collection-classification.html), [resource-labelling](../../screens/resource-labelling.html), [query-sources](../../screens/query-sources.html) · **Concept:** [concept.html](concept.html)

Who sees which data of a Collection, and in which form, in every Preview, query, Lens, Excel feed, in Claude and in applications: the answer to [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01), confidentiality and personal data. Max and Claude worked out the concept in an interview from 2026-12-08 to 2026-12-10; [concept.html](concept.html) is its version 6.1, with the model, the rules, how it is built and what is still open. The prototypes follow it, one at a time, each with screenshots:

1. **The Clearances of a Collection,** drawn on 2026-12-10, split into screens on 2026-12-11 (CL-D40), and laid out the same day as the page of a Resource, with a look of its own as a governed page (CL-D44, CL-D49, CL-D51):
   - [collection-clearances.html](../../screens/collection-clearances.html): "Who sees Credit leads", with the tabs Clearances, Classifications, Test and Movements;
   - [collection-clearance.html](../../screens/collection-clearance.html): one Clearance, opened inside the tab Clearances, with its parts on the left: Lines, Holders, History and the Danger zone (CL-D45, CL-D46).
2. **Classifications, and labelling the fields of a Resource,** drawn on 2026-12-11: the Classifications of a Collection are the tab of prototype 1; now also
   - [collection-classification.html](../../screens/collection-classification.html): one Classification, opened inside the tab Classifications (CL-D59);
   - [resource-labelling.html](../../screens/resource-labelling.html): the Classification of each field on the tab Columns of a Resource, with the suggestions of Data Hub to confirm (CL-D54).
3. **A query that reads through source CTEs,** drawn on 2026-12-11: [query-sources.html](../../screens/query-sources.html), the query page with each Resource as a special line at the top of the SQL editor (CL-D63), Runnable by and Show SQL from the quick window, a query that does not run and says why, errors on the right line, and a query in totals.
4. The smaller ones: publishing a Resource (the Clearances that reach it, the question about aggregate lines), a Lens that does not run, adding a member to a Group, Roles. To come.
5. Check a User or application: now the tab Test of prototype 1 (CL-D41).

The example is Credit leads, of the Credit team, as on the [page of a Collection](../../screens/collection-overview.html). Placeholder data only.

Switches of [collection-clearances.html](../../screens/collection-clearances.html):
- `?tabs=clearances` (the default), `?tabs=classifications`, `?tabs=test` and `?tabs=movements`: the tab;
- `?from=resource` (the default), `?from=user`, `?from=group` and `?from=app`: where Test starts;
- `?mv=join` and `?mv=leave`: only the members who joined, or who left;
- `?st=first`: a Collection without Clearances of its own yet; `?st=menu`: the menu that labels a field, open; `?st=change`: with `?tabs=test`, Test with a change to `credit-leads.sales-be` not saved yet (CL-D58).

Switches of both pages, in the address only: the variants the look of CL-D51 was chosen from, `?bar=together` (the title with the content, in one frame), `?frame=blue`, `?frame=plum`, `?frame=green`, `?frame=ink`, `?frame=none`, `?frame=red`, `?frame=orange` and `?frame=navy` (the colour of the title panel, or of the whole frame with `?bar=together`), and `?test=square`, `?test=contrast` and `?test=both`; and those of CL-D49, `?look=plain`, `?look=shade` and `?look=rule`.

Switches of [collection-clearance.html](../../screens/collection-clearance.html):
- `?cl=sales-be`: a Clearance held by a Group, with a row condition (the default);
- `?cl=changed`: the same with a change not saved yet, its sentence in the edit bar, and the menu of the fields open;
- `?cl=confirm`: personal data opening to All Users, with the alert box;
- `?cl=except`: Every Resource, except…, with the menu of the Resources open (CL-D57);
- `?cl=marketing`: an aggregate line, with its lists;
- `?cl=owner` and `?cl=datateam`: the two automatic Clearances;
- `?cl=crm-sync`: a Clearance for an application;
- `?cl=company`, `?cl=externals` and `?cl=lead-mailer`: the other Clearances of the example;
- `?cl=new`: a new Clearance, from a template;
- `?cl=first`: the first Clearance of a Collection;
- `?part=lines` (the default), `?part=holders`, `?part=history` and `?part=danger`: the part of the Clearance.

Switches of [collection-classification.html](../../screens/collection-classification.html):
- `?cs=customer-email` (the default): a Classification of the Owner;
- `?cs=personal-data` and `?cs=common`: the fixed pair; `?cs=customer-phone`, opened from the table;
- `?cs=new`: a new Classification;
- `?part=fields` (the default), `?part=looks`, `?part=named`, `?part=history` and `?part=danger`: the part of the Classification.

Switches of [resource-labelling.html](../../screens/resource-labelling.html), the tab Columns of Credit lead funnel:
- `?lb=suggest` (the default): the suggestions of Data Hub, before Clearance starts for Credit leads;
- `?lb=menu`: the same, with the menu of `customer_email` open;
- `?lb=done`: confirmed, later, with two new fields from dbt not offered yet.

Switches of [columns-colleague.html](columns-colleague.html), the tab Columns of Credit lead funnel for Kim, in Externals, drawn on 2026-12-12 for [OP-UX-174](../../principles.md#op-ux-174); option a agreed by Max the same day ([DEC-UX-451](../../principles.md#dec-ux-451)) and taken over into [resource-columns-colleague.html](../../screens/resource-columns-colleague.html):
- `?cc=a` (the default): only the fields she gets, each in the form she gets it;
- `?cc=b`: every field the Credit team offers, the two she does not get marked "Not for you", with a way to ask.

Switches of [query-sources.html](../../screens/query-sources.html), a query on Credit lead funnel and Lead response time:
- Piet, in Sales BE: `?q=closed` (the default), the lines of the Resources folded; `?q=rows`, the line of Credit lead funnel unfolded; `?q=info`, the details of `customer_email` on a hover; `?q=form`, the form of `customer_email` open; `?q=runnable`, Runnable by for Sales BE; `?q=lowered`, `customer_email` lowered to masked, and Runnable by again; `?q=move`, a condition written in the SQL, which only the line of the Resource gives away; `?q=sql`, Show SQL; `?q=error`, an error on a line of yours, caught by the Pre-flight; `?q=row-error`, an error in the Filter of Lead response time, caught before a run;
- `?q=kim`: Kim's own query, which no longer runs since she joined Externals this morning; its callout names `customer_email`, as is in the query and at most masked for her, with Lower it to masked, not since when ([DEC-UX-455](../../principles.md#dec-ux-455)); `?q=kim-history`, her History, the rows of run 3 not shown;
- `?q=sofie`: Sofie's query, in totals, as she sees Credit lead funnel only in totals; `?q=sofie-agg`, the same with the list of Aggregate open, *rows* greyed with why;
- `?quick=open`: the quick window, with Runnable by and Show SQL.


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
- **CL-D10 · Classifications, per Collection, by its Owner,** each saying whether it is personal data; a new Collection starts with `‹collection›.personal-data` (CL-D34, CL-D55) and `‹collection›.common` (CL-D53). A Classification holds its mask pattern and its hash: *own*, which matches only within the Collection, or *linkable*, shared across Data Hub. Max: *"the owner chooses there are simply to hashes he/she can pick from"*.
- **CL-D11 · A field is not offered, not personal, or a Classification.** Every new field is not offered until it is labelled; only `.owner` and `.datateam` see it. Max, on the Hidden Field: *"this is basically 'not offered'"*. Not personal is now the Classification `common` (CL-D53), so a field is not offered or has a Classification. It stays live until Clearance ships, and is Withdrawn in the same release. The fields a Resource stands on keep [DEC-RC-47](../../../requirements/functional/05-resource-card.md#dec-rc-47), with no extra rules.
- **CL-D12 · The Owner decides what a Group sees of their data; whoever manages the Group decides who is in it.** Each sees what the other decided.

### Lines and the result

- **CL-D13 · A line grants, blocks or aggregates, on resource · rows · fields.**
  - A grant gives a form: view › masked › hashed.
  - A block is a ceiling: at most masked, at most hashed, or nothing.
  - `*` works in any segment; `except` in grants only; a field by its name, and a row filter, only on a line of one Resource (CL-D38); otherwise fields go through Classifications or personal data, on a line on Every Resource too (CL-D56).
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
- **CL-D63 · The rows of the Resources are part of the SQL editor:** each a special line at its top, folding as a CTE folds, not a block of its own above the editor. Max, on the first draft of prototype 3: *"just to be clear, in my vision, the resources-foldables are part of the query-edit screen just on top as a 'special' line"*.
- **CL-D64 · Folded, a line of a Resource is one line;** unfolded, a slim list. The conditions read as the Row filter reads them, a sentence on one line each with words that open a list ([DEC-UX-413](../../principles.md#dec-ux-413), [DEC-UX-422](../../principles.md#dec-ux-422)), and the fields are words, not chips, whose details show on a hover. Max, on the second draft: *"closed it should be 1 line so minimize it pls"*, *"the conditions, make it a slim list we already did so somewhere it was more a 'text' with pop-outs"*, and *"once open, make it a realy slim list, I think now the layout of the fields, due to its chip-form it takes a lot of space. also same behaviour as with the fields in the query regarding the info, hover enables showing details"*.
- **CL-D65 · The special lines of prototype 3 are agreed:** a line in the SQL editor for each Resource, one line folded and a slim list unfolded, its fields words with their details on a hover and its conditions the sentences of the Row filter, with the two new kinds of value (CL-P20 to CL-P23). Max: *"Yes go this is perfect"*.
- **CL-D66 · Runnable by names who cannot run the query and what each of them gets, not the Clearance that holds them back,** as that would tell which Clearances a colleague holds, such as being among the Externals; the Owner finds why on the tab Test. The lowering it offers says that you too then get the field in that form: *"You too get it masked in this query."* It stays one click, as the form word goes back as easily. Runnable by and lowering a form are agreed with it (CL-P26, and the form word of CL-P22). Proposed by Claude; Max: *"Yes go, b and the sentence"*.
- **CL-D67 · A condition written in the SQL is only SQL.** Nothing in the editor marks it or offers to move it: that would have Data Hub read the SQL after all, with rules for when a move keeps the same answer, for a query that runs as it is. The line of the Resource says what it asks, here *as is in Flanders · empty elsewhere*, and Runnable by says who can run it; the rest a User works out. Claude proposed a slim marking with Move it; Max: *"slim but arent we over engineering this? people can still think a bit no?"*
- **CL-D68 · A query that does not run, and an error, are said where you put them right, and in the bar at its foot as today; nothing more.** Kim's query shows as a Broken query does ([DEC-UX-160](../../principles.md#dec-ux-160)): the callout on top with Lower it to masked, Run off with one line in the bar ([DEC-UX-154](../../principles.md#dec-ux-154)), and a warning on the form word of the field; no sentence under the field, no callout in the result. An error is caught before a run, by the Pre-flight for your SQL and by Data Hub for a line, so the last result stays: the bar says what stops the query with your line number, as Data Hub turns BigQuery's line into yours, and BigQuery's message small after it. The one thing added: a field your SQL reads that its line does not choose offers *Add it to its line*, as that error comes from the source CTEs themselves. Show SQL is agreed as drawn with it (CL-P27). Proposed by Claude after CL-D67; Max: *"Yes go, slim cut and keep the button"*.
- **CL-D69 · A line in totals says only what it reads.** No note that only the line makes totals, nor that what the Clearance does not list is not offered: the lists offer only what is possible. Why *rows* is not possible is in the list, where it is greyed, and in the tag. The smallest group is words, not a value to change, as the Owner sets it on the Clearance (CL-D17). A personal field in Measures has no form: only a number leaves the source CTE, counted on the real value inside it. With it, prototype 3 is agreed but for CL-Q17 and CL-Q18. Proposed by Claude; Max: *"Yes go, the four cuts"*.
- **CL-D70 · A result of before is shown only to whoever could run that run now.** The same check as running (CL-D25), on what the run asked, when its result is opened: in your own History, on a run of a colleague in a Project, and later on a Lens. The run stays listed, with when, who ran it, its SQL and values; only its rows are not shown, with why, and they come back once the Clearances give it again, while BigQuery keeps the result ([DEC-UX-99](../../principles.md#dec-ux-99)), as a result on a Hidden Field does ([DEC-RC-51](../../../requirements/functional/05-resource-card.md#dec-rc-51)). Not masked after the fact: past the SQL, Data Hub no longer knows which column holds a field. It closes the back door of a Project, reading through a colleague's run what one's own Clearances do not give ([FR-SR-65](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-65)). Answers CL-Q17, option (b) as Claude proposed; Max: *"b"*.
- **CL-D71 · The details of a field show on a hover in the lines of the Resources, and stay select + Info in the SQL** ([DEC-UX-372](../../principles.md#dec-ux-372)): the lines are read, the SQL is written, and a pop-up while typing is what OP-UX-141 took away. The pop-out is the same in both. Answers CL-Q18, option (a) as Claude proposed; Max: *"a"*. With it, prototype 3 is agreed.

### Meta

- **CL-D29 · Every row has `meta`, codes only.** Max: *"the meta, only codes, if we have other info besides code we make a code for it"*. Its Notes (GAP-26), BEFORE-RELIABLE-SINCE or FROM-RELIABLE-SINCE, and MASKED-, HASHED- or NOT-SEEN-‹FIELD›. A field not seen at all on a row is empty. Max: *"empty with a meta code, same as masked"*. Notes never leave rows out.
- **CL-D30 · What a code means is in `‹name›_meta`,** a CTE Data Hub writes inline from its own data, only when the Resource has codes.
- **CL-D31 · In totals, meta lists each code with its number of rows,** a number under k as "< 5". Max: *"we need the codes that live in. the aggregation as amounts"*.

### How it is built

- **CL-D32 · One pure function, in a shared package,** works out each field's form per row condition; the source CTE, Check a User and the sentence on saving all use it. It gets a large table of tests, and its result is cached per runner and Resource. Max: *"agreed, worry 1 is gone (putting a lot of trust into you purely due to the number of tests :))"*. In BigQuery a line with rows `*` gives a fixed form; only a line with a row condition becomes a CASE.
- **CL-D33 · Migration:** today's public Collections get a Clearance held by All Users granting what colleagues see today; private ones get none. Existing queries come later. Max: *"usage is limited so no worries"*. Clearance starts for a Collection only once its fields are confirmed (CL-D54); until then it works as today.

### Prototype 1

- **CL-D34 · The starter Classification is called other personal data,** `‹collection›.other-personal-data`: the catch-all for personal fields without a Classification of their own. "All personal data" in a line means every Classification that is personal data, this one included. Max: *"1 ok"*. Renamed `personal-data` by CL-D55.
- **CL-D35 · The page is for whoever may change it:** the Owners whose Role holds `clearances.manage` for the Collection, and the Data Admins. Max: *"the owners who have a role containing a proper clearance edit or a data admon"*.
- **CL-D36 · A Clearance has both:** the summary Data Hub writes from its lines, and a description its Owner writes. Max: *"data hub and owner"*.
- **CL-D37 · The head of a Collection links to its Clearances,** in the place of Private or Public today. Max: *"a link to the clearances"*.
- **CL-D38 · A row filter only on a line of one Resource.** On a line on Every Resource, Rows is every row, and says why: a Resource may lack the field, or have two that fit. Sales BE so gets a line per Resource, each with `region` is Flanders. Max, on the prototype: *"this is not possible, the row filter only on a spercific resource"*.
- **CL-D39 · No "What it reaches" on a Clearance; a test page instead.** Max: *"what it reaches, let's remove, i want a test page"*. What the test page is, is CL-D41.
- **CL-D40 · Clearance is split into pages:** an overview of the Clearances of a Collection, a page for each Clearance with all its lines, and the test page. Max: *"also the list of clearances I want it in a seperate page. I would like to split it up in some screens, the overview, (the list now on the left) a detail containing all the grants, test page where you can zoom from a resource or from a user or from a group"*.
- **CL-D41 · The test page starts from a Resource, a User or a Group, and zooms from one to the other.** It is Check a User or application (CL-D15), so prototype 5 is drawn here. Max: *"test page where you can zoom from a resource or from a user or from a group"*.
- **CL-D42 · The overview shows the movements in the Groups that hold its Clearances:** who joined and who left. Max: *"also an overview of the movements made in the groups you are using, so i can see who has been added"*.
- **CL-D43 · The Classifications have a page of their own,** now a tab of their own (CL-D44). Max: *"ah classification also seperatly"*.
- **CL-D44 · Laid out as the page of a Resource:** a head, a status row and tabs. Who sees Credit leads has the tabs Clearances, Classifications, Test and Movements; a Clearance has a page of its own, laid out the same. Max: *"the layout you already provided, this is not conform to the usual layout, if you take for example the resource detail page with the tabs I would like to be a bit more conform to this"*. It is not a typical page, and its look must say so: CL-D49.
- **CL-D45 · A Clearance opens inside the tab Clearances.** The head, the status row and the tabs of Who sees Credit leads stay, with Clearances on; All Clearances goes back to the list. Max: *"between the list and the detail of a clearance, you stay on the tab 'Clearances' I see you changed the tabs when you dive into a clearance, nok"*.
- **CL-D46 · The parts of a Clearance use the navigation of the Overview of a Resource** ([DEC-UX-168](../../principles.md#dec-ux-168)), on the left: Lines, Holders, History and, apart, the Danger zone with Delete. Max: *"when we need sub-items in the detail of a clearance we do it with the navigation as seen on the overview of a resource"*.
- **CL-D47 · The default Classification is locked:** made with the Collection, it cannot be renamed, deleted or made not personal. Max: *"regarding the classifications, we should have a default, locked being personal-data"*. Its name is `personal-data` (CL-D55).
- **CL-D48 · Every field has a Classification before it can be used,** so that a field nobody gave a thought stays out on purpose. Max: *"as a requirement, I think that each field should have a classification before it can be used so that we deliberatly exclude fields that wern't given any thoughts"*. A field that is not personal gets `common` (CL-D53); today's fields get theirs as Data Hub suggests and the Owner confirms (CL-D54).
- **CL-D49 · The look of a governed page: darker, with the seal.** The frame a shade darker, a shield before the title, and the dark first chip "Governed · every change is in the Log". Max: *"the look, the shield, yes let's go, not sure if this is sufficient, any suggestions? first talk then design"*. What more it needs is CL-Q14. The darker frame gave way to the title panel in ink: CL-D51.
- **CL-D50 · No status chips but the seal.** The chips Owner, Classifications of personal data and fields not offered yet leave the head of both pages; the seal of CL-D49 stays. Max (in Dutch, translated): *"The cards/tags, so owner, 2 fields not offered etc. You can just remove those."* The fields not offered yet keep a sign: a warning dot on the tab Classifications (CL-P1).
- **CL-D51 · The look of a governed page: the title apart, in ink.** The breadcrumb, the head and the seal stand in a panel of their own, in ink, the colour of the seal, apart from the content as the panel of the Collections is apart from the main area, with the same gap. It stays put while the content scrolls under it. In it a big shield, with everything else beside it, the text in white and New Clearance white. The content keeps the glass of every page, no longer darker than it, and the rounded corners stay. Max, on the title apart in ink: *"This is very very good, this is it"*, with *"the body pane may remain the color as is so not light grey anymore"*, *"the icon of the shield, bigger and all the content (title etc) aside the icon"*, *"border radius remains as is no corner"* and *"seal may remain"*. Max then asked for a real colour, less strong than the ink, and the shield as an outline, and agreed to indigo: [DEC-UX-435](../../principles.md#dec-ux-435), drawn here too. The layout is the secondary page of [principles.md](../../principles.md#secondary-pages) ([DEC-UX-434](../../principles.md#dec-ux-434)).
- **CL-D52 · The secondary page layout, for every admin page.** The layout of CL-D51 is the secondary page layout: every admin page uses it, and the pages of the Data Admins are laid out again with it. Max: *"this is a secondary page layout so we are going to use this on all admin pages (also the data a[dm]in pages need to be reformed)"*. Which pages those are is listed with Max before they are drawn.
- **CL-D53 · `common`, a fixed Classification for what is not personal.** Every Collection has `‹collection›.common` from the start, beside the default, and locked as the default is (CL-D47): it cannot be renamed or deleted, and it is never personal data. Its mask and hash stay the Owner's choice. Not personal is no longer a label of its own: a field is not offered, or has a Classification. A grant so lists what opens, not what stays shut: the template for the whole company grants `common`, in place of every field except all personal data, and a new Classification that is not personal but sensitive, such as margins, stays shut until someone grants it. Max asked: *"so I believe we need a fixed classification for 'common', your thoughts on this please?"*; Claude proposed it in CL-Q12, and Max: *"Yes go"*.
- **CL-D54 · Today's fields get their first Classification as Data Hub suggests and the Owner confirms.** Data Hub suggests one per field: an email, a phone number or a name gets the default, `personal-data` (CL-D55), the rest `common`. The Owner confirms the suggestions per Resource. Clearance starts for a Collection once all its fields are confirmed; until then the Collection works as today (CL-D33). So nothing closes on the first day, and no field gets a Classification nobody thought about. Proposed by Claude in CL-Q12; Max: *"Yes go"*.
- **CL-D55 · The default is called `personal-data`,** `‹collection›.personal-data`, as Max first wrote it, in place of other-personal-data (CL-D34). On the first day it holds every email, phone number and name Data Hub suggests (CL-D54), so it is the personal data of the Collection until its Owner makes finer Classifications, not the rest of it. The choice of a line that means every Classification that is personal data is called "Every personal Classification", so that the two do not read as one in the menu of the fields. Each Collection so starts with the pair `common` and `personal-data`. Proposed by Claude in CL-Q13; Max: *"Rename to default is ok"*.
- **CL-D56 · A line on Every Resource may name Classifications,** "Every personal Classification" included; field names and a row filter still need a line of one Resource (CL-D38). A field reaches nobody but `.owner` and `.datateam` until it is labelled (CL-D11), so a new Resource reaches a holder through such a line only once its Owner has put its fields in a Classification. And the template for the whole company, Every Resource with `common` (CL-D53), needs it: per Resource, every new Resource would need a line of its own, and so would a Clearance that keeps personal data masked on Every Resource. Proposed by Claude in CL-Q5; Max: *"Yes"*.
- **CL-D57 · Every Resource, except… in a grant,** as Every field, except… is; a block names what it caps. A Resource that leaves the Collection drops out of the list, as it leaves its Clearances behind (CL-D4). Proposed by Claude in CL-Q6; Max: "You may just start take your propoy on all and start the build".
- **CL-D58 · Test shows a change not saved yet:** on a changed Clearance, the tab Test shows the result with the change, before it is saved, from the same function as the sentence in the edit bar (CL-D32). Proposed by Claude in CL-Q8; Max: "You may just start take your propoy on all and start the build".
- **CL-D59 · A Classification opens on a page of its own,** as a Clearance does, with its fields per Resource. Proposed by Claude in CL-Q9; Max: "You may just start take your propoy on all and start the build".
- **CL-D60 · More for the governed look,** the suggestions of CL-Q14 as Claude now proposes them; Max: "You may just start take your propoy on all and start the build".
  - **The way in carries the shield:** the link in the head of the Collection (CL-D37), the commands of the quick window and the breadcrumb, so that you know it before you enter.
  - **The moment of change in the secondary colour:** the edit bar of a governed page in indigo, the colour of the title panel ([DEC-UX-435](../../principles.md#dec-ux-435)) in place of the ink first proposed, with "Save · in the Log with your name"; the page at rest stays calm.
  - **No chip "You edit as Owner":** CL-D50 took the status chips out of the head, so the third suggestion is left out.
- **CL-D61 · Only an empty Classification can be deleted.** Its fields move to another Classification first, one by one, so that none of them opens or closes by accident; the lines that name it then lose it, and a line left with nothing goes too. Proposed by Claude in CL-Q15; Max: *"Yes go, only empty ones can be deleted"*. Taken into [DEC-PL-26](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-26), [FR-PL-20](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-20) and [EC-PL-08](../../../requirements/functional/12-permissions-and-library-cards.md#ec-pl-08).
- **CL-D62 · Prototype 2 is agreed:** one Classification inside the tab Classifications (CL-P14 to CL-P16), and the Classification of each field on the tab Columns of a Resource, with the suggestions of Data Hub to confirm (CL-P17 to CL-P19). A field hidden today is suggested not offered, taken into [DEC-PL-25](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-25) and [FR-PL-21](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-21). In the example, `region` is in `common` rather than a Classification of its own, as one that is not personal stays shut until a line names it (CL-D53). Max: *"agree"*.

## Prototype 1, the Clearances of a Collection

What the two pages draw, as a proposal until Max agrees. Max: *"still open we will need to iterate cause very complex"*.

- **CL-P1 · "Who sees Credit leads"** ([collection-clearances.html](../../screens/collection-clearances.html)), laid out as the page of a Resource. It is reached from the head of the Collection (CL-D37) and from the quick window, which also opens each tab.
  - Its head, in the title panel (CL-D51): the shield, the breadcrumb, the title, a line on what it holds, and New Clearance.
  - Its status row: the seal alone (CL-D49, CL-D50).
  - Its tabs: Clearances, Classifications, Test and Movements, each with its number where it has one. While a field is not offered yet, Classifications carries the warning dot of a tab that needs a look, as the tab Health does in [monitor.html](../../screens/monitor.html).
- **CL-P2 · The tab Clearances, one table,** in two parts, People and Applications, ordered `.owner`, `.datateam`, then A to Z. A row has the name with *automatic* or *fixed* and the description of its Owner, its holder, what it gives (the summary Data Hub writes from its lines), its number of lines and when it last changed. A click opens the Clearance.
- **CL-P3 · One Clearance, inside the tab Clearances** ([collection-clearance.html](../../screens/collection-clearance.html)).
  - Above it, All Clearances, back to the list. Its head: its name, the Collection part grey and fixed, with Rename; a description its Owner may write: why it exists; Test, which opens the tab Test from its holder; Duplicate.
  - **Lines:** What it gives, the summary Data Hub writes, then its lines.
  - **Holders:** for people or for applications; its holders as chips, with Add a holder (the holder of `.owner` follows the Owner Unit and is locked); each holder with its members and who manages it; a way to Movements.
  - **History:** its changes from the Log, each with its date and who made it.
  - **Danger zone:** Delete, with what it takes away. `.owner` and `.datateam` have none.
- **CL-P4 · A line is a card.** Its verb and form are on top: Grant view, Block at most masked, Aggregate only totals. Resource, Rows and Fields are labelled rows under it, each a choice that opens on a click.
  - Resource is Every Resource, Every Resource, except… (in a grant, CL-D57) or One Resource. With except, the menu lists the Resources to leave out, those not published yet included, and says that a Resource added later is in Every Resource unless it is left out too.
  - Rows is the Row filter ([row-filter.html](../../screens/row-filter.html)), read as its sentence: "`region` is Flanders". On a line on Every Resource it is a fixed "Every row", with "a row filter needs one Resource" beside it (CL-D38).
  - An aggregate line has its lists in the same card: smallest group, group by, measures, filter on, each a row of chips with a +. A sentence under them says what comes from where.
  - Lines have no order, as the result does not depend on it.
- **CL-P5 · The menu of the fields:**
  - Every field;
  - Every field, except…;
  - Every personal Classification, with its number of Classifications (CL-D55);
  - the Classifications of the Collection, `common` and `personal-data` first, each with its number of fields.

  A note says that a field by its name goes only on a line of one Resource.
- **CL-P6 · What it reaches today:** withdrawn, CL-D39.
- **CL-P7 · Saving.**
  - Changes are marked, and the edit bar carries the sentence of what saving changes, as on Permission groups ([DEC-UX-189](../../principles.md#dec-ux-189)). On a governed page the bar is in the colour of the title panel, says that Save puts the change in the Log with your name, and has Test, which shows the change before it is saved (CL-D58, CL-D60).
  - When personal data opens to All Users or to an application, Save opens the alert box ([DEC-UX-386](../../principles.md#dec-ux-386)). It names the Classifications and fields that open, and says that the Data Team is told.
  - Its icon is in the signal colour, not the urgent one: it opens, it does not remove.
- **CL-P8 · A new Clearance:**
  - a name after the fixed `credit-leads.`;
  - For people or applications;
  - Start from one of three: the whole company, what is common; one Group, what is common; or empty. The first two grant view on `common`, on Every Resource (CL-D53, CL-D56).

  The first Clearance of a Collection says that nobody but the Owner Unit and the Data Team sees it yet.
- **CL-P9 · Delete is in the Danger zone.** It says that its holders lose what it gives at once. `.owner` and `.datateam` have no Delete; `.datateam` has no choices at all.
- **CL-P10 · The tab Test.** What someone sees of the Collection from all their Clearances together. It starts from a Resource, a User, a Group or an application, each with a picker:
  - **A Resource:** its fields against every holder, each cell the form it comes in (view, masked, hashed, totals, or nothing). A click on a cell says which line decided it; a click on a column zooms in on that Group or application.
  - **A User:** per Resource what they get, the fields with the same result together, with the rows and the Clearance that decided it.
  - **A Group:** what its members get through it, and which members get something else through another Group (CL-D15), each with a zoom on that User.
  - **An application,** as a User. Max named a Resource, a User and a Group; the application is added as a Clearance can be held by one.
  - **A change not saved yet:** opened from Test in the edit bar, a notice says which change Test shows, with a way back to it; the cells and rows it changes are marked (CL-D58).
- **CL-P11 · The tab Movements:** who joined or left a Group that holds a Clearance of the Collection, when, who did it, and what it changes here, with a link to the Clearance. A movement that opens personal data is tagged. All, Joined or Left; every movement is in the Log. New Users of All Users come counted, not by name.
- **CL-P12 · The tab Classifications, one table.** A row has the Classification with its full name, whether it is personal data, how it looks masked (its mask pattern, with an example) and hashed (own or linkable), its fields, and the Clearances that name it, or leave it out. `common` and `personal-data` come first and are tagged *fixed* (CL-D47, CL-D53, CL-D55), with *never* or *always* under personal data. A Classification no Clearance names says that only `.owner` and `.datateam` see its fields. Redrawn on 2026-12-11 for the closed model: the field `region` is now in `common`, as a Classification of its own that is not personal stays shut until a line names it (CL-D53), and the example needed none.
- **CL-P13 · Fields not offered yet,** under it, in the same tab: each with its Resource, what it is and when it came, and a menu that gives it a Classification: `common` or `personal-data` first, then the others, or a new one. Free text: when in doubt, `personal-data`. The suggestions of Data Hub and confirming them per Resource (CL-D54) are drawn with labelling, in prototype 2.

## Prototype 2, Classifications and labelling

What the two pages draw, agreed by Max on 2026-12-11 (CL-D62).

- **CL-P14 · One Classification, inside the tab Classifications** ([collection-classification.html](../../screens/collection-classification.html)), as a Clearance opens inside the tab Clearances (CL-D59). Above it, All Classifications. Its head: the fingerprint when it is personal data, the tag when not; its name, the Collection part grey and fixed; *fixed* for `common` and `personal-data`, Rename for the others; its description; Test. Its parts:
  - **Fields:** per Resource, each with since when and Move to…. `common` lists them per Resource, with their number and a way to the Columns of each.
  - **Masked and hashed:** whether it is personal data (for the fixed pair *always* and *never*); its mask pattern, with an example of each; its hash, own or linkable. Making a Classification not personal takes it out of Every personal Classification, and asks first.
  - **Named in:** the Clearances whose lines name it, each line, and what it gives its fields; whether a line names Every personal Classification; a way to Test. A Classification no line reaches says that only `.owner` and `.datateam` see its fields.
  - **History,** from the Log.
  - **Danger zone,** but for the fixed pair: Delete, only once it is empty (CL-D61). Until then it says how many fields to move first.
- **CL-P15 · A new Classification:** a name after the fixed `credit-leads.`, a description, personal data, masked and hashed. It starts empty: nothing changes for anyone until a field is in it and a line names it.
- **CL-P16 · The tab Classifications** opens a Classification from its row, and has New Classification.
- **CL-P17 · The Classification of each field, on the tab Columns of a Resource** ([resource-labelling.html](../../screens/resource-labelling.html)), for the Owner and the Data Team. The column Colleagues, the Hidden Field, gives way to it (CL-D11).
  - Each is a menu: `common`, `personal-data`, the other Classifications of the Collection, New Classification…, or Not offered.
  - A field the Resource stands on is never not offered ([DEC-RC-47](../../../requirements/functional/05-resource-card.md#dec-rc-47)): it shows locked, with its reason.
  - A line above the table counts them, with a way to Test that carries the shield (CL-D60).
- **CL-P18 · Suggested, then confirmed** (CL-D54). Before Clearance starts for a Collection, Data Hub suggests a Classification for each field, from its name and its values:
  - `personal-data` for emails, phone numbers and names;
  - `common` for the rest;
  - not offered for a field hidden today.

  Each shows *suggested*, and why when it is personal or kept out. A notice says that Clearance starts once every Resource of the Collection is confirmed and how many are, and confirms the Resource in one go.
- **CL-P19 · A new field from dbt arrives not offered** (CL-D11), as a field arrives hidden today ([DEC-RC-48](../../../requirements/functional/05-resource-card.md#dec-rc-48)). The head of the Resource says so, with a way to give it a Classification; the tab Columns carries the warning dot.

## Prototype 3, a query through source CTEs

What [query-sources.html](../../screens/query-sources.html) draws, from CL-D21 to CL-D28, CL-D63 and CL-D64, for Max to agree topic by topic. Agreed on 2026-12-11: CL-P20 to CL-P23, the special lines (CL-D65), CL-P26, Runnable by and lowering a form (CL-D66), CL-P24, a condition written in the SQL (CL-D67), CL-P27 to CL-P29, Show SQL, a query that does not run and errors (CL-D68), CL-P25, totals (CL-D69), and CL-P30, a result of before (CL-D70). CL-Q18 is decided by CL-D71: prototype 3 is agreed. The query page of [Query](../../screens/query.html), as it is, but for what is below.

- **CL-P20 · Each Resource is a special line at the top of the SQL editor** (CL-D63, CL-D64). The table stands in the gutter where a line number stands, the fold arrow where a CTE has it. Folded, it is one line: the name of the Resource (its Collection and Level on a hover), the name the SQL reads it by (`credit_lead_funnel`), and in quiet words what it reads (rows or totals, how many fields, on how many conditions), cut short with … when the line is full; a tag only for what decides who can run it stays whole: a personal field and its form, totals, a field asked above what you get, an error. Unfolded, its Fields, Filter and Aggregate, a slim list under it. The lines fold by default, as every CTE does ([DEC-UX-248](../../principles.md#dec-ux-248)); line 1 is the first line you write. The × on a line takes the Resource out of the query; Add a Resource is the last special line.
- **CL-P21 · The line "Reads only" goes,** with its chips and round icons ([DEC-UX-249](../../principles.md#dec-ux-249)): the special lines say it. Fold the query, which was at the end of that line ([DEC-UX-429](../../principles.md#dec-ux-429)), moves into the row of the title, next to the layouts.
- **CL-P22 · Fields: words, comma after comma,** as a select list reads, each with the dotted line of a word that explains itself. A hover shows its details in the pop-out the fields of a query have ([DEC-UX-372](../../principles.md#dec-ux-372)): its type, its descriptions, and for a personal field its Classification, the form it has for you and through which Clearance (`?q=info`). Only a field of a personal Classification carries a form after it, a word that opens a list: as is, masked and hashed, each with its example, or leave it out, the most open you may see first (CL-D24). The word *field* at the end opens every field of the Resource to tick or untick; in that list a field not cleared for you is greyed with why, and a field not offered is not there.
- **CL-P23 · Filter: the Row filter,** one condition a line, as a sentence ([DEC-UX-413](../../principles.md#dec-ux-413)): the recent partitions first, as a new query has them today ([FR-SR-59](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-59)), then values or Parameters; the × of a condition shows on a hover. The Row filter gets two kinds of value it does not have yet: a Parameter, and a day counted from today (*90 days ago*). A Parameter says in which line's Filter it is used, where it now says on which line of the SQL.
- **CL-P24 · A condition written in the SQL counts for nothing** in who can run it, nor in the form of a field (CL-D26), and nothing in the editor says so (CL-D67): the line of its Resource does. In the example Piet writes `where f.region = 'Flanders'` in his SQL, and his line still asks every region, so the form of `customer_email` reads *as is in Flanders · empty elsewhere*, as his grant has a row condition.
- **CL-P25 · Aggregate: rows or totals,** a word that opens a list (CL-D16 to CL-D18, CL-D69). Totals adds Group by and Measures, words as the fields are, each named with *as* for the SQL, within the lists of the aggregate line, and the smallest group in words: *in groups of at least 5*. For a holder of an aggregate line *rows* is greyed in the list, with why (`?q=sofie-agg`), and the tag of the line reads *Totals · smallest group 5*. A personal field in Measures carries no form. Nothing on the line explains that a `count(*)` in the SQL makes no totals (CL-D27): as in CL-D67, the line says what it reads.
- **CL-P26 · Runnable by** is a slide-in from the quick window (CL-D23): pick a Group, and it says how many of its members can run the query as it stands, who cannot and what each of them gets, without the Clearance that holds them back (CL-D66), and the lowering that would let all of them run, with a button and the sentence that you too then get the field in that form. A line says that the same holds for a Lens made from it.
- **CL-P27 · Show SQL** is a slide-in from the quick window: the source CTEs Data Hub writes and your SQL, read only, with two columns of line numbers, BigQuery's and yours. A form with a row condition shows as its CASE (CL-D32).
- **CL-P28 · A query that does not run says why** (CL-D25, CL-D68, CL-D70): Kim's own query asks `customer_email` as is, and since she joined Externals she gets it at most masked. As a Broken query ([DEC-UX-160](../../principles.md#dec-ux-160)): a callout on top with Lower it to masked, Run off with one line in the bar at the foot ([DEC-UX-154](../../principles.md#dec-ux-154)), and a warning on the form word of the field, and in the tag of its line when folded. It is not lowered for her: that would change what the query answers. What her result pane shows is CL-P30.
- **CL-P29 · Errors** (CL-D28, CL-D68) are caught before a run, so the last result stays and Run is off. An error in your SQL, caught by the Pre-flight: a squiggle under the word, and in the bar at the foot what stops the query, with your line number, as Data Hub turns BigQuery's into yours, and BigQuery's message small after it ([DEC-UX-154](../../principles.md#dec-ux-154)). A field the SQL reads that its Resource's line does not choose offers *Add it to its line*. An error in a line of a Resource, caught by Data Hub: the line unfolds and is marked, one sentence under the condition says what is wrong and how to put it right, the Parameter it uses is marked, and the bar says it in one line. A run that fails at BigQuery anyway shows as today ([DEC-UX-373](../../principles.md#dec-ux-373)).
- **CL-P30 · A result of before** (CL-D70): Kim ran her query at 08:12 and joined Externals at 09:30, and BigQuery still keeps the result of that run. Her result pane shows *Result of run 3* with when, and one line instead of its rows: *Its rows are not shown: this run asked `customer_email` as is, more than you see now* (`?q=kim`). In her History run 3 is listed as every run is, with the same words in quiet type (`?q=kim-history`).

Notes on the example:

- **The names of CL-D24 are swapped.** Max's example had Kim lower the email so that Piet can run her Lens. With the Clearances of prototype 1, Piet sees `customer_email` as is in Flanders and Kim at most masked, so here Piet lowers it so that Kim can run his query. The rule is the same; raised in the review of prototype 3.
- **"From your Clearance" does not come up here.** Every colleague sees every row of Credit leads, through `credit-leads.company`, so no row is unseen as a whole; only `customer_email` is, on the rows outside Flanders, and that shows in its form. The fixed condition of CL-D26 comes with a holder whose grants all carry a row condition.

## Open questions

- **CL-Q16 · What a colleague sees on the tab Columns, for later.** Prototype 2 draws it for the Owner. A colleague could see only the fields they are cleared for, each with its form (masked, hashed), or every field, with the ones they do not get marked. Open for the takeover of the page of a Resource.

Decided: CL-Q1 to CL-Q4 by CL-D34 to CL-D37; CL-Q5 by CL-D56; CL-Q6 by CL-D57; CL-Q7 by CL-D41; CL-Q8 by CL-D58; CL-Q9 by CL-D59; CL-Q10 by CL-D49; CL-Q11 by CL-D52; CL-Q12 by CL-D53 and CL-D54; CL-Q13 by CL-D55; CL-Q14 by CL-D51 and CL-D60; CL-Q15 by CL-D61; CL-Q17 by CL-D70; CL-Q18 by CL-D71. What is still open for later is at the end.

## What it changes in the docs

**Taken over on 2026-12-11: the model.** Max asked to start the build (CL-D57 to CL-D60), so the model is in the requirements and its core is built:

- the Defined Terms [Clearance](../../../definitions.md#clearance), [Classification](../../../definitions.md#classification) and [Not Offered](../../../definitions.md#not-offered);
- [FR-PL-18](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-18) to [FR-PL-24](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-24), [EC-PL-05](../../../requirements/functional/12-permissions-and-library-cards.md#ec-pl-05) to [EC-PL-07](../../../requirements/functional/12-permissions-and-library-cards.md#ec-pl-07) and [DEC-PL-14](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-14) to [DEC-PL-25](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-25), from CL-D1 to CL-D20, CL-D32, CL-D33, CL-D38, CL-D47, CL-D48 and CL-D53 to CL-D57;
- [TR-PL-11](../../../requirements/technical/12-permissions-and-library-cards.md#tr-pl-11) to [TR-PL-13](../../../requirements/technical/12-permissions-and-library-cards.md#tr-pl-13): the one function of CL-D32 in `@datahub/contracts/clearance`, with its table of tests.

**Taken over on 2026-12-11: prototypes 1 to 3.** Their pages are screens now, and this folder keeps only what prototype 4 needs: this file and the concept.

- the screens [collection-clearances](../../screens/collection-clearances.html), [collection-clearance](../../screens/collection-clearance.html), [collection-classification](../../screens/collection-classification.html), [resource-labelling](../../screens/resource-labelling.html) and [query-sources](../../screens/query-sources.html);
- the Defined Term [Source CTE](../../../definitions.md#source-cte);
- the pages: [FR-PL-25](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-25) to [FR-PL-32](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-32) and [DEC-PL-27](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-27) to [DEC-PL-31](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-31), with the Permission `clearances.manage`, from CL-D3, CL-D6, CL-D8, CL-D12, CL-D35, CL-D36, CL-D39 to CL-D42, CL-D58 and CL-P1 to CL-P19;
- the query: [FR-SR-79](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-79) to [FR-SR-87](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-87), [EC-SR-06](../../../requirements/functional/04-stacks-and-resources.md#ec-sr-06) and [DEC-SR-51](../../../requirements/functional/04-stacks-and-resources.md#dec-sr-51) to [DEC-SR-54](../../../requirements/functional/04-stacks-and-resources.md#dec-sr-54), from CL-D21 to CL-D28, CL-D67, CL-D70 and CL-P20 to CL-P30, with notes on [FR-SR-58](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-58), [FR-SR-59](../../../requirements/functional/04-stacks-and-resources.md#fr-sr-59) and [DEC-SR-48](../../../requirements/functional/04-stacks-and-resources.md#dec-sr-48);
- the look and behaviour: [Clearance](../../principles.md#clearance) and [Through Source CTEs](../../principles.md#through-source-ctes) in the principles, [DEC-UX-437](../../principles.md#dec-ux-437) to [DEC-UX-450](../../principles.md#dec-ux-450), from CL-D37, CL-D40, CL-D43 to CL-D46, CL-D49 to CL-D51, CL-D59, CL-D60, CL-D62 to CL-D66 and CL-D68 to CL-D71, with notes on [DEC-UX-249](../../principles.md#dec-ux-249) and [DEC-UX-429](../../principles.md#dec-ux-429);
- the open points [OP-UX-174](../../principles.md#op-ux-174) (CL-Q16), [OP-UX-175](../../principles.md#op-ux-175), [OP-SR-26](../../../requirements/functional/04-stacks-and-resources.md#op-sr-26) and [OP-SR-27](../../../requirements/functional/04-stacks-and-resources.md#op-sr-27), raised in the takeover; [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01) stays open until prototype 4 and the existing queries.

The rest follows with prototype 4. Once agreed, the builder:

- **Closes the open point.** [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01) is decided by this design, and is no longer Could and outside v1. Its starting points from the workshop are replaced by Clearances and Classifications per Collection: a level per Resource set in dbt, and taken at its highest downstream.
- **Adds the Defined Terms** Clearance, Classification, Role and not offered to [definitions.md](../../../definitions.md), with their Dutch terms. Permission group becomes Role in the Defined Terms, [FR-PL-05](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-05) to [FR-PL-11](../../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-11), [Permission groups](../../screens/admin-permission-groups.html) and the principles.
- **Moves seeing out of the Role.** The Permission "What they see" (`catalogue.see`) and private and public on a Collection move into Clearance:
  - the head of the [page of a Collection](../../screens/collection-overview.html);
  - "Who sees it" on [Edit more](../../screens/collection-edit.html);
  - the requirements of Collections on visibility.
- **Ends the Hidden Field.** It becomes not offered ([DEC-RC-46](../../../requirements/functional/05-resource-card.md#dec-rc-46) to [DEC-RC-48](../../../requirements/functional/05-resource-card.md#dec-rc-48)), live until Clearance ships, then Withdrawn in that release.
- **Keeps** [DEC-PL-09](../../../requirements/functional/12-permissions-and-library-cards.md#dec-pl-09), `queries.outside` for Data Admins, which now also says that it reads past every Clearance.
- **Adds the commands** of Who sees it to the quick window of a Collection, and draws its head and Edit more again ([OP-UX-175](../../principles.md#op-ux-175)).
- **Adds the secondary page layout** to [principles.md](../../principles.md) (CL-D51, CL-D52), with the ink of its title panel in `tokens.css`, and lays out the admin pages and the pages of the Data Admins with it, once they are drawn.

Still open, for later: how the result shows meta; manipulations next to Notes; existing queries; the event architecture of the backend; an application as a concept; knowing that a Resource exists apart from seeing its data, and asking for a Clearance ([OP-CO-13](../../../requirements/functional/03-collections.md#op-co-13)).
