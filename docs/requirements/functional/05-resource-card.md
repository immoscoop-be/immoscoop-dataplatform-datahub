# Resource card

| | |
| --- | --- |
| Domain | 5 of Data Hub · code `RC` |
| Status | To be specified |
| Source of truth | This file |
| Origin | Listed in the domain overview on Confluence; no page of its own yet (Confluence name: Fiche) |

**Scope:** what Data Hub derives about a Resource and what it stores itself, with Known Behaviour and Anomalies.

*Functional domain 5 of Data Hub. Overview of all domains: [Functional domains](README.md).*

## Already touched on elsewhere

Pointers to material this domain will build on, collected during the migration. They are navigation, not requirements of this domain.

- [The Resource Card](../../overview/data-hub.md#the-resource-card) in the overview: what is derived and what Data Hub keeps itself, with [DEC-DH-16](../../overview/data-hub.md#dec-dh-16) to [DEC-DH-18](../../overview/data-hub.md#dec-dh-18)
- The tabs of a Resource: [FR-SR-24](04-stacks-and-resources.md#fr-sr-24)
- Supplementing the description (intended use, pitfalls, Anomalies, key fields, parameter fields): [FR-SR-28](04-stacks-and-resources.md#fr-sr-28); turning a Signal into an Anomaly: [FR-SR-30](04-stacks-and-resources.md#fr-sr-30)
- Open themes: [OP-DH-14](../../overview/open-themes.md#op-dh-14) (schema of the Resource Card), [OP-DH-15](../../overview/open-themes.md#op-dh-15) (Anomalies as annotations), [OP-DH-16](../../overview/open-themes.md#op-dh-16) (export to BigQuery)

## Decisions

- <a id="dec-rc-01"></a>**DEC-RC-01** · A Resource, and each of its fields, has two descriptions side by side: the description from dbt and the [Business Description](../../definitions.md#business-description), written in Data Hub by the Owner and the Data Team. Neither overrides, replaces or hides the other; the only relation between them is that they describe the same table or field. *Decided on 2026-10-26, by Max ([OP-RC-18](#op-rc-18)).* *Note of 2026-11-25: a colleague can report a description from dbt as wrong, and it then says so until the Data Team decides ([DEC-CV-14](14-conversations.md#dec-cv-14)).*
- <a id="dec-rc-02"></a>**DEC-RC-02** · Where there is no Business Description, the description from dbt is used alone; where there is one, both are used, each marked with where it comes from. *Decided on 2026-10-26, by Max.*
- <a id="dec-rc-03"></a>**DEC-RC-03** · Every Change to the description from dbt of a Resource or of one of its fields is told to the Owner. It never asks for a review, and changes nothing about the Business Description, the Level or the Publication. *Decided on 2026-10-26, by Max ([OP-RC-19](#op-rc-19)).*
- <a id="dec-rc-04"></a>**DEC-RC-04** · Nothing is made available to the company before its Owner has confirmed it, at Level 3: the first Publication is at once the first Confirmation ([DEC-SR-07](04-stacks-and-resources.md#dec-sr-07)). That Confirmation covers the descriptions too; there is no separate review of them. *Decided on 2026-10-26, by Max ([OP-RC-21](#op-rc-21)).*
- <a id="dec-rc-05"></a>**DEC-RC-05** · A field of a Resource relates to an Entity, never to another Resource, with a relation type of the Domain Model and the identity of that Entity, such as `basedOn` `listing.listingId`. Each relation type has exactly one cardinality, counted from the record that carries the field: one for `placedIn`, `occurredWithin`, `basedOn`, `references`, `hasType`, `represents` and `narrows`; many for `contains`, `partOf`, `serves`, `expresses` and `relatesTo`; every inverse type is many. The cardinality is never chosen in Data Hub: it follows from the type. A type that holds one never lands on an array column; a type that holds many may land on a single value, as many can be one. Where no specific type fits, `references` is the general relation for a single value and `relatesTo` for a list. Data Hub reads the relation types from the Domain Model in use ([FR-AR-15](01-artifact-registry.md#fr-ar-15)). *Decided on 2026-10-26, by Max, after reassessing every relation type of the Domain Model with him, type by type ([OP-RC-07](#op-rc-07), [OP-RC-08](#op-rc-08), [OP-RC-09](#op-rc-09)). The change of the vocabulary itself is made in the Domain Model.* *Note of 2026-10-28: a Resource has no array columns any more ([DEC-SR-33](04-stacks-and-resources.md#dec-sr-33)); a relation of many lands on a field the Data Team flattened in dbt.*
- <a id="dec-rc-06"></a>**DEC-RC-06** · A field that carries the identity of an Entity the row is about maps as `is` that identity, such as `listingId` is `listing.listingId`. `is` is not a relation between two Entities and not a relation type of the Domain Model, where it is simply the identifier of the Entity. An event is a subject of its own: its `eventId` is `entity.action`, such as `homeLoanSimulation.generate`, and the `listingId` of a listing view is `listing.listingId`. Where a record cannot point at an Entity, there is no relation: an aggregate keeps only the relations of the fields it groups by, and its dimensions map as `is`. *Decided on 2026-10-26, by Max.*
- <a id="dec-rc-07"></a>**DEC-RC-07** · The Grain of a Resource is the set of fields that together identify each row, with one sentence, such as "one row per listing per day". Data Hub derives it where it can, from the Grain a Colleciónes model declares and from a `unique` test in dbt, and otherwise the Data Admin ticks the fields when adding the Resource ([FR-CO-33](03-collections.md#fr-co-33)). *Decided on 2026-10-26, by Max ([OP-RC-12](#op-rc-12)).* *Note of 2026-10-28: Described now asks for `grain` in the `meta` of the model ([DEC-MR-11](06-maturity-and-release.md#dec-mr-11)); whether the Data Admin still ticks it is [OP-RC-24](#op-rc-24).* *Note of 2026-10-28: only in Data Hub, by the Data Admin; a derivation is a suggestion ([DEC-RC-09](#dec-rc-09)).*
- <a id="dec-rc-08"></a>**DEC-RC-08** · Data Hub knows two cardinalities and asks for neither. The rows per Entity follow from `is` and the Grain: one when the Grain is exactly the `is` field, many when the field is part of a larger Grain. The cardinality of a relation follows from its type and counts per instance of its subject, the Entity of an `is` field of the same Resource, not per row: in a Resource with the views of listings per day, a listing has many rows but still one property. With one `is` field the subject is implicit; with several, a relation names the field it starts from. Both are shown in words with a small badge, such as "each generation: one listing · each listing: many generations" and N:1. *Decided on 2026-10-26, by Max ([OP-RC-10](#op-rc-10), [OP-RC-11](#op-rc-11), [OP-RC-13](#op-rc-13)).*
- <a id="dec-rc-09"></a>**DEC-RC-09** · The Grain and the model type of a Resource are defined only in Data Hub, by the Data Admin when adding it ([FR-CO-33](03-collections.md#fr-co-33)), never read from the `meta` of dbt. What Data Hub derives, from a `unique` test in dbt or the Grain a Colleciónes model declares, is only a suggestion the Data Admin confirms. Neither counts towards Described ([DEC-MR-12](06-maturity-and-release.md#dec-mr-12)). *Decided on 2026-10-28, by Max ([OP-RC-24](#op-rc-24), [OP-MR-06](06-maturity-and-release.md#op-mr-06)).*
- <a id="dec-rc-10"></a>**DEC-RC-10** · The model type of a Resource is one of `event`, `state`, `fact`, `dimension` and `aggregate`, chosen by the Data Admin next to the Grain, at step 2 of adding Resources ([FR-CO-33](03-collections.md#fr-co-33)). The list is hard-coded: it changes with a change to the code, not in Data Hub. One Learning Card explains the model types together, and the card on the Grain points to it ([FR-LR-39](16-learning.md#fr-lr-39)). *Decided on 2026-10-28, by Max ([OP-RC-25](#op-rc-25)).* *Note of 2026-11-15: `other` is added beside the five ([DEC-RC-21](#dec-rc-21)).*
- <a id="dec-rc-11"></a>**DEC-RC-11** · The open questions on the Resource Card are the open Questions on the Resource ([FR-SR-29](04-stacks-and-resources.md#fr-sr-29)), not a list of their own. *Decided on 2026-10-28, by Max ([OP-RC-02](#op-rc-02)).*
- <a id="dec-rc-12"></a>**DEC-RC-12** · Known Gaps keep their name and are part of the Known Behaviour, next to intended use, pitfalls and Anomalies ([DEC-DH-18](../../overview/data-hub.md#dec-dh-18)). On the Overview they keep their own tile, right after Known Behaviour. The record of changes is the Log, not an "audit log". *Decided on 2026-10-28, by Max ([OP-RC-03](#op-rc-03)).*
- <a id="dec-rc-13"></a>**DEC-RC-13** · The Grain and the mappings of the fields of a Resource, its Entities and identifiers, are kept in Data Hub. A model outside Colleciónes does not carry them in the meta of its dbt project; for a Colleciónes model, Data Hub fills them in from the meta of its columns when the Resource is added ([FR-AR-17](01-artifact-registry.md#fr-ar-17), [FR-CO-33](03-collections.md#fr-co-33)). *Decided on 2026-10-28, by Max ([OP-RC-05](#op-rc-05)).*
- <a id="dec-rc-14"></a>**DEC-RC-14** · The actor of an event maps as "performed by", a mapping of its own next to `is` and the relation types, read from who performs the action (`performedBy`) in the Domain Model. An event has one actor. *Decided on 2026-10-28, by Max ([OP-RC-22](#op-rc-22)).*
- <a id="dec-rc-15"></a>**DEC-RC-15** · Data Hub does not check the Grain of a Resource against its data when it is added: no query counts the rows that share the fields of the Grain. *Decided on 2026-10-28, by Max ([OP-RC-23](#op-rc-23)).* *Note of 2026-11-03, from Max: the data takes responsibility for its own Grain, for instance with a test in dbt.*
- <a id="dec-rc-16"></a>**DEC-RC-16** · The Business Description of a Resource is written in Markdown: headings, bold, italic, lists and links, in the Markdown editor of Data Hub ([DEC-UX-158](../../design/principles.md#dec-ux-158)). Everything else Data Hub keeps about a Resource and its fields stays plain text: its intended use, pitfalls and Known Gaps, and the Business Descriptions of its fields. *Decided on 2026-11-04, by Max.* *Note of 2026-11-04: intended use and pitfalls are Markdown too ([DEC-RC-19](#dec-rc-19)).*
- <a id="dec-rc-17"></a>**DEC-RC-17** · The Summary of a Resource reads its parts in one order, the same for every Resource, each with one of four weights:

  | Weight | What it asks of the reader | The parts, in this order |
  | --- | --- | --- |
  | Read first | Know this before anything else | Deprecated, when it is: why, and what to use instead; what it is: the Business Description and the description from dbt; one row is: the Grain and the model type; use it for: the intended use |
  | Before you query | It decides how the SQL is written | How to query it cheaply: partitions, clustering, size, key fields and Parameters; what it joins: its Entities; its fields |
  | When interpreting results | It decides what a result may be taken to say | Watch out: the pitfalls and since when it is reliable; the Known Gaps; the Q&A of the Owner and the Data Team, with the open Signals ([DEC-RC-18](#dec-rc-18)) |
  | Context | Background | Where it stands: its Level, Publication and what changed since its last Confirmation; what colleagues noted; what changed lately, from the Log |

  *Note of 2026-11-20: How to query it cheaply names the Key Fields; Parameters left the card ([DEC-RC-34](#dec-rc-34)).*

  Data Hub sets the order and the weights; the Owner writes what is in a part, not where it stands. A part with nothing in it is left out. *Decided on 2026-11-04, by Max.*
- <a id="dec-rc-18"></a>**DEC-RC-18** · A thread on a Resource that its Owner Unit or the Data Team started, or answered in, belongs to its curated Q&A: it stays in its Summary for good, open or answered, and weighs as When interpreting results ([DEC-RC-17](#dec-rc-17)). An open Signal weighs the same, whoever raised it. A thread they have not touched yet is Context. *Decided on 2026-11-04, by Max: "all answered or confirmed by the Data Team or the Owner remains; this way it builds a curated Q&A."* *Note of 2026-11-25: a thread that is deleted leaves the Q&A ([DEC-CV-15](14-conversations.md#dec-cv-15)).*
- <a id="dec-rc-19"></a>**DEC-RC-19** · The intended use and the pitfalls of a Resource are written in Markdown, as its Business Description, in the same editor ([DEC-RC-16](#dec-rc-16)). Its Known Gaps and the Business Descriptions of its fields stay plain text. *Decided on 2026-11-04, by Max.* *Note of 2026-11-04: a Known Gap may also be narrowed down by a scope ([DEC-RC-20](#dec-rc-20)).* *Note of 2026-12-02: pitfalls are items, each in inline Markdown ([DEC-RC-36](#dec-rc-36)).*
- <a id="dec-rc-20"></a>**DEC-RC-20** · A Known Gap keeps its why in plain text and may be narrowed down by a scope of up to three kinds, each optional and combined as they apply: a period, fields and rows. A gap without one is free text, as every gap before. The scope lets Data Hub and Claude read where a gap holds; a warning on a query that reads it comes later ([FR-RC-27](#fr-rc-27)). *Decided on 2026-11-04, by Max: "combinable scope is ok, the warning on queries later".*
- <a id="dec-rc-21"></a>**DEC-RC-21** · Beside the five model types of [DEC-RC-10](#dec-rc-10) there is `other`, for a Resource that fits none of them. `other` asks for a sentence on what one row is and has no fields of its own ([FR-CO-44](03-collections.md#fr-co-44)); its EDA runs only the EDA-Probes for every Resource; it gives no guidance on counting. The Data Team sees how many Resources are `other`, to add a model type when several share a kind. *Decided on 2026-11-15, by Max ([OP-RC-28](#op-rc-28)).*
- <a id="dec-rc-22"></a>**DEC-RC-22** · A Data Admin changes the model type of a Resource with "Change model type" on its Overview, in its Description. The fields of the old model type are dropped, the new model type asks for its own ([FR-CO-44](03-collections.md#fr-co-44)), and the change triggers an EDA-Revalidation ([OP-ED-04](15-eda.md#op-ed-04)). *Decided on 2026-11-16, by Max.*
- <a id="dec-rc-23"></a>**DEC-RC-23** · When a field that holds a role of its model type disappears from a Resource, removed or renamed in dbt, the Resource gets a warning that names the role, and the Data Team a Message to choose another field. The Level stays as it is ([DEC-MR-08](06-maturity-and-release.md#dec-mr-08)). *Decided on 2026-11-16, by Max.*
- <a id="dec-rc-24"></a>**DEC-RC-24** · The Description on the Overview of a Resource shows, next to its model type and its Grain, the fields its model type asks for, by their role: for an `event` when it happened, such as `eventDate`; for a `state` what it is about and when it was created and last updated; and so on for each model type ([FR-CO-44](03-collections.md#fr-co-44)). *Decided on 2026-11-16, by Max.*
- <a id="dec-rc-25"></a>**DEC-RC-25** · Data Hub suggests no model type from the words of a Colleciónes model, such as its strategy or the Grain word of `meta.model`: they change too often. Until the Domain Model says the model type itself ([DEC-AR-11](01-artifact-registry.md#dec-ar-11), [OP-AR-11](01-artifact-registry.md#op-ar-11)), the Data Admin chooses it by hand. *Decided on 2026-11-16, by Max.*
- <a id="dec-rc-26"></a>**DEC-RC-26** · A Known Gap and a Pitfall are told apart by one test, which Data Hub shows where they are written and Claude applies when it proposes them: a **Known Gap** is in the data itself and would go away if the data were repaired, such as a period, a field or rows that are missing; a **Pitfall** is in how the data is read, its metadata, and stays true even when every row is right, such as what a field means, what a figure counts or when it is final. Claude says so when a text on one reads as the other, and offers to move it ([FR-CL-35](17-claude.md#fr-cl-35)). A Learning Card on data and metadata is written for it (K5.21). *Decided on 2026-11-17, by Max, after a session with business describing a Resource: "we need to educate them properly on the difference between data and metadata … known gaps is just gaps in the data, and pitfalls clearly are misinterpretation of metadata."* *Note of 2026-11-18: Data Hub says it in the definition of the term, behind its ⓘ, no longer in a line beside the text ([DEC-UX-279](../../design/principles.md#dec-ux-279), [FR-LR-44](16-learning.md#fr-lr-44)).*
- <a id="dec-rc-27"></a>**DEC-RC-27** · Where a Business Description is written, of a Resource or of a field, Data Hub says what it is for next to the description from dbt: dbt says how the data is made, technically; the Business Description says what it represents and what it is used for. In the web app it is one line above the editor; in Claude it is said at the steps Business Description and Fields of the Owner Journey, with the description from dbt of that field beside the proposal. *Decided on 2026-11-17, by Max: "data is more the technical description of fields, where business is really how you use it, what it represents … it's rather important to support them with this message."* *Note of 2026-11-18: Data Hub says it in the definition of the term, behind its ⓘ, no longer in a line beside the text ([DEC-UX-279](../../design/principles.md#dec-ux-279), [FR-LR-44](16-learning.md#fr-lr-44)).*
- <a id="dec-rc-28"></a>**DEC-RC-28** · Data Hub does not yet show what is in a field while it is described, neither in Claude nor in the web app: a look at the data of a field, a mini-EDA, is a concept of its own and gets its own design first ([OP-RC-29](#op-rc-29)). [FR-RC-30](#fr-rc-30), the first proposal, is withdrawn and kept as the starting point. *Decided on 2026-11-17, by Max, reviewing the design of the Owner Journey after a session with business: "leave the mini-eda out of it all. Think this is a concept which needs way more attention then doing it real quick now."*
- <a id="dec-rc-29"></a>**DEC-RC-29** · [Reliable Since](../../definitions.md#reliable-since) is a value of its own, not a Known Gap: the day from which the whole table of a Resource can be relied on, which its Owner Unit or the Data Team says, with why not earlier; or from its first row, for a table that can be relied on as far back as it goes. Rows before that day stay, but are not to be read as reliable. It is read on the one [Date Field](../../definitions.md#date-field) of the Resource, which its table type gives: the happened-at field of an `event`, the occurred-at field of a `fact`, the period of an `aggregate`, the created-at or updated-at field of a `state`. The Owner may choose another date field; Data Hub then warns that it is unusual for its table type. Reliable Since shows on the Known Gaps part of the Overview, in a tile of its own, with a small line of the time of its data ([DEC-UX-296](../../design/principles.md#dec-ux-296)), and is a step of its own towards Publication ([DEC-MR-18](06-maturity-and-release.md#dec-mr-18)). *Decided on 2026-11-20, by Max: "this is not the date upon which it is confirmed. This is the day upon which the owner says you can use these dates … this is always dependent upon a date field within the table itself"; choosing "Own value" over a Known Gap from the start, and for the Date Field "One per resource, but … dependent upon the table type, it can be derived … we should leave the option open that an owner can decide to use another date, but we need to set up a warning"; and "you need the option from the beginning of time where you don't care about a reliability date".*
- <a id="dec-rc-30"></a>**DEC-RC-30** · The period of a Known Gap may be one day: entered as one date, and read as that day. Max saw that the start and the end of a period are often the same day. How the form offers it is [OP-UX-110](../../design/principles.md#op-ux-110). *Decided on 2026-11-20, by Max: "a lot of times the start and end date are the same … add a check mark: 'end date same as start date', or that you can say it's a period or it's a given date."*
- <a id="dec-rc-31"></a>**DEC-RC-31** · The period of a Known Gap may name the date field it holds on, as a gap can be about another time than the one the Resource counts in, such as the day rows were loaded. It is optional: by default, and for every gap written before it, the period follows the [Date Field](../../definitions.md#date-field) of the Resource, also when that changes. Not naming a field and naming the Date Field are kept apart. *Decided on 2026-11-20, by Max, on the design of Reliable Since: "for the known gaps, you should have the possibility, if you supply a date, to select a date field upon which this is applicable. I think, indeed, the default should be the proper date that's being used on the table type … The field, of course, is optional due to the fact that, currently in production, it isn't being used".*
- <a id="dec-rc-32"></a>**DEC-RC-32** · A Resource whose table type gives no Date Field, a `dimension`, another table type or none recorded yet, gets the one its Owner Unit or the Data Team chooses among its fields of type DATE, DATETIME or TIMESTAMP; Claude proposes one from the data. Once a table type with a time role is recorded and its field differs, the tile of Reliable Since shows the warning, without a Message. A Resource without any date field has no Date Field: its Reliable Since can only be From its first row ([OP-RC-30](#op-rc-30)). *Decided on 2026-11-20, by Max, approving the design as proposed: "Brilliant, this is perfect. You may commit everything and then start building, please."*
- <a id="dec-rc-33"></a>**DEC-RC-33** · The first row of a Resource comes from the partitions BigQuery keeps, which costs nothing to read, when the table is partitioned on its Date Field; otherwise from the lowest value of its Date Field, read once a day when the Pre-flight says it reads under 100 MB; otherwise there is none, and the line starts at Reliable Since with earlier rows undated ([OP-RC-31](#op-rc-31)). *Decided on 2026-11-20, by Max, approving the design as proposed: "Brilliant, this is perfect. You may commit everything and then start building, please."*
- <a id="dec-rc-34"></a>**DEC-RC-34** · A Resource has no Parameters of its own any more: they fold into its Key Fields. Its Preview offers, besides its window and its first cluster column, the Key Fields that sort its rows: those of text or yes/no, and no identifier (`...Id`, `...Uid`, `..._id`). The Owner Journey loses its advised step Parameters; the lists kept and the answers "nothing to add" to that step go, and the Log keeps what was set and said. "Parameter" means only an input of a query or a Lens again ([Parameter](../../definitions.md#parameter)). *Decided on 2026-11-20, by Max: "I really don't see the use of it", then "fold it into the key fields, go ahead", the first of two ways Claude proposed; the other dropped them without a choice in the Preview. In prod none of the ten Resources had a Parameter, and one had said there were none.*
- <a id="dec-rc-35"></a>**DEC-RC-35** · The Grain of a Resource is changed with a button that is always there wherever the Grain or the mappings show: in what one row is on its Description, in the head of Entities and on Columns. It keeps the model type and opens on the step Grain and storage; the model type is changed with "Change model type", as before ([DEC-RC-22](#dec-rc-22)). Only who may set the Grain and the model type of a Resource sees it, a Data Admin today ([DEC-CO-22](03-collections.md#dec-co-22)). *Decided on 2026-11-25, by Max: the button should be more permanent, for admins only, after a colleague found the Grain only by changing the model type and back.* *Raised in #datahub_feedback on 2026-11-25: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795616617706439).*
- <a id="dec-rc-36"></a>**DEC-RC-36** · Pitfalls are items, one at a time, as Known Gaps are ([DEC-ED-38](15-eda.md#dec-ed-38), [DEC-UX-384](../../design/principles.md#dec-ux-384)). The text of an item holds inline Markdown, bold, italic, `code` and links, shown rendered; no headings or lists within one item. The pitfalls written before as one text each become one item, as written and not split, added by whoever last wrote the text, on that day; their Owner splits them where they like. *Decided on 2026-12-02, by Max, on two questions: whether each bullet of a text written before becomes an item of its own, "no", and whether an item holds inline Markdown, "yes". In prod the published Resources held their pitfalls as a list of bullets, each a bold title and an explanation.*
- <a id="dec-rc-37"></a>**DEC-RC-37** · A Resource has [Notes](../../definitions.md#note): what is known about specific rows or fields of its data, written one at a time. Each Note has a type, from neutral to to be fixed: an [Observation](../../definitions.md#observation) says how the data is, without saying it is wrong; a [Gap](../../definitions.md#gap) says data is missing or incomplete, and would go away if the data were repaired; an [Issue](../../definitions.md#issue) says the data is wrong and needs fixing. Each Note has an origin: the EDA, with the EDA-Probe, the field and the run it was written on; the web app, written by hand; or Claude, through the MCP, for its User. What says something about the data in a general way stays outside Notes: the intended use and the pitfalls, which go back to one text each in Markdown ([FR-RC-23](#fr-rc-23)), so that pitfalls are no longer items ([DEC-RC-36](#dec-rc-36)). *Decided on 2026-12-05, by Max: "there is this meta-data that says something on the data in or a general way (how to use and pitfalls) or a specific way (between day x and y on field z) and there is the 'kind' of info ranging from a comment up until an issue that needs fixing", then "Each note has a type; remark, gap, issue. Each note has an origin, being an eda or one that has just been provided by the owner in the interface", and "How to use and pitfalls i would revert it to it's previous more simple form of just being a text box. Markdown is fine by me." Remark is a kind of Message already ([Remark](../../definitions.md#remark)); Max chose Observation for the neutral type.*
- <a id="dec-rc-38"></a>**DEC-RC-38** · The scope of a Note is structured, never free SQL, so that Data Hub can always turn it into a condition of a query. It has two parts. **Rows:** an AND of conditions, each on one field of the Resource: a period on a date field, from and to, one side open if need be; equal to a value; one of some values; none of some values; empty; not empty; between two numbers. **About:** the fields the Note is about. A Note without conditions holds on every row; one without fields is about its rows as a whole, such as rows that are missing. Where an OR is needed, two Notes are written. Flags on the rows of a result that a Note holds on come later, with concepts of their own. *Decided on 2026-12-05, by Max: "Each note has the possibility to be scoped; which time period for which date on which specific fields; basically a where condition on a query", "The scope of the notes should be in such a way that we can really add it to a query so that the affected rows can also include flags pointing to these specific notes", and "we should enable query conditions on notes (not free query but structured to enable converting to a query) … But let's not yet jump to this at this point it will require the introduction of some more concepts"; then he chose rows and about fields, combined with AND.* *Note of 2026-12-05: the kinds of conditions are replaced by [DEC-RC-44](#dec-rc-44): a field, an operator its data type allows and a value.*
- <a id="dec-rc-39"></a>**DEC-RC-39** · Every Note has a [Note Code](../../definitions.md#note-code): the prefix of its type and a number, such as `GAP-142`. The number is counted across Data Hub, not per Resource, and a Note keeps it for good: it is never changed or reused. The prefix follows the type the Note has now, `OBS`, `GAP` or `ISS`, so an Observation that turns out to be an Issue goes from `OBS-142` to `ISS-142`. A code with any prefix and its number opens the Note as it is now, and says what it is now: a result or a message can be old, a Note is up to date. *Decided on 2026-12-05, by Max: "I was thinking of an identifier, a code, which points to the actual note. This cause a query can be old, a note is up to date. Also it must include it's category (issue etc)"; then he chose a number that stays while the prefix follows the type, counted across Data Hub.* *Note of 2026-12-05: the prefix no longer follows the type: a Note keeps the kind it was written with, and so its code; a Note that turns out to be of another kind is closed or removed, and a new Note is added, without a link between them ([DEC-UX-423](../../design/principles.md#dec-ux-423)).*
- <a id="dec-rc-40"></a>**DEC-RC-40** · The status of a Note depends on its type. An Issue is open, fixed or won't fix; a Gap is open or closed, such as once the data was filled in again; an Observation has none. A fixed Issue and a closed Gap stay, as history, behind a filter. The Notes in force are every Observation, every open Gap and every Issue that is open or won't be fixed. *Decided on 2026-12-05, by Max, choosing a status per type.*
- <a id="dec-rc-41"></a>**DEC-RC-41** · The Owner Unit and the Data Team write Notes, and Claude for them through the MCP. Any other User who sees the Resource writes a Signal or a Remark, as before, which the Owner Unit or the Data Team can turn into a Note. A Note has a title of one line, shown with its Note Code wherever Notes are listed, and a body in Markdown, which may be left out. *Decided on 2026-12-05, by Max, choosing who writes and the title with a body.*
- <a id="dec-rc-42"></a>**DEC-RC-42** · Notes take the place of the Known Gaps on the Resource Card, and of the Anomalies, which were proposed and not built ([FR-RC-05](#fr-rc-05)): [Known Behaviour](../../definitions.md#known-behaviour) becomes the intended use, the pitfalls and the Notes. Notes are listed in one table with filters, the same component wherever they are listed; a Note is written and read in one sheet from the right, as a Note can hold much. On the EDA, the page of a field's result shows the Notes of that EDA-Probe on that field, and lets the filter go, to every Note on that field or on the Resource; a Note added there starts scoped to that field ([DEC-ED-78](15-eda.md#dec-ed-78)). The work goes in this order: the components, then the screens, then the requirements, then the build. *Decided on 2026-12-05, by Max: "These notes should therefore be part of the result screen. On this screen the user can not only add notes (immediately scoped) but he can also see the notes he created for that field in the eda, or, when removing the filter, all the notes on that field, or even all the notes on the resources. This requires 2 things: The notes have an overview component; a table with filters. The notes have a standardized input form; preferably a slide in given the possible complexity of a note", "Next step is designing the components of the notes, then designing these components into the screens then req then implement", and "I'm thinking of replacing the known gaps to notes".*
- <a id="dec-rc-43"></a>**DEC-RC-43** · Moving to Notes, in prod: the Known Gaps become Gaps, open, with their scope carried over, a period with its date field as a condition on that field, their fields as the fields they are about, their rows as a condition one of or empty, and with who added them and when; the pitfalls of a Resource are put together into one text; what the EDA recorded is removed. Which of what the EDA recorded is meant is [OP-RC-32](#op-rc-32). *Decided on 2026-12-05, by Max: "In prod, we remove all of the eda comments and concatenate all the pittfalls to one (the current usage is limited so this is not an issue). The know gaps, we convert them to notes the gaps fit the notes model."* *Note of 2026-12-05: what the EDA recorded is settled in [DEC-RC-45](#dec-rc-45).*
- <a id="dec-rc-44"></a>**DEC-RC-44** · The rows of a scope ([DEC-RC-38](#dec-rc-38)) are picked with a filter of conditions, each of three parts: first a field, chosen from a list of every field of the Resource; then an operator, such as <, >, !=, in or between, from those the data type of the field allows; then the value to match on, which the checks on null and not null do without. The conditions are joined by AND only, without grouping. It is one component, drawn as the Row filter to decide in [OP-UX-157](../../design/principles.md#op-ux-157), and it takes the place of the kinds of conditions listed in [DEC-RC-38](#dec-rc-38). *Decided on 2026-12-05, by Max: "For the filter, more specific a filter, i want the first field to be the drop down on each of the fields the second field an operator (<,>,!=,in, between, etc) the third field the, eventual, value to match upon (no value with null or not null checks) The datatype of a field then limits the operators For now the component is limited to 'and' so no grouping".* *Note of 2026-12-05: the Row filter is decided as drawn ([DEC-UX-422](../../design/principles.md#dec-ux-422)).*
- <a id="dec-rc-45"></a>**DEC-RC-45** · What the move to Notes does with what the EDA recorded ([DEC-RC-43](#dec-rc-43), [OP-RC-32](#op-rc-32)). (1) The Known Gaps become Gaps, open, written here, with who added them and when. (2) The pitfalls of a Resource are one item each in prod, so each item becomes its one text as it is. (3) Of the readings of the EDA, Expected becomes Seen ([DEC-ED-78](15-eda.md#dec-ed-78)), with who read it and when, as Expected says the result was looked at and is fine; Known and A problem are removed, as Seen without a Note would say the same, and their results are to be read again. (4) A Known Gap or a pitfall recorded from the EDA until the move becomes a Note with that EDA-Probe, field and run as its origin: a Gap where it was a Known Gap, an Issue, open and with its Signal, where it was recorded as an issue. Counted in prod on 2026-12-05: 31 Known Gaps and 16 pitfalls, none of them recorded from the EDA or as an issue, and 16 readings on 4 Resources, 8 Expected, 6 Known and 2 A problem. *Decided on 2026-12-05, by Max: "1 to 4 as proposed".*
- <a id="dec-rc-46"></a>**DEC-RC-46** · A field of a Resource can be a [Hidden Field](../../definitions.md#hidden-field): its Owner Unit or the Data Team keep it out of Data Hub for every other User. They see every field, the hidden ones marked, and hide or show each; every other User reads the Resource as if the field did not exist: not on its card, in its Preview, a query, a Lens, its EDA or through Claude. A field is hidden in Data Hub, not in dbt: the same tables feed Retool, Looker and the sync with Salesforce, which keep their columns. Hiding chooses what Data Hub offers, not what the data holds; BigQuery keeps the field as it is. *Decided on 2026-12-07, by Max: "provide the owner and the data team the ability to exclude or include fields for usage in the Data-Hub", "so it's completely left out" ([OP-RC-33](#op-rc-33)).* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-47"></a>**DEC-RC-47** · A field that a Resource stands on is never hidden: its partition column, a Grain field, its Date Field, a field that holds a role of its model type and a field mapped to an Entity. It shows locked, with the reason, such as "In the Grain"; a hidden field that gets such a role is shown, and one that loses it stays visible until someone hides it. A Key Field is never hidden either: choosing a hidden field as a Key Field shows it, and hiding a Key Field takes its mark away, after saying so. *Decided on 2026-12-07, by Max, choosing "Always on, locked" ([OP-RC-33](#op-rc-33)); the Key Fields with the assignment: "if a field is flagged out, then the field isn't a key field anymore".* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-48"></a>**DEC-RC-48** · A Resource new to Data Hub starts with every field hidden, except those [DEC-RC-47](#dec-rc-47) keeps visible: its Owner shows the fields colleagues will use. A field that dbt adds later arrives hidden too, also on a published Resource, and the Message to the Owner about the change says so ([MSG-RES-03](message-catalogue.md#msg-res-03)). The move changes nothing for a colleague: a published Resource keeps every field visible; one not published yet keeps its Key Fields and the fields of [DEC-RC-47](#dec-rc-47) visible and hides the others. *Decided on 2026-12-07, by Max: "By default, when a resource isn't published, I would disable all fields, and then an owner should actually flag the fields", and choosing "Keep today, new dbt fields off" ([OP-RC-33](#op-rc-33)).* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-49"></a>**DEC-RC-49** · Hiding a field that others read says so first: the Lenses whose SQL names it, by name, and how many queries of other Users that ran in the last 90 days name it. Once it is hidden they are [Broken](../../definitions.md#broken), as when dbt removes a column ([DEC-DH-67](../../overview/data-hub.md#dec-dh-67)), and they work again by themselves once the field is shown again. The queries of the Owner Unit and the Data Team do not break: they see every field. *Decided on 2026-12-07, by Max, choosing "Warn, then Broken" ([OP-RC-33](#op-rc-33)).* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-50"></a>**DEC-RC-50** · A Lens reads only what every User of it may read. A query that reads a Hidden Field becomes no Lens and updates none, also when the Owner Unit or the Data Team made it, and a Lens runs on the visible fields of its Resources only, whoever runs it. *Decided on 2026-12-07, by Max: "If the owner sets up a query and he selects a field that isn't made available, that query can't be stored as a lens".* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-51"></a>**DEC-RC-51** · The EDA of a Resource leaves its Hidden Fields out, for everyone: no EDA-Probe is offered or run on a Hidden Field, and a result of one on a field hidden later stays out of the EDA while the field is hidden, kept, and comes back once it is shown. *Decided on 2026-12-07, by Max: "if a field is flagged out, then the field isn't a key field anymore, so it shouldn't show up in EDA's".* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-52"></a>**DEC-RC-52** · A Resource can carry [Corrections](../../definitions.md#correction): changes that its Owner Unit or the Data Team make to what Data Hub reads of it, each with why. A Correction changes no table: Data Hub applies it each time it reads the Resource, while dbt, BigQuery and whatever else reads the table, such as Retool, Looker and the sync with Salesforce, keep the data as it is, also the older rows they still need. A Correction is a record of its own, not a Note: a Note says what is known about the data, a Correction changes what Data Hub reads of it. A Correction may name the Note it answers, such as the Issue it puts right in Data Hub until it is fixed at its source. Only the Owner Unit and the Data Team make, change and remove the Corrections of a Resource. *Decided on 2026-12-07, by Max: "I would like to cluster this request together with another feature namely manipulations in which an owner has the possibility to mask/alter/manipulate certain data", choosing the name Correction, "Own thing, may name a Note" and "Owner Unit and Data Team".* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398222233859), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-53"></a>**DEC-RC-53** · A Correction is of one of three kinds, each on the rows its conditions pick with the Row filter ([FR-RC-37](#fr-rc-37)). **Hide rows:** those rows are left out, as if the table did not hold them, such as the rows before Reliable Since. **Recode values:** values of one field become other values, on every row or on the rows picked, such as `kbc_live_v2` becoming `kbc`. **Fix values:** one field gets one value on the rows picked, such as the count of a week that was loaded twice. Keeping a value from some Users is no Correction: who sees what is access, and a field kept from colleagues is a Hidden Field ([DEC-RC-46](#dec-rc-46)). *Decided on 2026-12-07, by Max: "Replace or recode values & Fix a known error:: yes absolutely the case" and "Mask a value: no this is in regard to access not in this scop"; hiding rows, from [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398222233859) on the rows before Reliable Since, clustered into Corrections.* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398222233859), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*
- <a id="dec-rc-54"></a>**DEC-RC-54** · Every User reads a Resource with its Corrections, its Owner Unit and the Data Team too: its Preview, every query, Pre-flight and Lens, its EDA and Claude. Data Hub has no switch to read a Resource without them; reading the data as the table holds it comes later, when a query can add a source of its own, and then only when its User asks for it explicitly. A Lens or a query that reads the Resource gives the corrected rows from its next run, and a Correction never makes it Broken. The EDA explores the corrected data. *Decided on 2026-12-07, by Max, choosing "Not until decorated queries": "the owner when he/she explicitelly asks this is part of my idea to decorate queries cfr you add a source and basically you add a cte (comes later)"; on Lenses and queries: "they get updated"; on the EDA: "manipultaed".* *Raised in #datahub_feedback on 2026-12-04: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398222233859), worked out from [an idea](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795788942758629) of 2026-11-27.*

## Requirements

*[FR-RC-01](#fr-rc-01) to [FR-RC-10](#fr-rc-10) come from the [workshop on data agents and governance of 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md); they are proposals, still to be validated, and therefore Proposed. [FR-RC-11](#fr-rc-11) to [FR-RC-15](#fr-rc-15) come from the review of the [detail page of a Resource](../../design/principles.md#detail-page-of-a-resource) on the same day. [FR-RC-16](#fr-rc-16) to [FR-RC-18](#fr-rc-18) come from the review of Max on 2026-10-26, which also made [FR-RC-01](#fr-rc-01) Specified. [FR-RC-19](#fr-rc-19) to [FR-RC-22](#fr-rc-22) come from the redesign of the Overview with Max on 2026-11-04 ([DEC-UX-168](../../design/principles.md#dec-ux-168)).*

<a id="fr-rc-01"></a>
### FR-RC-01 · A Business Description of the Resource

**Status:** Implemented · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta) · **Screens:** [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html)

Every Resource can have a Business Description: what it is, in business language, its entry in the data dictionary, visible on its Resource Card next to the description from dbt ([DEC-RC-01](#dec-rc-01)).

*Note of 2026-10-26: first proposed as a definition in business language, a text of its own; Max decided that it is the Business Description of the Resource, side by side with the description from dbt.*

*Note of 2026-10-28: from Described on: a Resource the Data Team has not described in dbt has no Business Descriptions ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)).*

*Note of 2026-11-04: it is written in Markdown ([FR-RC-20](#fr-rc-20)).*

<a id="fr-rc-02"></a>
### FR-RC-02 · Open questions about the data

**Status:** Proposed · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta)

Every Resource keeps the open questions about its data, as metadata of its own that is visible on its Resource Card.

*Note of 2026-10-28: these are the open Questions on the Resource, not a list of their own ([DEC-RC-11](#dec-rc-11)).*

<a id="fr-rc-03"></a>
### FR-RC-03 · The control figures behind a Confirmation

**Status:** Withdrawn · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta)

Every Resource shows the control figures that were run to confirm it, as metadata of their own.


*Note of 2026-10-24: the Owner records the control figures when publishing and when confirming again, each with its value and what it was checked against ([FR-SR-49](04-stacks-and-resources.md#fr-sr-49), [FR-MR-11](06-maturity-and-release.md#fr-mr-11)).*

*Note of 2026-10-26: withdrawn by Max. A Confirmation is business confirming what a Resource is and what it stands for, with no link to the data inside it ([DEC-MR-07](06-maturity-and-release.md#dec-mr-07)). Figures that check the data belong to the EDA ([EDA](15-eda.md)), which learns far more about a Resource.*

<a id="fr-rc-04"></a>
### FR-RC-04 · Known Gaps

**Status:** Withdrawn · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta)

*Withdrawn on 2026-12-05: the Known Gaps are replaced by Notes, a Known Gap of before becoming a Gap ([DEC-RC-42](#dec-rc-42), [FR-RC-40](#fr-rc-40), [FR-RC-49](#fr-rc-49)).*

Every Resource records its Known Gaps, as metadata of their own: structural gaps in its data, such as the visitorId that is missing for credit leads that come from MySQL rather than from website events.

*Note of 2026-11-04: each gap becomes an item of its own, with who added it and when ([FR-RC-21](#fr-rc-21)).*

<a id="fr-rc-05"></a>
### FR-RC-05 · A log of changes and Anomalies, for people and for Claude

**Status:** Proposed · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta) · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The errors, import problems and changes in the data of a Resource are kept in chronological order, readable by people in Data Hub and by Claude through the MCP. This builds on the Log ([DEC-DH-28](../../overview/data-hub.md#dec-dh-28)) and the Anomalies of the Known Behaviour ([DEC-DH-18](../../overview/data-hub.md#dec-dh-18)).

*Note of 2026-10-28: the part for Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)).*

*Note of 2026-12-05: Notes take the place of the Anomalies ([DEC-RC-42](#dec-rc-42), [FR-RC-40](#fr-rc-40)).*

<a id="fr-rc-06"></a>
### FR-RC-06 · Stability

**Status:** Proposed · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta)

Every Resource states its Stability, as metadata of its own: whether its data is still settling, such as event data that closes after a few days, or can change by nature, such as an account name, and from when it is final, for example "stable = D-3".

*Note of 2026-11-07: no longer left out: a Monitor judges a bucket only once the Stability says it is final, so Stability comes in with [Checks and monitoring](08-checks-and-monitoring.md) ([DEC-CM-15](08-checks-and-monitoring.md#dec-cm-15), [FR-CM-11](08-checks-and-monitoring.md#fr-cm-11)). Its term is still [OP-RC-04](#op-rc-04).*

<a id="fr-rc-07"></a>
### FR-RC-07 · The Level on the Resource Card

**Status:** Implemented · **Source:** [REQ-DH-META](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-meta) · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The Resource Card shows the Level of the Resource. Its confidentiality is worked out as a concept first ([OP-PL-01](12-permissions-and-library-cards.md#op-pl-01)).

<a id="fr-rc-08"></a>
### FR-RC-08 · Relationships through an Entity and an identifier

**Status:** Implemented · **Source:** [REQ-DH-RELATIES](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-relaties) · **Screens:** [collection-add-relations](../../design/screens/collection-add-relations.html), [resource-detail](../../design/screens/resource-detail.html)

With every Resource stands which other Resources it can be joined to, and on which field. A relationship is expressed as an Entity and an identifier, as in the Domain Model, not as a table name. The Data Team gives the relationships when it makes a Resource available.

*Note of 2026-10-25: the Data Admin gives them per field when adding the Resource to a Collection ([FR-CO-33](03-collections.md#fr-co-33)).* *Note of 2026-10-26: a relationship is a relation type of the Domain Model towards the identity of an Entity, with the cardinality the type fixes ([DEC-RC-05](#dec-rc-05)); a field that is the identity of the Entity the row is about maps as `is` ([DEC-RC-06](#dec-rc-06)).*

*Note of 2026-10-28, on building it: the Overview names each mapping of the Resource with the Resources the User sees that carry the same identity; Entities found only in the lineage stay with [FR-SR-23](04-stacks-and-resources.md#fr-sr-23).*

<a id="fr-rc-09"></a>
### FR-RC-09 · A new Resource is linked through its Entity

**Status:** Implemented · **Source:** [REQ-DH-RELATIES](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-relaties) · **Screens:** [collection-add-relations](../../design/screens/collection-add-relations.html), [resource-detail](../../design/screens/resource-detail.html)

A new Resource that states its Entity and identifier is linked automatically to every Resource that carries the same Entity.

<a id="fr-rc-10"></a>
### FR-RC-10 · Relationships can be visualised

**Status:** Implemented · **Source:** [REQ-DH-RELATIES](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-relaties) · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The relationships between Resources can be shown as a picture.

<a id="fr-rc-11"></a>
### FR-RC-11 · Model type and Grain

**Status:** Implemented · **Source:** [The Resource Card](../../overview/data-hub.md#the-resource-card) · **Screens:** [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html)

The Resource Card shows the model type and the Grain of the Resource, as dbt has them (`model_type` and `grain` in `meta`), next to its description.

*Note of 2026-10-26: the Grain is now the set of fields that identify each row, with a sentence, derived or given when the Resource is added ([DEC-RC-07](#dec-rc-07)). The `grain` in `meta` of dbt is one of its sources.*

*Note of 2026-10-28: the model type and the Grain are those Data Hub keeps, set by the Data Admin when adding the Resource, never read from `meta` ([DEC-RC-09](#dec-rc-09), [OP-RC-26](#op-rc-26)).*

<a id="fr-rc-12"></a>
### FR-RC-12 · Who published and who confirmed

**Status:** Implemented · **Source:** [The Resource Card](../../overview/data-hub.md#the-resource-card) · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The Resource Card shows who published the Resource and when, and who confirmed it last and when.

<a id="fr-rc-13"></a>
### FR-RC-13 · Since when the data is reliable

**Status:** Implemented · **Source:** [The Resource Card](../../overview/data-hub.md#the-resource-card) · **Screens:** [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html)

The Resource Card shows since when the data of the Resource is reliable. The Owner and the Data Team set it.

*Note of 2026-11-20: what the day means, its why, its first-row form and the field it is read on are [FR-RC-31](#fr-rc-31) and [FR-RC-32](#fr-rc-32) ([DEC-RC-29](#dec-rc-29)); it moves from Known behaviour to the Known Gaps part of the Overview.*

<a id="fr-rc-14"></a>
### FR-RC-14 · Checks and incidents

**Status:** Specified · **Source:** [The Resource Card](../../overview/data-hub.md#the-resource-card) · **Screens:** [resource-detail](../../design/screens/resource-detail.html)

The Resource Card shows the active checks on the Resource and its incidents.

*Note of 2026-11-07: no longer left out of version 1; it comes with [Checks and monitoring](08-checks-and-monitoring.md) ([DEC-CM-13](08-checks-and-monitoring.md#dec-cm-13)), as the Operational Status, a strip of the Findings of the last 30 days and a link to the Log ([FR-CM-28](08-checks-and-monitoring.md#fr-cm-28)). The tile Monitoring in the design is to be drawn again with it.*

<a id="fr-rc-15"></a>
### FR-RC-15 · The Owner and the Data Team edit in place

**Status:** Implemented · **Source:** [DEC-UX-09](../../design/principles.md#dec-ux-09) · **Screens:** [resource-columns-edit](../../design/screens/resource-columns-edit.html), [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html)

The Owner and the Data Team edit what Data Hub keeps about a Resource in place, on its Resource Card: the Business Description of the Resource and of each field, intended use, pitfalls, Known Gaps, Stability, since when the data is reliable, and the key fields and Parameters. What comes from dbt is shown next to it, read-only. Every saved change goes into the Log ([FR-SR-28](04-stacks-and-resources.md#fr-sr-28)).

*Note of 2026-10-28, on building it: Stability is not in v1 ([FR-RC-06](#fr-rc-06)).*

*Note of 2026-11-20: the Resource Card holds no Parameters any more, only Key Fields ([DEC-RC-34](#dec-rc-34)).*

<a id="fr-rc-16"></a>
### FR-RC-16 · A Business Description of every field

**Status:** Implemented · **Source:** [Review of 2026-10-25](../../review/2026-10-25-functional-and-technical-review.md#resources-the-resource-card-and-the-levels) · **Screens:** [resource-columns-edit](../../design/screens/resource-columns-edit.html), [resource-detail](../../design/screens/resource-detail.html)

The Owner and the Data Team can write a Business Description of every field of a Resource, next to its description from dbt, as for the Resource itself ([FR-RC-01](#fr-rc-01)). The description from dbt is never edited in Data Hub ([FR-SR-06](04-stacks-and-resources.md#fr-sr-06)) and never hidden. Every Business Description that is written, changed or removed goes into the Log.

*Note of 2026-10-26: first proposed as an override of the description from dbt; Max decided that the two live side by side ([DEC-RC-01](#dec-rc-01)).*

*Note of 2026-10-28: from Described on: a Resource the Data Team has not described in dbt has no Business Descriptions ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)).*

<a id="fr-rc-17"></a>
### FR-RC-17 · A changed description in dbt is told to the Owner

**Status:** Implemented · **Source:** [Review of 2026-10-25](../../review/2026-10-25-functional-and-technical-review.md#resources-the-resource-card-and-the-levels) · **Screens:** [messages](../../design/screens/messages.html), [resource-columns-edit](../../design/screens/resource-columns-edit.html)

When the description from dbt of a Resource or of one of its fields changes, Data Hub tells the Owner in the Message Centre ([DEC-RC-03](#dec-rc-03)): one Message per Resource and Artifact Set, with every description that changed, its text before and after, and the Business Description next to it when there is one. The Message asks for nothing. A Change to a description further upstream in the lineage describes another table, and stays an entry in the Log ([FR-AR-12](01-artifact-registry.md#fr-ar-12)).

*Note of 2026-10-26: first proposed as a request to review the text that overrides the description; Max decided on a Message without a review.*

*Note of 2026-10-27: the Message ends with a link to the Learning Card that explains it, K3.4 Where definitions live ([FR-LR-38](16-learning.md#fr-lr-38)).*

*Note of 2026-10-28, on building it: the Message [MSG-RES-02](message-catalogue.md#msg-res-02) is kept now and shows in the Message Centre with part 7 of the [build order](../../design/build-order.md); meanwhile Columns, in edit mode, shows the descriptions changed in dbt in the last 30 days with their text before ([TR-SR-13](../technical/04-stacks-and-resources.md#tr-sr-13)).*

<a id="fr-rc-18"></a>
### FR-RC-18 · Both descriptions, wherever a description is used

**Status:** Specified · **Source:** [Review of 2026-10-25](../../review/2026-10-25-functional-and-technical-review.md#resources-the-resource-card-and-the-levels) · **Screens:** [resource-columns-edit](../../design/screens/resource-columns-edit.html), [resource-detail](../../design/screens/resource-detail.html), [resource-edit](../../design/screens/resource-edit.html), [resource-publish](../../design/screens/resource-publish.html), [query](../../design/screens/query.html)

Wherever Data Hub shows or hands over the description of a Resource or of a field, it uses the Business Description and the description from dbt together, each marked with where it comes from; without a Business Description, the description from dbt alone ([DEC-RC-02](#dec-rc-02)). That holds on the Resource Card and its Columns, in search, which covers both ([FR-SR-21](04-stacks-and-resources.md#fr-sr-21)), and for Claude.

<a id="fr-rc-19"></a>
### FR-RC-19 · The Summary of a Resource

**Status:** Implemented · **Source:** Max, 2026-11-04 · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

The Overview of a Resource opens on its Summary: everything Data Hub knows about it on one page, in the order to read it, each part with its weight and a way to the part itself ([DEC-RC-17](#dec-rc-17)). A deprecation comes first; a part with nothing in it is left out. It is the general instruction on the Resource, for people and for Claude, who reads the same Summary ([FR-CL-25](17-claude.md#fr-cl-25)).

<a id="fr-rc-20"></a>
### FR-RC-20 · The Business Description in Markdown

**Status:** Implemented · **Source:** Max, 2026-11-04 · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

The Owner and the Data Team write the Business Description of a Resource in Markdown, in the Markdown editor of Data Hub, next to the description from dbt ([DEC-RC-16](#dec-rc-16)). Data Hub shows it rendered, on the Overview and in the Summary, and hands it to Claude as Markdown. A Business Description written before is read as Markdown too; plain text stays plain text.

<a id="fr-rc-21"></a>
### FR-RC-21 · Known Gaps one by one, with who added them

**Status:** Withdrawn · **Source:** Max, 2026-11-04

*Withdrawn on 2026-12-05: Notes are written one at a time in their place ([FR-RC-41](#fr-rc-41)).*

Every Known Gap of a Resource ([FR-RC-04](#fr-rc-04)) is an item of its own, in plain text, with who added it and when. The Owner and the Data Team add one, change one or remove one at a time, without editing the others; each change goes into the Log. A Known Gap recorded before keeps its text, without anyone who added it.

<a id="fr-rc-22"></a>
### FR-RC-22 · A curated Q&A from the Messages on a Resource

**Status:** Implemented · **Source:** Max, 2026-11-04 · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

The Summary of a Resource ([FR-RC-19](#fr-rc-19)) takes from its Messages ([FR-SR-29](04-stacks-and-resources.md#fr-sr-29)) its curated Q&A, every thread its Owner Unit or the Data Team started or answered in, which stays for good, with its open Signals; and the threads they have not touched yet, as Context ([DEC-RC-18](#dec-rc-18)). Each shows its kind, who wrote it, with the role of the Owner and the Data Team, when, whether it is open or answered, and the answer of the Owner or the Data Team. Reading the whole thread and replying stay in the Messages on the Resource.

<a id="fr-rc-23"></a>
### FR-RC-23 · Intended use and pitfalls are written in Markdown

**Status:** Implemented · **Source:** Max, 2026-11-04 · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

The Owner and the Data Team write the intended use and the pitfalls of a Resource in Markdown, in the Markdown editor of Data Hub, as its Business Description ([FR-RC-20](#fr-rc-20), [DEC-RC-19](#dec-rc-19)). Known behaviour and the Summary show them rendered; Claude reads them as written, in Markdown.

*Note of 2026-12-05: the pitfalls are one text in Markdown again, written in a text box of their own rather than in the Markdown editor ([DEC-RC-37](#dec-rc-37), [FR-RC-48](#fr-rc-48)).*

<a id="fr-rc-24"></a>
### FR-RC-24 · A Known Gap may be narrowed down by a period, fields and rows

**Status:** Withdrawn · **Source:** Max, 2026-11-04 ([DEC-RC-20](#dec-rc-20), [DEC-UX-178](../../design/principles.md#dec-ux-178))

*Withdrawn on 2026-12-05: the scope of a Note takes its place: conditions of the Row filter and the fields it is about ([FR-RC-40](#fr-rc-40), [DEC-RC-44](#dec-rc-44)).*

The Owner Unit and the Data Team can narrow a Known Gap down ([FR-RC-21](#fr-rc-21)), with any of these, combined:

- **Period:** the time it holds for, from and to, inclusive: the time the data covers. One side may be left open, for from the start or until now; not both. A period names no field of its own; which fields the gap concerns is said by Fields, combined with it.
- **Fields:** one or more fields of the Resource that are empty or unreliable where the gap holds.
- **Rows:** the rows it holds for: a field of the Resource and one or more values, typed as they are in the data, or that the field is empty.

Without any of them a gap is free text, as every gap before. Adding or changing the scope of a gap goes into its Log, as a change of the gap ([TR-SR-25](../technical/04-stacks-and-resources.md#tr-sr-25)).

*Note of 2026-11-20: a period is read on the [Date Field](../../definitions.md#date-field) of the Resource ([FR-RC-32](#fr-rc-32)), unless it names another date field ([FR-RC-34](#fr-rc-34)), and may be one day ([FR-RC-33](#fr-rc-33)).*

<a id="fr-rc-25"></a>
### FR-RC-25 · The Summary and Claude read the scope of a Known Gap

**Status:** Withdrawn · **Source:** Max, 2026-11-04 ([DEC-RC-20](#dec-rc-20))

*Withdrawn on 2026-12-05: the Summary and Claude read the Notes in force with their Note Code ([FR-RC-45](#fr-rc-45), [FR-RC-47](#fr-rc-47)).*

The Summary of a Resource ([FR-RC-19](#fr-rc-19)) writes the scope of each Known Gap on a line under it: the period, the fields, and the rows. Claude reads it in the Summary as data, such as `[period: until 2025-02-28; rows: lead_source = partner]`, and in the card with the gap ([FR-CL-25](17-claude.md#fr-cl-25)).

<a id="fr-rc-26"></a>
### FR-RC-26 · Columns marks a field a Known Gap names

**Status:** Withdrawn · **Source:** Max, 2026-11-04 ([DEC-UX-177](../../design/principles.md#dec-ux-177))

*Withdrawn on 2026-12-05: Columns marks each field a Note is on ([FR-RC-45](#fr-rc-45)).*

On the tab Columns, a field that a Known Gap names under Fields ([FR-RC-24](#fr-rc-24)) carries "Known Gap", with the text and scope of the gap on hover and a way to Known Gaps. A field named only by its rows is not marked: they say where the gap holds, not that the field is wanting.

<a id="fr-rc-27"></a>
### FR-RC-27 · A query that reads a Known Gap gets a warning

**Status:** Withdrawn · **Source:** Max, 2026-11-04 ([DEC-RC-20](#dec-rc-20))

*Withdrawn on 2026-12-05: there are no Known Gaps any more; what a query does with the rows of a Note comes later, with flags on the rows ([DEC-RC-38](#dec-rc-38)).*

When a query, a Lens or a Preview reads the period or the rows of a Known Gap of one of its Resources, its Pre-flight says so, with the gap.

*Could, not in v1: set on 2026-11-04, by Max ([DEC-RC-20](#dec-rc-20)).*

<a id="fr-rc-28"></a>
### FR-RC-28 · The Description shows the fields of the model type, and changing the model type

**Status:** Implemented · **Source:** Max, 2026-11-16 ([DEC-RC-22](#dec-rc-22), [DEC-RC-24](#dec-rc-24)) · **Screens:** [collection-add-type](../../design/screens/collection-add-type.html), [resource-overview](../../design/screens/resource-overview.html)

The Description on the Overview of a Resource shows its model type, its Grain and the fields its model type asks for, each by its role and with the field that holds it, such as "Happened at `eventDate`" for an `event`. For a Data Admin it has "Change model type", which opens the steps of adding a Resource from the model type on ([DEC-UX-262](../../design/principles.md#dec-ux-262)); the fields of the old model type are dropped, and the change triggers an EDA-Revalidation.

**Makes easy:** a reader seeing at once which field says when an event happened or what a state is about. **Makes hard:** a model type that changes without its fields, or its EDA, following.

*Note of 2026-11-25: the Grain is changed with a button of its own next to "Change model type", which keeps the model type ([FR-RC-35](#fr-rc-35)).*

*Note of 2026-11-16, on building it: the EDA-Revalidation that a change of model type triggers comes with the [EDA](15-eda.md); until then the change drops the fields of the old model type.*

<a id="fr-rc-29"></a>
### FR-RC-29 · A field of the model type that disappears gives a warning

**Status:** Implemented · **Source:** Max, 2026-11-16 ([DEC-RC-23](#dec-rc-23)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

When a field that holds a role of the model type of a Resource is removed or renamed in dbt, the Resource shows a warning that names the role and the field that held it, and the Data Team gets a Message to choose another field. The Level and the Publication stay as they are. The warning goes once a field holds the role again.

**Makes easy:** noticing at once that an `event` no longer says when it happened. **Makes hard:** a Resource that silently loses what its EDA and its counting rest on.

*Note of 2026-11-16, on building it: the Message to the Data Team is [MSG-RES-09](message-catalogue.md#msg-res-09); the warning is `typeState.gone` of the Resource ([TR-CO-09](../technical/03-collections.md#tr-co-09)).*

*Note of 2026-11-16, on building it: the Message to the Data Team is [MSG-RES-09](message-catalogue.md#msg-res-09).*

<a id="fr-rc-30"></a>
### FR-RC-30 · What is in a field, while it is described

**Status:** Withdrawn · **Source:** Max, 2026-11-17 ([DEC-RC-28](#dec-rc-28))

*Withdrawn on 2026-11-17, before it was built: the look at a field needs its own design ([DEC-RC-28](#dec-rc-28), [OP-RC-29](#op-rc-29)). What follows is the first proposal, kept as the starting point.*

While a field is described, Data Hub shows what is in it. For every field: how many different values it holds and the share of rows where it is empty. For a text field: the values that come most often, each with its share, and every value when there are 20 or fewer. For a number or a date: the lowest and the highest. It reads only that field, over the last 30 days of the partition when the Resource has one, with approximate counts, and it stays under the first threshold of the Pre-flight, 100 MB: a field that would read more says so and is not looked at. It runs as the User who looks, within what they may see, and keeps nothing: the next look reads again. In the web app it shows on a click, "What's in it?", next to a field on the Columns tab while editing; in Claude, Claude looks at each field it describes in the Owner Journey and shows it in the window of the step, beside the description from dbt and its proposal.

**Makes easy:** describing a code field from the values that are really in it, and noticing a field that is half empty before writing what it means. **Makes hard:** describing a field nobody looked at, and a look that costs more than a glance.

<a id="fr-rc-31"></a>
### FR-RC-31 · Reliable Since: a later day with why, or from its first row

**Status:** Implemented · **Source:** Max, 2026-11-20 ([DEC-RC-29](#dec-rc-29), [DEC-UX-296](../../design/principles.md#dec-ux-296)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html), [owner-journey](../../design/screens/owner-journey.html), [resource-publish](../../design/screens/resource-publish.html), [mcp-resource-publish](../../design/screens/mcp-resource-publish.html)

The Owner Unit and the Data Team set the [Reliable Since](../../definitions.md#reliable-since) of a Resource in one of two ways: **from its first row**, or **from a later day**, with why not earlier, which is required. Until one of them is chosen, it is not set: empty, which is never read as from its first row, and nothing is chosen for them; Data Hub keeps which of the two was chosen. It shows on the Known Gaps part of the Overview, in a tile of its own above the gaps: its day, or "From its first row" with the day of that row; the Date Field it is read on; why not earlier; who set it and when; and the time of its data as a line, from its first row to today, the time before Reliable Since shaded; the line draws no Known Gaps ([OP-RC-31](#op-rc-31)). The Summary, the publication and Claude read it with its why and its Date Field. Setting or changing it goes into the Log. It is required to publish, as a step of its own ([DEC-MR-18](06-maturity-and-release.md#dec-mr-18)).

**Makes easy:** knowing from which day a trend or a comparison may start, and why not earlier, without asking. **Makes hard:** a bare date nobody can explain, and comparing with a start-up period that was never complete.

<a id="fr-rc-32"></a>
### FR-RC-32 · The Date Field of a Resource, from its table type

**Status:** Implemented · **Source:** Max, 2026-11-20 ([DEC-RC-29](#dec-rc-29)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html), [owner-journey](../../design/screens/owner-journey.html)

A Resource has one [Date Field](../../definitions.md#date-field), a field of type DATE, DATETIME or TIMESTAMP, which its Reliable Since is read on. Data Hub takes it from its table type: the field of the role happened at of an `event`, occurred at of a `fact`, period of an `aggregate`; for a `state`, its created at or its updated at, which the Owner picks. For a `dimension`, another table type, or while no table type is recorded, the Owner chooses one of its date fields ([OP-RC-30](#op-rc-30)). The Owner Unit and the Data Team may choose another date field than its table type gives; Data Hub then warns, where it is chosen and on the tile of Reliable Since, that it is unusual for its table type and what it changes: Reliable Since then says when a row was made, not the time it counts. The warning also shows when the table type is changed later, or its field goes.

**Makes easy:** one answer to "from which date on?", taken from what the Data Team recorded. **Makes hard:** a Reliable Since read on a load date by accident.

<a id="fr-rc-33"></a>
### FR-RC-33 · A Known Gap of one day

**Status:** Withdrawn · **Source:** Max, 2026-11-20 ([DEC-RC-30](#dec-rc-30))

*Withdrawn on 2026-12-05: a Note of one day has the condition is on a date field ([FR-RC-38](#fr-rc-38), [FR-RC-40](#fr-rc-40)).*

The period of a Known Gap ([FR-RC-24](#fr-rc-24)) is one day or a period. One day is entered as one date, right behind the choice, and reads "on 14 Sep 2025" on the chip, in the Summary and in Claude; a period has From and until right behind it; it is kept as a period whose from and to are that day, so that everything that reads a period reads it unchanged. A period keeps its two sides, one of them open if need be. Claude's `add_known_gap` and `change_known_gap` take one day as a period with both sides the same.

**Makes easy:** writing down the one day an export failed, with one date. **Makes hard:** typing the same date twice, and a one-day gap that reads like a range.

<a id="fr-rc-34"></a>
### FR-RC-34 · The period of a Known Gap names its date field

**Status:** Withdrawn · **Source:** Max, 2026-11-20 ([DEC-RC-31](#dec-rc-31))

*Withdrawn on 2026-12-05: every condition of a Note names its field, a date field included ([FR-RC-40](#fr-rc-40)).*

The period of a Known Gap ([FR-RC-24](#fr-rc-24)) may name one date field of the Resource it holds on, a field of type DATE, DATETIME or TIMESTAMP. It is optional: the form offers "The Date Field of the Resource" first, which names none, and the gap then follows the [Date Field](../../definitions.md#date-field), also when it changes; every gap written before keeps following it. A gap that names another field says so on its chip, "on `loaded_at`", in the Summary and in Claude, as `[period: 2026-10-21 on loaded_at]`; one that follows the Date Field adds nothing. Claude's `add_known_gap` and `change_known_gap` take the field as an optional `dateField`. When the field leaves the Resource, the gap shows so, as for a field it names ([EC-RC-01](#ec-rc-01)).

**Makes easy:** writing down a gap about the day rows were loaded, on a table that counts by week. **Makes hard:** a period that silently reads on another time than its author meant, and a default that looks like a choice.

<a id="fr-rc-35"></a>
### FR-RC-35 · The Grain is changed from wherever it shows

**Status:** Implemented · **Source:** Max, 2026-11-25 ([DEC-RC-35](#dec-rc-35)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html), [collection-add-grain](../../design/screens/collection-add-grain.html), [collection-add-relations](../../design/screens/collection-add-relations.html)

Who may set the Grain and the model type of a Resource, a Data Admin today ([DEC-CO-22](03-collections.md#dec-co-22)), always has a button to change its Grain and the mappings of its fields where they show: in the head of what one row is on its Description, next to "Change model type"; in the head of Entities; and on Columns, where "Edit relations" is today ([DEC-UX-107](../../design/principles.md#dec-ux-107)). Each opens the steps of adding a Resource on Grain and storage, with the model type it has kept, so that Next leads on without choosing another type; Fields and relations follows, and the earlier step Model type stays one click back. Nobody else sees the button. It reads "Edit Grain and relations" ([DEC-UX-341](../../design/principles.md#dec-ux-341)).

**Makes easy:** correcting a Grain that turns out wrong, from the place where it is read. **Makes hard:** changing the model type to reach the Grain and back, and a Grain changed by someone who may not set it.

*Raised in #datahub_feedback on 2026-11-25: [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1795616617706439).*

<a id="fr-rc-36"></a>
### FR-RC-36 · Pitfalls are items, each with who added it

**Status:** Withdrawn · **Source:** Max, 2026-12-02 ([DEC-RC-36](#dec-rc-36), [DEC-ED-38](15-eda.md#dec-ed-38))

*Withdrawn on 2026-12-05: the pitfalls are one text in Markdown again ([FR-RC-48](#fr-rc-48)); what the EDA recorded is a Note ([FR-RC-49](#fr-rc-49)).*

The Owner Unit and the Data Team add, change and remove the pitfalls of a Resource one at a time, as its Known Gaps ([FR-RC-21](#fr-rc-21)). A pitfall is a text in inline Markdown, without a period, fields or rows ([DEC-ED-41](15-eda.md#dec-ed-41)), with who added it and when. Known Behaviour shows them as a list across its width, each item with its text rendered and who added it; the Summary and Claude read them as a list. A Known Gap or a pitfall recorded from a result of the EDA keeps the EDA-Probe and the field it came from and says so on the line of who added it, "From the EDA: " with the EDA-Probe and the field, a link to it; one recorded as A problem carries the chip Issue before its text ([DEC-UX-384](../../design/principles.md#dec-ux-384)). It drops from the Resource Card when its result is read as Expected afterwards; what was recorded without the EDA never does ([DEC-ED-40](15-eda.md#dec-ed-40)). Publication asks for at least one pitfall, or who said there are none, as before ([DEC-MR-16](06-maturity-and-release.md#dec-mr-16)).

**Makes easy:** adding one pitfall without rewriting the others, and seeing which came from the EDA and which are issues. **Makes hard:** an issue found by the EDA that quietly disappears, or a pitfall that holds rows.

<a id="fr-rc-37"></a>
### FR-RC-37 · The Row filter picks rows with conditions on one line each

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-44](#dec-rc-44), [DEC-UX-422](../../design/principles.md#dec-ux-422)) · **Screens:** [row-filter](../../design/screens/row-filter.html)

The Row filter is the one component that picks the rows of a Resource, for the scope of a Note and anything else that picks rows ([DEC-RC-44](#dec-rc-44)). Each condition reads as a sentence on one line: a field, how, and the value, then an ⓘ where there is something to know and a × at its end; the conditions are joined by and, without grouping, and without a condition it holds on every row. A new condition is filled in the order it reads: the list of fields opens, then the list of how, then the value takes the focus, or its list opens for true or false. The list of fields holds every field of the Resource in its order, with its type and Business Description, the [Date Field](../../definitions.md#date-field) marked, and a search from seven fields on; a field with no one value to compare, an `ARRAY`, `STRUCT`, `JSON`, `BYTES` or `GEOGRAPHY`, is greyed with why. A day is typed day first or chosen in the calendar behind its icon; a text or number is typed, a number with a point or a comma; a list is typed as chips on the line, Enter or a comma after each and Backspace taking the last off. Changing the field keeps the operator its new type allows, or else takes the first that fits it, and keeps the value only when it is of the same kind. What is missing or wrong is marked on its part, with one line under the condition that says what it still needs, once it was left or at Save; the filter is complete only when every condition is.

**Makes easy:** picking rows the way the condition is read aloud, and seeing at once what a condition still needs. **Makes hard:** a condition on a field that cannot be compared, a value of the wrong kind, and saving a condition that is half filled in.

<a id="fr-rc-38"></a>
### FR-RC-38 · The operators of a field follow its data type

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-44](#dec-rc-44), [DEC-UX-422](../../design/principles.md#dec-ux-422)) · **Screens:** [row-filter](../../design/screens/row-filter.html)

The data type of a field limits its operators, as in the table of the screen: a `STRING` has is, is not, is one of, is none of, contains, is null and is not null; an `INT64` every comparison, between, is one of and is none of; a `NUMERIC` or `BIGNUMERIC` the same without the lists; a `FLOAT64` less, more and between, without is, is not or lists, as its last digits are not to be trusted; a `BOOL` is true or false; a `DATE`, `DATETIME` or `TIMESTAMP` every comparison and between, without lists; each of them also has is null and is not null. In the line an operator reads as words in the language of its type, such as is before or is from … until; in its list with its symbol in front, as a query writes it. Contains reads upper and lower case alike; between includes both ends; is not and is none of leave out the rows without a value, as a query does, and their ⓘ says so. A `DATETIME` or `TIMESTAMP` is compared on its day, a `TIMESTAMP` in Brussels time, and its ⓘ says so.

**Makes easy:** a comparison that means the same in the filter as in a query. **Makes hard:** a comparison that cannot be trusted, such as is on a `FLOAT64`, and rows without a value that drop out unnoticed.

<a id="fr-rc-39"></a>
### FR-RC-39 · The Row filter is read back in words, short and as a query, and kept as it was given

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-44](#dec-rc-44), [DEC-UX-422](../../design/principles.md#dec-ux-422)) · **Screens:** [row-filter](../../design/screens/row-filter.html)

A Row filter is read back in four forms, each from the same conditions: in words, "the rows where `week_start` is from 2 Mar 2026 until 15 Mar 2026 and `lead_source` is null", built from parts in the language of the User, with names and values as they are; short, as one chip per condition with its symbol, for a row of a table; as the condition of a query, with every value as a named parameter of BigQuery and never written into the SQL; and as it is kept, a field, an operator and its values per condition. A condition that is not complete is read as far as it goes, and is left out of the query. A condition on a field that is no longer in the Resource says so, "… is no longer a field of this Resource", and keeps what it holds; a Note in force that holds it is removed by Data Hub ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425)).

**Makes easy:** reading what a filter picks without knowing SQL, and running the very same condition in a query. **Makes hard:** a value pasted into SQL, and a read-back that says something else than what is kept.

<a id="fr-rc-40"></a>
### FR-RC-40 · A Note holds a type, a title, a scope and where it came from

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-37](#dec-rc-37) to [DEC-RC-39](#dec-rc-39), [DEC-RC-41](#dec-rc-41), [DEC-RC-44](#dec-rc-44), [DEC-UX-423](../../design/principles.md#dec-ux-423))

A [Note](../../definitions.md#note) of a Resource has a type, an Observation, a Gap or an Issue, which it keeps for good; a title of one line, of 1 to 200 characters; a body in Markdown of at most 10,000 characters, which may be left out; and a scope: the conditions of the Row filter on the rows it holds on ([FR-RC-37](#fr-rc-37)), at most 20, joined by and, and the fields it is about, at most 50. Every field it names is a field of the Resource; one it named before stays allowed once its field has left the Resource, so that the rest of the Note can still be changed: a field it is about stays as it is, and a Note in force with a condition on such a field is removed by Data Hub ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425)). It keeps where it came from: the web app, Claude, or the EDA with the EDA-Probe, the field or the table as a whole, and the run; the Signal on the same Resource it is linked to, if any; who wrote it and when; and who changed it last. Its [Note Code](../../definitions.md#note-code) is the prefix of its type and a number counted across Data Hub, given once and never reused ([DEC-RC-39](#dec-rc-39)).

**Makes easy:** a Note whose rows a query can pick, found again by its code. **Makes hard:** a scope in free SQL or on a field the Resource does not have, and a code that points at something else tomorrow.

<a id="fr-rc-41"></a>
### FR-RC-41 · Notes are written one at a time, by the Owner Unit and the Data Team

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-41](#dec-rc-41), [DEC-UX-423](../../design/principles.md#dec-ux-423)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

Who may describe the Notes of a Resource, its Owner Unit and the Data Team, adds a Note, changes its title, body and scope, and takes a step of its status, one Note at a time, without touching the others; Claude does the same for them ([FR-RC-47](#fr-rc-47)). A new Note starts open, an Observation without a status. Its type, where it came from and who wrote it stay as they were written: a Note that turns out to be of another kind is closed or removed, and a new one is added. Any other User who sees the Resource writes a Signal or a Remark, as before. In the web app a Note is written in its sheet ([FR-RC-52](#fr-rc-52)), which shows who may not write Notes no action and points them to a Remark or a Signal.

**Makes easy:** writing one Note without rewriting the others. **Makes hard:** a Note that changes kind under its code, and a Note written by someone who does not answer for the Resource.

<a id="fr-rc-42"></a>
### FR-RC-42 · Notes are listed with the filters of the Notes table, and one opens by its Note Code

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-39](#dec-rc-39), [DEC-RC-42](#dec-rc-42), [DEC-UX-423](../../design/principles.md#dec-ux-423))

Whoever sees a Resource lists its Notes with the filters of the Notes table: words of their code, title or body, upper and lower case alike; their types; in force, the history (fixed, closed and removed) or all, in force when left out; a field, which a Note is on when it is about it or one of its conditions names it; and where they came from, the web app, Claude, the EDA or one EDA-Probe. They come in force first, then Issues, Gaps and Observations, the newest first, with how many of each type pass the other filters. A Note opens by its Note Code, in any case and with any prefix, as it is now ([DEC-RC-39](#dec-rc-39)): with the Resource it is on, the condition of a query of its rows, every value a parameter, its history from the Log, and whether the User may write it.

**Makes easy:** the same Notes in the same order wherever they are listed, and a code in an old message that opens the Note as it is today. **Makes hard:** a Note out of sight because it is on a field through one of its conditions only.

<a id="fr-rc-43"></a>
### FR-RC-43 · The status of a Note moves by its steps

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-40](#dec-rc-40), [DEC-UX-423](../../design/principles.md#dec-ux-423))

The status of a Note follows its type ([DEC-RC-40](#dec-rc-40)) and moves only by a step that fits it now: an open Issue, Mark fixed or Won't fix; an open Gap, Close it; a fixed or won't fix Issue and a closed Gap, Open again; an Observation and a removed Note, none. A step that does not fit is refused, saying why. In force are every Observation, every open Gap and every Issue that is open or won't be fixed, unless it was removed.

**Makes easy:** ending an Issue once it is fixed, and keeping it as history. **Makes hard:** a Gap marked fixed, an Observation closed, and an Issue that quietly stops counting.

<a id="fr-rc-44"></a>
### FR-RC-44 · A Note is removed, never deleted

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-39](#dec-rc-39), [DEC-RC-45](#dec-rc-45), [DEC-UX-423](../../design/principles.md#dec-ux-423))

A removed Note stays as it was, with who removed it and when, in the history; its code stays taken for good. It is no longer in force, and takes no change and no step. Notes never drop by themselves: not when a result of the EDA is marked Seen, not when a field is taken out of an EDA-Probe, and not when a field they are only about leaves the Resource. The one exception is a Note in force with a condition on a field that left the Resource: Data Hub removes it, kept in the history as any removed Note ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425)).

**Makes easy:** finding out later what was known, and since when. **Makes hard:** knowledge that disappears without anyone deciding so.

<a id="fr-rc-45"></a>
### FR-RC-45 · The Resource Card carries its Notes in force

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-42](#dec-rc-42), [DEC-UX-423](../../design/principles.md#dec-ux-423)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

The Resource Card gives its Notes in force, in the order of the Notes table ([FR-RC-42](#fr-rc-42)). [Known Behaviour](../../definitions.md#known-behaviour) is the intended use, the pitfalls and the Notes. In the web app, the part of the Overview where the Known Gaps were is named Notes, with how many are in force on its tab: under Reliable Since it holds the Notes table ([FR-RC-51](#fr-rc-51)), which starts without a filter on every Note in force and finds the others in its history. The Summary lists them in its part "Reliable since, Notes", each as its Note Code chip with its title; Columns shows on each field the chip of every Note in force on it; a chip opens the Note in its sheet ([FR-RC-50](#fr-rc-50)). The Publish sheet reads them back with their chips, which open nothing there, as it is a sheet itself. The Owner Journey counts them for its advised step ([DEC-MR-22](06-maturity-and-release.md#dec-mr-22)), and a cell of the EDA takes its colour from them ([FR-ED-33](15-eda.md#fr-ed-33)).

**Makes easy:** reading what is known about its rows before trusting a result, wherever the Resource is read. **Makes hard:** a Note that only shows where it was written.

<a id="fr-rc-46"></a>
### FR-RC-46 · Every write of a Note goes into the Log of its Resource

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-37](#dec-rc-37), [DEC-UX-423](../../design/principles.md#dec-ux-423))

Adding a Note, changing it, each step of its status and removing it go into the Log of its Resource by whoever did it, with its Note Code and title ([Log catalogue](log-catalogue.md)): `NTE-001` added, saying when it was written through Claude or from the EDA; `NTE-002` changed; `NTE-003` marked fixed; `NTE-004` won't fix; `NTE-005` closed; `NTE-006` opened again; `NTE-007` removed; `NTE-008`, made with the move to Notes ([FR-RC-49](#fr-rc-49)); and `NTE-009`, removed by Data Hub as a field of its conditions left the Resource ([FR-RC-54](#fr-rc-54)), with the fields named. The history of a Note is its entries. A change that changes nothing is not logged.

**Makes easy:** seeing who wrote and changed what is known. **Makes hard:** a Note changed without a trace.

<a id="fr-rc-47"></a>
### FR-RC-47 · Claude reads and writes Notes for its User

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-41](#dec-rc-41), [DEC-CL-20](17-claude.md#dec-cl-20))

Through the MCP, Claude lists the Notes of a Resource with the filters of the table and opens one by its Note Code, for whoever sees it ([FR-RC-42](#fr-rc-42)); and for who may write them it adds one, changes one, takes a step of its status and removes one, one Note at a time, as Claude, in English, through the same routes as the web app ([FR-CL-43](17-claude.md#fr-cl-43)). It shows the User what it will write first and writes once they agree, passing what it showed, so that a change a colleague made meanwhile is refused ([EC-CL-03](17-claude.md#ec-cl-03)). `get_resource` and the Summary give the Notes in force, one line each with their Note Code; the pitfalls are written as one text with the rest of the card ([FR-RC-48](#fr-rc-48)). The tools for Known Gaps and pitfalls one at a time are gone ([FR-CL-34](17-claude.md#fr-cl-34)).

**Makes easy:** asking Claude what is known about a field, and having it written down as a Note with its scope. **Makes hard:** Claude writing a Note the User did not see, or over a colleague's change.

<a id="fr-rc-48"></a>
### FR-RC-48 · The pitfalls are one text in Markdown again

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-37](#dec-rc-37), [DEC-RC-45](#dec-rc-45))

The pitfalls of a Resource are one text in Markdown, of at most 4000 characters, as before they became items ([FR-RC-36](#fr-rc-36)). Known Behaviour shows it rendered across its width, with a pencil for who may describe the pitfalls; they write it in a text box, from the line at the bottom or the pencil, and save it with the card, each change in the Log as `RES-005`. The Summary, the Publish sheet and Claude read it as written. Publication asks for it, or for who said there are none ([DEC-MR-16](06-maturity-and-release.md#dec-mr-16)). What holds for some rows or fields only is a Note.

**Makes easy:** writing the pitfalls as a reader needs them, in one go. **Makes hard:** a pitfall that names rows, which is a Note.

<a id="fr-rc-49"></a>
### FR-RC-49 · The move to Notes keeps what was known

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-43](#dec-rc-43), [DEC-RC-45](#dec-rc-45))

The move to Notes runs once, on every Resource. Its pitfall items not recorded from the EDA become its one text, in the order they were added, joined by a blank line, each as written. Each Known Gap becomes a Gap, open, written in the web app, with who added it and when: its first line its title, cut at 200 characters, and the whole text its body when it holds more; its period a condition on the date field it names, else on the Date Field of the Resource, between both days or from or until one; its rows a condition is, is one of, or is null; its fields the fields it is about. A period without any date field to hold on stays in its body, in words. A Known Gap or a pitfall recorded from the EDA keeps that EDA-Probe and field as its origin, without a run, which was not kept: one recorded as an issue becomes an Issue, open, linked to the Signal sent with it; a Known Gap otherwise a Gap, and a pitfall otherwise an Observation. Each Note made goes into the Log as `NTE-008`. Of the readings of the EDA, Expected becomes Seen and Known and A problem go ([FR-ED-32](15-eda.md#fr-ed-32)).

**Makes easy:** starting with Notes without losing a Known Gap, its scope or who wrote it. **Makes hard:** a move that changes what was written, or loses where it came from.

<a id="fr-rc-50"></a>
### FR-RC-50 · A Note Code shows as its chip, which opens the Note

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-UX-423](../../design/principles.md#dec-ux-423), [DEC-UX-416](../../design/principles.md#dec-ux-416)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

Wherever the web app names a Note, it shows its Note Code as a chip, in the look of its type: an Issue red with a filled warning, a Gap slate with a dashed circle, an Observation grey with an eye. A Note no longer in force, a fixed Issue, a closed Gap or a removed Note, is muted and struck through. On a hover the chip says the type, the status and the title of the Note; a click opens the Note in its sheet ([FR-RC-52](#fr-rc-52)) over whatever page is open, and the sheet copies its code. A Note Code written in a text that is read, the body of a Note or another text in Markdown, and a Message written by a User, shows as the same chip once the Note is read; a code of a Note that does not exist, or that the User may not see, stays the text it is, the same for both ([DEC-UX-32](../../design/principles.md#dec-ux-32)). While a text is written, a code stays its code ([DEC-UX-416](../../design/principles.md#dec-ux-416)).

**Makes easy:** seeing at a glance what a Note is and whether it still holds, and opening it from wherever it is named. **Makes hard:** a closed Note that looks as if it still holds, and a code that tells whether a Note the User may not see exists.

<a id="fr-rc-51"></a>
### FR-RC-51 · One Notes table lists Notes, with its filters folded under one button

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-42](#dec-rc-42), [DEC-UX-423](../../design/principles.md#dec-ux-423), [OP-UX-156](../../design/principles.md#op-ux-156)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

The web app lists Notes in one Notes table, the same component wherever they are listed. Above it, on the left, what it lists and how many; on the right Add a Note, for who may write Notes ([FR-RC-41](#fr-rc-41)), and Filter, with a badge of how many filters are set. Filter folds open a form with everything a Note is filtered on ([FR-RC-42](#fr-rc-42)): words or a code; its kinds, each with how many pass the other filters; In force, History or All; a field; and where it came from, the web app, Claude, the EDA or one EDA-Probe. Each choice applies at once; at its foot, Clear the filters, Back to the start where it started with filters of its own, and how many of its Notes it shows. In force, where it starts, counts as no filter. Its columns are the Note Code chip ([FR-RC-50](#fr-rc-50)); the title, with one short chip per condition of its rows ([FR-RC-39](#fr-rc-39)); what it is about; where it came from, with who and when; and the status. A row opens the Note in its sheet ([FR-RC-52](#fr-rc-52)). It starts without a filter, on every Note in force, as on the Resource Card ([FR-RC-45](#fr-rc-45)), or with the filters it is given, such as the field and the EDA-Probe of an EDA cell; with nothing to show it says so, with Add a Note. Who may not write Notes is pointed under it to a Remark or a Signal.

**Makes easy:** finding a Note by what it says, where it holds or where it came from, the same way on every page. **Makes hard:** a filter that stays set without showing it, and a list of Notes that orders or counts them otherwise.

<a id="fr-rc-52"></a>
### FR-RC-52 · A Note is read, written and changed in its sheet

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-UX-423](../../design/principles.md#dec-ux-423), [DEC-UX-414](../../design/principles.md#dec-ux-414), [DEC-UX-415](../../design/principles.md#dec-ux-415), [DEC-UX-386](../../design/principles.md#dec-ux-386)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

A Note opens in its sheet, the wide one, over whatever page is open. Read, it shows its title; its chip with its type and status, and Copy the code; its explanation, with every Note Code in it as its chip ([FR-RC-50](#fr-rc-50)); where it holds, as its sentence ([FR-RC-53](#fr-rc-53)); where it came from, with the result of the EDA it was written on as a link; and its history from the Log ([FR-RC-46](#fr-rc-46)). At its foot, for who may write Notes ([FR-RC-41](#fr-rc-41)): Remove, the steps its status takes now ([FR-RC-43](#fr-rc-43)) and Change. Anyone else is pointed to a Remark or a Signal, and a removed Note shows no action. Written, the kind comes first, as three cards with none chosen, and is fixed once the Note is saved; the status shows only when a Note is changed, as a new Note starts open; then a title of one line, the explanation in the Markdown editor, where it holds with the scope builder ([FR-RC-53](#fr-rc-53)), and where it came from. Save waits for a kind, a title and conditions that are complete, and says what it still waits for. Remove asks first, in the alert box, and says that the Note stays in the history and its code is taken for good ([FR-RC-44](#fr-rc-44)). A code that opens no Note says so in one line, the same whether the Note does not exist or is not shared with the User ([DEC-UX-32](../../design/principles.md#dec-ux-32)).

**Makes easy:** reading a Note as a whole, and writing one with its kind, its rows and its fields in one place. **Makes hard:** a Note saved without a kind or a title, a Note that changes kind, and a Note removed by a slip.

<a id="fr-rc-53"></a>
### FR-RC-53 · Where a Note holds is built with the Row filter and read as one sentence

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-RC-38](#dec-rc-38), [DEC-RC-44](#dec-rc-44), [DEC-UX-423](../../design/principles.md#dec-ux-423)) · **Screens:** [notes-components](../../design/screens/notes-components.html)

Where a Note holds is written in two parts: which rows, with the Row filter ([FR-RC-37](#fr-rc-37)), every row without a condition; and about which fields, as chips, each taken off with its ×, and added with "+ a field", those rows as a whole without one. It is read as one sentence, "Holds on the rows where … and …; about …", from the read-back in words of the Row filter ([FR-RC-39](#fr-rc-39)), with the condition of a query it becomes folded under it, "As the condition of a query", for everyone. A condition the Note held before on a field that has left the Resource is kept, and the rest of the Note can still be saved ([FR-RC-40](#fr-rc-40)), until Data Hub removes the Note at the next run of its Resource ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425)).

**Makes easy:** saying which rows and fields a Note is about without writing SQL, and reading it back in one sentence. **Makes hard:** a scope that reads otherwise than it picks rows, and a Note that cannot be saved because a field left the Resource.

<a id="fr-rc-54"></a>
### FR-RC-54 · A Note on a field that left its Resource is removed by Data Hub

**Status:** Implemented · **Source:** Max, 2026-12-05 ([DEC-UX-425](../../design/principles.md#dec-ux-425))

When a new Current Version no longer gives a field that a condition of a Note in force names, Data Hub removes that Note itself, in the same run. It is removed as a person removes one, kept in the history with its code taken for good ([FR-RC-44](#fr-rc-44)), but by Data Hub, with the fields that left named: in the Log as `NTE-009` ([FR-RC-46](#fr-rc-46)), and in its history in the sheet as "Removed by Data Hub, as `lead_source` left the Resource" ([FR-RC-52](#fr-rc-52)). A field counts as left when the Resource does not have it now, so a Note that already held a condition on such a field, as the move to Notes may have made, is removed at the next run too. The Owner Unit of a Resource in a Collection gets one Message per run that removed Notes, naming each Note by its Note Code and title with the fields that left ([MSG-RES-14](message-catalogue.md#msg-res-14)). A field a Note is only about, a Note no longer in force and a Note already removed stay as they are. A removed Note is never opened again: a Note that still holds, as on a field that was renamed, is written anew.

*Note of 2026-12-06: a run that gives the Resource no field at all removes none of its Notes ([EC-RC-02](#ec-rc-02)).*

**Makes easy:** trusting that a Note in force picks rows a query can still pick, and hearing at once which Notes went and why. **Makes hard:** a Note in force whose condition no query can run, and a Note that disappears without saying which field took it.

<a id="fr-rc-55"></a>
### FR-RC-55 · The Owner Unit and the Data Team hide and show the fields of a Resource, on Columns

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-46](#dec-rc-46)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

Columns shows the Owner Unit and the Data Team every field of a Resource, each with a switch "Visible to colleagues". A [Hidden Field](../../definitions.md#hidden-field) is shown greyed, its switch saying Hidden; a field that cannot be hidden has its switch locked, with the reason ([FR-RC-58](#fr-rc-58)). Above the table: how many fields colleagues see, such as "9 of 23 fields visible to colleagues", a filter All, Visible and Hidden, and "Show all" and "Hide all", which leave the locked fields as they are. A switch saves at once and writes into the Log of the Resource who hid or showed which fields; showing a field again undoes hiding it. Hiding a field that others read asks first ([FR-RC-60](#fr-rc-60)).

**Makes easy:** deciding, in the list where each field is described, which fields colleagues get, and undoing it. **Makes hard:** a field that means nothing, always empty or only technical, confusing readers and Claude; and hiding a field without a trace of who did it.

<a id="fr-rc-56"></a>
### FR-RC-56 · A Hidden Field does not exist for any other User

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-46](#dec-rc-46))

For every User outside the Owner Unit and the Data Team, Data Hub leaves a [Hidden Field](../../definitions.md#hidden-field) out everywhere: Columns, the Summary and its fields, a Note that names it ([EC-RC-03](#ec-rc-03)), the Log Entries that name it, search, the Preview, the SQL editor and what it suggests and explains, a query and its Pre-flight, a Lens, the EDA and Claude. A `select *` reads the visible fields only. A query that names a Hidden Field gets what BigQuery says of a column that does not exist; a query of theirs that read it before is Broken ([FR-RC-60](#fr-rc-60)).

**Makes easy:** a colleague and their Claude reading only the fields the Owner stands behind. **Makes hard:** a Hidden Field coming back in through a side door: the Preview, a `select *`, a Lens, the Log or Claude.

<a id="fr-rc-57"></a>
### FR-RC-57 · A new Resource starts with its fields hidden, and so does a field dbt adds

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-48](#dec-rc-48))

A Resource new to Data Hub starts with every field hidden except those that cannot be hidden ([FR-RC-58](#fr-rc-58)), and a field that dbt adds to a Resource later arrives hidden. On a published Resource the Owner is told in the Message about the change, [MSG-RES-03](message-catalogue.md#msg-res-03), which names the fields added as hidden, with the way to Columns. At the move, a published Resource keeps every field visible, and one not published yet keeps its Key Fields and the fields that cannot be hidden visible and hides the others.

**Makes easy:** reaching colleagues only with the fields an Owner looked at. **Makes hard:** a field reaching colleagues because nobody looked, also when dbt adds one after the Publication.

<a id="fr-rc-58"></a>
### FR-RC-58 · The fields a Resource stands on, and its Key Fields, stay visible

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-47](#dec-rc-47)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

The switch of a field that a Resource stands on is locked, with the reason: "Partition column", "In the Grain", "Date Field", its role in the model type, such as "When it happened", or "Mapped to" its Entity and identifier. When a Data Admin gives a hidden field such a role, or the Owner makes it the Date Field, it is shown, and the Log says why; a field that loses its role stays visible. Choosing a hidden field as a Key Field shows it, which the line says. Hiding a Key Field first says that it stops being one, and takes its mark away once confirmed.

**Makes easy:** a colleague always reading what one row is and filtering on the partition column. **Makes hard:** a Resource whose Grain, partition column or Key Fields a colleague cannot read.

<a id="fr-rc-59"></a>
### FR-RC-59 · A query that reads a Hidden Field does not become a Lens

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-50](#dec-rc-50)) · **Screens:** [query](../../design/screens/query.html)

For the Owner Unit and the Data Team, the Pre-flight of a query finds the Hidden Fields it reads, and a line under its question names them: "Reads `language`, hidden for colleagues: this query cannot become a Lens.", with a link to Columns of the Resource. "Make it a lens" and "Update the Lens" are greyed and name the same fields on a hover, as for a Resource that is not published yet ([DEC-LE-22](09-lenses.md#dec-le-22)). A Lens runs on the visible fields of its Resources only, also for its Owner Unit, and the check of what one run reads, when it is made, measures that.

**Makes easy:** knowing while writing a query that it cannot become a Lens, and why. **Makes hard:** a Lens as a side door to a Hidden Field.

<a id="fr-rc-60"></a>
### FR-RC-60 · Hiding a field that others read asks first, then breaks what reads it

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-49](#dec-rc-49)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html)

Before a field is hidden, Data Hub says, in place, which Lenses name it in their SQL and how many queries of other Users that ran in the last 90 days name it, with "Hide anyway" and "Cancel"; with none, the field is hidden at once. Once it is hidden, those Lenses and queries are Broken ([FR-SR-53](04-stacks-and-resources.md#fr-sr-53), [FR-LE-17](09-lenses.md#fr-le-17)): their Owners get the Message of Broken, which says that the Owner Unit hid the field, and when. They work again by themselves once the field is shown again.

**Makes easy:** hiding a field knowing what it breaks, and putting it right by showing it again. **Makes hard:** breaking the work of colleagues without a word.

<a id="fr-rc-61"></a>
### FR-RC-61 · The EDA leaves Hidden Fields out

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-51](#dec-rc-51))

"Add probe" offers no Hidden Field, and the EDA-Setup counts its needed EDA-Probes on the visible fields only, the Key Fields among them ([DEC-ED-07](15-eda.md#dec-ed-07)). The result of an EDA-Probe on a field hidden later stays out of the EDA while the field is hidden, also for the Owner Unit and the Data Team; Data Hub keeps it, and shows it again once the field is shown. A Note made from it follows [EC-RC-03](#ec-rc-03).

**Makes easy:** an EDA that explores the fields colleagues read, no more. **Makes hard:** spending an EDA on a field nobody will read, and showing colleagues a result about a field they cannot see.

<a id="fr-rc-62"></a>
### FR-RC-62 · Claude shows the Owner which fields are hidden, and leaves them out for others

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-46](#dec-rc-46)) · **Screens:** [mcp-fields](../../design/screens/mcp-fields.html)

For every other User, Claude reads a Resource as Data Hub shows it to them, without its Hidden Fields ([FR-RC-56](#fr-rc-56)). For the Owner Unit and the Data Team, Claude reads each field as visible or hidden, or locked with its reason. Claude may propose which fields to hide or show, such as fields always empty in the Preview, with why; the MCP App of the fields shows a switch "Visible to colleagues" per field, next to Key Field, and the User decides there. Claude writes only what the User accepted ([DEC-CL-07](17-claude.md#dec-cl-07)).

**Makes easy:** an Owner deciding with Claude which fields say something. **Makes hard:** Claude naming a Hidden Field to a colleague, and Claude hiding a field nobody chose to hide.

<a id="fr-rc-63"></a>
### FR-RC-63 · The Owner Journey asks which fields colleagues get

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-48](#dec-rc-48)) · **Screens:** [resource-publish](../../design/screens/resource-publish.html)

The step Fields of the Owner Journey asks which fields colleagues get, besides the Key Fields and the fields that cannot be hidden, and what each holds ([FR-MR-17](06-maturity-and-release.md#fr-mr-17)): the Flow Box, Claude and the publication say how many fields colleagues will see, such as "Visible to colleagues: 9 of 23 fields". The publication reads back the visible fields only, and its declaration covers them ([FR-MR-19](06-maturity-and-release.md#fr-mr-19)). Nothing new holds the Publication up: a Resource with only its Key Fields and the fields it stands on visible can be published.

**Makes easy:** seeing, before publishing, exactly which fields colleagues will get. **Makes hard:** publishing without noticing that colleagues get three fields, or all forty.

<a id="fr-rc-64"></a>
### FR-RC-64 · A Correction holds its kind, its rows, what it changes and why

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52), [DEC-RC-53](#dec-rc-53)), with the proposals of [OP-RC-34](#op-rc-34) · **Screens:** [corrections](../../design/screens/corrections.html)

A Correction holds its kind; which rows, as conditions of the Row filter on fields of the Resource ([FR-RC-37](#fr-rc-37)), every row without a condition, which Hide rows does not allow; for Recode values its field and its pairs, a value and what it becomes, each value once and empty allowed on either side; for Fix values its field and its new value, of the type of the field, or empty; why, required, in plain text; the Note of the same Resource it answers, if any, by its Note Code; and who made it and when, and who changed it last. Recode values and Fix values change one field each: two fields take two Corrections. A field the Resource stands on ([DEC-RC-47](#dec-rc-47)), its partition column, a Grain field, its Date Field, a field with a role of its model type or one mapped to an Entity, may be named in a condition and its rows hidden, but is never recoded or fixed. A Correction reads as one sentence, from the read-back in words of the Row filter ([FR-RC-39](#fr-rc-39)): "Hides the rows where week_start is before 1 Jan 2025", "Recodes lead_source on every row: old becomes empty, kbc_live_v2 becomes kbc", "Sets lead_count to 412 on the rows where week_start is 3 Mar 2025 and lead_source is partner".

**Makes easy:** saying exactly which rows change and how, without writing SQL, and reading it back in one sentence. **Makes hard:** a Correction nobody can explain, one that hides the whole table, and one that changes what makes a row unique or where it is stored.

<a id="fr-rc-65"></a>
### FR-RC-65 · The Owner Unit and the Data Team make, change and remove Corrections in a sheet

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34) · **Screens:** [corrections](../../design/screens/corrections.html)

The Corrections of a Resource are listed in a tile of their own on the Overview, under Reliable Since ([FR-RC-31](#fr-rc-31)), with "Add a Correction" for the Owner Unit and the Data Team. A Correction is made and changed in a sheet from the right, as a Note is ([FR-RC-52](#fr-rc-52)): its kind, as three choices; which rows, with the Row filter; what it changes; why; and the Note it answers, chosen from the Notes in force of the Resource, and set already when the Correction is made from a Note, with "Correct it in Data Hub" in the sheet of the Note. Before it is saved, the sheet counts the rows it hides or changes and shows five of them, before and after, read as a query of its User with its Pre-flight: up to 100 MB it counts by itself; above, it asks first, and the Correction can be saved without a count. Once saved, the Correction holds for every query that runs after it. Removing it first says how many rows it changes, and ends it at once; the Log keeps what it was, and it is listed under "Removed", folded.

**Makes easy:** seeing what a Correction does to the rows before anyone reads them. **Makes hard:** correcting blind, and a Correction that disappears without a trace.

<a id="fr-rc-66"></a>
### FR-RC-66 · Every User reads a Resource with its Corrections

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-54](#dec-rc-54))

Data Hub reads a Resource with its Corrections in force wherever it reads it, for every User, its Owner Unit and the Data Team included: its Preview, a query and its Pre-flight, a Lens with its daily check and measure, its EDA and Claude. The rows a Correction hides are left out; the values a Correction recodes or fixes are read as they become. The conditions of every Correction read the row as the table holds it, never as another Correction made it ([EC-RC-07](#ec-rc-07)). The Hidden Fields are left out once the Corrections are applied, so a Correction whose condition names a Hidden Field holds for everyone ([EC-RC-08](#ec-rc-08)). Data Hub has no switch to read the table as it is; that comes later, with queries that add a source of their own.

**Makes easy:** one answer to the same question, whoever asks it and wherever. **Makes hard:** two colleagues reading different figures from the same Resource, one corrected and one not.

<a id="fr-rc-67"></a>
### FR-RC-67 · Lenses and queries follow the Corrections, without breaking

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-54](#dec-rc-54)), with the proposals of [OP-RC-34](#op-rc-34)

A Lens or a query that reads a Resource reads its Corrections in force at each run: a Correction made, changed or removed changes their results from their next run, without a step of their Owners, and never makes them Broken. A result shown before stays as it was read. The Owners of those Lenses get no Message: the result says it ([FR-RC-69](#fr-rc-69)), and the Log of the Resource keeps every change ([FR-RC-71](#fr-rc-71)).

**Makes easy:** a correction reaching every Lens at once. **Makes hard:** a Lens that keeps reading a known error after it was corrected.

<a id="fr-rc-68"></a>
### FR-RC-68 · Who reads a Resource sees its Corrections

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34) · **Screens:** [corrections](../../design/screens/corrections.html)

Every User who sees a Resource sees its Corrections in force on its card, each as its sentence, with why, the Note it answers, who made it and when; a colleague reads them and cannot change them. A field that a Correction recodes or fixes carries the chip "Corrected" on Columns, which opens them. A Note that a Correction answers shows it in its sheet, "Corrected in Data Hub", with the sentence of the Correction. The Summary reads the Corrections under Watch out ([DEC-RC-17](#dec-rc-17)), as Claude does, and the publication reads them back ([FR-MR-19](06-maturity-and-release.md#fr-mr-19)).

**Makes easy:** knowing that what one reads is corrected, how and why. **Makes hard:** a correction nobody can see, and comparing a figure of Data Hub with one of Looker without knowing why they differ.

<a id="fr-rc-69"></a>
### FR-RC-69 · A result says when Corrections changed what it read

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-54](#dec-rc-54)), with the proposals of [OP-RC-34](#op-rc-34) · **Screens:** [corrections](../../design/screens/corrections.html)

Under the result of a query or a Lens that read a Resource with Corrections in force, one line says so: "Corrected in Data Hub: 3 Corrections on Weekly lead volume", which unfolds their sentences, each opening the Resource at its Corrections. The line says what Data Hub applied, not whether the rows of the result were among those changed. A result read through Claude says the same, and Claude names the Corrections when it answers from it ([FR-RC-72](#fr-rc-72)).

**Makes easy:** knowing why a figure differs from what the table holds. **Makes hard:** taking a figure of Data Hub for what the table holds without a word.

<a id="fr-rc-70"></a>
### FR-RC-70 · Reliable Since can hide the rows before its day

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-53](#dec-rc-53)), with the proposals of [OP-RC-34](#op-rc-34) · **Screens:** [corrections](../../design/screens/corrections.html)

When the Reliable Since of a Resource is a later day ([FR-RC-31](#fr-rc-31)), the Owner Unit and the Data Team find with it the switch "Hide the rows before this day in Data Hub", off until they turn it on. On, it makes a Correction that hides the rows whose Date Field is before Reliable Since, with the why of Reliable Since. That Correction follows Reliable Since: a new day or another Date Field changes it, and Reliable Since set to its first row, or taken away, removes it, after saying so. It is listed with the other Corrections, marked "Follows Reliable Since", and is changed only through Reliable Since. Rows without a value in the Date Field stay: a condition before a day never picks an empty value ([FR-RC-37](#fr-rc-37)). Every User reads on the tile "Rows before 1 Jan 2025 are hidden in Data Hub", and the line of the time of its data shows those rows hidden rather than shaded. Turning it on or off goes into the Log.

**Makes easy:** taking the rows nobody should read out of every query, with the reason already given, while Retool and Looker keep them. **Makes hard:** a trend that starts in the start-up period because someone forgot to filter.

<a id="fr-rc-71"></a>
### FR-RC-71 · Every write of a Correction goes into the Log of its Resource

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52))

Making, changing and removing a Correction go into the Log of its Resource, with who and when, its sentence and why, before and after, and the rows it changed when it was last counted; so do the Correction that follows Reliable Since and those Data Hub removes ([EC-RC-05](#ec-rc-05)). Every User who sees the Log of the Resource reads them.

**Makes easy:** finding out since when a figure differs, and who changed it. **Makes hard:** figures that change without a name and a day.

<a id="fr-rc-72"></a>
### FR-RC-72 · Claude reads Corrections and proposes them

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52), [DEC-RC-54](#dec-rc-54))

Claude reads a Resource with its Corrections, as every User does, and names them when it answers from it, as it names a pitfall. For the Owner Unit and the Data Team, Claude may propose a Correction, such as recoding values the EDA found misspelt, or fixing the rows an Issue names, with why, the Note it answers and how many rows it changes; Claude writes it only once the User accepted exactly that ([DEC-CL-07](17-claude.md#dec-cl-07)), as for a Note ([FR-RC-47](#fr-rc-47)).

**Makes easy:** an Owner putting right with Claude what the EDA found. **Makes hard:** Claude changing what colleagues read without its User agreeing.

## Edge cases

<a id="ec-rc-01"></a>
### EC-RC-01 · A field that a Known Gap names leaves the Resource

**Status:** Withdrawn · **Source:** Max, 2026-11-04 ([DEC-RC-20](#dec-rc-20))

*Withdrawn on 2026-12-05: a Note keeps a condition or a field whose field left the Resource ([FR-RC-40](#fr-rc-40), [OP-UX-164](../../design/principles.md#op-ux-164)).*

*Note of 2026-12-05: a Note in force with a condition on such a field is removed by Data Hub; a field it is only about stays ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425)).*

When a field that the scope of a Known Gap names is removed or renamed in dbt, the gap keeps its scope as it was: the field is shown as no longer in the Resource, and the Owner Unit and the Data Team can change or remove the gap. Nothing is changed or removed by itself.

<a id="ec-rc-02"></a>
### EC-RC-02 · A run gives a Resource no field at all

**Status:** Implemented · **Source:** Max, 2026-12-06 ([FR-RC-54](#fr-rc-54), [DEC-UX-425](../../design/principles.md#dec-ux-425))

A run can give a Resource without any field: the catalog of dbt lacks its table, and BigQuery cannot give its columns in that run while its yml names none ([EC-AR-06](01-artifact-registry.md#ec-ar-06)). Such a run removes none of its Notes: a Note removed by Data Hub is never opened again ([FR-RC-54](#fr-rc-54)), and a run without any field is a run that could not read the Resource, not one in which every field left. Its Notes are removed at the first run that gives it fields but not theirs. The rest of what such a run does stays as for any run: every field goes into the Log as removed, and comes back as added at the next run that gives it.

<a id="ec-rc-03"></a>
### EC-RC-03 · A Note names a Hidden Field

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-46](#dec-rc-46))

A Note that names a [Hidden Field](../../definitions.md#hidden-field), among the fields it is about or in a condition of its rows, is left out for every other User while the field is hidden, on the card, in a warning on a query and through Claude. The Owner Unit and the Data Team see it, marked "Not shown to colleagues: names a hidden field". Showing the field shows the Note again.

<a id="ec-rc-04"></a>
### EC-RC-04 · A Hidden Field is renamed or removed in dbt

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-48](#dec-rc-48))

A Hidden Field that dbt removes takes its mark with it. A rename is a field removed and a field added ([TR-SR-13](../technical/04-stacks-and-resources.md#tr-sr-13)), so the new name arrives hidden, also when the old one was visible, and the Owner is told as for any field added ([FR-RC-57](#fr-rc-57)).

<a id="ec-rc-05"></a>
### EC-RC-05 · A field that a Correction names leaves the Resource

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34)

A Correction that names a field that left the Resource at a run, in a condition or as the field it changes, can no longer hold: Data Hub removes it at the sync of that run, as it removes a Note ([FR-RC-54](#fr-rc-54)), the Log says why, and its maker and the Owner Unit get a Message. Until that sync, Data Hub leaves it out rather than fail the query. A rename is a field removed and a field added ([TR-SR-13](../technical/04-stacks-and-resources.md#tr-sr-13)): the Correction is made again on the new name.

<a id="ec-rc-06"></a>
### EC-RC-06 · A Correction no longer changes any row

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34)

After each run of its Resource, Data Hub counts the rows each Correction hides or changes, a value only where it differs from what the Correction makes it, when the count reads up to 100 MB. A Correction that changes no row, such as an error since fixed at its source, shows "Changes no rows since 9 Jan 2027" on the card, and its maker gets one Message, to remove it or keep it. It keeps holding until it is removed, as the error may come back.

<a id="ec-rc-07"></a>
### EC-RC-07 · Two Corrections touch the same rows

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34)

A row that a Correction hides is hidden, whatever another Correction changes on it. When two Corrections change the same field of the same row, the one made last wins. Every condition reads the row as the table holds it, never as another Correction made it, so the order in which Corrections were made only decides which of two changes to one value wins. The sheet names the Corrections in force on the same field.

<a id="ec-rc-08"></a>
### EC-RC-08 · A Correction names a Hidden Field

**Status:** Specified · **Source:** Max, 2026-12-07 ([DEC-RC-52](#dec-rc-52)), with the proposals of [OP-RC-34](#op-rc-34)

A Correction may name a [Hidden Field](../../definitions.md#hidden-field), in a condition or as the field it changes, and holds for everyone ([FR-RC-66](#fr-rc-66)). Every other User reads it on the card as "A Correction on a field not shown to colleagues", with its why, without the name of the field or its values; the Owner Unit and the Data Team read it whole. Showing the field shows the Correction whole.

## Open points

- [x] <a id="op-rc-01"></a>**OP-RC-01** · Decide how the definition in business language ([FR-RC-01](#fr-rc-01)) relates to the description from the Artifacts ([FR-SR-06](04-stacks-and-resources.md#fr-sr-06)): a separate text kept in Data Hub, and if so who writes it, given that what can be derived is not stored again ([DEC-DH-17](../../overview/data-hub.md#dec-dh-17)). *Raised while taking in the workshop of 2026-10-22.* *Note of 2026-10-26: answered with [OP-RC-18](#op-rc-18), if its proposal holds.* *Decided on 2026-10-26, by Max: the definition in business language is the Business Description of the Resource; it and the description from dbt live side by side, and their only relation is that they describe the same table ([DEC-RC-01](#dec-rc-01)).*
- [x] <a id="op-rc-02"></a>**OP-RC-02** · Decide whether the open questions ([FR-RC-02](#fr-rc-02)) are the open Questions on a Resource ([FR-SR-29](04-stacks-and-resources.md#fr-sr-29)), or a list of their own. *Raised while taking in the workshop of 2026-10-22.* *Decided on 2026-10-28, by Max: the open Questions on the Resource ([DEC-RC-11](#dec-rc-11)).*
- [x] <a id="op-rc-03"></a>**OP-RC-03** · Choose the term for Known Gaps and for the log of changes: the meeting notes say "audit log" does not quite cover it. Decide whether Known Gaps belong to the Known Behaviour ([DEC-DH-18](../../overview/data-hub.md#dec-dh-18)), next to intended use, pitfalls and Anomalies. *Decided on 2026-10-28, by Max: Known Gaps, part of the Known Behaviour; the record of changes is the Log ([DEC-RC-12](#dec-rc-12)).*
- [ ] <a id="op-rc-04"></a>**OP-RC-04** · Choose the term for Stability. The meeting notes name the professional terms: late-arriving data with a settling period, and slowly changing dimensions for attributes that change. Add it to the EDA template on Confluence as well. *Could, not in v1: set on 2026-10-28, by Max; Stability is left out of version 1 ([FR-RC-06](#fr-rc-06)).*
- [x] <a id="op-rc-05"></a>**OP-RC-05** · Decide where the Entity and identifier of a Resource ([FR-RC-08](#fr-rc-08)) are recorded: in the dbt project, in the Domain Model or in Data Hub, building on the Entities derived from the manifest and the lineage ([FR-SR-23](04-stacks-and-resources.md#fr-sr-23)) and on the relationships tests in dbt. *Raised while taking in the workshop of 2026-10-22.* *Note of 2026-10-25: after the review of Max (2026-10-24), the Data Admin records the reference of each field when adding a Resource, filled in from the docs for a Colleciónes model ([FR-CO-33](03-collections.md#fr-co-33)). Open remains where it is kept for other models: only in Data Hub, or also in the meta of the dbt project.* *Note of 2026-10-26: the mappings are now `is` and the relation types of the Domain Model, with the Grain ([DEC-RC-05](#dec-rc-05) to [DEC-RC-08](#dec-rc-08)); they are recorded in Data Hub when the Resource is added. Whether models outside Colleciónes also carry them in the meta of dbt stays open.* *Note of 2026-10-28: for a Colleciónes model, the mapping can come from the meta of its columns, written by the generator ([OP-AR-07](01-artifact-registry.md#op-ar-07), [FR-AR-17](01-artifact-registry.md#fr-ar-17)).* *Decided on 2026-10-28, by Max: in Data Hub ([DEC-RC-13](#dec-rc-13)).*
- [x] <a id="op-rc-06"></a>**OP-RC-06** · Decide whether a Confirmation needs at least one control figure ([FR-RC-03](#fr-rc-03)). Proposal: no; the figures are asked for, but a Confirmation is possible without them, so that an Owner is never blocked, and the Resource Card then shows that there are none. *Raised on 2026-10-24, while designing publishing.* *Decided on 2026-10-26, by Max: no control figures at all at a Confirmation; they belong to the EDA ([DEC-MR-07](06-maturity-and-release.md#dec-mr-07)).*
- [x] <a id="op-rc-07"></a>**OP-RC-07** · Decide what a relationship records about its cardinality ([FR-RC-08](#fr-rc-08), [FR-CO-33](03-collections.md#fr-co-33)). For Max the relation is above all the cardinality it holds. Proposal: per field, towards its Entity, so that Data Hub derives the cardinality between any two Resources that share the Entity and warns of a join that fans out; not directly between Resources. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: per field, towards the identity of an Entity, with a relation type of the Domain Model whose cardinality is fixed ([DEC-RC-05](#dec-rc-05)).*
- [x] <a id="op-rc-08"></a>**OP-RC-08** · Decide how a Resource built on a Colleciónes model shows its relations. In the Domain Model the [relation type](https://github.com/immoscoop-be/compilacion-colleciones-domain-model/blob/main/models/root/vocabulary/relationTypes.yaml) implies the cardinality, but on one side only, the number of targets per row; the other side comes from its inverse type, which is almost always many. Proposal: the relation type and the cardinality it implies, read-only, with the description of the type, for the Data Admin to confirm. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: the relation type and the identity come from the Domain Model, the cardinality follows from the type, and the Data Admin confirms them ([DEC-RC-05](#dec-rc-05)). For that, every type now has one cardinality.*
- [x] <a id="op-rc-09"></a>**OP-RC-09** · Decide what a Resource built on another model records: only its cardinality, prefilled from dbt (an array column means many per row; a unique test means one row per value), or also a relation type from the sixteen of the Domain Model. Proposal: the cardinality, with the type optional. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: a relation type too, from the same vocabulary, read from the Domain Model in use ([FR-AR-15](01-artifact-registry.md#fr-ar-15)), suggested from the names of the fields; never only a cardinality ([DEC-RC-05](#dec-rc-05)).*
- [x] <a id="op-rc-10"></a>**OP-RC-10** · Decide how a cardinality is shown. Proposal: in words, "each row: one visitor · each visitor: many rows", with a small badge such as N:1, rather than the notation of crow's feet. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: in words, with a small badge such as N:1 ([DEC-RC-08](#dec-rc-08)).*
- [x] <a id="op-rc-11"></a>**OP-RC-11** · Decide whether Data Hub records the cardinality of the Domain Model, that of the Resource, or both. They differ by the Grain of the Resource: a listing represents one property, but a Resource with the views of listings per day has many rows per listing. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: both, and neither is entered: rows per Entity from `is` and the Grain, the cardinality of a relation from its type, per instance of its subject ([DEC-RC-08](#dec-rc-08)).*
- [x] <a id="op-rc-12"></a>**OP-RC-12** · Decide how "identifies each row" works when a row is identified by more than one field, such as the week and the lead source of Weekly lead volume: several fields together, or the Grain as a notion of its own. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: several fields together make up the Grain ([DEC-RC-07](#dec-rc-07)). "Identifies each row" splits into `is`, what the row is about ([DEC-RC-06](#dec-rc-06)), and the Grain, what makes it unique.*
- [x] <a id="op-rc-13"></a>**OP-RC-13** · Decide where the second side of a relation comes from. To know whether a join fans out, Data Hub needs both sides; the Domain Model states one. Proposal: derive it from the Grain of the Resource, and let the Data Admin state it where that is not possible. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: derived: the other side of a relation type is its inverse, always many, and the rows per Entity follow from the Grain ([DEC-RC-08](#dec-rc-08)).*
- [x] <a id="op-rc-14"></a>**OP-RC-14** · Decide whether a relation records that a value can be missing. The Domain Model knows one and many, not zero or one; whether every row has a `visitorId` decides between an inner and a left join, and whether rows fall out of a count. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: a record that cannot point at an Entity has no relation; the relation types stay one or many ([DEC-RC-06](#dec-rc-06)). Whether a field can be empty follows from the data and its `not_null` test.*
- [ ] <a id="op-rc-15"></a>**OP-RC-15** · Decide whether and how Data Hub shows a reference that holds only while attributes are equal on both sides: `matchOn` in the Domain Model, such as `homeLoanBorrowingCapacity` to `homeLoanProfile` on `inputSignature`. The join then needs the identifier and the attribute. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Could, not in v1: set on 2026-10-28, by Max; references with `matchOn` are left out for now, and Data Hub links Resources through an identifier alone ([FR-RC-09](#fr-rc-09)).*
- [x] <a id="op-rc-16"></a>**OP-RC-16** · Decide how Data Hub shows a reference with cardinality many that lands as an array column, such as the `listingId`s of an `email`, which must be unnested before a join; next to a many that means many rows per value. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Decided on 2026-10-26, by Max: an array column holds a relation type of many, and the cardinality says so ("each generation: many campaigns"); a type of one on an array column is refused when the Resource is added ([DEC-RC-05](#dec-rc-05)).* *Note of 2026-10-28: replaced: array columns are left out of a Resource ([DEC-SR-33](04-stacks-and-resources.md#dec-sr-33)).*
- [x] <a id="op-rc-17"></a>**OP-RC-17** · Decide what Data Hub derives and what it asks. dbt gives the type of a column and its tests (`unique`, `not_null`, `relationships`); the Colleciónes models give the relation type and cardinality, but for a state mart only as text in the description of a column. Proposal: derive what dbt gives, and ask the domain model to carry the references of an entity in structured meta. *Raised on 2026-10-25, in the discussion of the relations with Max.* *Note of 2026-10-26: partly settled. Derived: for a Colleciónes model the mappings from the Domain Model and the Grain it declares; the Grain of another model from a `unique` test. Asked, in the step that adds a Resource: the rest ([DEC-RC-07](#dec-rc-07)). Open remains whether models outside Colleciónes carry their mappings and Grain in the meta of dbt.* *Decided on 2026-10-28, by Max: as proposed. Data Hub derives what dbt gives; Colleciónes writes the references per column in structured meta ([DEC-AR-07](01-artifact-registry.md#dec-ar-07)); the rest is asked when the Resource is added ([DEC-RC-07](#dec-rc-07)); for models outside Colleciónes it is kept in Data Hub only ([DEC-RC-13](#dec-rc-13)).*
- [x] <a id="op-rc-18"></a>**OP-RC-18** · Decide whether a text that overrides a description from dbt ([FR-RC-16](#fr-rc-16)) hides it or stands above it, and whether the definition in business language ([FR-RC-01](#fr-rc-01)) is that text for the Resource itself. Proposal: above it, never hiding it, as the Overview already shows the definition above the description from dbt; and yes, the definition is the override of the Resource, which answers [OP-RC-01](#op-rc-01). Hiding the description from dbt would make Data Hub a second source next to dbt, which [DEC-DH-17](../../overview/data-hub.md#dec-dh-17) rules out. *Raised on 2026-10-26, in the review of Max.* *Decided on 2026-10-26, by Max: no override; the two live side by side ([DEC-RC-01](#dec-rc-01)).*
- [x] <a id="op-rc-19"></a>**OP-RC-19** · Decide which Changes ask for a review ([FR-RC-17](#fr-rc-17)). A description Change is followed downstream through the whole lineage, into the Log of every Resource it reaches ([FR-AR-12](01-artifact-registry.md#fr-ar-12)). Proposal: only a Change to the description of the Resource itself, or of the field the text is on; a Change further upstream stays an entry in the Log. A field that is renamed or removed is a structural Change: its text is kept and asks for a review as well. *Raised on 2026-10-26, in the review of Max.* *Decided on 2026-10-26, by Max: never a review, always a Message to the Owner ([DEC-RC-03](#dec-rc-03), [FR-RC-17](#fr-rc-17)).*
- [x] <a id="op-rc-20"></a>**OP-RC-20** · Decide whether a text on a field counts towards Described when the field has no description in dbt ([FR-MR-01](06-maturity-and-release.md#fr-mr-01)). Proposal: no; Described stays measured on dbt ([DEC-MR-01](06-maturity-and-release.md#dec-mr-01)), so a missing description is written at its source, and an override is not a way around it. *Raised on 2026-10-26, in the review of Max.* *Note of 2026-10-26: Max: they are not overrides, the two live side by side ([DEC-RC-01](#dec-rc-01)). Still to confirm, so: a Business Description does not count towards Described, which stays measured on the descriptions from dbt.* *Decided on 2026-10-26, by Max: a Business Description does not count towards Described, which is done by the Data Team in dbt; where dbt lacks descriptions, the Owner may jump over Described once Business Descriptions cover them ([DEC-MR-09](06-maturity-and-release.md#dec-mr-09)).* *Note of 2026-10-28: the jump over Described is withdrawn ([DEC-MR-10](06-maturity-and-release.md#dec-mr-10)).*
- [x] <a id="op-rc-21"></a>**OP-RC-21** · Decide what happens when nobody reviews a text after a Change in dbt ([FR-RC-17](#fr-rc-17)), and who may answer. Proposal: the text stays, with its marker; the Message Centre reminds the Owner after two weeks; the Level does not change, because the description from dbt is still there; and the Data Team can answer as well, as it can edit the text ([FR-RC-15](#fr-rc-15)). *Raised on 2026-10-26, in the review of Max.* *Decided on 2026-10-26, by Max: there is no review to wait for; nothing is made available to the company before Level 3, Confirmed ([DEC-RC-04](#dec-rc-04)).*
- [x] <a id="op-rc-22"></a>**OP-RC-22** · Decide how the actor of an event maps, such as the `visitorId` of `homeLoanSimulation.generate`. The Domain Model knows it as who performs the action (`performedBy`), not as a relation type. Proposal: a mapping of its own, "performed by", read from the action in the Domain Model, with one actor per event. *Raised on 2026-10-26, while designing the step that adds a Resource.* *Decided on 2026-10-28, by Max: as proposed ([DEC-RC-14](#dec-rc-14)).*
- [x] <a id="op-rc-23"></a>**OP-RC-23** · Decide whether Data Hub checks a Grain against the data when a Resource is added: a query that counts the rows sharing the chosen fields, with a dry run first. Proposal: yes for a Grain from a test or chosen by the Data Admin; not for a Colleciónes model, which merges on its key. *Raised on 2026-10-26, while designing the step that adds a Resource.* *Decided on 2026-10-28, by Max: no, left out ([DEC-RC-15](#dec-rc-15)).*
- [x] <a id="op-rc-24"></a>**OP-RC-24** · Decide whether the Data Admin still ticks the Grain when adding a Resource ([FR-CO-33](03-collections.md#fr-co-33), [DEC-RC-07](#dec-rc-07)), now that Described takes it from the `meta` of dbt ([DEC-MR-11](06-maturity-and-release.md#dec-mr-11)). Proposal: Data Hub shows the Grain from `meta`; where there is none, the Data Admin ticks it for the mapping of the fields, and the Resource stays Available until dbt has it. *Raised on 2026-10-28, in the review of Max.* *Decided on 2026-10-28, by Max: yes; the Grain is defined only in Data Hub, by the Data Admin ([DEC-RC-09](#dec-rc-09)).*
- [x] <a id="op-rc-25"></a>**OP-RC-25** · Decide the values of the model type that the Data Admin sets in Data Hub ([DEC-RC-09](#dec-rc-09)), and where it is set: step 2 of adding Resources shows the Grain, not a model type ([FR-CO-33](03-collections.md#fr-co-33)). Proposal: one of `event`, `state`, `fact`, `dimension` and `aggregate`, chosen next to the Grain. *Raised on 2026-10-28, in the review of Max.* *Decided on 2026-10-28, by Max: the five, next to the Grain, in a hard-coded list; one Learning Card for the model types, to which the card on the Grain points ([DEC-RC-10](#dec-rc-10)).*
- [x] <a id="op-rc-26"></a>**OP-RC-26** · [FR-RC-11](#fr-rc-11) shows the model type and the Grain as dbt has them in `meta`, while Data Hub defines both, by the Data Admin, and never reads them from `meta` ([DEC-RC-09](#dec-rc-09), [DEC-MR-12](06-maturity-and-release.md#dec-mr-12)). Proposal: FR-RC-11 follows DEC-RC-09. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-28, by Max: as proposed.*
- [x] <a id="op-rc-27"></a>**OP-RC-27** · [FR-RC-14](#fr-rc-14), the active checks and incidents on the Resource Card, is not marked Could, while checks come in version 2 ([DEC-MR-13](06-maturity-and-release.md#dec-mr-13)); [resource-detail](../../design/screens/resource-detail.html) shows a tile Monitoring and [collection-overview](../../design/screens/collection-overview.html) "Check passed". Proposal: FR-RC-14 is a Could, not in v1, and the build leaves the tile out. *Raised on 2026-10-28, while mapping the screens to the requirements.* *Decided on 2026-10-28, by Max: as proposed.*
- [x] <a id="op-rc-28"></a>**OP-RC-28** · Decide whether the model types get `other`, for a Resource that fits none of the five ([DEC-RC-10](#dec-rc-10)), as Max asked on 2026-11-15. Proposal: yes. `other` asks for a sentence on what one row is and has no fields of its own ([FR-CO-44](03-collections.md#fr-co-44)); its EDA gets only the EDA-Probes for every Resource; it gives no guidance on counting. The Data Team sees how many Resources are `other`, to add a model type when several share a kind. The list of [DEC-RC-10](#dec-rc-10) is hard-coded, so `other` is a change to the code. *Decided on 2026-11-15, by Max: yes, on these conditions ([DEC-RC-21](#dec-rc-21)).*
- [ ] <a id="op-rc-29"></a>**OP-RC-29** · Design the look at what is in a field while it is described, a mini-EDA of one field: what it measures for each kind of field, over which period and at what cost, where it shows in Claude and in the web app, how it relates to the EDA and its [EDA-Probes](../../definitions.md#eda-probe) ([DEC-ED-14](15-eda.md#dec-ed-14)), and whether it is kept. The first proposal is [FR-RC-30](#fr-rc-30), withdrawn. *Raised on 2026-11-17, by Max, after a session with business describing fields: "we run some queries on them so that we provide them the data that's in the fields … you just quickly go fetch the number of distinct values that are in there. If it's a small list, you prepare the list." Kept out of the Owner Journey on the same day ([DEC-RC-28](#dec-rc-28)).*
- [x] <a id="op-rc-30"></a>**OP-RC-30** · Decide the [Date Field](../../definitions.md#date-field) of a Resource whose table type gives none: a `dimension`, another table type, or none recorded yet, as in the Owner Journey, where the Data Admin records the table type only at step 10 ([FR-RC-32](#fr-rc-32)). Proposal: the Owner chooses among its fields of type DATE, DATETIME or TIMESTAMP, and Claude proposes one from the data; once a table type with a time role is recorded and its field differs, the tile of Reliable Since shows the warning, without a Message. A Resource without any date field has no Date Field: Reliable Since can then only be "From its first row", and its gaps no period. *Raised on 2026-11-20, while designing Reliable Since.* *Decided on 2026-11-20, by Max: as proposed ([DEC-RC-32](#dec-rc-32)).*
- [x] <a id="op-rc-31"></a>**OP-RC-31** · Decide where the first row of a Resource and the line of the time of its data come from ([FR-RC-31](#fr-rc-31)). The storage facts Data Hub keeps have no first day. Proposal: from the partitions BigQuery keeps, which reading costs nothing, when the table is partitioned on its Date Field; otherwise the lowest value of its Date Field, read once a day when the Pre-flight says it reads under 100 MB; otherwise no first row, and the line starts at Reliable Since with "earlier rows" undated. *Raised on 2026-11-20, while designing Reliable Since.* *Decided on 2026-11-20, by Max: as proposed ([DEC-RC-33](#dec-rc-33)).*
- [x] <a id="op-rc-32"></a>**OP-RC-32** · Decide what moving to Notes does with what the EDA recorded ([DEC-RC-43](#dec-rc-43)): "the eda comments" are removed, the Known Gaps become Gaps and the pitfalls one text. A Known Gap or a pitfall recorded from a result of the EDA is both, and one recorded as A problem is an issue with a Signal ([DEC-ED-39](15-eda.md#dec-ed-39)): putting it into the one text of the pitfalls would lose its Issue and its Signal. Proposal: a Known Gap from the EDA becomes a Gap like any other, keeping the EDA-Probe and field as its origin; a pitfall or Known Gap recorded as an issue becomes an Issue, open, with its Signal; the other pitfalls from the EDA are removed. Count them in prod before deciding. *Raised on 2026-12-05, recording the decision.* *Decided on 2026-12-05 ([DEC-RC-45](#dec-rc-45)), after counting in prod: no Known Gap or pitfall came from the EDA; Expected becomes Seen, Known and A problem are removed.*
- [x] <a id="op-rc-33"></a>**OP-RC-33** · Decide how a field of a Resource is kept from colleagues ([DEC-RC-46](#dec-rc-46)): (1) its name; (2) whether a field the Resource stands on, its partition column, a Grain field, its Date Field, a field with a role of its model type or a mapped field, can be hidden; (3) what happens to the Lenses and queries that read a field once it is hidden; (4) which fields start hidden, today and when dbt adds one. Proposal: (1) Shared Field, (2) never, locked with the reason, (3) a warning first, then Broken, (4) at the move a published Resource keeps every field and one not published keeps its Key Fields and the locked fields; a field dbt adds arrives hidden. *Raised on 2026-12-07, by Claude, with the assignment of Max on [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398221933569) in #datahub_feedback.* *Decided on 2026-12-07, by Max: (1) Hidden Field, (2) to (4) as proposed ([DEC-RC-46](#dec-rc-46) to [DEC-RC-49](#dec-rc-49)).*
- [ ] <a id="op-rc-34"></a>**OP-RC-34** · Decide how Corrections behave where Max has not said yet ([DEC-RC-52](#dec-rc-52) to [DEC-RC-54](#dec-rc-54)): (1) every User who sees a Resource sees its Corrections on its card, and the Summary, the publication and Claude read them; (2) a line under every result that read Corrections says so, and the Owners of the Lenses whose results change get no Message; (3) Recode values and Fix values change no field the Resource stands on ([DEC-RC-47](#dec-rc-47)), whose rows can be hidden but whose values cannot be changed; (4) the sheet counts the rows a Correction changes before it is saved, with five before and after, asking first above 100 MB; (5) Data Hub counts again after each run, and tells the maker once when a Correction changes no row anymore, keeping it until it is removed; (6) a switch on Reliable Since hides the rows before its day, as a Correction that follows it, off until turned on, rows without a value in the Date Field staying; (7) Data Hub removes a Correction on a field that left at the sync, with a Message to its maker and the Owner Unit; (8) a Correction that names a Hidden Field holds for everyone, and colleagues read it without the name of the field; (9) of two changes to one value, the one made last wins, and hiding wins over changing. Proposal: as written in [FR-RC-64](#fr-rc-64) to [FR-RC-72](#fr-rc-72) and [EC-RC-05](#ec-rc-05) to [EC-RC-08](#ec-rc-08); the look in [OP-UX-168](../../design/principles.md#op-ux-168). *Raised on 2026-12-07, by Claude, with the assignment of Max on [the remark](https://immoscoopworkspace.slack.com/archives/C0CM086EZLL/p1796398222233859) in #datahub_feedback.*

## Builds on

- [Workshop data agents and governance, 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md), and its [meeting notes](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1378746422) (Confluence, Dutch)
