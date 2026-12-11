# Clearance

**Status:** Draft · **Agreed:** – · **Prototype:** [clearances.html](clearances.html), [clearance.html](clearance.html) · **Concept:** [concept.html](concept.html)

Who sees which data of a Collection, and in which form, in every Preview, query, Lens, Excel feed, in Claude and in applications: the answer to [OP-PL-01](../../../requirements/functional/12-permissions-and-library-cards.md#op-pl-01), confidentiality and personal data. Max and Claude worked out the concept in an interview from 2026-12-08 to 2026-12-10; [concept.html](concept.html) is its version 6.1, with the model, the rules, how it is built and what is still open. The prototypes follow it, one at a time, each with screenshots:

1. **The Clearances of a Collection,** drawn on 2026-12-10, split into screens on 2026-12-11 (CL-D40), and laid out the same day as the page of a Resource, with a look of its own as a governed page (CL-D44, CL-D49, CL-D51):
   - [clearances.html](clearances.html): "Who sees Credit leads", with the tabs Clearances, Classifications, Test and Movements;
   - [clearance.html](clearance.html): one Clearance, opened inside the tab Clearances, with its parts on the left: Lines, Holders, History and the Danger zone (CL-D45, CL-D46).
2. Classifications, and labelling the fields of a Resource: the Classifications of a Collection are drawn in prototype 1; opening a Classification, and labelling on the page of a Resource, with the suggestions of Data Hub confirmed per Resource (CL-D54), to come.
3. A query that reads through source CTEs: the rows of its Resources above the SQL, Runnable by, errors on the right line. To come.
4. The smaller ones: publishing a Resource (the Clearances that reach it, the question about aggregate lines), a Lens that does not run, adding a member to a Group, Roles. To come.
5. Check a User or application: now the tab Test of prototype 1 (CL-D41).

The example is Credit leads, of the Credit team, as on the [page of a Collection](../../screens/collection-overview.html). Placeholder data only.

Switches of [clearances.html](clearances.html):
- `?tabs=clearances` (the default), `?tabs=classifications`, `?tabs=test` and `?tabs=movements`: the tab;
- `?from=resource` (the default), `?from=user`, `?from=group` and `?from=app`: where Test starts;
- `?mv=join` and `?mv=leave`: only the members who joined, or who left;
- `?st=first`: a Collection without Clearances of its own yet; `?st=menu`: the menu that labels a field, open.

Switches of both pages, in the address only: the variants the look of CL-D51 was chosen from, `?bar=together` (the title with the content, in one frame), `?frame=blue`, `?frame=plum`, `?frame=green`, `?frame=ink`, `?frame=none`, `?frame=red`, `?frame=orange` and `?frame=navy` (the colour of the title panel, or of the whole frame with `?bar=together`), and `?test=square`, `?test=contrast` and `?test=both`; and those of CL-D49, `?look=plain`, `?look=shade` and `?look=rule`.

Switches of [clearance.html](clearance.html):
- `?cl=sales-be`: a Clearance held by a Group, with a row condition (the default);
- `?cl=changed`: the same with a change not saved yet, its sentence in the edit bar, and the menu of the fields open;
- `?cl=confirm`: personal data opening to All Users, with the alert box;
- `?cl=marketing`: an aggregate line, with its lists;
- `?cl=owner` and `?cl=datateam`: the two automatic Clearances;
- `?cl=crm-sync`: a Clearance for an application;
- `?cl=company`, `?cl=externals` and `?cl=lead-mailer`: the other Clearances of the example;
- `?cl=new`: a new Clearance, from a template;
- `?cl=first`: the first Clearance of a Collection;
- `?part=lines` (the default), `?part=holders`, `?part=history` and `?part=danger`: the part of the Clearance.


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

## Prototype 1, the Clearances of a Collection

What the two pages draw, as a proposal until Max agrees. Max: *"still open we will need to iterate cause very complex"*.

- **CL-P1 · "Who sees Credit leads"** ([clearances.html](clearances.html)), laid out as the page of a Resource. It is reached from the head of the Collection (CL-D37) and from the quick window, which also opens each tab.
  - Its head, in the title panel (CL-D51): the shield, the breadcrumb, the title, a line on what it holds, and New Clearance.
  - Its status row: the seal alone (CL-D49, CL-D50).
  - Its tabs: Clearances, Classifications, Test and Movements, each with its number where it has one. While a field is not offered yet, Classifications carries the warning dot of a tab that needs a look, as the tab Health does in [monitor.html](../../screens/monitor.html).
- **CL-P2 · The tab Clearances, one table,** in two parts, People and Applications, ordered `.owner`, `.datateam`, then A to Z. A row has the name with *automatic* or *fixed* and the description of its Owner, its holder, what it gives (the summary Data Hub writes from its lines), its number of lines and when it last changed. A click opens the Clearance.
- **CL-P3 · One Clearance, inside the tab Clearances** ([clearance.html](clearance.html)).
  - Above it, All Clearances, back to the list. Its head: its name, the Collection part grey and fixed, with Rename; a description its Owner may write: why it exists; Test, which opens the tab Test from its holder; Duplicate.
  - **Lines:** What it gives, the summary Data Hub writes, then its lines.
  - **Holders:** for people or for applications; its holders as chips, with Add a holder (the holder of `.owner` follows the Owner Unit and is locked); each holder with its members and who manages it; a way to Movements.
  - **History:** its changes from the Log, each with its date and who made it.
  - **Danger zone:** Delete, with what it takes away. `.owner` and `.datateam` have none.
- **CL-P4 · A line is a card.** Its verb and form are on top: Grant view, Block at most masked, Aggregate only totals. Resource, Rows and Fields are labelled rows under it, each a choice that opens on a click.
  - Rows is the Row filter ([row-filter.html](../../screens/row-filter.html)), read as its sentence: "`region` is Flanders". On a line on Every Resource it is a fixed "Every row", with "a row filter needs one Resource" beside it (CL-D38).
  - An aggregate line has its lists in the same card: smallest group, group by, measures, filter on, each a row of chips with a +. A sentence under them says what comes from where.
  - Lines have no order, as the result does not depend on it.
- **CL-P5 · The menu of the fields:**
  - Every field;
  - Every field, except…;
  - All personal data, with its number of Classifications: Every personal Classification since CL-D55;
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
- **CL-P9 · Delete is in the Danger zone.** It says that its holders lose what it gives at once. `.owner` and `.datateam` have no Delete; `.datateam` has no choices at all.
- **CL-P10 · The tab Test.** What someone sees of the Collection from all their Clearances together. It starts from a Resource, a User, a Group or an application, each with a picker:
  - **A Resource:** its fields against every holder, each cell the form it comes in (view, masked, hashed, totals, or nothing). A click on a cell says which line decided it; a click on a column zooms in on that Group or application.
  - **A User:** per Resource what they get, the fields with the same result together, with the rows and the Clearance that decided it.
  - **A Group:** what its members get through it, and which members get something else through another Group (CL-D15), each with a zoom on that User.
  - **An application,** as a User. Max named a Resource, a User and a Group; the application is added as a Clearance can be held by one.
- **CL-P11 · The tab Movements:** who joined or left a Group that holds a Clearance of the Collection, when, who did it, and what it changes here, with a link to the Clearance. A movement that opens personal data is tagged. All, Joined or Left; every movement is in the Log. New Users of All Users come counted, not by name.
- **CL-P12 · The tab Classifications, one table.** A row has the Classification with its full name, whether it is personal data, how it looks masked (its mask pattern, with an example) and hashed (own or linkable), its fields, and the Clearances that name it, or leave it out. Other personal data is tagged *fixed* (CL-D47). Still drawn without `common` (CL-D53) and with the old name of the default (CL-D55): the prototype follows once the last question on the model, CL-Q6, is closed, in one go.
- **CL-P13 · Fields not offered yet,** under it, in the same tab: each with its Resource, what it is and when it came, and a menu that labels it not personal, a Classification, or a new one. Not personal becomes `common` (CL-D53); the suggestions of Data Hub and confirming them per Resource (CL-D54) are drawn with labelling, in prototype 2.

## Open questions

CL-Q1 to CL-Q4 are decided: CL-D34 to CL-D37. CL-Q7, what the test page is, is decided by CL-D41; CL-Q10, the governed look, by CL-D49; CL-Q11, which pages are governed, by CL-D52; CL-Q12, `common`, by CL-D53 and CL-D54; CL-Q13, the name of the default, by CL-D55; CL-Q5, Classifications on Every Resource, by CL-D56; the look of CL-Q14 by CL-D51, its three suggestions still open.

- **CL-Q6 · Except on a Resource:** Every Resource, except… in grant lines, as Every field, except… is.
- **CL-Q8 · Testing a change not saved yet.** Does Test on a changed Clearance show the result with the change, before it is saved? Claude proposes yes: the sentence in the edit bar comes from the same function (CL-D32), so it costs little and catches a mistake before anyone sees it.
- **CL-Q9 · Opening a Classification:** a page of its own, as a Clearance has, or edited in its row on the tab Classifications? Claude proposes a page of its own, with its fields per Resource.
- **CL-Q14 · More for the governed look.** The look itself is decided by CL-D51, after the tests below. Still open, the three suggestions of Claude:
  - **The way in carries the shield:** the link in the head of the Collection (CL-D37), the commands of the quick window and the breadcrumb, so that you know it before you enter.
  - **The moment of change in ink:** the edit bar of a governed page dark, as the seal, with "Save · in the Log with your name"; the page at rest stays calm.
  - **Why you may:** a chip in the status row, "You edit as Owner" or "You edit as Data Admin".

  Max then asked for two tests, drawn on the switch Test of both pages: *"try to remove all the corner radius as a test"* and *"also try a high contrast mode"*.
  - **Square:** no rounded corner in the frame of the page or anything in it; the rail and the panel keep theirs, so the edge of the governed page shows.
  - **High contrast:** a solid frame in place of the glass, darker secondary text, an ink line around the card, the active tab, the chips and the lines, links underlined. It also shows in the dark theme, where the darker frame hardly does.
  - **Both together.**

  Not convinced, Max asked for a strong solid colour on the frame of the page, around the tabs and the card: *"what if we change the bg color to a stronger solid color aka red or something? or orange"*, *"no i mean background of the overlay tabs and stuff"*, *"Can you design it? I would like to see it"*. Drawn on the switch Frame, with ink and navy added by Claude:
  - The frame solid in red, orange, ink or navy, in both themes; the rail and the panel keep their glass.
  - On it, the breadcrumb, the title, the line under it and the tabs not chosen turn white; New Clearance turns white with the colour of the frame; the seal turns a white outline. The status chips, the active tab and the card stay as they are.
  - Claude's concern: red is the urgent colour ([DEC-UX-16](../../principles.md#dec-ux-16)) and orange the colour of a warning, so either would say alarm on every visit, and the red alert box would no longer stand out inside it; ink and navy mean nothing yet. In the dark theme, ink hardly differs from the app around it.

  Max then had another idea (in Dutch, translated): *"Say, another idea: the title on a background entirely of its own, so that, just as the bar on the left is apart from the right, the title bar is apart from the content; then we can isolate the colour to the background of the title. Try it please?"* Drawn on the switch Title, with Colour:
  - **Apart:** the breadcrumb, the head and the status row in a panel of their own, above the panel with the tabs and the card, with the same gap as between the panel of the Collections and the main area. The title panel stays put; the content scrolls under it.
  - **The colour on the title panel alone:** the tabs and the card keep the glass, a shade darker as in CL-D49, so the colour no longer surrounds everything you read.
  - Without a colour, the split alone already sets the page apart. With one, ink now shows in the dark theme too, as a panel of its own.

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
- **Adds the screens** in `docs/design/screens/` for the two pages, with their requirements and decisions, and their commands in the quick window of a Collection.
- **Adds the secondary page layout** to [principles.md](../../principles.md) (CL-D51, CL-D52), with the ink of its title panel in `tokens.css`, and lays out the admin pages and the pages of the Data Admins with it, once they are drawn.

Still open, for later: how the result shows meta; manipulations next to Notes; existing queries; the event architecture of the backend; an application as a concept; knowing that a Resource exists apart from seeing its data, and asking for a Clearance ([OP-CO-13](../../../requirements/functional/03-collections.md#op-co-13)).
