# EDA

| | |
| --- | --- |
| Domain | 15 of Data Hub · code `ED` |
| Status | First build implemented ([DEC-ED-26](#dec-ed-26)): the section EDA, the start of an EDA, its tab Steps, the detail of an EDA-Probe and four EDA-Probes. The other EDA-Probes, the list to add one, the tabs Overview and Profile, the EDA-Rerun, the EDA-Revalidation and Claude are still to work out |
| Source of truth | This file |
| Origin | Proposed as a new domain in [OP-MR-01](06-maturity-and-release.md#op-mr-01). Framed by Max on 2026-11-15, in the review of an EDA proposal by Marc of 2026-11-10. It started from the [EDA framework](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1352237168) on Confluence (Dutch); where the two differ, this file holds. |

**In one sentence:** the Owner of a Resource takes it, in Data Hub, through a predefined set of steps that explore the data itself, its gaps, its weight and its correctness, so that business understands the data before it decides what to monitor.

*Functional domain 15 of Data Hub. Overview of all domains: [Functional domains](README.md).*

## What the EDA is

The EDA is a function of Data Hub that lets business explore a Resource. The Resource is already in Data Hub (1 · Available), described by the Data Team (2 · Described), and described and published by business (3 · Confirmed). When an EDA is applied, its Owner takes the Resource through a predefined set of EDA-Steps in Data Hub. The EDA-Steps may differ with the kind of data, and each EDA-Step validates a part of the Resource. The EDA-Steps, their queries and their results all live in Data Hub. There is no pull request, no dbt and no separate tooling. Completing the EDA-Steps makes the Resource 4 · Explored.

**Why.** Levels 2 and 3 settle the form of the data: what a Resource is and what it stands for ([DEC-MR-07](06-maturity-and-release.md#dec-mr-07)). The EDA is about the data itself: understanding and documenting it, where its gaps are, where its weight lies, such as many large properties, and how correct it is. That understanding is a prerequisite for monitoring: only once the data is understood is it known what to monitor.

## Decisions

- <a id="dec-ed-01"></a>**DEC-ED-01** · The EDA is a function of Data Hub. Its Owner applies it to a Resource from 3 · Confirmed and takes the Resource through a predefined set of EDA-Steps, which may differ with the kind of data; each EDA-Step validates a part of the Resource. Completing the EDA-Steps makes the Resource 4 · Explored. *Decided on 2026-11-15, by Max.*
- <a id="dec-ed-02"></a>**DEC-ED-02** · The EDA explores the data itself, not its form: its gaps, where its weight lies and how correct it is. It is a prerequisite for monitoring a Resource, because only an understood Resource tells what to monitor. *Decided on 2026-11-15, by Max.*
- <a id="dec-ed-03"></a>**DEC-ED-03** · Everything of an EDA lives in Data Hub: its queries, its EDA-Profiles, its EDA-Setup, what triggers an EDA-Rerun or an EDA-Revalidation, and all communication about it. The queries run on BigQuery as reads; Data Hub writes nothing to BigQuery. An EDA never needs a change in a dbt project: no pull request, model, test or `meta`. *Decided on 2026-11-14 and 2026-11-15, by Max.*
- <a id="dec-ed-04"></a>**DEC-ED-04** · Claude is a conversational interface to the EDA, not a process of its own. Through the MCP it guides the Owner through the steps Data Hub defines, and explains, validates and registers alongside the Owner, as it drafts a Monitor ([DEC-CM-19](08-checks-and-monitoring.md#dec-cm-19)). Claude comes in version 2 ([DEC-CH-02](13-channels.md#dec-ch-02)). *Decided on 2026-11-15, by Max.*
- <a id="dec-ed-05"></a>**DEC-ED-05** · An EDA has three phases: EDA-Setup, EDA-Rerun and EDA-Revalidation ([Flow](#flow)). *Decided on 2026-11-15, by Max.*
- <a id="dec-ed-06"></a>**DEC-ED-06** · An EDA does not go out of date. Its EDA-Probes can run again at any time; an EDA-Rerun registers a new EDA-Profile, and that is the whole re-evaluation: the Owner signs off nothing new. Data Hub shows when the EDA last ran. Only an EDA-Revalidation reconsiders the EDA-Setup. *Decided on 2026-11-14, by Max.*
- <a id="dec-ed-07"></a>**DEC-ED-07** · An EDA covers at least the Key Fields of its Resource ([DEC-SR-19](04-stacks-and-resources.md#dec-sr-19)), and a Rule of a Monitor can use only a field its EDA covers. A field added later is no Key Field until it is marked one, so it lowers nothing. When a Key Field is not covered, the Level stays at 4 · Explored with a warning that names it; Data Hub leads the Owner to an EDA-Revalidation, and then to monitoring the field. *Decided on 2026-11-14, by Max.*
- <a id="dec-ed-08"></a>**DEC-ED-08** · Personal data is out of the scope of the EDA for now. An EDA has no rules of its own for personal data and follows what its User may see, as every query does. It comes back with confidentiality ([OP-PL-01](12-permissions-and-library-cards.md#op-pl-01)). *Decided on 2026-11-14, by Max.*
- <a id="dec-ed-09"></a>**DEC-ED-09** · An EDA is made of EDA-Steps, and an EDA-Step of EDA-Probes. An EDA-Step validates one part of the Resource, such as its gaps; an EDA-Probe is one query that measures one aspect of its data, such as the nulls of a Key Field. *Decided on 2026-11-15, by Max.* Refined by [DEC-ED-17](#dec-ed-17).
- <a id="dec-ed-10"></a>**DEC-ED-10** · The kinds of table of an EDA are the model types of its Resource, with the fields their roles name ([FR-CO-44](03-collections.md#fr-co-44)): an EDA-Probe reads the field a role names, such as when an `event` happened, rather than guessing a column. A Resource of type `other` gets only the EDA-Probes that apply to every Resource. *Decided on 2026-11-16, by Max.* ([OP-ED-03](#op-ed-03)) Refined by [DEC-ED-13](#dec-ed-13).
- <a id="dec-ed-11"></a>**DEC-ED-11** · An EDA offers the EDA-Steps Basis, Gaps, Weight, Correctness and Relations between fields, each with the EDA-Probes of [the table below](#eda-steps-and-eda-probes). An EDA-Probe that reads another Resource points to it ([DEC-DH-68](../../overview/data-hub.md#dec-dh-68)). *Decided on 2026-11-16, by Max.* ([OP-ED-01](#op-ed-01))
- <a id="dec-ed-12"></a>**DEC-ED-12** · Per model type an EDA-Probe is Must, Should or Could, as [the table below](#eda-steps-and-eda-probes) says. Must: without it the EDA-Setup is not complete, so the Resource does not reach 4 · Explored. Should: on by default; the Owner may switch it off. Could: on request. An EDA-Probe that does not apply to a model type is not offered. *Decided on 2026-11-16, by Max.* ([OP-ED-02](#op-ed-02))
- <a id="dec-ed-13"></a>**DEC-ED-13** · An EDA-Probe is chosen and then configured when it is added. A field that a role of the model type names is filled in ahead ([DEC-ED-10](#dec-ed-10)); the Owner chooses every field still missing. Dates in order, for example, asks for when a `state` was created and when it was last updated, which are optional roles ([FR-CO-44](03-collections.md#fr-co-44)). An EDA-Probe is offered whether or not its roles are mapped, and it is added only once its fields are chosen. *Decided on 2026-11-16, by Max.*
- <a id="dec-ed-14"></a>**DEC-ED-14** · Three EDA-Probes join [the table](#eda-steps-and-eda-probes): the mode, the value that comes most often and its share, since a mode far ahead of the rest is often a default nobody chose; spread, the range, interquartile range, variance and standard deviation, which a band of a Monitor is built on; and chance, per segment, how often something happens and whether that depends on another field. Distribution of numbers shows its mean and median, so that a gap between them shows the data is skewed. Every comparison, Differences between segments, Correlations between Key Fields and Chance, per segment, says whether what it found is real or could be chance, with its margin: a hypothesis test and a confidence interval, which Data Hub computes from the aggregates of the query. Regression is not part of the EDA for now: it predicts rather than explores. *Decided on 2026-11-16, by Max.*
- <a id="dec-ed-15"></a>**DEC-ED-15** · The EDA has a section of its own in Data Hub, beside Monitoring and built like it. Its panel lists the Resources by Collection, with those at 3 · Confirmed without an EDA as ready for one. The page of the EDA of a Resource shows the health of its EDA and the best next step on top, then a row per EDA-Step: the EDA-Probes added, as cards with their results; the ones Data Hub suggests, as empty cards that say why they help; and a way to add more. Adding an EDA-Probe opens its own page, which shows what it does and asks for its configuration. The design is [EDA](../../design/principles.md#eda). *Decided on 2026-11-16, by Max.*
- <a id="dec-ed-16"></a>**DEC-ED-16** · The health of an EDA is what it covers of its Resource, in four places: its rows; its columns, at least its Key Fields ([DEC-ED-07](#dec-ed-07)); two columns together; and the Resources it points to. With it come how many needed EDA-Probes are still to add before 4 · Explored, and how its results read. The best next step is the EDA-Probe that covers most of what is missing, needed ones first. *Decided on 2026-11-16, by Max.*
- <a id="dec-ed-17"></a>**DEC-ED-17** · An EDA-Probe is added once to an EDA and set on its fields: one field, a pair or group of fields, or none, for an EDA-Probe on the table as a whole such as the row count. It gives a result per field, or per pair or group: Nulls per Key Field is one EDA-Probe, with a result for each Key Field it is set on. What an EDA covers counts by field ([DEC-ED-16](#dec-ed-16)), the Owner reads each result on its own, and a Must EDA-Probe is complete only once it is set on every Key Field it applies to ([DEC-ED-07](#dec-ed-07), [DEC-ED-12](#dec-ed-12)). *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-18"></a>**DEC-ED-18** · Settling between EDA-Reruns is set on its date role and on the Key Fields: for each recent period it compares the row count and the share empty of each field it is set on, so that it shows after how long the rows settle and after how long each field does, such as a channel a partner sends a day later. A comparison between runs reads the stored results of their EDA-Profiles, never the table as it was in BigQuery, so an EDA-Profile keeps those results per period. Settling therefore shows from the first EDA-Rerun on, not in the EDA-Setup. Nulls per period within one EDA-Profile stay Where gaps cluster. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-19"></a>**DEC-ED-19** · A relationship of a Resource matters when the field that carries it is a Key Field: a field mapped to an Entity and identifier ([FR-RC-08](05-resource-card.md#fr-rc-08)) and marked a Key Field. There is no separate mark for a relationship. Relationships hold and Values without a match are complete once they are set on every mapped Key Field, and may be set on other mapped fields too; what an EDA covers of the Resources it points to counts the mapped Key Fields ([DEC-ED-16](#dec-ed-16), [DEC-ED-17](#dec-ed-17)). A relationship carried by more than one field together is left until it comes up. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-20"></a>**DEC-ED-20** · Its Owner starts the EDA of a Resource, mostly from the Resource itself, which creates the EDA. An EDA is In progress until its EDA-Setup is complete, then Explored, as its Resource is 4 · Explored ([DEC-MR-21](06-maturity-and-release.md#dec-mr-21)). Its runs and their EDA-Profiles are shown once the EDA-Setup is complete. The design is [EDA](../../design/principles.md#eda). *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-21"></a>**DEC-ED-21** · An EDA-Probe is complete for the EDA-Setup once it has run, set on every Key Field it applies to ([DEC-ED-17](#dec-ed-17)). The Owner is asked to read each result, but the EDA-Setup does not wait for that reading. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-22"></a>**DEC-ED-22** · Nulls per Key Field is set on every Key Field, mapped ones too, and has no parameters of its own. Data Hub reads a field with no empty value as expected and one with empty values as for you to judge: it invents no share that is too much. A field that holds a role of its model type cannot be empty ([FR-CO-44](03-collections.md#fr-co-44)), so there an empty value reads look at this. What looks filled but is empty is left to Disguised nulls, and where the gaps sit to Where gaps cluster. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-23"></a>**DEC-ED-23** · Volume over time, with empty periods is set on the date its role names, which it needs, and any other date the Owner adds, each with its own result ([DEC-ED-17](#dec-ed-17)); how long after one date another comes is for Settling. It counts per the unit of its date: the period of an aggregate, a day for when an event happened. The blocks of 7, 14, 21 and 28 days, from a Monday, so that each holds the same weekdays and as monitoring judges over ([DEC-CM-29](08-checks-and-monitoring.md#dec-cm-29)), are part of its result, not a parameter; never a month, whose days and weekends differ. It counts the rows per period, and for an aggregate or a fact also the sum of the field that adds up, the volume business means. Its result shows, per date, the volume over the whole history, drawn per the unit chosen on the chart, and how calm each unit is: against its own average, the lowest to the highest, P25 to P75, the median, and the standard deviation, also as a share of the average. A field that does not add up, such as a unique count, is given only in the unit of the table itself, as its weeks cannot be added up to more days. Data Hub flags only a period without any row between the first and the last, as look at this; a dip is for the Owner to judge, as Data Hub invents no level that is too low. A period without rows and the current period, not complete yet, never count in its numbers, and the current one never counts as empty. Optional: periods that may be empty, such as weekends for a count per day. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-24"></a>**DEC-ED-24** · Distribution of numbers is set on the numbers among the Key Fields, which it needs, and any other number the Owner adds, each with its own result. Data Hub chooses a round width for its bins, about twelve of them, and puts everything from about P95 in one open bin, the tail; the Owner may change both. Its result names the shape in a sentence, draws the rows per bin with the middle half from P25 to P75, the median and the mean, and gives the lowest, P25, median, P75, highest and mean. Data Hub reads every distribution as for you to judge, as a shape is neither right nor wrong. How far values lie from the average is left to Spread, values far from the rest to Outliers, and the value that comes most to The mode. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-25"></a>**DEC-ED-25** · The EDA is a Permission of its own, Explore Resources (`eda.use`), and only Admin has it to start: the Data Admins try the EDA before business works with it. With it a User sees the section EDA and works on the EDA of any Resource they see at 3 · Confirmed or above; without it they see neither, and the Levels as before. Who else gets it, the Owners among them, follows when it is opened up. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-26"></a>**DEC-ED-26** · The EDA is built now, before version 2, in a service of its own, `eda`, with its own schema. It reads no data itself: query runs the queries of its EDA-Probes, as the User who runs them, so that the Pre-flight and the Query Log apply as to every query ([DEC-SR-32](04-stacks-and-resources.md#dec-sr-32)). catalogue only hears whether the EDA-Setup of a Resource is complete. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-27"></a>**DEC-ED-27** · While Data Hub does not run every needed EDA-Probe yet, those it does not run still count: they show as Coming, and no Resource reaches 4 · Explored before its model type can be explored in full. Explored keeps its meaning ([DEC-ED-12](#dec-ed-12)). *Decided on 2026-11-21, by Max ([OP-ED-09](#op-ed-09)).*
- <a id="dec-ed-28"></a>**DEC-ED-28** · Impossible values never invents a highest number or a first date: Data Hub proposes only the rules it knows from the type and the role of a field, such as a count that is not negative or a week that starts on a Monday; a highest number or a first date only the Owner gives. *Decided on 2026-11-21, by Max ([OP-UX-119](../../design/principles.md#op-ux-119)).*
- <a id="dec-ed-29"></a>**DEC-ED-29** · The EDA comes to Claude now, for a User with Explore Resources: Claude shows the EDA of a Resource, with what to look at first, and runs an EDA-Probe as the User, through Data Hub, as the web app does. What reads more than runs freely, the User approves in the frame Claude shows; the reading of a result is always the User's, given in the frame or in Data Hub, never by Claude. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-30"></a>**DEC-ED-30** · Impossible values covers a Key Field only once it has a rule: a field Data Hub knows no rule for, such as a text that is not mapped, stays not covered under Correctness until someone gives it one, and the EDA-Probe runs once every Key Field it is set on has a rule. A run never counts a field without a rule as checked. *Decided on 2026-11-21, by Max ([OP-ED-10](#op-ed-10)).*
- <a id="dec-ed-31"></a>**DEC-ED-31** · A field mapped to an Entity is left out of Impossible values: its possible values are those of the Entity, which Values without a match checks, so the Owner is never asked for the same list twice. Values without a match is therefore needed for every model type as soon as a Key Field is mapped ([DEC-ED-19](#dec-ed-19)); without a mapped Key Field it is not. *Decided on 2026-11-21, by Max ([OP-ED-10](#op-ed-10)).*
- <a id="dec-ed-32"></a>**DEC-ED-32** · Row count is no EDA-Probe of its own: a number of rows says little alone, and The Grain holds and Nulls per Key Field count them already. The rows are a fact of the EDA, shown with it from the last run that counted them; their change between runs comes with the EDA-Rerun ([OP-ED-05](#op-ed-05)). Whether every combination of the Grain has a row, for an aggregate, is a question of its own ([OP-ED-11](#op-ed-11)). *Decided on 2026-11-21, by Max, after the detail of Row count was drawn and found to add little next to the Grain.*
- <a id="dec-ed-33"></a>**DEC-ED-33** · Distribution of categories is set on the text fields among the Key Fields, mapped ones too, and on any other text added, each with its own result. The User chooses what it weighs by: a number that adds up, the one its role names first, or rows; a unique count is not offered. For an aggregate or a fact it starts from the number that adds up, as a row there is a period and a group. Its result per field: the 10 values that weigh most with their share, the rest together, the empty values apart, the number of values, and how many weigh less than 0.1% each. Data Hub always reads it as for you to judge, as Distribution of numbers; whether two values are one written two ways is left to Variants of one category. *Decided on 2026-11-21, by Max.*
- <a id="dec-ed-34"></a>**DEC-ED-34** · Date range is set on the date its role names, which it needs, and on any other date added, each with its own result: the first and the last value, the periods between, and the last against today, on a timeline that marks today and the Reliable Since of the Resource Card. It is up to date when the last is the current period or the one before; for a day, today or yesterday. Data Hub reads it as expected when it is up to date, and as look at this when it is behind, naming by how much; the Owner may read that as known, for a table that stopped on purpose. Reliable Since is shown, not read. A date in the future is left to Impossible values, a date that stands for nothing to Disguised nulls, periods without rows to Volume over time. *Proposed by Claude on 2026-11-21 and built at Max's go the same day; its three open points (the rule for up to date, behind read as look at this, and Reliable Since shown only) confirmed by Max on 2026-11-22.*
- <a id="dec-ed-35"></a>**DEC-ED-35** · Disguised nulls is set on every Key Field, as Nulls per Key Field, and on any other field added. Per field it counts the rows that say nothing: no value at all, or a value that fills the cell but stands for nothing, from a list Data Hub proposes per kind of field and that is kept per EDA, where the User takes out a value that is real in this table and adds one it uses. In a text: the empty text, only spaces, n/a, na, null, none, unknown, onbekend, -, ? and tbd, whatever their capitals and the spaces around them; in a date: 1900-01-01, 1970-01-01, 0001-01-01 and 9999-12-31; in a number: -1 and nines only; zero is never one. Its result per field is the number of rows that say nothing, with the values found and their rows. Data Hub reads none as expected, some as for you to judge, and some in a field that holds a role of its model type as look at this, as Nulls per Key Field ([DEC-ED-22](#dec-ed-22)). *Decided on 2026-11-22, by Max, from [eda-probe-disguised](../../design/screens/eda-probe-disguised.html).*
- <a id="dec-ed-36"></a>**DEC-ED-36** · Dig into opens on a page of its own in the tab Steps, as the detail of an EDA-Probe, as drawn in [eda-dig](../../design/screens/eda-dig.html). It starts from a row of a result with something to read: a field with empty values (Nulls per Key Field), a field with values that say nothing (Disguised nulls), or a value of a text (Distribution of categories). On top stands the selection, as conditions that can be narrowed or taken off, with its rows against all rows. Its result sets the selection against the rest of the table: over time, on the date its role names, the share of the selection per period, with the period where that share breaks; with its other Key Fields, per text the values that differ most between the selection and the rest, each with its share in both, their ratio, and whether a difference this large could be chance, at a margin of 95% ([DEC-ED-14](#dec-ed-14)), and per number its median and mean in both. A sentence names what the rows have in common. What it found can become a Known Gap, its text and scope proposed, which is saved on the Resource Card as any Known Gap; be dug further, a condition added; or be queried in Query. It runs through query as the User, as every EDA-Probe, and changes nothing of the EDA. *Decided on 2026-11-22, by Max: the page as drawn.*
- <a id="dec-ed-37"></a>**DEC-ED-37** · While The Grain holds is needed and not complete, it is the best next step, whatever else misses more: every other result leans on what one row is. After it, the best next step follows [DEC-ED-16](#dec-ed-16). *Decided on 2026-11-22, by Max.*
- <a id="dec-ed-38"></a>**DEC-ED-38** · Each reading of a result leads to what Data Hub already has, offered and filled in from the result, never done without the User. Expected asks nothing more. Known is recorded on the Resource Card as the one follow-up that fits the EDA-Probe: a Known Gap where data is missing, a pitfall where the data is easy to misread. A problem is reported, with a Signal to the Data Team. A Resource can have many pitfalls, each an item of its own, as its Known Gaps are. A Known Gap, a pitfall and a Signal made from a result each keep where they came from: the EDA-Probe, the field (or the table as a whole) and the run; and the reading keeps what it led to, so that each links to the other. A problem that is still open does not keep a Resource from 4 · Explored ([DEC-ED-21](#dec-ed-21)). *Decided on 2026-12-02, by Max: "1 no, 2 offered, 3 the one that fits, but it will always be linked to this EDA so we need pitfall to be able to be 'many' and we need both pitfall as well as known gap to be able to be linked to a specific field from a specific probe."*
- <a id="dec-ed-39"></a>**DEC-ED-39** · What follows a reading is written in the card of the result, folding open under its readings. Expected closes the card. Known and A problem both lead to a Known Gap, a pitfall or both, for that EDA-Probe and field: both are offered, filled in from the result, the one that fits the EDA-Probe ticked, and either can be written or rewritten, also later. A problem marks what it records as an issue: a Known Gap or a pitfall that stays on the Resource Card and goes with the Resource everywhere it is used, until the Data Team removes it. This takes the place of "the one follow-up that fits" of [DEC-ED-38](#dec-ed-38). *Decided on 2026-12-02, by Max: "Folding it open is the elegant solution, expected 'closes', known you are able to (re)write both the gap and or the pitfall assigned to the specific probe field, the problem just the same. … A problem also leads to a gap or a pitfall which can get removed by the Data Team but is an issue that gets carried along all the way."* *Note of 2026-12-02, by Max: what is recorded from a result is the same Known Gap or pitfall as on the Resource Card, written with the same component, so that a change on either side shows on both.*
- <a id="dec-ed-40"></a>**DEC-ED-40** · A Known Gap or pitfall recorded from a result lives as long as that reading does. Reading the result as Expected afterwards, also one read as Known or A problem before, drops what was recorded from it from the Resource Card; so does taking its field out of the EDA-Probe. An issue is not removed on its own: once it is fixed, by the Data Team or the Owner, the EDA-Probe runs again, and the Owner or the Data Team reads the new result as Expected, which drops the issue. This takes the place of "until the Data Team removes it" of [DEC-ED-39](#dec-ed-39). What was recorded on the Resource Card without the EDA is never dropped this way. *Decided on 2026-12-02, by Max: "Owner and or Data Team seems logic; if Data Team fixes, then you first run the EDA and then you say ok. Also if one was not ok but you mark it as ok afterwards, the gap and pitfall drops. Also you remove a field that had a pitfall or gap from an EDA, they drop."* *Note of 2026-12-02, by Max: taking a field out of an EDA-Probe drops every Known Gap and pitfall recorded from its result, also one marked as an issue. Taking it out is the Owner's choice: they say the EDA-Probe on that field no longer matters, and so accept that what it signalled goes with it; whoever finds it important leaves the field in. "If someone alters the EDA by removing a field, the gaps and pitfalls assigned to it due to a problem or an issue also drop; the choice is the Owner's, who says the probe on this field isn't relevant anymore, so by doing this he admits the signals also to be removed; if the Owner thinks it is important, leave it on."*
- <a id="dec-ed-41"></a>**DEC-ED-41** · A pitfall is about the metadata, how the data is read, never about the data: it has its text alone, without a period, fields or rows. As soon as rows are selected, it is a Known Gap. *Decided on 2026-12-02, by Max: "Pitfall for me has no reference to a period or whatsoever, it is on meta-data not data. Once you start selecting lines these are gaps, not pitfalls."*
- <a id="dec-ed-42"></a>**DEC-ED-42** · The name of an EDA-Probe names the concept it rests on: in Dutch, the English name of the concept between brackets behind it, pointing to its Learning Card, as proposed in [OP-ED-16](#op-ed-16): The Grain holds, Grain; Nulls per Key Field and Disguised nulls, Empty, zero and unknown; Volume over time, Time series; Distribution of numbers and of categories, Distribution; Date range, none yet. *Decided on 2026-12-02, by Max: "Your suggestion on linking probes, great, good idea."*

## Terms

| Term | Meaning |
| --- | --- |
| EDA-Setup | The first phase of an EDA: applying it to a Resource, choosing which EDA, for which kind of table and which fields matter. It gives its EDA-Probes and their first run, the first EDA-Profile, and sets how often the EDA-Probes run again. |
| EDA-Rerun | Running the EDA-Probes of an EDA again. It gives a new EDA-Profile. |
| EDA-Revalidation | Reconsidering the EDA-Setup of a Resource, triggered by a change to its table, by heavy use of fields the EDA does not include, or by other triggers still to decide. |
| EDA-Profile | The registered results of one run of the EDA-Probes of an EDA: a picture of the data of a Resource at that moment. The EDA-Setup gives the first; each EDA-Rerun gives a new one. |
| EDA-Step | One part of the Resource that an EDA validates, such as its gaps or its weight. It holds EDA-Probes. |
| EDA-Probe | One query of an EDA-Step that measures one aspect of the data of a Resource, on the fields it is set on: one field, a pair or group of fields, or the table as a whole. It gives a result per field, or per pair or group, such as the nulls of each Key Field. |
| Key Field | A field of a Resource that matters, marked on its Resource Card. An EDA covers at least the Key Fields of its Resource. |

## Flow

1. **EDA-Setup.** The Owner applies an EDA to a Resource at 3 · Confirmed: which EDA, for which kind of table, and which fields matter. Data Hub suggests the EDA-Probes for its model type; the Owner adds them, configures each ([DEC-ED-13](#dec-ed-13)), and runs them. The result is the first EDA-Profile: a static picture of the Resource at that moment. The EDA-Setup also sets how often the EDA-Probes run again. Completing it makes the Resource 4 · Explored.
2. **EDA-Rerun.** The EDA-Probes run again and register a new EDA-Profile ([DEC-ED-06](#dec-ed-06)). How an EDA-Rerun starts, and what follows, is [OP-ED-05](#op-ed-05).
3. **EDA-Revalidation.** The EDA-Setup itself is reconsidered, triggered by a change to the table, by heavy use of fields the EDA does not include, or by other triggers ([OP-ED-04](#op-ed-04)). It leads back into the EDA-Setup.

## EDA-Steps and EDA-Probes

What each EDA-Probe reads, and per model type whether it is Must (M), Should (S) or Could (C), or not offered (–) ([DEC-ED-11](#dec-ed-11), [DEC-ED-12](#dec-ed-12)). The roles are those of [FR-CO-44](03-collections.md#fr-co-44).

| EDA-Step | EDA-Probe | Reads | `event` | `state` | `fact` | `dimension` | `aggregate` | `other` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Basis | The Grain holds | The Grain | M | M | M | M | M | M |
| Basis | Date range | When it happened; created and updated at; when it occurred; the period | M | M | M | – | M | – |
| Basis | Volume over time, with empty periods | The same date, or as of when for a state | M | C ¹ | M | – | M | – |
| Basis | Settling between EDA-Reruns, of the rows and of the Key Fields ([DEC-ED-18](#dec-ed-18)) | When it happened; when it occurred; the Key Fields | S | – | S | – | C | – |
| Basis | How often things change | Updated at | – | C | – | – | – | – |
| Gaps | Nulls per Key Field | The Key Fields | M | M | M | M | M | M |
| Gaps | Disguised nulls, such as empty strings, "N/A" or 1900-01-01 | The Key Fields | M | M | M | M | M | M |
| Gaps | Where gaps cluster, by period or segment | A date of a role, or a segment | S | S | S | C | S | C |
| Gaps | Values without a match | The mapped fields, at least the mapped Key Fields ([DEC-ED-19](#dec-ed-19)); needed only once a Key Field is mapped ([DEC-ED-31](#dec-ed-31)) | M | M | M | M | M | M |
| Weight | Distribution of numbers, with its mean and median ² | Measures, counts and sums | M | M | M | M | M | M |
| Weight | Distribution of categories | The Key Fields | M | M | M | M | M | M |
| Weight | Share per segment | The segment fields | S | S | S | S | S | C |
| Weight | Outliers, outside Q1 − 1.5 × IQR and Q3 + 1.5 × IQR | Measures, counts and sums | S | S | S | C | S | C |
| Weight | The mode: the value that comes most often, and its share ² | The Key Fields | S | S | S | S | S | S |
| Weight | Spread: range, interquartile range, variance and standard deviation ² | Measures, counts and sums | S | S | M | S | M | S |
| Correctness | Impossible values, such as a surface of 0 or a date in the future | Every field | M | M | M | M | M | M |
| Correctness | Numbers or dates stored as text | The text fields | S | S | S | S | S | S |
| Correctness | Variants of one category in case, spacing or spelling | The categories | S | S | S | M | C | S |
| Correctness | Relationships hold through an Entity and identifier ([FR-RC-08](05-resource-card.md#fr-rc-08)) | The mapped fields, at least the mapped Key Fields ([DEC-ED-19](#dec-ed-19)) | M | M | M | S | C | S |
| Correctness | Dates in order: created before updated, none in the future | Created and updated at | – | M | – | – | – | – |
| Correctness | The aggregate adds up to its source | Counts and sums | – | – | – | – | S | – |
| Relations between fields | Derived values agree, such as price per m² | Fields of the domain | C | C | C | C | C | C |
| Relations between fields | Differences between segments ³ | The segment fields | S | C | S | C | S | C |
| Relations between fields | Correlations between Key Fields ³ | The numbers among them | C | C | C | C | C | C |
| Relations between fields | Chance, per segment: how often something happens, and whether it depends on another field ² ³ | A condition and the segment fields | C | C | C | C | C | C |

¹ For a state that keeps its history: as of when is chosen.

² Added or extended on 2026-11-16 ([DEC-ED-14](#dec-ed-14)).

³ Says whether what it found is real or could be chance, with its margin ([DEC-ED-14](#dec-ed-14)).

## Requirements

The first build ([DEC-ED-26](#dec-ed-26)) holds the section EDA, the start of an EDA, its tab Steps, the detail of an EDA-Probe, and four EDA-Probes: The Grain holds, Nulls per Key Field, Volume over time, with empty periods, and Distribution of numbers. The second adds Distribution of categories and Date range ([FR-ED-17](#fr-ed-17), [FR-ED-18](#fr-ed-18)). The tabs Overview and Profile and the EDA-Rerun ([OP-ED-05](#op-ed-05)) come later. The list to add an EDA-Probe, the guide of an EDA in the Flow Box, and the EDA in Claude follow it ([FR-ED-13](#fr-ed-13) to [FR-ED-16](#fr-ed-16)).

<a id="fr-ed-01"></a>
### FR-ED-01 · Only who may explore Resources works on an EDA

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-25](#dec-ed-25)) · **Screens:** [eda](../../design/screens/eda.html)

The section EDA, Start the EDA on a Resource, and every change and run on an EDA need the Permission Explore Resources (`eda.use`). Only the Permission group Admin has it to start. A User without it sees neither the section nor Start the EDA; the Level of a Resource, Explored included, everyone sees as before.

**Makes easy:** trying the EDA with the Data Admins before business works with it. **Makes hard:** an EDA started by someone who may not explore Resources.

<a id="fr-ed-02"></a>
### FR-ED-02 · Start the EDA of a Resource from its maturity ladder

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-20](#dec-ed-20)) · **Screens:** [resource-overview](../../design/screens/resource-overview.html), [eda](../../design/screens/eda.html)

On the Maturity part of the Overview of a Resource at 3 · Confirmed without an EDA, a User with `eda.use` sees Start the EDA at 4 · Explored. It creates the EDA of the Resource, In progress, and opens it in the section EDA. A Resource has at most one EDA. While its EDA is in progress, the ladder says how many of its needed EDA-Probes are complete, with a bar, and offers Open its EDA ([DEC-UX-320](../../design/principles.md#dec-ux-320)).

**Makes easy:** starting the EDA where the next Level is read. **Makes hard:** a second EDA on the same Resource, or an EDA on a Resource that is not confirmed yet.

<a id="fr-ed-03"></a>
### FR-ED-03 · The section EDA lists the EDAs and the Resources ready for one

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-15](#dec-ed-15)) · **Screens:** [eda](../../design/screens/eda.html)

The section EDA stands in the rail after Charts, with the binoculars icon, for a User with `eda.use`. Its panel lists, by Collection, the Resources the User sees with an EDA, each with its status, In progress or Explored, and how many needed EDA-Probes it still has to go; under them, as Ready for an EDA, the Resources at 3 · Confirmed or above without one. A Resource opens its EDA; one ready for an EDA opens its Maturity, where Start the EDA is.

**Makes easy:** seeing where each EDA stands, and which Resources are ready for one. **Makes hard:** losing an EDA that was started and not finished.

<a id="fr-ed-04"></a>
### FR-ED-04 · The tab Steps shows the EDA-Setup per EDA-Step and its state

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-16](#dec-ed-16)) · **Screens:** [eda](../../design/screens/eda.html)

Under the title of the page of an EDA stand its status, the Level of its Resource and the rows of its table, as the last run that counted them says ([DEC-ED-32](#dec-ed-32)). The page has the tabs Overview, Steps and Profile; Overview, filled in later, and Profile, greyed while the EDA-Setup is not complete, say what will come there ([DEC-UX-321](../../design/principles.md#dec-ux-321)). Steps shows on the left a row per EDA-Step ([DEC-ED-11](#dec-ed-11)), each with how many of its needed EDA-Probes are complete, a card per EDA-Probe added, with its result in a sentence, Data Hub's reading and the fields it is set on, and, while the EDA-Step has EDA-Probes not added yet, one empty tile, Add probe, which opens the list to add an EDA-Probe at that EDA-Step ([FR-ED-13](#fr-ed-13)). On the right: the needed EDA-Probes complete, as a number and a bar; what the EDA covers in its four places; the best next step; the EDA-Probes on the table as a whole; and per field, in the order of the Resource Card, what covers it per EDA-Step, the Key Fields marked ([DEC-UX-322](../../design/principles.md#dec-ux-322), [DEC-UX-323](../../design/principles.md#dec-ux-323)).

**Makes easy:** seeing what the EDA-Setup still needs, and where. **Makes hard:** taking an EDA for done while a Key Field is not covered.

<a id="fr-ed-05"></a>
### FR-ED-05 · Data Hub knows which EDA-Probes each model type needs

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-12](#dec-ed-12)) · **Screens:** [eda](../../design/screens/eda.html)

For every model type Data Hub keeps the EDA-Probes of [the table](#eda-steps-and-eda-probes): needed, suggested or on request, or not offered, each with its EDA-Step and what it reads. An EDA counts its needed EDA-Probes from it, and a needed EDA-Probe is complete once it has run, set on every Key Field it applies to ([DEC-ED-17](#dec-ed-17), [DEC-ED-21](#dec-ed-21)). An EDA-Probe Data Hub cannot run yet is shown as coming; it still counts as needed ([OP-ED-09](#op-ed-09)).

**Makes easy:** knowing, for any Resource, which EDA-Probes its kind of table needs. **Makes hard:** an EDA-Setup that skips an EDA-Probe its model type needs.

<a id="fr-ed-06"></a>
### FR-ED-06 · The detail of an EDA-Probe adds it and runs it

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-13](#dec-ed-13), [DEC-ED-21](#dec-ed-21)) · **Screens:** [eda-probe](../../design/screens/eda-probe.html), [eda-probe-nulls](../../design/screens/eda-probe-nulls.html), [eda-probe-volume](../../design/screens/eda-probe-volume.html), [eda-probe-distribution](../../design/screens/eda-probe-distribution.html)

The detail of an EDA-Probe opens in the tab Steps, in two columns ([DEC-UX-324](../../design/principles.md#dec-ux-324)): on the left what it does, with its drawing, animated once, with Replay, why it matters, its parameters, the fields it is set on among them, and Run; on the right its result, the conclusion on top. Run adds the EDA-Probe to the EDA and runs it now; then it offers Run again. A run reads through query as the User who runs it: up to what their Permission group lets run freely it runs, above that up to what they may approve they approve it, and above that it does not run, saying so. Every run is in the Query Log. Its result is kept with the EDA, each run with who ran it and when.

**Makes easy:** seeing what an EDA-Probe does before it runs, and its result where it was asked. **Makes hard:** an EDA-Probe that reads more than its User may, or a result without who ran it.

<a id="fr-ed-07"></a>
### FR-ED-07 · The Grain holds

**Status:** Implemented · **Source:** Max, 2026-11-21 · **Screens:** [eda-probe](../../design/screens/eda-probe.html)

The Grain holds is set on the fields of the Grain of the Resource, as the Data Team recorded it, and has no parameters of its own. A Resource without recorded Grain fields cannot run it: it says that the Data Team records its Grain first. Its result: the rows, the Grain values, how many Grain values are on more than one row and how many rows they cover, the rows with an empty Grain field, and up to 5 Grain values on more than one row with their rows; drawn as how many Grain values are on one row, two, three, or more, the wrong side shaded. Data Hub reads it as expected when no Grain value is on more than one row and none is empty, and look at this otherwise.

**Makes easy:** knowing that every row is one thing before reading any other result. **Makes hard:** counts and sums that double up unseen.

<a id="fr-ed-08"></a>
### FR-ED-08 · Nulls per Key Field

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-22](#dec-ed-22)) · **Screens:** [eda-probe-nulls](../../design/screens/eda-probe-nulls.html)

Nulls per Key Field is set on every Key Field, mapped ones too, and has no parameters of its own. Its result is a row per field, in the order of the Resource Card ([DEC-UX-326](../../design/principles.md#dec-ux-326)): filled and empty as a bar, the share empty and how many rows, and Data Hub's reading with why: as expected without empty values, for you to judge with some, and look at this when the field holds a role of its model type.

**Makes easy:** seeing how much is missing in the fields that matter. **Makes hard:** an empty field that a count or average silently leaves out.

<a id="fr-ed-09"></a>
### FR-ED-09 · Volume over time, with empty periods

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-23](#dec-ed-23)) · **Screens:** [eda-probe-volume](../../design/screens/eda-probe-volume.html)

Volume over time is set on the date its role names, which it needs, and on any other date added, each with its own result. It counts per the unit of its date, the rows, and for an aggregate or a fact also the sum of the field that adds up. Its result per date: a sentence; the volume over the whole history, drawn per 7, 14, 21 or 28 days as chosen on the chart, the periods without rows hatched, the current one dotted; and how calm each unit is, against its own average: lowest to highest, P25 to P75, the median, and the standard deviation, also as a share of the average. Data Hub reads a period without rows between the first and the last as look at this, and as expected otherwise.

**Makes easy:** finding a break in the data, and the unit in which its volume is calm. **Makes hard:** a quiet week that is a break, taken for a quiet week.

<a id="fr-ed-10"></a>
### FR-ED-10 · Distribution of numbers

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-24](#dec-ed-24)) · **Screens:** [eda-probe-distribution](../../design/screens/eda-probe-distribution.html)

Distribution of numbers is set on the numbers among the Key Fields, which it needs, and on any other number added, each with its own result. Its bins have a round width chosen by Data Hub, about twelve of them, and everything from about P95 in one open bin, the tail; the User may change both. Its result per field: a sentence naming the shape, the rows per bin with the middle half from P25 to P75, the median and the mean drawn, the tail apart, and the lowest, P25, median, P75, highest and mean. Data Hub reads it as for you to judge.

**Makes easy:** seeing where the weight of a number lies. **Makes hard:** reporting an average that describes almost no row.

<a id="fr-ed-11"></a>
### FR-ED-11 · Each result is read, by Data Hub and by who works on the EDA

**Status:** Implemented · **Source:** Max, 2026-11-16 · **Screens:** [eda-probe](../../design/screens/eda-probe.html), [eda-probe-nulls](../../design/screens/eda-probe-nulls.html), [eda-probe-volume](../../design/screens/eda-probe-volume.html), [eda-probe-distribution](../../design/screens/eda-probe-distribution.html)

Every result of an EDA-Probe, per field where it is set on several, carries Data Hub's reading: as expected, look at this, or for you to judge. Who works on the EDA reads each result with something to read as Expected, Known or A problem; the reading is kept with who gave it and when, and can be changed. The EDA-Setup does not wait for it ([DEC-ED-21](#dec-ed-21)). Turning Known into Known Behaviour and A problem into a Signal comes later ([DEC-ED-38](#dec-ed-38), [OP-ED-14](#op-ed-14)).

**Makes easy:** keeping what business made of each result. **Makes hard:** a result that looks wrong and that nobody read.

<a id="fr-ed-12"></a>
### FR-ED-12 · The EDA-Setup complete makes the Resource 4 · Explored

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-MR-21](06-maturity-and-release.md#dec-mr-21)) · **Screens:** [eda](../../design/screens/eda.html), [resource-overview](../../design/screens/resource-overview.html)

Once every needed EDA-Probe of an EDA is complete, the EDA is Explored and its Resource 4 · Explored ([FR-MR-22](06-maturity-and-release.md#fr-mr-22)); its Log says so. An EDA-Rerun, a result that reads badly or a Key Field marked later lowers nothing; a Key Field the EDA does not cover gives a warning that names it ([DEC-ED-07](#dec-ed-07)).

**Makes easy:** a Level that says the data was explored, with the EDA behind it. **Makes hard:** Explored without its needed EDA-Probes.

<a id="fr-ed-13"></a>
### FR-ED-13 · The list to add an EDA-Probe

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-UX-328](../../design/principles.md#dec-ux-328)) · **Screens:** [eda](../../design/screens/eda.html)

Add probe opens a sheet with every EDA-Probe the model type of the Resource is offered ([DEC-ED-12](#dec-ed-12)), per EDA-Step in their order, opened at the EDA-Step of its tile, with a search that has the focus at once. Each EDA-Probe shows its name, the question it asks of this Resource, whether it is Needed, Suggested or On request, and its state: added, with Data Hub's reading; set on part of what it needs; ready to add; or Coming, while Data Hub does not run it ([DEC-ED-27](#dec-ed-27)). Filters show all, the needed ones, those Data Hub runs, or those added. A click opens its detail, where Run adds it ([FR-ED-06](#fr-ed-06)); a Coming one opens nothing. An EDA-Probe not offered for its model type is not listed.

**Makes easy:** finding the EDA-Probe that asks the question one has about the data. **Makes hard:** adding an EDA-Probe that does not fit the kind of table.

<a id="fr-ed-14"></a>
### FR-ED-14 · The guide of an EDA, in the Flow Box

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-UX-327](../../design/principles.md#dec-ux-327)) · **Screens:** [eda](../../design/screens/eda.html), [eda-probe](../../design/screens/eda-probe.html)

Starting an EDA opens its guide: the [Flow Box](../../design/principles.md#flow-box) with the flow Set up its EDA, one step per needed EDA-Probe, in the order of the EDA-Steps and grouped under them. A step is done once its EDA-Probe is complete, with Data Hub's reading and its result in a few words; open with what it misses; or Coming while Data Hub does not run it, and still counted. The step to do now is the best next step of the EDA, as its page proposes; it unfolds What, Why and How, its Learning Card where one is written, and Open the EDA-Probe, which opens its detail. On the tab Steps of its EDA the Flow Box is folded to its strip, as the page shows the same; on the detail of an EDA-Probe and on every other page of Data Hub it is open, until it is closed. Guide me, beside the title of the page of the EDA, brings it back. It is there for a User with Explore Resources while the EDA is in progress, and it is one Flow Box at a time ([DEC-UX-308](../../design/principles.md#dec-ux-308)).

**Makes easy:** keeping the next EDA-Probe in view while looking at the data elsewhere. **Makes hard:** losing track of what the EDA-Setup still needs.

<a id="fr-ed-15"></a>
### FR-ED-15 · Claude shows the EDA of a Resource

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-29](#dec-ed-29)) · **Screens:** [mcp-eda](../../design/screens/mcp-eda.html)

For a User with Explore Resources, Claude reads the EDA of a Resource (`get_eda`) and shows it as an MCP App (`show_eda`): the Resource, the status of its EDA, its Level and how many needed EDA-Probes are complete, with the bar of the EDA-Setup; then how many results Data Hub reads as look at this or for you to judge, and whether the User read them; then per EDA-Step each EDA-Probe added, with its reading, its result in a sentence and what it is set on; and the needed ones Coming, named once. The charts stay in Data Hub, where Open in Data Hub leads. Without Explore Resources Claude has no EDA tools ([DEC-ED-25](#dec-ed-25)).

**Makes easy:** asking Claude where an EDA stands and what to look at first. **Makes hard:** taking an EDA for done because a few of its results read well.

<a id="fr-ed-16"></a>
### FR-ED-16 · Claude runs an EDA-Probe as the User

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-29](#dec-ed-29)) · **Screens:** [mcp-eda](../../design/screens/mcp-eda.html)

Claude runs an EDA-Probe Data Hub runs (`run_eda_probe`), on the fields it is set on or those the User names, through the same service as the web app and as the User ([FR-ED-06](#fr-ed-06)). Within what runs freely it runs, the EDA-Probe is added when it was not, and the frame shows its conclusion and its result per field. From there up to what the User may approve, the frame asks the User to approve it, which Claude cannot do; above that it does not run. The User gives the reading of a result with the buttons in the frame, or in Data Hub; Claude never gives it. Starting an EDA stays in Data Hub.

**Makes easy:** running an EDA-Probe again from a conversation, after a fix. **Makes hard:** Claude reading a result for the User, or running past what the User may run.

<a id="fr-ed-17"></a>
### FR-ED-17 · Distribution of categories

**Status:** Implemented · **Source:** Max, 2026-11-21 ([DEC-ED-33](#dec-ed-33)) · **Screens:** [eda-probe-categories](../../design/screens/eda-probe-categories.html)

Distribution of categories is set on the text fields among the Key Fields, which it needs, and on any other text added, each with its own result. It weighs each value by the number that adds up the User chooses, or by rows; for an aggregate or a fact it starts from the number that adds up. Its result per field: a sentence naming where the weight lies, the 10 values that weigh most with their share, the rest together, the empty values apart, the number of values, and how many weigh less than 0.1% each. Data Hub reads it as for you to judge.

**Makes easy:** seeing which few values carry most of the weight. **Makes hard:** comparing by a category one of whose values carries nearly everything, without knowing it.

<a id="fr-ed-18"></a>
### FR-ED-18 · Date range

**Status:** Implemented · **Source:** Claude, 2026-11-21, confirmed by Max on 2026-11-22 ([DEC-ED-34](#dec-ed-34)) · **Screens:** [eda-probe-daterange](../../design/screens/eda-probe-daterange.html)

Date range is set on the date its role names, which it needs, and on any other date added, each with its own result: the first and the last value, the periods between, how many periods the last is behind the current one, and how many lie before the Reliable Since of the Resource Card, on a timeline with today. Data Hub reads it as expected when the last is the current period or the one before, and as look at this when it is behind.

**Makes easy:** seeing at once whether a table is still loaded. **Makes hard:** taking a table that stopped weeks ago for a quiet one.

<a id="fr-ed-19"></a>
### FR-ED-19 · Disguised nulls

**Status:** Implemented · **Source:** Max, 2026-11-22 ([DEC-ED-35](#dec-ed-35)) · **Screens:** [eda-probe-disguised](../../design/screens/eda-probe-disguised.html)

Disguised nulls is set on every Key Field and on any other field added, each with its own result: how many rows say nothing, those without a value among them, and the values found that fill the field but stand for nothing, each with its rows. It looks for the values of the lists Data Hub proposes per kind of field, which the EDA keeps as they are edited: a value that is real in this table is taken out, one the table uses is added. Zero is never one. Data Hub reads a field where nothing says nothing as expected and asks no reading for it, one with some as for you to judge, and one with some that holds a role of its model type as look at this.

**Makes easy:** finding the Gaps that a count of empty values cannot see, such as a field full of n/a or 1900-01-01. **Makes hard:** taking a field for complete because every cell holds something.

<a id="fr-ed-20"></a>
### FR-ED-20 · Dig into what a result found

**Status:** Implemented · **Source:** Max, 2026-11-22 ([DEC-ED-36](#dec-ed-36)) · **Screens:** [eda-dig](../../design/screens/eda-dig.html)

A row of a result with something to read has Dig into: a field with empty values in Nulls per Key Field, a field with values that say nothing in Disguised nulls, and a value of a text in Distribution of categories. It opens a page in the tab Steps with the selection of rows on top, as conditions in words, and how many rows it holds of all rows. A condition can be taken off, and one added: Narrow it. Its result sets the selection against the rest of the table: over time, on the date its role names, the share of the selected rows per period, and the period from which that share breaks, when it does; per other Key Field that is a text, the values that differ most between the selection and the rest, each with its share in both, how many times more often it is in the selection, and whether that could be chance; per other Key Field that is a number, its median and mean in both. A sentence names what the selected rows have in common. From the page the User makes it a Known Gap of the Resource, its text and scope proposed and saved on the Resource Card; digs further, with a value found added as a condition; or opens the rows in Query. It runs through query as the User, with the Pre-flight of every EDA-Probe, and changes nothing of the EDA.

**Makes easy:** finding out why rows are empty or say nothing, such as a source that started filling a field only from a date. **Makes hard:** recording a Known Gap without knowing which rows it holds for.

## Out of scope

- Personal data, for now ([DEC-ED-08](#dec-ed-08)).
- Monitoring itself: [Checks and monitoring](08-checks-and-monitoring.md). The EDA comes before it ([DEC-ED-02](#dec-ed-02)).

## Open points

Raised on 2026-11-15, in the review of the EDA proposal:

- [x] <a id="op-ed-01"></a>**OP-ED-01** · Decide which EDA-Steps and EDA-Probes an EDA offers. Proposal: the first cut of 2026-11-15. An EDA-Probe that reads another Resource points to it ([DEC-DH-68](../../overview/data-hub.md#dec-dh-68)). *Decided on 2026-11-16, by Max ([DEC-ED-11](#dec-ed-11)).*
- [x] <a id="op-ed-02"></a>**OP-ED-02** · Decide which EDA-Probes are required in which context: Must, Should or Could, per kind of table and per kind of field. *Decided on 2026-11-16, by Max ([DEC-ED-12](#dec-ed-12)).*
- [x] <a id="op-ed-03"></a>**OP-ED-03** · Decide whether an EDA needs table types, and whether they change what is required. Starting point: the model types a Resource already has, set by the Data Admin ([DEC-RC-10](05-resource-card.md#dec-rc-10)). The EDA proposal already asks volume over time only of event and fact tables. *Decided on 2026-11-16, by Max ([DEC-ED-10](#dec-ed-10)).*
- [ ] <a id="op-ed-04"></a>**OP-ED-04** · Decide what triggers an EDA-Revalidation, how it starts and what happens. Candidates: a field added, removed or retyped ([FR-MR-12](06-maturity-and-release.md#fr-mr-12)); a logic Change ([DEC-DH-27](../../overview/data-hub.md#dec-dh-27)); heavy use of fields the EDA does not include, from a meta-analysis of usage at a later stage; a field newly marked a Key Field. Part of it: how Data Hub asks whether a new field is a Key Field. Proposal: the Message on a changed schema asks the Owner, field by field ([MSG-RES-03](message-catalogue.md#msg-res-03)). *Note of 2026-11-16, by Max: a change of model type triggers one ([DEC-RC-22](05-resource-card.md#dec-rc-22)); an EDA-Setup starts only when the model type has every field it asks for ([DEC-CO-27](03-collections.md#dec-co-27)).*
- [ ] <a id="op-ed-05"></a>**OP-ED-05** · Decide how an EDA-Rerun starts and what follows. Candidates: on the schedule set in the EDA-Setup, and on demand by the Owner. Monitoring already runs its queries as Data Hub on a schedule ([DEC-CM-16](08-checks-and-monitoring.md#dec-cm-16), [DEC-CM-28](08-checks-and-monitoring.md#dec-cm-28)). *Note of 2026-11-21: what an EDA-Rerun is compared with is the stored EDA-Profile of an earlier run, never the table as it was in BigQuery ([DEC-ED-18](#dec-ed-18)).*
- [ ] <a id="op-ed-06"></a>**OP-ED-06** · Decide whether EDA and monitoring need a service in Python, for methods SQL does not offer, such as changepoints and seasonal baselines ([FR-CM-38](08-checks-and-monitoring.md#fr-cm-38)). Proposal: not now. An EDA computes in BigQuery SQL, which returns only aggregates, and Data Hub works on those in TypeScript; this is revisited with FR-CM-38, as one service for both. *Note of 2026-11-16: the hypothesis tests and confidence intervals of [DEC-ED-14](#dec-ed-14) need no Python either: Data Hub computes them in TypeScript from the counts, means and variances the query returns.*
- [ ] <a id="op-ed-07"></a>**OP-ED-07** · Decide what happens to the Monitor of a Resource whose EDA goes, so that it drops to 3 · Confirmed ([FR-MR-07](06-maturity-and-release.md#fr-mr-07)).
- [ ] <a id="op-ed-08"></a>**OP-ED-08** · Align the other domains with this frame: Explored as "an EDA document is linked" ([DEC-MR-02](06-maturity-and-release.md#dec-mr-02), [FR-MR-03](06-maturity-and-release.md#fr-mr-03), [FR-MR-07](06-maturity-and-release.md#fr-mr-07), [DEC-MR-14](06-maturity-and-release.md#dec-mr-14), the Levels in the [definitions](../../definitions.md#maturity-levels), Learning Card K5.2, the Message catalogue, the screens and the texts of the app); 5 · Monitored only from 4 · Explored, with no Monitor on a Resource without an EDA ([DEC-CM-12](08-checks-and-monitoring.md#dec-cm-12)); and Data Hub writing nothing to BigQuery, also for the Aggregate Table of a Breakdown ([DEC-CM-18](08-checks-and-monitoring.md#dec-cm-18)). *Note of 2026-11-21: Explored is aligned: it means a complete EDA-Setup, in the definitions, [Maturity and release](06-maturity-and-release.md#dec-mr-21), Learning Card K5.2, the Message catalogue, the screens and the texts of the app. Monitored only from Explored, and the Aggregate Table, remain.*
- [x] <a id="op-ed-09"></a>**OP-ED-09** · Decide whether, while Data Hub cannot run every needed EDA-Probe yet, an EDA-Setup counts only those it can run. Proposal: no, Explored keeps its meaning ([DEC-ED-12](#dec-ed-12)): a needed EDA-Probe that is not built shows as coming and still counts, so that no Resource reaches 4 · Explored before its model type can be fully explored. *Raised on 2026-11-21, while writing the first build.* *Decided on 2026-11-21, by Max: as proposed ([DEC-ED-27](#dec-ed-27)).*
- [x] <a id="op-ed-10"></a>**OP-ED-10** · Decide two points of Impossible values, drawn as a proposal in [eda-probe-impossible](../../design/screens/eda-probe-impossible.html). First: a Key Field Data Hub knows no rule for, such as a text like `lead_channel`, stays not covered under Correctness until someone gives it a rule; running Impossible values does not cover it. Second: a field mapped to an Entity, such as `lead_source` to Lead sources, is left out of Impossible values, as its possible values are those of the Entity, which Values without a match checks; so the same list of allowed values is not asked twice. *Raised on 2026-11-21, during review: the third point of the proposal is decided ([DEC-ED-28](#dec-ed-28)), and Max asked what these two mean.* *Decided on 2026-11-21, by Max: both as proposed ([DEC-ED-30](#dec-ed-30), [DEC-ED-31](#dec-ed-31)), and Values without a match needed once a Key Field is mapped.*
- [ ] <a id="op-ed-11"></a>**OP-ED-11** · Decide whether an aggregate gets an EDA-Probe "Every combination present": whether every value of each Grain field has a row with every other, such as every lead source in every week, told apart from a value that starts later than the table, and holes matched with its Known Gaps. Proposal: Suggested for an aggregate, built after the needed ones. Drawn once as Row count, in [eda-probe-rowcount](../../design/screens/eda-probe-rowcount.html), which is kept as the sketch of it. *Raised on 2026-11-21, during review ([DEC-ED-32](#dec-ed-32)).*
- [x] <a id="op-ed-12"></a>**OP-ED-12** · Decide how to dig into what a result found, such as the rows where a field says nothing: run the EDA-Probes again on that selection of rows, compared with the rest, to see what it has in common, such as before a date or with a value of another field; a correlation matrix on a selection. Following from it, Max asked to isolate the queries and the screens of the EDA-Probes, so that every EDA-Probe can run on a selection of rows as well as on the whole table, and such combinations can be made. *Raised on 2026-11-22, by Max, in the review of Disguised nulls.* **Decided** on 2026-11-22 as [DEC-ED-36](#dec-ed-36), built on every EDA-Probe running on a selection ([TR-ED-11](../technical/15-eda.md#tr-ed-11)).
- [ ] <a id="op-ed-13"></a>**OP-ED-13** · Query these rows on the page of Dig into opens a new query on the Resource, but without the selection: the User writes its conditions in the SQL, as its hover says. Starting a query with SQL given, the selection written in it, the lists of Disguised nulls included, asks for a way into Query that does not exist yet ([FR-ED-20](#fr-ed-20)). *Raised on 2026-11-22, by Claude, while building Dig into.*
- [ ] <a id="op-ed-14"></a>**OP-ED-14** · Decide how a result is read and handled, as drawn in [eda-reading](../../design/screens/eda-reading.html), step by step. Step 1, the card, decided as [DEC-UX-382](../../design/principles.md#dec-ux-382): per field a white card, its chart on the left and its numbers on the right in a table without a head, numbers aligned right, a line and its conclusion, and its foot with what is asked on the left and the three readings on the right. Step 2, what follows a reading, decided as [DEC-ED-39](#dec-ed-39) and [DEC-UX-383](../../design/principles.md#dec-ux-383); how an issue ends as [DEC-ED-40](#dec-ed-40); the pitfalls as a list on the Resource Card as [DEC-UX-384](../../design/principles.md#dec-ux-384). Step 3, the page, decided as [DEC-UX-385](../../design/principles.md#dec-ux-385): the introduction box on top, a row per field with its field as title, Remove in its corner, which asks in the alert box ([DEC-UX-386](../../design/principles.md#dec-ux-386)), its settings on the grey and its result in the white card, the dashed edge around the row while it waits, and Add a field under the rows. Proposed in the same drawing, to confirm: the line of the run between the introduction box and the rows, with the conclusion over all fields, what waits for a reading, when it ran and Run again; for the state added and not run yet (`?run=none`), where each card shows only a text in its middle (decided in DEC-UX-385), the line of the run saying what it will read, with Run; a field added to an EDA-Probe that ran, chosen in the title of its new row and waiting for Run again; and no Remove on The Grain holds, as the Grain is the Resource's own. Taking out a field with an open issue drops the issue too, decided in a note on [DEC-ED-40](#dec-ed-40); Remove says so before it is confirmed. The whole screen of Volume over time is drawn in this layout in [eda-probe-volume](../../design/screens/eda-probe-volume.html), on request of Max: the needed date without Remove, a date added with it, the settings of each date on the grey, and its chart, drawn per 7, 14, 21 or 28 days, in the card; its numbers stay per week and How calm, per unit opens on a click, decided as [DEC-UX-387](../../design/principles.md#dec-ux-387). Still open: where an issue shows wherever the Resource is used; whether the User who reported an issue may withdraw it; and whether the page of the EDA counts the results waiting for a reading and the issues open. *Raised on 2026-12-02, by Max; a first drawing, an action bar under each result, and a second, a tab in the corner of each box that opened a window, were replaced the same day by the card with its readings in its foot.*
- [ ] <a id="op-ed-15"></a>**OP-ED-15** · Decide how the query behind a result of one field of an EDA-Probe opens in the query editor, so that a User can take it further. *Raised on 2026-12-02, by Max, for later.*
- [x] <a id="op-ed-16"></a>**OP-ED-16** · Decide how the name of an EDA-Probe names the concept it rests on: in Dutch, the English name of the concept between brackets behind its name, pointing to its Learning Card, such as "Verdeling van getallen (Distribution)". Proposal, from the plan of the Learning Centre: The Grain holds, Grain (2.3.5, 3.1.3); Nulls per Key Field and Disguised nulls, Empty, zero and unknown (3.2.5); Volume over time, Time series (R1); Distribution of numbers and of categories, Distribution (R7, 4.2.2); Date range, none yet. Only 2.3.5 is written; the others are planned. Still to decide: whether English shows it too, where the name stands besides the detail (its card on the tab Steps, the list to add an EDA-Probe, Claude), and what a concept without a written card shows. *Raised on 2026-12-02, by Max, on the detail of Distribution of numbers in prod: "behind this it should say 'Distribution' in English within braces and pointing to a learning card; this is the concept".* **Decided** on 2026-12-02 as [DEC-ED-42](#dec-ed-42); where the name stands besides the detail, whether English shows it, and a concept without a written card are drawn with the layout of the page.

## Builds on

- [Data Hub overview](../../overview/data-hub.md), its [three forms of documentation](../../overview/data-hub.md#three-forms-of-documentation)
- [Maturity and release](06-maturity-and-release.md)
- [Resource card](05-resource-card.md): Key Fields and Known Behaviour
- [Checks and monitoring](08-checks-and-monitoring.md)
- [Claude](17-claude.md)
