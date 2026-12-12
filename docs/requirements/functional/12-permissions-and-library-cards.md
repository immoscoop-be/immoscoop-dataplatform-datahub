# Permissions and Excel keys

| | |
| --- | --- |
| Domain | 12 of Data Hub · code `PL` |
| Status | Excel keys and Permission groups implemented; My page showing a User their own Permission group is still to draw ([FR-PL-13](#fr-pl-13)); Clearance specified, its core built ([FR-PL-18](#fr-pl-18) to [FR-PL-24](#fr-pl-24)), its pages designed ([FR-PL-25](#fr-pl-25) to [FR-PL-32](#fr-pl-32)); what the members of a Group get through it built ([FR-PL-34](#fr-pl-34)) |
| Source of truth | This file |
| Origin | Listed in the domain overview on Confluence; no page of its own yet (Confluence name: Rechten en lezerskaarten) |

**Scope:** what each User may do, through their Permission group; what each User or application sees of a Collection, through its Clearances; and the personal keys for Excel.

*Functional domain 12 of Data Hub. Overview of all domains: [Functional domains](README.md).*

## Already touched on elsewhere

Pointers to material this domain will build on, collected during the migration. They are navigation, not requirements of this domain.

- [Permissions and user/group management](../../overview/open-themes.md#2-permissions-and-usergroup-management): [OP-DH-22](../../overview/open-themes.md#op-dh-22) to [OP-DH-25](../../overview/open-themes.md#op-dh-25)
- The Excel key for Excel: [DEC-DH-46](../../overview/data-hub.md#dec-dh-46), [DEC-DH-47](../../overview/data-hub.md#dec-dh-47)
- All channels from one Google identity: [DEC-UM-02](02-user-management.md#dec-um-02)
- Role Groups: the [Naming Convention](02-user-management.md#naming-convention) in User management

## Decisions

- <a id="dec-pl-01"></a>**DEC-PL-01** · What a User may do comes from their Permission group, given to them in Data Hub; which Collections, and so which Resources and Lenses, are theirs still comes from their Owner Units in Workspace ([DEC-UX-186](../../design/principles.md#dec-ux-186), [DEC-UX-187](../../design/principles.md#dec-ux-187)). The Permissions of Data Hub are those under [The Permissions](#the-permissions). *Decided on 2026-11-06, by Max: "We're moving away from the fact that these are derived from the groups. They should simply be assigned to a user."*
- <a id="dec-pl-02"></a>**DEC-PL-02** · What a User sees is a choice of three: only theirs, public, or all (`catalogue.see`). *Decided on 2026-11-06, by Max: "I need 'see only mine', 'see public', 'see all'".*
- <a id="dec-pl-03"></a>**DEC-PL-03** · Describing a Resource is set attribute by attribute: description and columns, Known Behaviour, pitfalls, available since, Known Gaps, key fields and important Parameters, and Entity mapping; one choice says on which Resources, for all of them (`resources.describe`). *Decided on 2026-11-06, by Max: "each of the different attributes should be manageable"; one choice of Resources "is enough".* *Note of 2026-11-20: the attribute key fields holds only the Key Fields, as Parameters left the card ([DEC-RC-34](05-resource-card.md#dec-rc-34)).*
- <a id="dec-pl-04"></a>**DEC-PL-04** · Messages are set by kind: which of Questions, Remarks and Signals a User writes; and whether they reply to the Messages of others, and close and reopen their Questions and Signals, on the assets in their control or on every asset. A User always handles their own Questions and Signals. *Decided on 2026-11-06, by Max.*
- <a id="dec-pl-05"></a>**DEC-PL-05** · How the result of a query, a Preview or a Lens reaches Claude is a Permission of its own: in Claude, in a card only, or not in Claude (`claude.results`). In a card only, the User sees the rows in the MCP App, and Claude reads the shape of the result without its values, the values of the choices of a Preview included. [DEC-CL-06](17-claude.md#dec-cl-06) holds for those whose Permission group says in Claude. *Decided on 2026-11-06, by Max: "for claude, very important … I want certain users to only view results in a card".*
- <a id="dec-pl-06"></a>**DEC-PL-06** · Publishing stays the act of the Owner: a User publishes only a Resource of their Owner Units, in their own name, also in the Permission group Admin. *Decided on 2026-11-06, by Max: "owner only".*
- <a id="dec-pl-08"></a>**DEC-PL-08** · Taking a Resource out of its Collection is a Permission of its own, `resources.remove`, apart from `resources.assign`: for their Owner Units it holds only while the Resource is not published; with every Resource as its reach, published or not. Admin has it for every Resource, Business analyst for their Owner Units, Lens user not. Existing Permission groups get it as `resources.assign` and `resources.publish` say: every with the first, their Owner Units with only the second, else not. *Decided on 2026-11-12, by Max: a Permission of its own rather than following who may publish ([FR-CO-43](03-collections.md#fr-co-43)); its values and defaults proposed the same day, and approved by Max: "the designs are okay, you may start building them".*
- <a id="dec-pl-09"></a>**DEC-PL-09** · Querying tables outside Data Hub is a Permission of its own, `queries.outside`, for power users ([DEC-SR-46](04-stacks-and-resources.md#dec-sr-46)): only Admin has it to start; Business analyst and Lens user do not. A group of power users is a Permission group made in Admin, with this Permission on. *Decided on 2026-11-13, by Max.* *Note of 2026-11-28: with it, a query reads any table BigQuery has in the project of Data Hub ([DEC-SR-50](04-stacks-and-resources.md#dec-sr-50)).*
- <a id="dec-pl-10"></a>**DEC-PL-10** · Exploring Resources is a Permission of its own, `eda.use`, for the EDA ([DEC-ED-25](15-eda.md#dec-ed-25)): only Admin has it to start; Business analyst and Lens user do not, until the EDA is opened up to business. *Decided on 2026-11-21, by Max.*
- <a id="dec-pl-11"></a>**DEC-PL-11** · A User of Admin sets another User active or inactive, on their sheet in Users. Inactive, they no longer sign in: not in the web app, not in Claude, not with an Excel key. Only signing in changes, never what is theirs, and the sheet says so. *Decided on 2026-11-26, by Max, in Dutch: Users can be set active or inactive, to switch them off, with a toggle in the detail of a User on Users, with the note that it affects only their signing in, not their Resources and the rest; built without a prototype, as he asked.*
- <a id="dec-pl-13"></a>**DEC-PL-13** · Admin runs freely up to 1 GB: a run of a Data Admin that reads up to 1 GB runs at once, without an approval; above 1 GB they approve it themselves, after its warning ([DEC-PL-12](#dec-pl-12)). Admin, which is locked ([DEC-PL-07](#dec-pl-07)), runs freely up to 1,000 MB in `runs.ranges`; the other Permission groups keep 100 MB. *Decided on 2026-11-30, by Max: "for data admin the threshold for the red button is I think 100mb, make it a gig".*
- <a id="dec-pl-12"></a>**DEC-PL-12** · Admin runs without a limit: above the ranges of one run, a Data Admin approves a query, a Preview or an EDA-Probe themselves, at any size, after a warning, instead of sending a Request to the Data Team. It is a third choice of what happens above the ranges of `runs.ranges`, the widest, so Admin, which holds every Permission at its widest ([DEC-PL-07](#dec-pl-07)), has it; another Permission group can be given it in Admin. A run of a Lens keeps the ranges of Data Hub ([FR-LE-08](09-lenses.md#fr-le-08)). *Decided on 2026-11-26, by Max, in Dutch: for the fixed Permission group of the Data Admins, no limit on the number of GB a run reads, but a warning of course; built at once, without a prototype, and straight to prod.*
- <a id="dec-pl-07"></a>**DEC-PL-07** · Three Permission groups to start with. **Admin:** the Data Admins of today, every Permission at its widest, locked. **Business analyst:** what every other User can do today. **Lens user:** only Lenses: they find and run them, write Questions and Signals but no Remarks, reply to no Messages of others, take a result to Excel, and see a result of Claude in a card only. Lens user is the default for new Users; at the start, the members of `datahub-datateam@` get Admin and every other User Business analyst, so that nothing changes for anyone. *Decided on 2026-11-06, by Max: "admin (data-admin today), business-analist (what is currently available …) and a new user role with only lens usage"; on the default, "ok"; on the Lens user, "correct".*
- <a id="dec-pl-14"></a>**DEC-PL-14** · What a User or application sees of a Collection is decided by Clearance; what a User may do stays with their Permission group. A Group is who you are *with*, a Permission group what you *do*, a Clearance what you *see*. It covers personal data and confidentiality alike. One account reads BigQuery for Data Hub ([DEC-SR-32](04-stacks-and-resources.md#dec-sr-32)), and everyone goes through Data Hub, people and applications alike: an application is a query run for it, under Clearances as a person is. When Clearance ships, `catalogue.see` ([DEC-PL-02](#dec-pl-02)), private and public on a Collection, and the Hidden Field move into it, and the Permission group is renamed Role. Clearance is part of version 1, which answers [OP-PL-01](#op-pl-01). *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11; brought into version 1 on 2026-12-11, by Max: "You may just start take your propoy on all and start the build".*
- <a id="dec-pl-15"></a>**DEC-PL-15** · The Owner hands out the Clearances of their own Collection, without anyone's approval. Every change is in the Log, whoever makes it, and the Data Team is told when personal data opens to a new Clearance or application. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "if you can edit, you can edit".* *Note of 2026-12-11: built as [TR-PL-21](../technical/12-permissions-and-library-cards.md#tr-pl-21), read narrowly: a Clearance whose grants give a personal Classification they did not give before, and All Users or an application that comes to hold one that gives personal data ([OP-PL-11](#op-pl-11)).*
- <a id="dec-pl-16"></a>**DEC-PL-16** · A Clearance belongs to one Collection and reaches only its Resources. It is named after it, such as `credit-leads.sales-be`, and its name follows the Collection when that is renamed; a Resource that moves to another Collection leaves its Clearances behind. Its holders are people, Users by name, Groups or All Users, or applications, never both; there is no "every application", and All Users is chosen on purpose, never by default. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11.*
- <a id="dec-pl-17"></a>**DEC-PL-17** · Two automatic Clearances per Collection, and no other: `.owner`, held by the members of its Owner Unit through the Group, grants view on everything, and its Owner can narrow it; `.datateam` is fixed and never capped. There is no Clearance for everyone. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11.*
- <a id="dec-pl-18"></a>**DEC-PL-18** · Publication is the gate: a Clearance reaches a Resource only once it is published. `.owner` and `.datateam` reach it before, so that the Owner Unit and the Data Team see what they prepare, as today. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11.*
- <a id="dec-pl-19"></a>**DEC-PL-19** · Classifications are kept per Collection, by its Owner, each saying whether it is personal data, with its mask pattern and its hash: *own*, which matches only within the Collection, or *linkable*, the same everywhere in Data Hub. Every Collection starts with two, which cannot be renamed or deleted: `common`, for what is not personal, never personal data, and `personal-data`, the default, always personal data; their mask and hash stay the Owner's choice. A grant so lists what opens: the template for the whole company grants `common`, and a new Classification that is not personal but sensitive, such as margins, stays shut until someone grants it. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "the owner chooses there are simply to hashes he/she can pick from"; "regarding the classifications, we should have a default, locked being personal-data"; on `common`, "so I believe we need a fixed classification for 'common', your thoughts on this please?" and, on the proposal of Claude, "Yes go"; on the name of the default, "Rename to default is ok".*
- <a id="dec-pl-20"></a>**DEC-PL-20** · Every field has a Classification before it can be used. Until then it is Not Offered: only `.owner` and `.datateam` see it. When Clearance ships, the Hidden Field becomes Not Offered and is Withdrawn in the same release; the fields a Resource stands on keep [DEC-RC-47](05-resource-card.md#dec-rc-47). *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: on the Hidden Field, "this is basically 'not offered'"; "as a requirement, I think that each field should have a classification before it can be used so that we deliberatly exclude fields that wern't given any thoughts".*
- <a id="dec-pl-21"></a>**DEC-PL-21** · A line grants, blocks or shows only in totals, on Resources, rows and fields. A grant gives a form: view, masked or hashed. A block is a ceiling: at most masked, at most hashed, or nothing. Every Resource includes those added later. Except is for grants only, on Resources as on fields. A row filter and a field by its name need a line of one Resource; a Classification and every personal Classification may stand on any line. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "this is not possible, the row filter only on a spercific resource"; on Classifications on every Resource, "Yes"; on except on Resources, "You may just start take your propoy on all and start the build".*
- <a id="dec-pl-22"></a>**DEC-PL-22** · Per row first, then per field: a field comes in the more closed of the most open grant and the most closed ceiling, blocks and lines in totals alike, that hold on the row. Without a grant it is not seen. `.datateam` is never capped. A field can so come in different forms on different rows, each such row saying so. A ceiling held through one Group caps a grant held through another, and it shows: the manager of the Group sees what a new member loses, each field of a query names the Clearance that decided its form, and the Owner has a test page for a User, a Group or an application. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "why not c? she gets emails of flanders unmasked and other masked?", then "agreed, c with meta code"; on the ceiling, "G yes idd".*
- <a id="dec-pl-23"></a>**DEC-PL-23** · Only in totals is per line, on one named Resource or its rows. The line lists the smallest group k, 5 unless set otherwise and counted in rows, the fields to group by, the measures per field (count, count distinct, sum, average) and the fields to filter on; anything not listed is not possible, and grouping and measuring a field also need a grant of it. Groups under k are left out, and the query says how many. A query in totals fits one such line as a whole. Differencing is accepted: every run in totals is in the Log its Owner sees. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "it is better to apply it per line/resource reusing the agggregation is I think very difficult because you need to specify exact fields from a resource"; "you can only run the aggretion if you have access on the fields"; "k adjustable but 5 is a good default"; "i think one line as a hole is sufficient, mixing wil get complex both on input as wel as on evaluation"; "C accept idd".*
- <a id="dec-pl-24"></a>**DEC-PL-24** · One pure function, in a shared package, works out what someone sees of a Resource, per field and per row condition; the query, the test page and the sentence on saving all use it. It gets a large table of tests, and its result is cached per runner and Resource. A line on every row gives a fixed form; only a line with a row filter becomes a condition per row in BigQuery. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "agreed, worry 1 is gone (putting a lot of trust into you purely due to the number of tests :))".*
- <a id="dec-pl-25"></a>**DEC-PL-25** · Clearance starts per Collection, once its fields are confirmed. Data Hub suggests a Classification per field of today: an email, a phone number or a name `personal-data`, the rest `common`; the Owner confirms them per Resource; until all are confirmed, the Collection works as today. At the start, every public Collection gets a Clearance held by All Users that grants what colleagues see today; a private one gets none. Existing queries follow later. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "usage is limited so no worries"; on the suggestions, "Yes go".* *Note of 2026-12-11: a field hidden today is suggested Not Offered, as the Hidden Field becomes Not Offered ([DEC-PL-20](#dec-pl-20)); drawn in prototype 2 of Clearance and agreed by Max: "agree".*
- <a id="dec-pl-26"></a>**DEC-PL-26** · Only an empty Classification can be deleted: its fields move to another Classification first, one by one, so that none of them opens or closes by accident. Once it is deleted, the lines that name it lose it, and a line left with nothing goes too. `common` and `personal-data` are never deleted ([DEC-PL-19](#dec-pl-19)). *Decided on 2026-12-11, by Max, on the proposal of Claude: "Yes go, only empty ones can be deleted".*
- <a id="dec-pl-27"></a>**DEC-PL-27** · Changing the Clearances of a Collection is a Permission of its own, `clearances.manage`: on every Collection, on those of their Owner Units, or on none. The pages of the Clearances of a Collection are for whoever may change them: its Owners whose Permission group holds it for the Collection, and the Data Admins. Changing them never needs anyone's approval ([DEC-PL-15](#dec-pl-15)), and narrowing `.owner` never takes away who may change them. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "the owners who have a role containing a proper clearance edit or a data admon".*
- <a id="dec-pl-28"></a>**DEC-PL-28** · A Clearance has both a summary and a description: what it gives, which Data Hub writes from its lines, and why it exists, which its Owner writes. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "data hub and owner".*
- <a id="dec-pl-29"></a>**DEC-PL-29** · A test page, not a list of what a Clearance reaches: what someone sees of a Collection from all their Clearances together, starting from a Resource, a User, a Group or an application and zooming from one to the other. It shows a change before it is saved, from the same function as the sentence on saving ([DEC-PL-24](#dec-pl-24)). *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "what it reaches, let's remove, i want a test page" and "test page where you can zoom from a resource or from a user or from a group"; a change not saved yet, on the proposal of Claude: "You may just start take your propoy on all and start the build".*
- <a id="dec-pl-30"></a>**DEC-PL-30** · The Owner decides what a Group sees of their data; whoever manages the Group decides who is in it, and each sees what the other decided: the Owner sees the movements in the Groups that hold the Clearances of their Collection, who joined and who left, and the manager of a Group sees what a new member gets or loses through it. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "also an overview of the movements made in the groups you are using, so i can see who has been added".* *Note of 2026-12-12: the side of the Owner is [FR-PL-30](#fr-pl-30); the side of the manager of a Group is [FR-PL-34](#fr-pl-34), drawn and decided as [DEC-UX-456](../../design/principles.md#dec-ux-456).*
- <a id="dec-pl-31"></a>**DEC-PL-31** · Every save of a Clearance says in one sentence what it changes, and asks to confirm only when personal data opens to All Users or to an application. The first Clearance of a Collection is offered as templates: the whole company, one Group, or empty; All Users is never picked by default. *Decided in the interview on Clearance with Max, 2026-12-08 to 2026-12-11, by Max: "M ok".*
- <a id="dec-pl-32"></a>**DEC-PL-32** · Clearance starts in every Collection at once, with every field `common`. Data Hub labels every field of today `common`, and a field hidden today Not Offered, so that colleagues see what they see today ([DEC-PL-20](#dec-pl-20)); it confirms every Resource itself and starts Clearance in every Collection, with `company` for a public one ([DEC-PL-25](#dec-pl-25), [OP-PL-04](#op-pl-04)). The few fields that are personal data, their Owners and the Data Team then put in `personal-data` on the tab Columns. A Resource that comes into a Collection later is still labelled and confirmed by its Owner. This replaces the Confirmation per Resource at the start of [DEC-PL-25](#dec-pl-25). *Decided on 2026-12-11, by Max, answering [OP-SR-26](04-stacks-and-resources.md#op-sr-26): "First of, everything in prod may be setup as common. The amount of fields that are pii is limited. Given these two facts, can we update the queries?"* *Note of 2026-12-11: built as [TR-PL-15](../technical/12-permissions-and-library-cards.md#tr-pl-15); an empty Collection is started too ([OP-PL-08](#op-pl-08)).*
- <a id="dec-pl-33"></a>**DEC-PL-33** · A Resource that leaves its Collection drops to Level 2 · Described first, and its Classifications wait for a Confirmation again: in its new Collection a field whose Classification is not there is Not Offered until its Owner gives it one ([OP-PL-03](#op-pl-03)). *Decided on 2026-12-11, by Max: "agree a resource that moves has to downgrade first to level 2".* *Note of 2026-12-11: built as [TR-PL-16](../technical/12-permissions-and-library-cards.md#tr-pl-16); a published Resource keeps its Publication ([OP-PL-06](#op-pl-06)).*
- <a id="dec-pl-34"></a>**DEC-PL-34** · One key of the hashes per environment, a secret in Secret Manager that only query reads and that never changes. An own hash adds the ID of its Collection to the value before hashing, so that it matches only within its Collection without a secret of its own per Collection ([OP-PL-05](#op-pl-05)). *Decided on 2026-12-11, by Max: "agree"; asked whether the own hash of a Collection has a secret of its own as well, the answer is no: the ID of the Collection, hashed with the one key, does that.*
- <a id="dec-pl-35"></a>**DEC-PL-35** · Who sees a Collection says, while Clearance has not started for it, that the Collection works as before until its fields are confirmed. Movements, the History of a Clearance or a Classification, and Test from one User get routes of their own ([FR-PL-29](#fr-pl-29), [FR-PL-30](#fr-pl-30)). *Decided on 2026-12-11, by Max: "ok", on the questions from the build of the pages.* *Note of 2026-12-11: built as [TR-PL-15](../technical/12-permissions-and-library-cards.md#tr-pl-15), [TR-PL-18](../technical/12-permissions-and-library-cards.md#tr-pl-18), [TR-PL-19](../technical/12-permissions-and-library-cards.md#tr-pl-19) and [TR-PL-20](../technical/12-permissions-and-library-cards.md#tr-pl-20).*
- <a id="dec-pl-36"></a>**DEC-PL-36** · A published Resource that leaves its Collection keeps its Publication, which cannot be undone ([DEC-SR-08](04-stacks-and-resources.md#dec-sr-08)). In its new Collection only `.owner` and `.datateam` reach it until its new Owner confirms it there; that Confirmation brings back its Level and opens it to the other Clearances of the Collection, as Publication does for a Resource that was never published ([DEC-PL-18](#dec-pl-18), [DEC-PL-33](#dec-pl-33), [EC-PL-06](#ec-pl-06)). *Decided on 2026-12-12, by Max, on the proposal of Claude: "B" ([OP-PL-06](#op-pl-06)).* *Note of 2026-12-12: built as [TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23): the Confirmation of its Classifications on the tab Columns confirms it there; who may confirm it is asked in [OP-PL-13](#op-pl-13), and the notice that says so is not drawn yet ([OP-UX-183](../../design/principles.md#op-ux-183)).* *Replaced on 2026-12-12: a published Resource that moves loses its Publication, and its new Owner publishes it ([DEC-PL-44](#dec-pl-44)).*
- <a id="dec-pl-37"></a>**DEC-PL-37** · When a Resource leaves its Collection and drops a Level, the Message of that drop goes to whom it belongs at that moment, without a Collection the Data Team, naming the Collection it left; the Owner Unit it left is not told. *Decided on 2026-12-12, by Max: "B", as built ([OP-PL-07](#op-pl-07)).*
- <a id="dec-pl-38"></a>**DEC-PL-38** · The start of [DEC-PL-32](#dec-pl-32) holds as built: a Collection without a Resource was started too, and a Collection made later starts with its first confirmed Resource ([OP-PL-04](#op-pl-04)); a public Collection whose Owner had made only Clearances for one Group before the start became private, as its own Clearances say who sees it. *Decided on 2026-12-12, by Max: "B", as built ([OP-PL-08](#op-pl-08)).*
- <a id="dec-pl-39"></a>**DEC-PL-39** · A new Clearance starts with none of its three templates picked; its maker chooses one. The drawing [collection-clearance](../../design/screens/collection-clearance.html) follows ([DEC-PL-16](#dec-pl-16), [DEC-PL-31](#dec-pl-31)). *Decided on 2026-12-12, by Max, on the proposal of Claude: "A" ([OP-PL-10](#op-pl-10)).*
- <a id="dec-pl-40"></a>**DEC-PL-40** · The Data Team is told that personal data opens ([DEC-PL-15](#dec-pl-15)) when the grants of a Clearance give a personal Classification they did not give before, or when All Users or an application comes to hold a Clearance that gives personal data; a Group or a User added as a holder, and `.owner` widened again, tell nobody, as Movements and History show them. The Message keeps its plain text ([MSG-COL-02](message-catalogue.md#msg-col-02)). *Decided on 2026-12-12, by Max, on the proposal of Claude: "A" ([OP-PL-11](#op-pl-11)).*
- <a id="dec-pl-41"></a>**DEC-PL-41** · Only where fields are chosen to be used, the tab Columns and the line of a Resource on the query page, does a colleague see just the fields they get ([FR-PL-33](#fr-pl-33)). The Log of a Resource, its Notes, its lineage, related Resources and Messages keep naming its fields: a name is not data, and free texts name fields anyway. *Decided on 2026-12-12, by Max, on the proposal of Claude: "A" ([OP-PL-12](#op-pl-12)).*
- <a id="dec-pl-42"></a>**DEC-PL-42** · Movements and the History of a Clearance after their build: Movements keeps looking back 90 days and keeps saying what the Clearances of a Group give, not what changes for each person, as nobody keeps the Groups a User was in at a moment; the side of the manager of a Group, what a new member gets or loses through it ([DEC-PL-30](#dec-pl-30)), is built once it is drawn; and the Log keeps each change of the lines of a Clearance with its before and after, so that its History says which line changed, as [collection-clearance](../../design/screens/collection-clearance.html) draws it. *Decided on 2026-12-12, by Max, on the proposal of Claude: "yes proposal ok" ([OP-PL-09](#op-pl-09)).* *Note of 2026-12-12: the History of a Clearance built as [TR-PL-24](../technical/12-permissions-and-library-cards.md#tr-pl-24); what the drawing does not show is [OP-UX-187](../../design/principles.md#op-ux-187).*
- <a id="dec-pl-43"></a>**DEC-PL-43** · Whoever may change the Clearances of a Collection confirms a published Resource that came into it from another Collection ([DEC-PL-36](#dec-pl-36)): its Owner Unit, and a Data Admin on every Collection ([DEC-PL-27](#dec-pl-27)), the Confirmation that brings its Level back then in their name ([TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23)). Unlike publishing, which stays the act of the Owner ([DEC-PL-06](#dec-pl-06)). *Decided on 2026-12-12, by Max: "keep as build, the data admin realy is admin" ([OP-PL-13](#op-pl-13)).* *Replaced on 2026-12-12: a published Resource that moves loses its Publication, and its new Owner publishes it ([DEC-PL-44](#dec-pl-44)).*
- <a id="dec-pl-44"></a>**DEC-PL-44** · A published Resource that moves to another Collection loses its Publication: the move takes it back, and the Resource goes to 2 · Described, as its Confirmations lapse ([DEC-PL-33](#dec-pl-33)). The move says so before it is made. In its new Collection it is not published yet, with what that brings everywhere, and its new Owner publishes it there as any Resource, a Data Admin included only in their own Owner Units ([DEC-PL-06](#dec-pl-06)); only then do the other Clearances of the Collection reach it ([DEC-PL-18](#dec-pl-18), [EC-PL-06](#ec-pl-06)). The one exception to a Publication that stays ([DEC-SR-08](04-stacks-and-resources.md#dec-sr-08)). It replaces [DEC-PL-36](#dec-pl-36) and [DEC-PL-43](#dec-pl-43). *Decided on 2026-12-12, by Max: "isn't it posible to, before we move a resource, we firts downgrade to level 2 and only then move, this would reset everything?", then "go, the Owner publishes after a move" ([OP-PL-06](#op-pl-06), option a; [OP-UX-183](../../design/principles.md#op-ux-183)).* *Note of 2026-12-12: built as [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26): the Publication goes when the Resource is taken out of its Collection, as a move is a removal and an addition ([OP-PL-14](#op-pl-14)); what says so before is [OP-UX-194](../../design/principles.md#op-ux-194), and the Resources that waited for their Confirmation lose their Publication with the release ([OP-PL-15](#op-pl-15)).*

## Requirements

<a id="fr-pl-01"></a>
### FR-PL-01 · A User makes an Excel key on My page, and sees it once

**Status:** Implemented · **Source:** Max, 2026-10-28 ([DEC-DH-79](../../overview/data-hub.md#dec-dh-79)) · [design](../../design/principles.md#my-page) · **Screens:** [my-page](../../design/screens/my-page.html)

On My page, a User makes an Excel key and gives it a name that says where it is used, such as "Excel on my laptop". Data Hub shows the key once, to copy, with how to use it in Power Query. identity keeps only its hash ([TR-PF-07](../technical/00-platform.md#tr-pf-07)): nobody can show it again.

*Note of 2026-10-31: built as [TR-PL-01](../technical/12-permissions-and-library-cards.md#tr-pl-01); the page of a Lens has "Open in Excel" with its address ([DEC-UX-159](../../design/principles.md#dec-ux-159)).*

*Note of 2026-12-02: a key is made on the page of a Lens, with Open in Excel, for that Lens and one workbook, with an address of its own; My page no longer makes keys ([DEC-CH-07](13-channels.md#dec-ch-07), [DEC-UX-381](../../design/principles.md#dec-ux-381), [FR-CH-07](13-channels.md#fr-ch-07)).*

<a id="fr-pl-02"></a>
### FR-PL-02 · My page lists the Excel keys of its User, and revokes one

**Status:** Implemented · **Source:** Max, 2026-10-28 ([DEC-DH-79](../../overview/data-hub.md#dec-dh-79)) · [design](../../design/principles.md#my-page) · **Screens:** [my-page](../../design/screens/my-page.html)

My page lists every Excel key of its User: its name, when it was made, when it was last used and when it expires. Revoking one stops it at once, after a confirmation; the list keeps it, marked revoked. Renewing a key is revoking it and making a new one.

*Note of 2026-12-02: My page lists every key with its Lens and workbook, stops one, or all at once with Stop all, for a lost laptop; for a User it is Stop, for the Data Team Revoke ([DEC-UX-381](../../design/principles.md#dec-ux-381)).*

<a id="fr-pl-03"></a>
### FR-PL-03 · An Excel key lasts a year, and stops with its User

**Status:** Implemented · **Source:** Max, 2026-10-28 ([DEC-DH-79](../../overview/data-hub.md#dec-dh-79)) · **Screens:** [admin-keys](../../design/screens/admin-keys.html), [my-page](../../design/screens/my-page.html)

An Excel key expires a year after it was made; a month before, its User gets a notification. It stops at once when its User can no longer sign in with Google, for example after leaving. The Data Team can revoke any key, and its User gets a notification of that.

*Note of 2026-10-31: built as [TR-PL-01](../technical/12-permissions-and-library-cards.md#tr-pl-01) and [TR-PL-02](../technical/12-permissions-and-library-cards.md#tr-pl-02), the notifications as [MSG-KEY-01](message-catalogue.md#msg-key-01) and [MSG-KEY-02](message-catalogue.md#msg-key-02). The Data Team revokes a key on the page Excel keys in Admin ([admin-keys](../../design/screens/admin-keys.html)).*

*Note of 2026-12-02: one Message a month, in its first days, lists the keys of a User that end before the end of the next month, in place of one per key ([MSG-KEY-03](message-catalogue.md#msg-key-03)); a key also stops at once when its Lens is deleted ([DEC-CH-07](13-channels.md#dec-ch-07)).*

<a id="fr-pl-04"></a>
### FR-PL-04 · A User is in one Permission group, and a new User gets the default

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-186](../../design/principles.md#dec-ux-186), [DEC-UX-190](../../design/principles.md#dec-ux-190)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html)

Every User is in one Permission group. One Permission group is the default: a User who signs in for the first time gets it. A User keeps their Permission group while they cannot sign in, and has it again when they sign in again.

<a id="fr-pl-05"></a>
### FR-PL-05 · A Permission group holds every Permission, each with its values

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-PL-01](#dec-pl-01), [DEC-UX-186](../../design/principles.md#dec-ux-186)) · [design](../../design/principles.md#admin) · **Screens:** [admin-permission-groups](../../design/screens/admin-permission-groups.html)

A Permission group has a name, a sentence that says what it allows, and a value for every Permission under [The Permissions](#the-permissions). A Permission is yes or no, or always on; while it is yes, its values say how far it goes, each of a kind a Parameter has: a whole number with its unit, a choice, several choices, yes or no, or a text. Where a Permission reaches "their Owner Units" or "the assets in their control", the Owner Units of the User say which. The same Permissions hold in the web app, in Claude and in Excel.

<a id="fr-pl-06"></a>
### FR-PL-06 · Users lists every User, with their Permission group

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-190](../../design/principles.md#dec-ux-190)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html)

With `admin.open` for Users, Admin has Users: everyone who signed in to the environment, with their Permission group, their Owner Units, what they use (the web app, Claude, Excel) and when they last signed in. A search finds a User by name or address; a filter shows one Permission group, each with its count. A User who can no longer sign in stays listed, greyed, with their Permission group.

*Note of 2026-11-26: so does a User set inactive in Admin, marked inactive ([FR-PL-17](#fr-pl-17)).*

<a id="fr-pl-07"></a>
### FR-PL-07 · The Permission group of a User is changed after seeing what it changes

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-186](../../design/principles.md#dec-ux-186), [DEC-UX-189](../../design/principles.md#dec-ux-189)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html)

A User opened on Users shows in a sheet who they are, since when, what they use, their Owner Units read-only as they come from Workspace, their Permission group as a choice of every group, and the history of their Permission group: who changed it, from what to what, and when. Choosing another group shows, before it is saved, what the User gains and loses, and that their Owner Units stay.

<a id="fr-pl-08"></a>
### FR-PL-08 · Nobody locks Data Hub out

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-188](../../design/principles.md#dec-ux-188), [DEC-PL-07](#dec-pl-07)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html), [admin-permission-groups](../../design/screens/admin-permission-groups.html)

Nobody changes their own Permission group. The Permission group Admin has every Permission at its widest; its Permissions cannot be changed, it cannot be deleted, and it keeps at least one User: the last User of Admin cannot be moved to another group.

*Note of 2026-11-26: a User set inactive cannot sign in, so Admin keeps at least one User who is active: the last one can neither be moved out nor set inactive ([FR-PL-17](#fr-pl-17)).*

<a id="fr-pl-09"></a>
### FR-PL-09 · Permission groups shows each group with its Permissions, and changes them all at once

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-PL-01](#dec-pl-01), [DEC-UX-186](../../design/principles.md#dec-ux-186)) · [design](../../design/principles.md#admin) · **Screens:** [admin-permission-groups](../../design/screens/admin-permission-groups.html)

With `admin.open` for Permission groups, Admin has Permission groups: every group with its sentence, its number of Users and which is the default. One opened shows its Permissions by part of Data Hub, in the order of the rail, each with its values while it is yes; Admin shows its own locked. A change is marked until it is saved; an edit bar counts the changes, says for how many Users they take effect, and saves or discards them all at once.

<a id="fr-pl-10"></a>
### FR-PL-10 · A Permission group is made, renamed, made the default and deleted

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-186](../../design/principles.md#dec-ux-186), [DEC-UX-190](../../design/principles.md#dec-ux-190)) · [design](../../design/principles.md#admin) · **Screens:** [admin-permission-groups](../../design/screens/admin-permission-groups.html)

A new Permission group starts as a copy of another, or with every Permission no, and without Users; "Duplicate" copies one. Its name and sentence change in place. One Permission group is the default at a time: making another the default takes it from the first. Deleting a Permission group asks which group its Users go to, Admin excepted; when it was the default, that group becomes the default.

<a id="fr-pl-11"></a>
### FR-PL-11 · A change takes effect within 15 minutes, everywhere

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-189](../../design/principles.md#dec-ux-189)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html), [admin-permission-groups](../../design/screens/admin-permission-groups.html)

Another Permission group for a User, or a change of the Permissions of a group, takes effect for each User concerned when their Access Token is renewed, within 15 minutes, in the web app, in Claude and in Excel. The sheet of a User and the edit bar of a group say so.

<a id="fr-pl-12"></a>
### FR-PL-12 · A User is told when their Permission group changes for them

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-192](../../design/principles.md#dec-ux-192)) · [design](../../design/principles.md#admin)

A User gets a Message when the Data Team moves them to another Permission group, and when their Permission group is deleted, with what changed for them. A change of the Permissions of their whole group sends none: the Data Team announces it itself.

<a id="fr-pl-13"></a>
### FR-PL-13 · My page shows a User their own Permission group

**Status:** Proposed · **Source:** Max, 2026-11-06 ([DEC-UX-191](../../design/principles.md#dec-ux-191)) · [design](../../design/principles.md#admin)

My page shows a User the name of their Permission group and what it allows, read-only, so that they know why something is not there for them. *Its place on My page is still to be drawn.*

<a id="fr-pl-14"></a>
### FR-PL-14 · Every channel applies the Permissions of the User from their sign-in

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-PL-01](#dec-pl-01)) · [design](../../design/principles.md#admin)

From the moment a User signs in, every service knows their Permissions. Every service refuses what the User may not do, whatever the channel: the web app, Claude or Excel. The web app shows a section of the rail, a page or an action only when the User may use it, from what the services say, never from a role: Query, for example, only to a User who may make queries or Preview a Resource, and Admin only to a User with `admin.open`. No service decides by a role any more.

<a id="fr-pl-15"></a>
### FR-PL-15 · Permission groups replace the Role Groups

**Status:** Implemented · **Source:** Max, 2026-11-06 ([DEC-UX-187](../../design/principles.md#dec-ux-187), [DEC-PL-07](#dec-pl-07)) · [design](../../design/principles.md#admin)

At the start, Data Hub makes the three Permission groups of [DEC-PL-07](#dec-pl-07): the members of `datahub-datateam@` get Admin, every other User Business analyst, and Lens user is the default for new Users. From then on no Group gives a role: a Role Group gives nothing, and what was done for the Data Team is done for the Users whose Permission group allows it, such as the Messages for the Data Team (`messages.dataTeam`) and the decisions on Requests (`requests.decide`).

<a id="fr-pl-16"></a>
### FR-PL-16 · The Data Team hears of every new User

**Status:** Implemented · **Source:** Max, 2026-11-12: "a notification to all admins when a new user gets created" · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html)

When someone signs in to Data Hub for the first time, in the web app, through Claude or for Excel, and becomes a User in the default Permission group ([FR-PL-04](#fr-pl-04)), the Data Team gets a Message ([MSG-USR-03](message-catalogue.md#msg-usr-03)): who it is, their address, and the Permission group they got, with a button to open them on Users. Like every Message for the Data Team, it goes to the address of the Data Team, in Slack to each User whose Permission group gets the Messages for the Data Team (`messages.dataTeam`), and into their Message Centre. The new User does not see it. A User who signs in again is no news; a sign-in never waits on the Message.

**Makes easy:** giving a new colleague the Permission group they need on their first day, instead of finding out weeks later that the default did not fit; seeing who starts using Data Hub.
**Makes hard:** a new User staying unnoticed in a Permission group that gives them too much or too little; telling the new User about a check that is not theirs to make.

<a id="fr-pl-17"></a>
### FR-PL-17 · A User is set active or inactive

**Status:** Implemented · **Source:** Max, 2026-11-26 ([DEC-PL-11](#dec-pl-11)) · [design](../../design/principles.md#admin) · **Screens:** [admin-users](../../design/screens/admin-users.html)

On the sheet of a User in Users, who may open Users in Admin sets them active or inactive, at once, without Save. Inactive, they no longer sign in: not in the web app, not in Claude, not with an Excel key. Their sessions end, so that whoever is signed in is out within 15 minutes, the life of their last Access Token. Only signing in changes: their Collections, Resources, queries, Lenses, Messages, Groups, Permission group and Excel keys stay as they are. Beside the switch the sheet says so, and since when and by whom they are inactive. Set active again, they sign in as before and their Excel keys work again. Nobody sets themselves inactive, and Admin keeps at least one User who can sign in ([FR-PL-08](#fr-pl-08)). An inactive User stays listed on Users, greyed and marked inactive; when they try to sign in, they are told that their account is inactive in Data Hub, and to ask the Data Team.

**Makes easy:** switching off a colleague who leaves or should no longer use Data Hub, at once and in one place, without losing anything they made or own.
**Makes hard:** someone switched off who still gets in through Claude or an Excel key; locking Data Hub out by setting oneself, or its last User of Admin, inactive.

<a id="fr-pl-18"></a>
### FR-PL-18 · A Clearance says who sees which rows and fields of one Collection, and in which form

**Status:** Specified · **Source:** the interview on Clearance with Max, 2026-12-08 to 2026-12-11 ([DEC-PL-14](#dec-pl-14) to [DEC-PL-16](#dec-pl-16))

A Clearance belongs to one Collection and reaches only its Resources. It is named after the Collection, such as `credit-leads.sales-be`, and its name follows the Collection when that is renamed. It has its holders and its lines, and every line holds for every holder. Its holders are people, Users by name, Groups or All Users, or applications, never both; All Users is chosen on purpose, never by default. What a User or application sees of a Resource, in every Preview, query, Lens, Excel feed, in Claude and in an application, is what the Clearances they hold give them ([FR-PL-23](#fr-pl-23)); a Clearance they do not hold gives them nothing. The Owner makes and changes the Clearances of its Collection without asking anyone. Every change is in the Log, and the Data Team is told when personal data opens to a Clearance or an application.

**Makes easy:** one place that says who sees what of a Collection, kept up by its Owner without waiting on anyone.
**Makes hard:** data reaching someone through a door nobody knows of; personal data opening without the Data Team hearing of it.

<a id="fr-pl-19"></a>
### FR-PL-19 · Every Collection has two automatic Clearances

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-17](#dec-pl-17), [DEC-PL-18](#dec-pl-18))

`.owner` is held by the members of the Owner Unit of the Collection, through the Group. It grants view on every Resource, row and field, a Resource not published yet and a field Not Offered included. Its Owner can narrow it, never delete it. `.datateam` is held by the Data Team and is fixed: every Resource, row and field in view, never capped by a ceiling of another Clearance they hold. There is no Clearance for everyone by default.

**Makes easy:** the Owner Unit and the Data Team keep seeing what they look after, from the first day of a Collection.
**Makes hard:** a Collection nobody can see; a ceiling meant for others that locks the Data Team out.

<a id="fr-pl-20"></a>
### FR-PL-20 · Every Collection has its Classifications, two of them fixed

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-19](#dec-pl-19))

The Owner keeps the Classifications of a Collection: what a field is, such as contact details or margins, and whether it is personal data. A Classification holds how its fields look masked, its mask pattern, and hashed: *own*, which matches only within the Collection, or *linkable*, the same hash everywhere in Data Hub, so that it can be joined and counted across Collections without anyone reading it. Every Collection starts with two that cannot be renamed or deleted: `common`, for what is not personal, never personal data; and `personal-data`, the default, always personal data. Their mask and hash are the Owner's choice. A grant lists what opens: the template for the whole company grants `common`, so a new Classification stays shut for All Users until someone grants it. Any other Classification can be deleted once it is empty, its fields moved to another first ([DEC-PL-26](#dec-pl-26)).

**Makes easy:** saying once what a field is, so that every Clearance follows; a kind of field that is sensitive but not personal, such as margins, shut by default.
**Makes hard:** a field that opens because nobody said what it is; a personal field that passes for any other; fields that open or close at once because their Classification was deleted.

<a id="fr-pl-21"></a>
### FR-PL-21 · A field is Not Offered until it has a Classification

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-20](#dec-pl-20), [DEC-PL-25](#dec-pl-25))

Every field has a Classification before it can be used. A field without one, a new field among them, is Not Offered: only `.owner` and `.datateam` see it, and no other line reaches it, not even one on every field. Its Owner labels it with `common`, `personal-data` or another Classification, and from then on it goes wherever the Clearances that name its Classification go. For the fields of today, Data Hub suggests a Classification per field, from its name and its values: an email, a phone number or a name `personal-data`, a field hidden today Not Offered, the rest `common`. A field the Resource stands on is never Not Offered ([DEC-RC-47](05-resource-card.md#dec-rc-47)). The Owner confirms them per Resource, and Clearance applies to a Collection once all its fields are confirmed; until then the Collection works as today.

**Makes easy:** labelling the fields of today with a few confirmations per Resource; a new field that waits safely until someone thinks about it.
**Makes hard:** a field reaching colleagues before anyone said what it is; a Collection closed on the first day because its fields are not labelled yet.

<a id="fr-pl-22"></a>
### FR-PL-22 · A line grants, blocks or shows only in totals

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-21](#dec-pl-21))

A line reaches Resources, rows and fields:

- **Resources:** every Resource, those added later included; every Resource except some; or one.
- **Rows:** every row, or the rows of a Row filter, on a line of one Resource only.
- **Fields:** every field; every field except some; or only some, each a field by its name, on a line of one Resource only, a Classification, or every personal Classification.

A grant gives what it reaches a form: view, masked or hashed. A block is a ceiling: at most masked, at most hashed, or nothing. Except is for grants only: a block names what it caps. A line in totals shows one named Resource, or the rows of its Row filter, only in totals ([FR-PL-24](#fr-pl-24)). A Clearance whose lines break these rules is not saved, and it says why.

**Makes easy:** one line for the whole company, every Resource with `common`, which also covers the Resources to come.
**Makes hard:** a row filter or a field name stretched over Resources that may not have that field; a block with a hole in it.

<a id="fr-pl-23"></a>
### FR-PL-23 · What a User or application sees: per row, then per field

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-22](#dec-pl-22))

For each row, then each field, the form is the more closed of the most open grant and the most closed ceiling among the lines of the Clearances someone holds that hold on that row. Without a grant the field is not seen, and a row where no field is seen is left out. A ceiling held through one Group so caps a grant held through another, and `.datateam` is never capped. Only `.owner` and `.datateam` reach a Resource before its Publication, or a field Not Offered. A field can come in different forms on different rows. Each form names the Clearance that decided it: a query shows it for each of its fields, and the test page of a Collection for a User, a Group or an application.

**Makes easy:** knowing why someone sees a field as they do, and through which Clearance.
**Makes hard:** a grant slipping past a ceiling meant for its holder; a Preview, a query and an Excel feed that answer differently.

*Note of 2026-12-12: a colleague's Preview reads through the Source CTE of the Resource, as their queries do; its Owner Unit and the Data Team, whom `.owner` and `.datateam` give every field as it is, preview the whole table ([DEC-SR-60](04-stacks-and-resources.md#dec-sr-60), [TR-SR-72](../technical/04-stacks-and-resources.md#tr-sr-72)). A pseudo-column of the partitioning of a table names no field and comes as it is, whatever the Clearance ([DEC-SR-59](04-stacks-and-resources.md#dec-sr-59), [TR-SR-74](../technical/04-stacks-and-resources.md#tr-sr-74)).*

<a id="fr-pl-24"></a>
### FR-PL-24 · Only in totals

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-23](#dec-pl-23))

A line in totals is on one named Resource, or the rows of its Row filter. It lists the smallest group k, counted in rows, 5 unless its Owner sets another; the fields to group by; the measures per field, count, count distinct, sum and average; and the fields to filter on. Anything it does not list is not possible, and grouping or measuring a field also needs a grant of it. Groups under k are left out, and the result says how many. A query in totals fits one such line as a whole. Differencing is accepted: every run in totals is in the Log its Owner sees.

**Makes easy:** letting a team count and compare what it may not read row by row.
**Makes hard:** reading single rows through small groups; mixing lines in totals into an answer nobody can check.

*Note of 2026-12-12: a line in totals may also name the finest period of a date field it groups by, such as `created_at` per week, and a query in totals may count rows and group a date per day, week or month within it ([DEC-SR-58](04-stacks-and-resources.md#dec-sr-58), [TR-SR-69](../technical/04-stacks-and-resources.md#tr-sr-69)). The period is kept with the line through the API of catalogue; the page of a Clearance does not set one yet ([OP-UX-181](../../design/principles.md#op-ux-181)).* *Note of 2026-12-12, later: a line in totals names no period after all; a date field it lists is grouped as it is or per day, week or month ([DEC-UX-457](../../design/principles.md#dec-ux-457)).*

<a id="fr-pl-25"></a>
### FR-PL-25 · Who sees a Collection is one page, for whoever may change it

**Status:** Specified · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-27](#dec-pl-27), [DEC-UX-437](../../design/principles.md#dec-ux-437)) · **Screens:** [collection-clearances](../../design/screens/collection-clearances.html)

Who sees a Collection is the page of its Clearances, reached from the head of the Collection and from the quick window, for whoever may change them ([DEC-PL-27](#dec-pl-27)). It has four tabs: Clearances, Classifications, Test and Movements. Clearances lists them in one table, those for people apart from those for applications, `.owner` and `.datateam` first: each with its holders, what it gives in the words of Data Hub, the description its Owner wrote, its number of lines and when it last changed. A Clearance and a Classification open inside their tab. It is a governed page: every change on it is in the Log, and the page says so.

**Makes easy:** seeing in one place who sees a Collection, and through which Clearance, before changing anything.
**Makes hard:** a Clearance nobody finds again; changing who sees personal data without seeing that the change is kept.

*Note of 2026-12-11: built, with its four tabs, and while Clearance has not started for the Collection it says that it works as before ([DEC-PL-35](#dec-pl-35), [TR-PL-15](../technical/12-permissions-and-library-cards.md#tr-pl-15)). Not built yet: the way to it from the head of the Collection and from the quick window, which waits for [OP-UX-175](../../design/principles.md#op-ux-175); until then it opens from its address only.*

<a id="fr-pl-26"></a>
### FR-PL-26 · A Clearance has its lines, its holders and its history on a page of its own

**Status:** Implemented · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-28](#dec-pl-28), [DEC-UX-438](../../design/principles.md#dec-ux-438), [DEC-UX-441](../../design/principles.md#dec-ux-441)) · **Screens:** [collection-clearance](../../design/screens/collection-clearance.html)

A Clearance opens with its name, whose Collection part is fixed, and the description its Owner writes; it is renamed, duplicated and tested from its head. Its lines come under what it gives, the summary Data Hub writes from them; each line is changed where it stands: its verb and form, its Resources, its rows and its fields, and for a line in totals its lists ([FR-PL-22](#fr-pl-22), [FR-PL-24](#fr-pl-24)). The choices a line offers follow its rules: a row filter and a field by its name only on a line of one Resource, and on a line on every Resource, every row, with why. Its holders are listed with their members and who manages each; its history is its changes from the Log, with when and who. A Clearance is deleted after saying what its holders lose; `.owner` and `.datateam` are never deleted, and `.datateam` is never changed.

**Makes easy:** reading what a Clearance gives without reading its lines, and changing one line without touching the rest.
**Makes hard:** a line that breaks its rules, as the choices that would break them are not offered; deleting a Clearance without knowing what it takes away.

*Note of 2026-12-11: built; its history is its part of the Log of the Collection, each entry with its day and the text of the Log, which names who made the change ([TR-PL-18](../technical/12-permissions-and-library-cards.md#tr-pl-18), [OP-PL-09](#op-pl-09)).*

*Note of 2026-12-12: its history says which line or holder changed and how, one row per change with the day and who made it, as drawn ([DEC-PL-42](#dec-pl-42), [TR-PL-24](../technical/12-permissions-and-library-cards.md#tr-pl-24)). A change made before keeps the text of the Log, as the Log did not keep what changed. What the drawing does not show was built as the simplest reading ([OP-UX-187](../../design/principles.md#op-ux-187)).*

<a id="fr-pl-27"></a>
### FR-PL-27 · Saving a Clearance says what it changes, and asks only when personal data opens wide

**Status:** Specified · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-31](#dec-pl-31), [DEC-UX-440](../../design/principles.md#dec-ux-440)) · **Screens:** [collection-clearance](../../design/screens/collection-clearance.html)

While a Clearance is changed, what changes is marked, and the bar to save it says in one sentence what saving changes for its holders, and that the change goes into the Log in the name of whoever saves it. Test shows the change before it is saved ([FR-PL-29](#fr-pl-29)). When personal data opens to All Users or to an application, saving asks to confirm first, naming the Classifications and fields that open and saying that the Data Team is told; any other change is saved at once.

**Makes easy:** changing a Clearance without fear, knowing what saving does before it is done.
**Makes hard:** opening personal data to the whole company or to an application by a slip; a change nobody can trace back to who made it.

*Note of 2026-12-11: the marks, the sentence of the bar, Test of a change before it is saved, the question before personal data opens wide, and telling the Data Team, with [MSG-COL-02](message-catalogue.md#msg-col-02), are built ([TR-PL-21](../technical/12-permissions-and-library-cards.md#tr-pl-21)). Not built yet: the question names the Classifications that open, not yet their fields.*

<a id="fr-pl-28"></a>
### FR-PL-28 · A new Clearance starts from a template

**Status:** Implemented · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-31](#dec-pl-31)) · **Screens:** [collection-clearance](../../design/screens/collection-clearance.html)

A new Clearance gets a name after the fixed name of its Collection, is for people or for applications, and starts from one of three: the whole company, granting `common` on every Resource to All Users; one Group, granting `common` on every Resource to that Group; or empty. The first Clearance of a Collection says that until then nobody but its Owner Unit and the Data Team sees it.

**Makes easy:** opening what is common to the company, or to one team, in a few clicks, with every Resource to come included.
**Makes hard:** starting from every field and forgetting to close the personal ones; All Users as a default nobody chose.

*Note of 2026-12-11: built; no template is picked at first, so that All Users is chosen on purpose ([DEC-PL-16](#dec-pl-16), [DEC-PL-31](#dec-pl-31), [OP-PL-10](#op-pl-10)).*

<a id="fr-pl-29"></a>
### FR-PL-29 · Test shows what someone sees of a Collection, also before a change is saved

**Status:** Specified · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-29](#dec-pl-29)) · **Screens:** [collection-clearances](../../design/screens/collection-clearances.html)

The tab Test shows what someone sees of the Collection from all their Clearances together, worked out as a query works it out ([FR-PL-23](#fr-pl-23)). It starts from a Resource, its fields against every holder, each in the form they get it; from a User, per Resource what they get and through which Clearance; from a Group, what its members get through it and which of them get something else through another Group; or from an application, as a User. Each form says which line decided it, and each holder, User or Group zooms in on it. Opened from the bar of a changed Clearance, it shows that change before it is saved, marking what it changes, with a way back to it.

**Makes easy:** checking a Clearance against the colleague it is for, before and after a change.
**Makes hard:** finding out from a colleague's complaint that a ceiling held through another Group caps what a Clearance grants.

*Note of 2026-12-11: built from a Resource, from a User picked by name with the Groups they are in now, from a Group and from an application, each form naming the Clearance that decided it, and from the bar of a changed Clearance ([TR-PL-19](../technical/12-permissions-and-library-cards.md#tr-pl-19)). Not built yet: which members of a Group get something else through another Group, and the line, rather than the Clearance, that decided a form.*

<a id="fr-pl-30"></a>
### FR-PL-30 · Movements shows who joined or left the Groups that hold a Collection's Clearances

**Status:** Specified · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-30](#dec-pl-30)) · **Screens:** [collection-clearances](../../design/screens/collection-clearances.html)

The tab Movements lists who joined or left a Group that holds a Clearance of the Collection: when, who did it, and what it changes on this Collection, with a link to the Clearance. A movement that opens personal data to someone is marked. It shows all movements, those who joined, or those who left. New Users who come in through All Users are counted, not named. Every movement is in the Log.

**Makes easy:** the Owner seeing who now sees their data through a Group someone else manages.
**Makes hard:** personal data reaching a new colleague through a Group without its Owner ever knowing.

*Note of 2026-12-11: built over the last 90 days, from the log of each Group in identity: who joined or left, when, who did it, the Clearances that Group holds with what they give, marked when that Group opens personal data, and the new Users counted per day ([TR-PL-20](../technical/12-permissions-and-library-cards.md#tr-pl-20)). Not built yet: what the movement changes for that person, which needs the other Groups they were in at that moment, and the side of the manager of a Group ([DEC-PL-30](#dec-pl-30)); see [OP-PL-09](#op-pl-09). A movement is in the log of its Group in identity, not in the Log of the Collection.*

*Note of 2026-12-12: the side of the manager of a Group is [FR-PL-34](#fr-pl-34), decided as [DEC-UX-456](../../design/principles.md#dec-ux-456).*

<a id="fr-pl-31"></a>
### FR-PL-31 · The Classifications of a Collection are listed, and each has a page of its own

**Status:** Implemented · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-19](#dec-pl-19), [DEC-PL-26](#dec-pl-26), [DEC-UX-438](../../design/principles.md#dec-ux-438)) · **Screens:** [collection-clearances](../../design/screens/collection-clearances.html), [collection-classification](../../design/screens/collection-classification.html)

The tab Classifications lists them in one table, `common` and `personal-data` first and marked fixed: each with whether it is personal data, how its fields look masked and hashed, its fields and the Clearances whose lines name it. One that no line names says that only `.owner` and `.datateam` see its fields. A Classification opens inside the tab: its fields per Resource, each moved to another Classification; whether it is personal data, its mask pattern with an example and its hash, own or linkable; the lines that name it and what they give; its history from the Log. A new Classification starts empty. Making one not personal asks first, as it leaves every personal Classification; one that is not fixed is renamed, and deleted once it is empty ([FR-PL-20](#fr-pl-20)).

**Makes easy:** seeing at a glance what kinds of field a Collection has, and where each goes.
**Makes hard:** a Classification that quietly stops being personal data; fields that open or close because their Classification went.

*Note of 2026-12-11: built; its history as for a Clearance ([TR-PL-18](../technical/12-permissions-and-library-cards.md#tr-pl-18)).*

<a id="fr-pl-32"></a>
### FR-PL-32 · The Owner gives each field its Classification on the tab Columns, confirming what Data Hub suggests

**Status:** Specified · **Source:** designed with Max on 2026-12-10 and 2026-12-11 as prototypes 1 and 2 of Clearance, and agreed ([DEC-PL-20](#dec-pl-20), [DEC-PL-25](#dec-pl-25), [DEC-UX-442](../../design/principles.md#dec-ux-442)) · **Screens:** [resource-labelling](../../design/screens/resource-labelling.html), [collection-clearances](../../design/screens/collection-clearances.html)

On the tab Columns of a Resource, its Owner Unit and the Data Team give each field its Classification from a menu: `common`, `personal-data`, another Classification of the Collection, a new one, or Not Offered. A field the Resource stands on is never Not Offered, and shows why. Before Clearance starts for a Collection, each field shows the Classification Data Hub suggests ([FR-PL-21](#fr-pl-21)), and why when it is personal or kept out; the Owner confirms a Resource in one go, and the page says how many Resources of the Collection are confirmed. A new field from dbt arrives Not Offered: the head of the Resource and the tab Columns say so. The tab Classifications of the Collection lists every field Not Offered yet, each with a menu that labels it.

**Makes easy:** labelling a Resource in a few clicks, starting from what Data Hub suggests.
**Makes hard:** a field labelled by nobody reaching colleagues; confirming a Resource without seeing which fields Data Hub took for personal.

*Note of 2026-12-11: the labels and the Confirmation per Resource are built in catalogue ([TR-PL-14](../technical/12-permissions-and-library-cards.md#tr-pl-14)); the tab Columns for a colleague waits for [OP-UX-174](../../design/principles.md#op-ux-174).* *Note of 2026-12-12: decided as [DEC-UX-451](../../design/principles.md#dec-ux-451), and written as [FR-PL-33](#fr-pl-33).*

*Note of 2026-12-12: a Resource published in another Collection before it came into this one is confirmed here with its Classifications: the notice says that only the Owner Unit and the Data Team see it until then, and Confirm opens it to colleagues and brings its Level back ([DEC-PL-36](#dec-pl-36), [TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23)); the sentence is not drawn yet ([OP-UX-183](../../design/principles.md#op-ux-183)).*

*Note of 2026-12-12: no longer so. A published Resource loses its Publication when it leaves its Collection, and its new Owner publishes it there; the Confirmation on the tab Columns confirms its Classifications alone, and the notice for a Resource from another Collection is gone ([DEC-PL-44](#dec-pl-44), [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26)).*

*Note of 2026-12-11: while the column Colleagues is still on the tab Columns, whoever may change the Clearances of the Collection reaches this with "Classifications" next to Edit, and the tab Columns brings back the tab as it is; a colleague sees nothing new (proposal, [OP-UX-176](../../design/principles.md#op-ux-176)).*

<a id="fr-pl-33"></a>
### FR-PL-33 · A colleague sees on the tab Columns the fields they get, each in its form

**Status:** Implemented · **Source:** decided with Max on 2026-12-12 ([DEC-UX-451](../../design/principles.md#dec-ux-451), [OP-UX-174](../../design/principles.md#op-ux-174)) · **Screens:** [resource-columns-colleague](../../design/screens/resource-columns-colleague.html)

Once Clearance started for its Collection, the tab Columns of a Resource shows a colleague only the fields their Clearances give them, each with the form they get it in: as is, masked with an example of the mask, or hashed. A line above the table counts them by form. A field they do not get, and a field Not Offered, is not there. The Owner Unit and the Data Team keep the tab as [FR-PL-32](#fr-pl-32) draws it.

**Makes easy:** knowing, before writing a query, which fields one gets and in what form, told the same way as on the query page.
**Makes hard:** taking a masked field for the real value; finding on the page of a Resource what one's Clearances do not give.

*Note of 2026-12-12: built as drawn, with catalogue giving a colleague only the fields they get ([TR-PL-22](../technical/12-permissions-and-library-cards.md#tr-pl-22)): the column What you get, a fingerprint on personal data, and the line above the table, in English and Dutch. A field whose form is not the same on every row, or that a colleague gets only in totals, is not drawn: the tab gives the most closed form a colleague gets on every row and leaves out a field not given on every row, until [OP-UX-180](../../design/principles.md#op-ux-180) is decided. The column Entity stays, and the pill Grain of the drawing is not built, for the same open point.*

*Note of 2026-12-12, later: a field whose form differs per row, or that a colleague gets on some rows only or only in totals, is now listed with the words of Test, "differs per row" or "in totals", and its hover says which rows give which form; the column Entity stays and no pill Grain is added ([DEC-UX-465](../../design/principles.md#dec-ux-465), [TR-PL-27](../technical/12-permissions-and-library-cards.md#tr-pl-27)). Claude still reads only the fields a colleague gets in one form on every row ([OP-UX-197](../../design/principles.md#op-ux-197)).*

<a id="fr-pl-34"></a>
### FR-PL-34 · The manager of a Group sees what its members get through it

**Status:** Implemented · **Source:** decided with Max on 2026-12-12 ([DEC-UX-456](../../design/principles.md#dec-ux-456), [DEC-PL-30](#dec-pl-30), [DEC-PL-42](#dec-pl-42), [OP-UX-188](../../design/principles.md#op-ux-188)) · **Screens:** [groups](../../design/screens/groups.html)

A Group opened on Groups shows, above its Members, What members get: per Collection whose Clearance the Group holds, `.owner` of the Collections it is the Owner Unit of among them, the Clearance, what it gives in the words of Data Hub, counting only published Resources ([DEC-PL-18](#dec-pl-18)), the mark of personal data, and who decides it, the Owner Unit of the Collection. A Collection the User does not see is named without a link, with "you do not see it yourself". A Group that holds no Clearance says so. Its manager sees what changes for a colleague before and after adding or taking them out, worked out for that person now, from the Groups they are in now, by the one function of [DEC-PL-24](#dec-pl-24): in each suggestion while typing, on a hover of the cross of a member, and in the row of the member after the click, with Undo until the page is left. It says what they get, what they lose, also through a ceiling of the Group ([DEC-PL-22](#dec-pl-22)), and what they already get "through another Group", which it never names. Adding and taking out stay one click. A member who does not manage the Group sees What members get, read only. The history of the Group keeps who was added or taken out, not what it changed for them. Deleting a Group that holds Clearances asks first, with what its members lose.

**Makes easy:** knowing what a colleague will see before adding them to a Group, and taking back a click that opened more than meant.
**Makes hard:** handing a colleague personal data through a Group without seeing it; learning through a Group what another Group, not one's own to manage, gives someone.

*Note of 2026-12-12: built as drawn ([TR-PL-25](../technical/12-permissions-and-library-cards.md#tr-pl-25)): catalogue works out what the Group gives and what it changes for a colleague, from the Groups identity gives for them now; the web app says it on Groups in English and Dutch. What the drawing does not show was built as the simplest ([OP-UX-192](../../design/principles.md#op-ux-192)).*

*Note of 2026-12-12: after its build, as decided in [DEC-UX-461](../../design/principles.md#dec-ux-461) and built so ([TR-PL-25](../technical/12-permissions-and-library-cards.md#tr-pl-25)): a Row filter is said by its condition, "customer_email, where region is Flanders, in 2 Resources", not "on some rows"; the list of Groups says what a Group holds, "Holds Clearances in 3 Collections", where it would own nothing yet; and a Data Admin added to a Group or taken out "already gets it, as Data Team", not "through another Group".*

<a id="the-permissions"></a>
## The Permissions

*Proposed on 2026-11-06 and reviewed with Max the same day ([OP-PL-02](#op-pl-02)); agreed as [DEC-PL-01](#dec-pl-01) to [DEC-PL-07](#dec-pl-07). The requirements above say how Permission groups hold them; this list says what each Permission allows.*

A Permission group holds every Permission below. A Permission is yes or no; while it is yes, its values say how far it goes, of the kinds a Parameter has ([DEC-UX-71](../../design/principles.md#dec-ux-71)): a whole number with its unit, a choice, several choices, yes or no, a text ([DEC-UX-186](../../design/principles.md#dec-ux-186)). A Permission marked always on has no yes or no, only its values. Where a Permission reaches "their Owner Units", or "the assets in their control", the Owner Units of the User, Groups kept in Data Hub since [DEC-UM-10](02-user-management.md#dec-um-10), say which Collections, and so which Resources and Lenses, are theirs ([DEC-UX-187](../../design/principles.md#dec-ux-187)).

Each Permission has a key, the name the services use. The column Today says who can do it now; the next three say what each group to start with gets:

- **Admin,** the Data Admins of today, the members of `datahub-datateam@`: every Permission, at its widest, and locked ([DEC-UX-188](../../design/principles.md#dec-ux-188)).
- **Business analyst:** everything a User who is not of the Data Team can do today, so that nothing changes for them.
- **Lens user:** a new group that only uses Lenses: finds and runs them, asks about them, takes their result to Excel, and sees results of Claude in a card only.

### Collections and Resources

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `catalogue.see` | What they see of the catalogue, and so of everything built on it, always on. A Lens shows only to who sees every Resource beneath it ([DEC-CO-16](03-collections.md#dec-co-16)), and a query reads only Resources its maker sees, so this reaches search, Lenses, queries, Claude and Excel alike | What they see (choice): **only theirs**, the Collections of their Owner Units, private and public, with what is in them; **public**, those and every public Collection; **all**, everything, the private Collections of other Owner Units, the Resources without a Collection and those withdrawn included | Public for every User ([DEC-DH-77](../../overview/data-hub.md#dec-dh-77)); all for the Data Team ([DEC-CO-11](03-collections.md#dec-co-11)) | all | public | public |
| `collections.make` | Make a Collection | Its Owner Unit (choice): a group they are in, or any group of the domain | Every User, with a group they are in; the Data Team, any group ([FR-CO-35](03-collections.md#fr-co-35)) | yes, any group | yes, a group they are in | no |
| `collections.manage` | Change a Collection: its details, who sees it, its folders and what they hold; dissolve it | Which (choice): those of their Owner Units, or every Collection | Its Owner Unit and the Data Team | every | their Owner Units | no |
| `clearances.manage` | Change the Clearances and Classifications of a Collection, and give its fields their Classification, on Who sees it ([FR-PL-25](#fr-pl-25)). *Added on 2026-12-11 ([DEC-PL-27](#dec-pl-27)); comes with Clearance, until which `collections.manage` says who sees a Collection. Built the same day ([TR-PL-14](../technical/12-permissions-and-library-cards.md#tr-pl-14)): existing Permission groups got it as they hold `collections.manage`, and what it changes takes effect per Collection once Clearance starts there.* | Which (choice): those of their Owner Units, or every Collection | Nobody yet | every | their Owner Units | no |
| `resources.assign` | Add Resources to a Collection, move them, and set their Grain and model type: the work of a Data Admin | – | Data Team | yes | no | no |
| `resources.remove` | Take a Resource out of its Collection, back to Without a Collection ([FR-CO-43](03-collections.md#fr-co-43)). *Added on 2026-11-12 ([DEC-PL-08](#dec-pl-08)).* | Which (choice): those of their Owner Units, only while not published; or every Resource, published or not | Data Team, as part of `resources.assign` | every | their Owner Units | no |
| `resources.describe` | Describe a Resource, attribute by attribute | Which (choice): those of their Owner Units, or every Resource. What (several choices): **description and columns**, the Business Description of the Resource and of its fields, and marking their changes in dbt seen; **Known Behaviour**, its intended use and its Anomalies; **pitfalls**; **available since**, the day since when it is reliable; **Known Gaps**; **key fields and important Parameters**; **Entity mapping**, which Entity of the Domain Model each field refers to | Every attribute but the Entity mapping for the Owner Unit of its Collection and the Data Team; the Entity mapping only the Data Team ([DEC-UX-107](../../design/principles.md#dec-ux-107)) | every, all seven | their Owner Units, all but the Entity mapping | no |
| `resources.publish` | Publish a Resource, its first Confirmation: in their own name, as its Owner, so only a Resource of their Owner Units | – | The Owner Unit of its Collection | yes | yes | no |
| `resources.deprecate` | Deprecate a Resource, and undo it | Which (choice): those of their Owner Units, or every Resource | The Owner Unit of its Collection and the Data Team | every | their Owner Units | no |

### Groups

*Added on 2026-11-10, with the Groups kept in Data Hub ([DEC-UM-10](02-user-management.md#dec-um-10), [DEC-UX-201](../../design/principles.md#dec-ux-201)).*

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `groups.manage` | Make a Group, and choose which of the Groups they are in manages it ([FR-UM-13](02-user-management.md#fr-um-13)). A Group they manage, they change anyway | – | Nobody: groups are made in Workspace | yes | yes | no |
| `groups.all.manage` | Change every Group, also those they are not in and do not manage, and choose any Group to manage it ([FR-UM-14](02-user-management.md#fr-um-14)): the work of a Data Admin | – | Nobody | yes | no | no |

### Query

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `resources.preview` | Preview a Resource, on its page and in Claude | – | Every User who sees it | yes | yes | no |
| `queries.make` | Make and run queries, in Query and through Claude | – | Every User | yes | yes | no |
| `queries.outside` | Query tables outside Data Hub: also read, in a query, the tables Data Hub knows that are no Resource, and start a query from SQL without Resources ([FR-SR-56](04-stacks-and-resources.md#fr-sr-56)); needs `queries.make` | – | Nobody | yes | no | no |
| `runs.ranges` | How much one run of a query or a Preview may read, always on | Runs freely up to (whole number, MB); runs once they approve, up to (whole number, GB); above that (choice): a Request to the Data Team, it cannot run, or they approve it themselves, without a limit, after a warning ([DEC-PL-12](#dec-pl-12)) | 100 MB, 1 GB, a Request, for everyone ([DEC-SR-29](04-stacks-and-resources.md#dec-sr-29)) | 1,000 MB, 1 GB, they approve it themselves ([DEC-PL-13](#dec-pl-13)) | 100 MB, 1 GB, a Request | – |
| `queries.seeOthers` | See the queries of others, with who ran them | Which (choice): those on the Resources of their Owner Units, or every query | The Owner of a Resource sees the queries on it; the Data Team lists every query ([DEC-CL-12](17-claude.md#dec-cl-12)) | every | on their Owner Units | no |
| `requests.decide` | Decide on a Request: accept or refuse a query, a Preview or a Lens that reads more than the ranges allow | – | Data Team | yes | no | no |

### Lenses

Who sees a Lens runs it, with its Parameters, on its page, in Claude and in Excel: that needs no Permission.

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `lenses.make` | Make a query a Lens, in a Collection of their Owner Units ([DEC-CO-20](03-collections.md#dec-co-20)), and send a large one to the Data Team | – | Who made the query | yes | yes | no |
| `lenses.manage` | Change, update and delete a Lens | Which (choice): those in the Collections of their Owner Units, or every Lens | The Owner Unit of its Collection and the Data Team ([DEC-LE-21](09-lenses.md#dec-le-21)) | every | their Owner Units | no |

### EDA

*Added on 2026-11-21, with the first build of the [EDA](15-eda.md) ([DEC-PL-10](#dec-pl-10)).*

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `eda.use` | Explore Resources: see the tab EDA of a Resource, which took the place of the section EDA ([DEC-ED-114](15-eda.md#dec-ed-114)), start the EDA of a Resource they see at 3 · Confirmed or above, and add, run and read its EDA-Probes ([FR-ED-01](15-eda.md#fr-ed-01)); only on a Resource of their Owner Units, or on any for the Data Team ([DEC-SR-60](04-stacks-and-resources.md#dec-sr-60)) | – | Nobody | yes | no | no |

### Monitoring

*Added on 2026-11-07 with [Checks and monitoring](08-checks-and-monitoring.md) ([DEC-CM-01](08-checks-and-monitoring.md#dec-cm-01)); not in the catalogue of Permissions yet: they come with its build.*

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `monitors.manage` | Build and change the Monitor of a Resource: its Breakdowns and their schedule, Metrics from the templates, Rules and Actions; mark its Findings useful or noise | Which (choice): those of their Owner Units, or every Resource | Nobody: Monitors are new | every | their Owner Units | no |
| `monitors.sql` | Add a SQL Metric to a Monitor ([FR-CM-05](08-checks-and-monitoring.md#fr-cm-05)) | – | Nobody: Monitors are new | yes | no | no |

### Messages

A User always replies in, closes and reopens their own Questions and Signals. The assets in their control are the Collections of their Owner Units and the Resources and Lenses in them.

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `messages.write` | Write a Message on what they see | Kinds (several choices): Questions, Remarks, Signals | Every kind, for every User | all three | all three | Questions and Signals |
| `messages.reply` | Reply to the Messages of others | Where (choice): on the assets in their control, or on every asset they see | Every User, on every Message they see | every asset | every asset | no |
| `messages.close` | Close and reopen the Questions and Signals of others | Where (choice): on the assets in their control, or on every asset they see | The Owner Unit of its object and the Data Team | every asset | assets in their control | no |
| `messages.dataTeam` | Get the Messages for the Data Team and answer as the Data Team: Requests, Resources that wait for a Collection, Messages on Learning Cards | – | Data Team | yes | no | no |

### Claude, through the MCP

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `claude.use` | Work with Data Hub in Claude | Writes through Claude (several choices), within what their other Permissions allow: Business Descriptions, Messages, deprecations, changes marked seen; a note for Claude (text), which Claude gets with the how-to-use | Every User, and Claude writes what the User may | yes, everything | yes, everything | yes, Messages |
| `claude.results` | How a result reaches Claude, for a query, a Preview and a Lens, always on | Where the result shows (choice): **in Claude**, Claude reads the rows and works on them; **in a card only**, the User sees the rows in the MCP App, and Claude reads the shape without the values, the values of the choices of a Preview included ([OP-DH-49](../../overview/backlog.md#op-dh-49)); **not in Claude**, Claude offers "Open in Data Hub" | In Claude, for every User ([DEC-CL-06](17-claude.md#dec-cl-06)) | in Claude | in Claude | in a card only |

"In a card only" keeps the rows out of the conversation as long as Claude hides the tools that only the MCP App calls, as Claude does; the User can still paste them in, and the rows still pass through Anthropic on their way to the card.

### Excel

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `excel.keys` | Make Excel keys on My page, to fetch the result of a Lens in Excel | Keys at most (whole number; empty for no limit); a key lasts (whole number, days) | Every User, no limit, a year ([DEC-DH-79](../../overview/data-hub.md#dec-dh-79)) | yes, no limit, 365 days | yes, no limit, 365 days | yes, no limit, 365 days |

### Admin

| Key | Permission: what it allows | Values | Today | Admin | Business analyst | Lens user |
| --- | --- | --- | --- | --- | --- | --- |
| `admin.open` | Open Admin, with the tools chosen | Tools (several choices): Webhooks, with the Source Jobs, the deliveries and reprocessing a run; Excel keys, to see and revoke every key; Users, to see every User, change their Permission group and end their sessions ([TR-PF-25](../technical/00-platform.md#tr-pf-25)); Permission groups; Withdrawn, every Resource dbt withdrew ([FR-SR-55](04-stacks-and-resources.md#fr-sr-55), proposed on 2026-11-12) | Data Team | all five | none | none |

### What stays without a Permission

Within what `catalogue.see` allows, who sees what still follows from Collections and Owner Units: a private Collection only to its Owner Unit, a public one to whoever sees public Collections. [DEC-DH-77](../../overview/data-hub.md#dec-dh-77) notes it. What is a User's own stays theirs, whatever their Permission group: who sees a Lens runs it; a query is its maker's own; everyone reads the Learning Cards and Charts; a User revokes their own Excel keys, and replies in and closes their own Questions and Signals. A Data Admin, in the words of the requirements, becomes a User whose Permission group has `resources.assign`.

## Edge cases

<a id="ec-pl-01"></a>
### EC-PL-01 · A User loses a Permission while a page offers it

**Status:** Implemented · **Source:** proposed on 2026-11-06, with the requirements of Permission groups

The service refuses the action, and says which Permission it needs; the page says that what the User may do changed, and shows what they may do now. At the latest when their Access Token is renewed, the web app, Claude and Excel follow the new Permissions ([FR-PL-11](#fr-pl-11)).

<a id="ec-pl-02"></a>
### EC-PL-02 · A User sees less than before

**Status:** Implemented · **Source:** proposed on 2026-11-06, with [DEC-PL-02](#dec-pl-02)

When `catalogue.see` of a User narrows, what they no longer see answers as anything they may not see ([FR-CO-32](03-collections.md#fr-co-32)): a Lens on it is not found, also from Excel; their own queries on such Resources stay theirs but cannot run until they see them again.

<a id="ec-pl-03"></a>
### EC-PL-03 · Admin has no User who can still sign in

**Status:** Implemented · **Source:** Max, 2026-11-06, as proposed with [FR-PL-08](#fr-pl-08)

When every User of Admin can no longer sign in, for example after leaving, nobody can manage Data Hub. Then, and only then, a member of `datahub-datateam@` who signs in gets Admin, so that the Role Group stays a way back in, and the Data Team gets a Message that it happened.

*Note of 2026-11-10, by Max: since Data Hub reads no Google groups ([DEC-UM-10](02-user-management.md#dec-um-10)), the way back in is a list of addresses kept in Terraform, per environment: a User on it who signs in gets Admin, then and only then ([TR-UM-06](../technical/02-user-management.md#tr-um-06)). Max chose it over an address in a setting of the app, which only who can sign in could change.*

<a id="ec-pl-04"></a>
### EC-PL-04 · A User has more Excel keys than their Permission group now allows

**Status:** Implemented · **Source:** proposed on 2026-11-06, with `excel.keys`

Lowering the number of keys stops none: a User keeps their keys until they expire or are revoked, and makes a new one only below the number. A shorter life counts for keys made from then on. Without `excel.keys`, Excel gets nothing with their keys until they have it again.

<a id="ec-pl-05"></a>
### EC-PL-05 · A member of the Data Team is in a Group that a block caps

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-17](#dec-pl-17))

`.datateam` is never capped: they see every Resource, row and field of the Collection in view, whatever another Clearance they hold through a Group blocks.

<a id="ec-pl-06"></a>
### EC-PL-06 · A Resource leaves the Collection

**Status:** Implemented · **Source:** the interview on Clearance with Max ([DEC-PL-16](#dec-pl-16))

Its Clearances stay behind: a line on that Resource reaches nothing any more, and it drops out of every "every Resource except" of the Collection without a word. In its new Collection only the Clearances of that Collection reach it, from its Publication there.

*Note of 2026-12-12: built as [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26), as written: a published Resource loses its Publication when it leaves, so in its new Collection only `.owner` and `.datateam` reach it until its new Owner publishes it there, and then the Clearances of that Collection ([DEC-PL-44](#dec-pl-44)). The way of [TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23), its Confirmation there, is withdrawn.*

*Note of 2026-12-12: built as [TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23): until its new Owner confirms it there, only `.owner` and `.datateam` reach a published Resource in its new Collection.*

*Note of 2026-12-12: a Resource published before it leaves keeps its Publication; in its new Collection the other Clearances reach it from its Confirmation there ([DEC-PL-36](#dec-pl-36)).*

*Note of 2026-12-11: its Clearances stay behind as written; a Resource that was published keeps its Publication when it leaves, so the Clearances of its new Collection reach it at once, without a Publication there ([OP-PL-06](#op-pl-06)).*

<a id="ec-pl-07"></a>
### EC-PL-07 · A Clearance holds a line its rules do not allow

**Status:** Specified · **Source:** proposed on 2026-12-11, with the core of Clearance

A line saved before its check, or changed outside Data Hub, is read the most closed way: a grant with a row filter or a field by its name on every Resource gives nothing; a block applies to every row, without its except, and a field by its name to every Resource that has it; a line in totals without a whole k from 1 takes 5. A field named that left its Resource simply reaches nothing.

<a id="ec-pl-08"></a>
### EC-PL-08 · A Classification that lines name is deleted

**Status:** Specified · **Source:** the interview on Clearance with Max ([DEC-PL-26](#dec-pl-26))

It is empty by then, so no field changes form. Every line that names it loses it in the same change, each in the Log; a line that named nothing else is removed, as is a block that capped only it. The sentence before Delete names the Clearances whose lines change.

## Open points

- [ ] <a id="op-pl-01"></a>**OP-PL-01** · Work out confidentiality as a concept first, on Confluence, before it becomes requirements here. The starting points of the workshop ([REQ-DH-CONF](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-conf)): next to its maturity, every Resource gets a level of confidentiality, set in dbt (`meta`), only ever lowered downstream, and taken at its highest by a Lens or a Report, with a matrix of levels against who may do what. Settle as well how it relates to the access classification on the Resource Card ([The Resource Card](../../overview/data-hub.md#the-resource-card)) and to the access axis of [OP-DH-22](../../overview/open-themes.md#op-dh-22). *Decided on 2026-10-22: a concept to work out first, not yet requirements.* *Could, not in v1: set on 2026-10-28, by Max; confidentiality is out of the scope of version 1.* *In version 1 after all, on 2026-12-11, by Max: "You may just start take your propoy on all and start the build" ([DEC-PL-14](#dec-pl-14)). Worked out as the design Clearance, in the [staging area](../../design/staging/clearance/README.md); its model is taken over as [FR-PL-18](#fr-pl-18) to [FR-PL-24](#fr-pl-24), [EC-PL-05](#ec-pl-05) to [EC-PL-07](#ec-pl-07) and [DEC-PL-14](#dec-pl-14) to [DEC-PL-25](#dec-pl-25). Open until its pages, the queries through source CTEs and the migration are designed and taken over too.* *Note of 2026-12-11: its pages are taken over as [FR-PL-25](#fr-pl-25) to [FR-PL-32](#fr-pl-32) and [DEC-PL-27](#dec-pl-27) to [DEC-PL-31](#dec-pl-31), and the queries through Source CTEs as [FR-SR-79](04-stacks-and-resources.md#fr-sr-79) to [FR-SR-87](04-stacks-and-resources.md#fr-sr-87). Open until prototype 4, publishing and a Lens that does not run, is designed and taken over, and the existing queries are settled ([OP-SR-26](04-stacks-and-resources.md#op-sr-26)).*
- [x] <a id="op-pl-02"></a>**OP-PL-02** · List the Permissions of Data Hub, each with what it allows, its values and their kinds, and the Permission groups to start with, as requirements of this domain, once the design of [Users and Permission groups](../../design/principles.md#admin) is final ([OP-UX-55](../../design/principles.md#op-ux-55) to [OP-UX-61](../../design/principles.md#op-ux-61)). With them: how every service applies the Permissions of a User from the moment they sign in, in the web app, in Claude and in Excel, in the place of the roles of today ([FR-UM-11](02-user-management.md#fr-um-11), [DEC-DH-78](../../overview/data-hub.md#dec-dh-78)). *Raised on 2026-11-06, by Max: design first, then the Permissions in the requirements, then the build.* *Done on 2026-11-06: the Permissions under [The Permissions](#the-permissions), [DEC-PL-01](#dec-pl-01) to [DEC-PL-07](#dec-pl-07), [FR-PL-04](#fr-pl-04) to [FR-PL-15](#fr-pl-15), and their technical requirements, [TR-PL-03](../technical/12-permissions-and-library-cards.md#tr-pl-03) to [TR-PL-09](../technical/12-permissions-and-library-cards.md#tr-pl-09).*
- [x] <a id="op-pl-03"></a>**OP-PL-03** · A Resource that moves to another Collection keeps the labels of its fields, but a label may name a Classification its new Collection does not have. What happens to such a field? Proposal: it is Not Offered in its new Collection until its Owner gives it a Classification there, so that nothing opens by the move; its Resource then waits for a Confirmation again. *Raised during the build of Clearance on 2026-12-11; built as proposed for the first half, a label read as Not Offered ([TR-PL-14](../technical/12-permissions-and-library-cards.md#tr-pl-14)); the Confirmation again is not built.* *Decided on 2026-12-11 as [DEC-PL-33](#dec-pl-33), by Max: "agree a resource that moves has to downgrade first to level 2".*
- [x] <a id="op-pl-04"></a>**OP-PL-04** · Two questions on the start of Clearance ([DEC-PL-25](#dec-pl-25)). First: when the Owner of a public Collection already made a Clearance of their own before its last Resource is confirmed, does Data Hub still add `company`, held by All Users? Proposal: no, their own Clearances then say who sees what; built so. Second: a Collection made once Clearance ships, or one with no Resource yet, has nothing to confirm. When does Clearance start for it? Proposal: when its first Resource is confirmed, as for any other Collection, and until then it works as today; built so. *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-11, by Max: "good on both"; as built, and the start itself is now [DEC-PL-32](#dec-pl-32).*
- [x] <a id="op-pl-05"></a>**OP-PL-05** · Where is the key of the hashes kept? A hashed field is the SHA-256 of its value with a key that never shows, so that nobody finds a phone number back by hashing every number ([TR-SR-55](../technical/04-stacks-and-resources.md#tr-sr-55)); an own hash adds its Collection. Proposal: one key, made once per environment as a secret in Secret Manager (`datahub-clearance-hash-key`), read by query only, and never changed, as a new key would change every hash and so break what a linkable hash links. *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-11 as [DEC-PL-34](#dec-pl-34), by Max: "agree".*
- [x] <a id="op-pl-06"></a>**OP-PL-06** · A published Resource that leaves its Collection keeps its Publication ([DEC-SR-08](04-stacks-and-resources.md#dec-sr-08)): it drops to 2 · Described ([DEC-PL-33](#dec-pl-33)) and its Confirmation lapses, but Publish refuses it as published already and there is no reconfirmation ([FR-MR-11](06-maturity-and-release.md#fr-mr-11)), so its new Owner cannot confirm it in its new Collection as [FR-CO-08](03-collections.md#fr-co-08) says, and it stays at 2; the Clearances of its new Collection reach it at once, while [EC-PL-06](#ec-pl-06) says "from its Publication there". Only a Data Admin takes a published Resource out ([FR-CO-43](03-collections.md#fr-co-43)). Should leaving take back its Publication, or should its new Owner confirm it in another way? Built: it keeps its Publication, as before ([TR-PL-16](../technical/12-permissions-and-library-cards.md#tr-pl-16)). *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: option b ([DEC-PL-36](#dec-pl-36)).* *Changed on 2026-12-12, by Max: option a after all ([DEC-PL-44](#dec-pl-44)).*
- [x] <a id="op-pl-07"></a>**OP-PL-07** · When a Resource leaves its Collection and drops a Level, the Message of that drop ([MSG-RES-05](message-catalogue.md#msg-res-05)) goes to whom the Resource belongs at that moment; without a Collection, that is the Data Team. Should the Owner Unit it left hear of it too? Built: only the Data Team, with the name of the Collection it left ([TR-PL-16](../technical/12-permissions-and-library-cards.md#tr-pl-16)). *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as built ([DEC-PL-37](#dec-pl-37)).*
- [x] <a id="op-pl-08"></a>**OP-PL-08** · Two questions on the start in every Collection at once ([DEC-PL-32](#dec-pl-32)). First: a Collection with no Resource is started too, as "every Collection" says, while [OP-PL-04](#op-pl-04) decided that one starts with its first confirmed Resource; its Log then says that the last Resource was confirmed by Data Hub. Keep it so, or leave an empty Collection until its first Resource? Second: a public Collection whose Owner made only Clearances for one Group before the start becomes private at the start, as its own Clearances then say who sees it ([DEC-PL-14](#dec-pl-14), [OP-PL-04](#op-pl-04)). Is that wanted, or should it get `company` as well? Built: both as written here ([TR-PL-15](../technical/12-permissions-and-library-cards.md#tr-pl-15)). *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as built ([DEC-PL-38](#dec-pl-38)).*
- [x] <a id="op-pl-09"></a>**OP-PL-09** · Movements and History as built differ from the design in four places. Movements looks back 90 days, a choice of the build. It says what the Clearances of the Group give, not what changes for that person, which would need the Groups each User was in at that moment, which nobody keeps. The side of the manager of a Group, what a new member gets or loses ([DEC-PL-30](#dec-pl-30)), is not built. The History of a Clearance shows the texts of the Log, such as "Lines of Clearance … changed", where the design writes which line changed, which the Log does not keep. Which of these should be built as designed? ([FR-PL-26](#fr-pl-26), [FR-PL-30](#fr-pl-30), [TR-PL-18](../technical/12-permissions-and-library-cards.md#tr-pl-18), [TR-PL-20](../technical/12-permissions-and-library-cards.md#tr-pl-20)) *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: as proposed ([DEC-PL-42](#dec-pl-42)).*
- [x] <a id="op-pl-10"></a>**OP-PL-10** · A new Clearance starts from one of three templates ([FR-PL-28](#fr-pl-28)). Built: none is picked at first, as [DEC-PL-16](#dec-pl-16) and [DEC-PL-31](#dec-pl-31) say that All Users is never picked by default; Make it asks to choose one. The drawing [collection-clearance](../../design/screens/collection-clearance.html) still picks "the whole company", held by All Users. Should the drawing be fixed that way, or should "one Group" be picked by default? *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: fix the drawing to pick no template ([DEC-PL-39](#dec-pl-39)).*
- [x] <a id="op-pl-11"></a>**OP-PL-11** · The Message that tells the Data Team that personal data opened ([MSG-COL-02](message-catalogue.md#msg-col-02)) has no design: its text is plain, and it opens on the Collection, not on Who sees or the Clearance. Built on the narrowest reading of [DEC-PL-15](#dec-pl-15): a Group or a User that comes to hold a Clearance that gives personal data tells nobody, nor does `.owner`, and it is written also before Clearance started for the Collection ([TR-PL-21](../technical/12-permissions-and-library-cards.md#tr-pl-21)). Is that the reading wanted, and should the Message be drawn? *Raised during the build of Clearance on 2026-12-11.* *Decided on 2026-12-12, by Max: the narrow reading and the plain Message ([DEC-PL-40](#dec-pl-40)).*
- [x] <a id="op-pl-12"></a>**OP-PL-12** · **The names of fields a colleague does not get, outside the tab Columns.** Once Clearance started, the page of a Resource tells a colleague only the fields they get ([FR-PL-33](#fr-pl-33), [TR-PL-22](../technical/12-permissions-and-library-cards.md#tr-pl-22)), and so does the line of a Resource on the query page. Other places still name every field that is not hidden: the Log of a Resource, its Notes, its lineage and related Resources, and the Messages about it. A name is not data, but it can say something, such as that a field exists to ask for. Leave those as they are, or tell a colleague only the fields they get everywhere? *Raised during the build of the tab Columns for a colleague on 2026-12-12.* *Decided on 2026-12-12, by Max: leave them ([DEC-PL-41](#dec-pl-41)).*
- [x] <a id="op-pl-13"></a>**OP-PL-13** · **Who confirms a published Resource in its new Collection.** [DEC-PL-36](#dec-pl-36) says that its new Owner confirms it there, and [DEC-PL-06](#dec-pl-06) keeps publishing to the Owner, also for a Data Admin. The Confirmation that opens it is that of its Classifications on the tab Columns ([FR-PL-32](#fr-pl-32)), which whoever may change the Clearances of the Collection makes ([DEC-PL-27](#dec-pl-27)): its Owner Unit, and the Data Admins on every Collection. Built so ([TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23)): a Data Admin outside its Owner Unit can confirm it there too, and the Confirmation that brings its Level back is then in their name. Should only its Owner Unit confirm a published Resource that came in from another Collection, as only the Owner publishes? *Raised during the build of [DEC-PL-36](#dec-pl-36) on 2026-12-12.* *Decided on 2026-12-12, by Max: as built ([DEC-PL-43](#dec-pl-43)).*
- [ ] <a id="op-pl-14"></a>**OP-PL-14** · **When the Publication goes, and what goes with it.** [DEC-PL-44](#dec-pl-44) says that the move takes back the Publication. Data Hub has no move: a Data Admin takes the Resource out and adds it to another Collection ([FR-CO-08](03-collections.md#fr-co-08)), and when it is taken out, nobody knows yet where it goes. Built: the Publication goes when it is taken out, with its Level and its Confirmations ([TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26)). So a published Resource that is taken out and never added again, or added again to the same Collection, loses it too, and its Owner publishes it again. Its deprecation, the steps of its Owner Journey and the labels of its fields stay with it, so its new Owner may find it deprecated, and the steps required to publish done, by the Owner Unit it left. The publish sheet, the Flow Box and the guide of the MCP still say that a Publication cannot be undone, which stays true for its Owner. Is that the reading wanted, or should the Publication go only when it arrives in another Collection, and should its deprecation or its Owner Journey go with it? *Raised on 2026-12-12, in the build of [DEC-PL-44](#dec-pl-44).*
- [ ] <a id="op-pl-15"></a>**OP-PL-15** · **The Resources that already moved.** Until this release, a published Resource that moved kept its Publication and was confirmed in its new Collection ([DEC-PL-36](#dec-pl-36)), by its Owner Unit or by a Data Admin outside it ([DEC-PL-43](#dec-pl-43)). Built: migration `0041-publication-taken-back` takes back the Publication of every Resource that still waits for that Confirmation, and of every published one Without a Collection, as if they were taken out today; one already confirmed in its new Collection keeps its Publication, also when a Data Admin outside its Owner Unit confirmed it, as its colleagues already rely on it there ([TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26)). In an empty database it touches none; in uat and prod, as many as moved while published since `0040-confirmation-lapsed` and wait, and as many as wait published Without a Collection. Keep that, or take back the Publication of those confirmed in their new Collection too, so that their new Owner publishes them? *Raised on 2026-12-12, in the build of [DEC-PL-44](#dec-pl-44).*

## Builds on

- [Workshop data agents and governance, 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md), and its [meeting notes](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1378746422) (Confluence, Dutch)
