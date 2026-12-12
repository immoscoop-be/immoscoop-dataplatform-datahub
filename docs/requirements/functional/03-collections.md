# Collections

| | |
| --- | --- |
| Domain | 3 of Data Hub · code `CO` |
| Type | Working document |
| Tags | context, decision, governance |
| Area | Tooling, Technical |
| Status | Specified; Collections, their Resources, the panel, the start screen and the page of a Collection implemented; adding with Grain and relations, the Lenses and the edge cases remain |
| Source of truth | This file |
| Migrated from | [ptditt - Tooling - Data Hub - Collecties](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1371504655) (Confluence, Dutch), last modified 2026-10-15, migrated 2026-10-17 |
| Last decisions | 2026-10-19: anyone creates a Collection, any Google group can be its Owner Unit, and a Collection is private or public ([DEC-CO-08](#dec-co-08) to [DEC-CO-12](#dec-co-12)); its icon is any outline icon of Tabler Icons but the logos of brands ([DEC-CO-13](#dec-co-13), [DEC-CO-14](#dec-co-14)). 2026-10-22: one panel in which a Collection unfolds to its Resources ([FR-CO-18](#fr-co-18) to [FR-CO-24](#fr-co-24)). 2026-10-23: a page per Collection ([FR-CO-25](#fr-co-25) to [FR-CO-31](#fr-co-31)), and only its Owner Unit adds Lenses and edits it ([DEC-CO-15](#dec-co-15)). 2026-10-25: adding Resources records the relation of every field and how a Resource is stored ([FR-CO-33](#fr-co-33), [FR-CO-34](#fr-co-34)); everyone builds Lenses on what they can see, and the Data Team may do everything in every Collection ([DEC-CO-17](#dec-co-17), [DEC-CO-18](#dec-co-18), [FR-CO-35](#fr-co-35)); icons come from Phosphor ([DEC-CO-19](#dec-co-19)). 2026-10-26: that step records the Grain of each Resource and maps every field as `is` or a relation type of the Domain Model ([FR-CO-33](#fr-co-33), [DEC-RC-05](05-resource-card.md#dec-rc-05) to [DEC-RC-08](05-resource-card.md#dec-rc-08)) |

**In one sentence:** a Collection is a functional domain of Immoscoop, such as web visits, leads or agencies, in which the Resources of that domain sit together under one Owner Unit; anyone can create one, and it is private or public.

*Functional domain 3 of Data Hub. Overview of all domains: [Functional domains](README.md).*

In library terms: just as a library arranges its shelves into collections, each with a curator who vouches for it, Data Hub arranges its Resources into Collections, each with an Owner Unit.

> **Note:** not to be confused with a dataset in BigQuery. That is why we deliberately speak of a Collection.

## Decisions

- <a id="dec-co-01"></a>**DEC-CO-01** · We speak of a Collection, not of a dataset or data set, to avoid confusion with the datasets of BigQuery.
- <a id="dec-co-02"></a>**DEC-CO-02** · A Collection is a functional domain of Immoscoop, not of the data and not of the Domain Model. It exists only in Data Hub.
- <a id="dec-co-03"></a>**DEC-CO-03** · Only the Data Team manages Collections: the members of the Role Group of the Data Team from [User management](02-user-management.md). *Note of 2026-10-19: anyone creates a Collection, and its Owner Unit manages it with the Data Team; adding and removing Resources stays with the Data Team ([DEC-CO-08](#dec-co-08)).*
- <a id="dec-co-04"></a>**DEC-CO-04** · Every Collection has exactly one Owner Unit, a Group from [User management](02-user-management.md). The Owner of a Resource is the Owner of its Collection. *Note of 2026-10-19: the Owner Unit can be any Google group of the own Workspace domain, without a Naming Convention ([DEC-CO-09](#dec-co-09)).*
- <a id="dec-co-05"></a>**DEC-CO-05** · A Resource is in at most one Collection. It can be added and removed, but not moved. *Confirmed on 2026-10-19: one Owner Unit vouches for a Resource; everyone who can see it can still use it.*
- <a id="dec-co-06"></a>**DEC-CO-06** · When the Owner Unit of a Collection changes, the existing Confirmations remain valid.
- <a id="dec-co-07"></a>**DEC-CO-07** · The colour of a Collection comes from a researched, colour-blind-safe palette for charts: the "muted" palette by Paul Tol. *Note of 2026-10-22: the [design](../../design/principles.md#colour) has a palette of six colours; which one applies is open ([OP-UX-08](../../design/principles.md#op-ux-08)).* *Note of 2026-10-25: the palette now lives in a configuration file that grows over time; it keeps the nine colours of the muted palette next to the six of the design, until testing on uat shows which stay ([DEC-UX-60](../../design/principles.md#dec-ux-60)).* *Replaced on 2026-10-28: a Collection has no colour ([DEC-CO-23](#dec-co-23)).*
- <a id="dec-co-08"></a>**DEC-CO-08** · Anyone who can sign in to Data Hub can create a Collection. Its Owner Unit and the Data Team manage it: they change its fields, its Owner Unit and whether it is public, and dissolve it. Adding and removing Resources stays with the Data Team, as part of the Registration ([DEC-SR-03](04-stacks-and-resources.md#dec-sr-03)). This replaces [DEC-CO-03](#dec-co-03). Whoever creates a Collection owns Resources only once the Data Team adds them to it. *Note of 2026-10-22: confirmed after the workshop proposed that the Owner chooses the Resources ([OP-CO-10](#op-co-10)).* *Note of 2026-12-11: once Clearance started for a Collection, whether it is public is no longer changed here: its Clearances decide who sees it, and changing them is `clearances.manage` ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), [DEC-PL-27](12-permissions-and-library-cards.md#dec-pl-27), [FR-CO-48](#fr-co-48)).*
- <a id="dec-co-09"></a>**DEC-CO-09** · The Owner Unit of a Collection is one Google group of the own Workspace domain, chosen from the groups the person choosing it is in, nested groups included. It needs no Naming Convention. It stays exactly one Owner Unit ([DEC-CO-04](#dec-co-04)); the Owner Unit can be changed, again to one of the groups of whoever changes it. This replaces the Naming Convention for Owner Units of [DEC-UM-04](02-user-management.md#dec-um-04).
- <a id="dec-co-10"></a>**DEC-CO-10** · A Collection is private or public. A private Collection is visible to the members of its Owner Unit and to the Data Team; a public Collection is visible to every User. Whoever creates a Collection chooses; the Owner Unit and the Data Team can switch it later. *Note of 2026-12-11: holds until Clearance starts for the Collection. Private and public then move into Clearance ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14)): its Clearances decide who sees what of it. Clearance starts in every Collection at once ([DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32)); a Collection without a confirmed Resource works as here until its first one is confirmed ([OP-PL-04](12-permissions-and-library-cards.md#op-pl-04)). From the start, catalogue keeps private or public in step with the Clearances, and nobody switches it by hand ([FR-CO-48](#fr-co-48)).*
- <a id="dec-co-11"></a>**DEC-CO-11** · The Data Team sees every Collection, private ones included, so that it can add Resources to them and help their Owners. *Note of 2026-10-22: confirmed after the workshop proposed that only the owners see a private Collection ([OP-CO-09](#op-co-09)).* *Note of 2026-12-11: once Clearance starts, the Data Team sees every Collection through `.datateam`, fixed and never capped ([DEC-PL-17](12-permissions-and-library-cards.md#dec-pl-17)).*
- <a id="dec-co-12"></a>**DEC-CO-12** · A Resource is visible to everyone who sees its Collection only once its Owner has published it: the first Publication is the first Confirmation ([DEC-SR-07](04-stacks-and-resources.md#dec-sr-07)). Until then, only the Owner Unit and the Data Team see it. In a public Collection, the Publication thus opens a Resource to the whole company. This replaces "visible to the whole company" in [DEC-SR-06](04-stacks-and-resources.md#dec-sr-06) and [DEC-DH-40](../../overview/data-hub.md#dec-dh-40). *Note of 2026-12-11: once Clearance starts, "everyone who sees its Collection" is whoever holds a Clearance that reaches the Resource, and they see what that Clearance gives ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14)); a Clearance still reaches a Resource only once it is published.*
- <a id="dec-co-13"></a>**DEC-CO-13** · The icon of a Collection comes from Tabler Icons (MIT licence), the outline icons on a 24-pixel grid with a 2-pixel line, as the icons of the web app itself. Not the whole set of some 5,000 icons, but a list chosen for the functional domains of Immoscoop, kept in one place for catalogue and the web app; a new icon is a change to that list. Tabler has a Figma plugin, so designs can use the same set. This answers [OP-CO-01](#op-co-01). *Note of 2026-10-19: the chosen list is replaced by [DEC-CO-14](#dec-co-14): every outline icon but the logos of brands.* *Note of 2026-10-25: the family is replaced by [DEC-CO-19](#dec-co-19): Phosphor.*
- <a id="dec-co-14"></a>**DEC-CO-14** · A Collection can carry any outline icon of Tabler Icons except the logos of brands (Tabler's category Brand): some 4,800 icons, so that every functional domain finds its own. The web app does not take them all on board: it loads the drawing of an icon only where it shows one, and the list to choose from only when a Collection is created or edited. Choosing is searching, by the name of an icon and the words Tabler gives it, so that "house" finds the home and "money" finds coins and the wallet; the results are grouped by Tabler's category. Before anything is typed, the choice shows a short list of suggestions for the functional domains of Immoscoop. This replaces the chosen list of [DEC-CO-13](#dec-co-13). *Note of 2026-10-22: the [design](../../design/principles.md#icons) takes Phosphor for every icon; which family applies is open ([OP-UX-07](../../design/principles.md#op-ux-07)).* *Note of 2026-10-25: replaced by [DEC-CO-19](#dec-co-19) for the family; choosing by searching, and leaving out the logos of brands, stay.*
- <a id="dec-co-15"></a>**DEC-CO-15** · A Collection also holds Lenses. Only its Owner Unit adds Lenses to it, changes them, and edits the Collection: a User who does not own a Collection cannot change it. This extends [DEC-DH-64](../../overview/data-hub.md#dec-dh-64), where a Collection groups Resources only. Adding and removing Resources stays with the Data Admins ([DEC-CO-08](#dec-co-08)); whether the Data Team keeps editing every Collection is open ([OP-CO-12](#op-co-12)). *Decided on 2026-10-23, with the page of a Collection.* *Note of 2026-10-25: the Data Team may do the same in every Collection ([DEC-CO-18](#dec-co-18)).*
- <a id="dec-co-16"></a>**DEC-CO-16** · A User sees a Lens only when they may use every Resource beneath it ([FR-SR-31](04-stacks-and-resources.md#fr-sr-31)). *Decided on 2026-10-23, for the Lenses of [OP-CO-07](#op-co-07).*
- <a id="dec-co-17"></a>**DEC-CO-17** · Everyone may build Lenses on every Resource they can see. Who sees a Lens stays [DEC-CO-16](#dec-co-16); adding a Lens to a Collection stays with its Owner Unit and the Data Team ([DEC-CO-15](#dec-co-15), [DEC-CO-18](#dec-co-18)). *Decided on 2026-10-25, by Max ([OP-CO-07](#op-co-07)).*
- <a id="dec-co-18"></a>**DEC-CO-18** · The Data Team may do everything in every Collection, also one it does not own: change its details, hand it to another Owner Unit ([FR-CO-35](#fr-co-35)), add and change its Lenses, add and remove its Resources, and dissolve it. *Decided on 2026-10-25, by Max ([OP-CO-12](#op-co-12)).*
- <a id="dec-co-19"></a>**DEC-CO-19** · The icon of a Collection comes from [Phosphor](https://phosphoricons.com) (MIT licence), the one family of the design ([icons](../../design/principles.md#icons)). The light weight is favoured and is the default; the other weights of Phosphor are possible too. As before, choosing is searching by the name of an icon and its words, and the logos of brands are left out. This replaces Tabler Icons of [DEC-CO-13](#dec-co-13) and [DEC-CO-14](#dec-co-14). *Decided on 2026-10-25, by Max ([OP-UX-07](../../design/principles.md#op-ux-07)).* *Note of 2026-10-28: for now only the light weight is used ([OP-CO-17](#op-co-17)).*
- <a id="dec-co-20"></a>**DEC-CO-20** · A Lens always goes into a Collection that its author owns, through their Owner Unit, even when the Resources it is built on are in other Collections. That is how Resources are inherited across Collections, a part of Data Hub itself. Who sees the Lens stays [DEC-CO-16](#dec-co-16). *Decided on 2026-10-26, by Max ([OP-LE-04](09-lenses.md#op-le-04)).*
- <a id="dec-co-21"></a>**DEC-CO-21** · A Data Admin may map a field to an Entity and its identity that the Domain Model does not have, such as `review.reviewId`, as written. Data Hub keeps it marked as not in the Domain Model, and does one thing with it: it links the Resources that carry the same Entity and identity ([FR-RC-09](05-resource-card.md#fr-rc-09)). *Decided on 2026-10-28, by Max ([OP-CO-14](#op-co-14)).*
- <a id="dec-co-22"></a>**DEC-CO-22** · After a Resource is added, only a Data Admin changes its Grain and the mappings of its fields, on the page of the Resource. Its Owner does not. *Decided on 2026-10-28, by Max ([OP-CO-15](#op-co-15)).*
- <a id="dec-co-23"></a>**DEC-CO-23** · A Collection has no colour. Its icon is the only thing chosen to recognise it. This replaces the colour of [DEC-CO-07](#dec-co-07) and [FR-CO-04](#fr-co-04), the Collection palette, and the stripe on the edge of its card ([DEC-UX-105](../../design/principles.md#dec-ux-105)). *Decided on 2026-10-28, by Max: the colour does not work.*
- <a id="dec-co-24"></a>**DEC-CO-24** · When the author of a Lens owns no Collection yet, "Make it a lens" offers to make one in the same step: a name, one of their groups as its Owner Unit, and an icon; it is private, and can be shared later. The Lens then goes into it ([DEC-CO-20](#dec-co-20), [FR-CO-12](#fr-co-12)). Someone who is in no group can own no Collection, and keeps their query as a query. *Decided on 2026-10-28, by Max ([OP-CO-19](#op-co-19)).* *Note of 2026-12-11: a Collection made here holds no Resource, so Clearance does not start for it until one is confirmed there ([OP-PL-04](12-permissions-and-library-cards.md#op-pl-04)); until then it is private, as here.*
- <a id="dec-co-25"></a>**DEC-CO-25** · The icon of a Collection is required, as it is the only thing that sets a Collection apart ([DEC-CO-23](#dec-co-23)). This replaces [FR-CO-05](#fr-co-05). *Decided on 2026-10-28, by Max ([OP-CO-20](#op-co-20)).*
- <a id="dec-co-26"></a>**DEC-CO-26** · A Collection keeps what it holds in folders, inside the Collection: each folder, Resource and Lens sits at its top or in one folder of it, and folders nest without a limit. Folders keep things in order and change nothing else: who sees a Resource or a Lens, who owns it and what it is built on stay as they are. Its Owner Unit and the Data Team manage the folders; everyone who sees the Collection sees them. Only an empty folder is deleted, and new Resources and Lenses come in at the top. *Decided on 2026-10-31, by Max.*
- <a id="dec-co-27"></a>**DEC-CO-27** · The Resources added before their model type asked for its fields ([FR-CO-44](#fr-co-44)) are listed for the Data Team as "to complete", each with the fields Data Hub can suggest. "Edit relations" on the Columns tab reopens the steps Model type, Grain and storage, and Fields and relations for that Resource ([DEC-UX-107](../../design/principles.md#dec-ux-107)). An EDA-Setup starts only on a Resource whose model type has every field it asks for ([DEC-ED-07](15-eda.md#dec-ed-07)). *Decided on 2026-11-16, by Max.*
- <a id="dec-co-28"></a>**DEC-CO-28** · The Dutch search terms of the business, each with its English term, are a list in the code of Data Hub, in `@datahub/contracts`, which the Data Team extends with a pull request; it starts from the Domain Model and the words colleagues use in their Questions. A page in Admin to edit it can follow when the list changes often ([FR-CO-46](#fr-co-46)). *Decided on 2026-11-28, by Max: "OP-CO-21 as proposed" ([OP-CO-21](#op-co-21)).*

## What a Collection has

| Field | Required | Explanation |
| --- | --- | --- |
| Name | Yes | Unique within Data Hub |
| Description | Yes | Short: which functional domain of Immoscoop the Collection covers |
| Icon | Yes ([DEC-CO-25](#dec-co-25)) | Any icon of Phosphor but the logos of brands, the light weight by default ([DEC-CO-19](#dec-co-19)) |
| Owner | Yes | Exactly one Owner Unit: a Google group of the own Workspace domain that the one choosing it is in ([DEC-CO-09](#dec-co-09)) |
| Visibility | Yes | Private or public ([DEC-CO-10](#dec-co-10)); once Clearance started for the Collection, its Clearances decide who sees what of it, and this follows them ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), [FR-CO-48](#fr-co-48)) |

## Colour palette

*Withdrawn on 2026-10-28, by Max: a Collection has no colour ([DEC-CO-23](#dec-co-23)). Kept for the history.*

The "muted" palette by Paul Tol is designed for qualitative series: the colours are easy to tell apart, also for people with a colour vision deficiency. The colour of a Collection serves to recognise it in the interface, not as the colour of a series in a chart; for that, the chart language in Figma remains the source.

| Name | Hex |
| --- | --- |
| Rose | `#CC6677` |
| Indigo | `#332288` |
| Sand | `#DDCC77` |
| Green | `#117733` |
| Cyan | `#88CCEE` |
| Wine | `#882255` |
| Teal | `#44AA99` |
| Olive | `#999933` |
| Purple | `#AA4499` |

## Flow

1. **Create.** Anyone creates a Collection, with a name, description, an icon, an Owner Unit from their own groups, and private or public.
2. **Add Resources.** The Data Team adds Resources, which come from the exposures in the dbt projects ([DEC-SR-22](04-stacks-and-resources.md#dec-sr-22)). With that, the Data Team makes them available to the Owner: step one of the Release.
3. **Publish.** The Owner publishes the Resources, and thereby confirms them. They are then visible to everyone who sees the Collection: in a public Collection, the whole company.
4. **Manage.** The Owner Unit and the Data Team change the fields, hand the Collection to another Owner Unit, or switch it between private and public.
5. **Remove Resources.** The Data Team can take a Resource out of the Collection again.
6. **Dissolve.** An empty Collection can be dissolved.

*Note of 2026-12-11: once Clearance started for a Collection ([DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32)), private or public is chosen only at its creation and kept until then (step 1); a published Resource is visible to whoever holds a Clearance that reaches it (step 3); and who sees it changes on Who sees it, with its Clearances, no longer by switching it between private and public (step 4) ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), [FR-CO-47](#fr-co-47), [FR-CO-48](#fr-co-48)).*

## Requirements

<a id="fr-co-01"></a>
### FR-CO-01 · Only the Data Team manages Collections

**Status:** Withdrawn · **Confluence:** CO-01

Only members of the Role Group of the Data Team can create, change and dissolve Collections, and add or remove Resources.

*Withdrawn on 2026-10-19: replaced by [FR-CO-12](#fr-co-12), [FR-CO-13](#fr-co-13) and [FR-CO-14](#fr-co-14) ([DEC-CO-08](#dec-co-08)).*

<a id="fr-co-02"></a>
### FR-CO-02 · Name is required and unique

**Status:** Implemented · **Confluence:** CO-02 · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

The name is required and unique.

<a id="fr-co-03"></a>
### FR-CO-03 · Description is required

**Status:** Implemented · **Confluence:** CO-03 · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

The description is required, and says which functional domain of Immoscoop the Collection covers.

<a id="fr-co-04"></a>
### FR-CO-04 · Colour is required and comes from the palette

**Status:** Withdrawn · **Confluence:** CO-04

*Withdrawn on 2026-10-28, by Max: a Collection has no colour ([DEC-CO-23](#dec-co-23)).*

The colour is required and comes from the [colour palette](#colour-palette). More Collections are possible than there are colours: a colour may therefore recur, and together with the icon a Collection stays recognisable.

<a id="fr-co-05"></a>
### FR-CO-05 · Icon is optional and comes from the fixed set

**Status:** Withdrawn · **Confluence:** CO-05

*Withdrawn on 2026-10-28, by Max: the icon is required ([DEC-CO-25](#dec-co-25)).*

The icon is optional and comes from the fixed set of line icons.

<a id="fr-co-06"></a>
### FR-CO-06 · Exactly one Owner Unit

**Status:** Withdrawn · **Confluence:** CO-06

The Owner is required: exactly one Owner Unit, a Google group following the [convention from User management](02-user-management.md#naming-convention).

*Withdrawn on 2026-10-19: replaced by [FR-CO-15](#fr-co-15), without the Naming Convention ([DEC-CO-09](#dec-co-09)).*

<a id="fr-co-07"></a>
### FR-CO-07 · A Resource is in at most one Collection

**Status:** Implemented · **Confluence:** CO-07 · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

A Resource is in at most one Collection. Adding a Resource to a Collection makes it available to the Owner of that Collection. A Resource without a Collection has no Owner, and so cannot go beyond Described.

<a id="fr-co-08"></a>
### FR-CO-08 · Add or remove, never move

**Status:** Implemented · **Confluence:** CO-08 · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html)

Resources are only added or removed; moving does not exist. Whoever wants a Resource in another Collection removes it and adds it again. On removal it loses its Owner and drops to Described; in the new Collection, the new Owner confirms it again.

*Note of 2026-12-11: the drop to Described is built ([DEC-PL-33](12-permissions-and-library-cards.md#dec-pl-33), [TR-PL-16](../technical/12-permissions-and-library-cards.md#tr-pl-16)); a published Resource cannot be confirmed again in its new Collection yet ([OP-PL-06](12-permissions-and-library-cards.md#op-pl-06)).*

*Note of 2026-12-12: a published Resource is confirmed again in its new Collection with the Confirmation of its Classifications on the tab Columns, which brings its Level back; until then only its Owner Unit and the Data Team see it there ([DEC-PL-36](12-permissions-and-library-cards.md#dec-pl-36), [TR-PL-23](../technical/12-permissions-and-library-cards.md#tr-pl-23)).*

*Note of 2026-12-12: no longer so. A published Resource loses its Publication when it is removed, and in the new Collection the new Owner publishes it, which is its first Confirmation there; the removal says so before it is made ([DEC-PL-44](12-permissions-and-library-cards.md#dec-pl-44), [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26)).*

<a id="fr-co-09"></a>
### FR-CO-09 · The Owner Unit can change; Confirmations remain valid

**Status:** Implemented · **Confluence:** CO-09 · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

The Owner Unit of a Collection can be changed. The existing Confirmations of its Resources remain valid.

<a id="fr-co-10"></a>
### FR-CO-10 · Only an empty Collection can be dissolved

**Status:** Implemented · **Confluence:** CO-10 · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

A Collection can only be dissolved when it is empty.

<a id="fr-co-11"></a>
### FR-CO-11 · Every change is logged, append-only

**Status:** Implemented · **Confluence:** CO-11 · **Screens:** [collection-edit](../../design/screens/collection-edit.html), [collection-overview](../../design/screens/collection-overview.html)

Every change goes into the Log and is kept append-only: creating, changing fields, changing Owner, adding and removing Resources, and dissolving.

<a id="fr-co-12"></a>
### FR-CO-12 · Anyone creates a Collection

**Status:** Implemented · **Screens:** [collections-start](../../design/screens/collections-start.html), [lens-new](../../design/screens/lens-new.html)

Every User can create a Collection. Creating one gives no Resources: those come only when the Data Team adds them ([FR-CO-14](#fr-co-14)).

<a id="fr-co-13"></a>
### FR-CO-13 · The Owner Unit and the Data Team manage a Collection

**Status:** Implemented · **Screens:** [collection-edit](../../design/screens/collection-edit.html), [collection-overview](../../design/screens/collection-overview.html)

The members of the Owner Unit of a Collection and the members of the Role Group of the Data Team can change its name, description and icon, hand it to another Owner Unit, make it private or public, and dissolve it. Nobody else can.

*Note of 2026-12-11: once Clearance started for a Collection, making it private or public is no longer part of this: who sees it changes with its Clearances, for whoever holds `clearances.manage` for it ([DEC-PL-27](12-permissions-and-library-cards.md#dec-pl-27), [FR-CO-48](#fr-co-48)).*

<a id="fr-co-14"></a>
### FR-CO-14 · Only the Data Team adds and removes Resources

**Status:** Implemented · **Screens:** [collection-add-resources](../../design/screens/collection-add-resources.html), [collection-overview](../../design/screens/collection-overview.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

Only members of the Role Group of the Data Team add Resources to a Collection and remove them, also in a Collection whose Owner Unit they are not in.

<a id="fr-co-15"></a>
### FR-CO-15 · Exactly one Owner Unit, from the groups of whoever chooses it

**Status:** Implemented · **Screens:** [collection-edit](../../design/screens/collection-edit.html), [lens-new](../../design/screens/lens-new.html)

The Owner is required: exactly one Owner Unit, a Google group of the own Workspace domain. Whoever creates a Collection or hands it to another Owner Unit can only choose a group they are in themselves, nested groups included. The Owner Unit is recognised by its fixed Google ID ([FR-UM-08](02-user-management.md#fr-um-08)).

*Note of 2026-10-25: the Data Team can choose any group of the domain ([FR-CO-35](#fr-co-35)).*

<a id="fr-co-16"></a>
### FR-CO-16 · A Collection is private or public

**Status:** Implemented · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

Every Collection is private or public. Whoever creates it chooses, private unless they choose otherwise; afterwards the Owner Unit and the Data Team can switch it ([FR-CO-13](#fr-co-13)).

*Note of 2026-12-11: holds until Clearance starts for the Collection ([DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), [DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32)). From then on its Clearances decide; catalogue keeps private or public in step with them and refuses to switch it ([FR-CO-48](#fr-co-48)).*

<a id="fr-co-17"></a>
### FR-CO-17 · Who sees a Collection

**Status:** Implemented · **Screens:** [collection-edit](../../design/screens/collection-edit.html), [not-found](../../design/screens/not-found.html)

A public Collection is visible to every User. A private Collection is visible only to the members of its Owner Unit and to the Data Team. To anyone else, a private Collection does not exist: it is not listed, and asking for it gives the same answer as for a Collection that does not exist. Which of its Resources someone sees is set by [FR-SR-31](04-stacks-and-resources.md#fr-sr-31).

*Note of 2026-12-11: once Clearance started for a Collection, whoever holds one of its Clearances sees it, and what of it that Clearance gives ([FR-PL-18](12-permissions-and-library-cards.md#fr-pl-18), [FR-PL-23](12-permissions-and-library-cards.md#fr-pl-23)); to anyone else it still does not exist.*

## The panel of Collections

How a User finds the Collections and their Resources in the web app: one panel, in which a Collection unfolds ([DEC-UX-10](../../design/principles.md#dec-ux-10)). The screens are in the [design](../../design/principles.md#what-is-in-the-panel).

<a id="fr-co-18"></a>
### FR-CO-18 · One list of Collections, each unfolding to what it holds

**Status:** Implemented · **Source:** [DEC-UX-10](../../design/principles.md#dec-ux-10) · **Screens:** [collections-start](../../design/screens/collections-start.html), [resource-unassigned](../../design/screens/resource-unassigned.html)

The panel of Collections lists every Collection the User sees ([FR-CO-17](#fr-co-17)). A Collection unfolds in place to show the Resources in it that the User sees ([FR-SR-31](04-stacks-and-resources.md#fr-sr-31)); the arrow next to it folds and unfolds it. Several Collections can be unfolded at once. There is no separate list per Collection. For the Data Team, the Resources without a Collection ([FR-SR-35](04-stacks-and-resources.md#fr-sr-35)) are on top, and unfold the same way.

*Note of 2026-10-23: clicking the Collection itself opens its page ([FR-CO-25](#fr-co-25)); only the arrow folds it.*

*Note of 2026-10-26: the Lenses of the Collection are listed too, after its Resources ([FR-CO-36](#fr-co-36)).*

<a id="fr-co-19"></a>
### FR-CO-19 · Opening a Resource unfolds its Collection

**Status:** Implemented · **Source:** [DEC-UX-10](../../design/principles.md#dec-ux-10) · **Screens:** [lens](../../design/screens/lens.html), [resource-detail](../../design/screens/resource-detail.html)

When a User opens a Resource, its Collection is unfolded in the panel, and the Resource is marked as the one that is open.

<a id="fr-co-20"></a>
### FR-CO-20 · An item shows the icon of its kind, its name and its Level

**Status:** Implemented · **Source:** [DEC-UX-11](../../design/principles.md#dec-ux-11) · **Screens:** [collections-start](../../design/screens/collections-start.html)

Each item in an unfolded Collection shows the icon of its kind, the same for every item of that kind (a table for a Resource), its Display Name, and its Level ([FR-MR-10](06-maturity-and-release.md#fr-mr-10)).

<a id="fr-co-21"></a>
### FR-CO-21 · Every name takes one line

**Status:** Implemented · **Source:** [DEC-UX-10](../../design/principles.md#dec-ux-10) · **Screens:** [collections-start](../../design/screens/collections-start.html)

In the panel, the name of a Collection or of an item takes one line. A name that is too long ends in an ellipsis and is shown in full on hover.

<a id="fr-co-22"></a>
### FR-CO-22 · A Resource that is not published is shown as such

**Status:** Implemented · **Source:** [DEC-UX-12](../../design/principles.md#dec-ux-12) · **Screens:** [collections-start](../../design/screens/collections-start.html), [resource-publish](../../design/screens/resource-publish.html)

A Resource that is not published, which only its Owner Unit and the Data Team see ([DEC-CO-12](#dec-co-12)), is shown in a lighter grey in the panel, without an icon. Hovering over it says that it is not published, and so does a screen reader.

*Note of 2026-10-28: built; until Publication is built with part 4, every Resource in a Collection is not published, so each shows as such.*

<a id="fr-co-23"></a>
### FR-CO-23 · A long Collection shows its first eight items

**Status:** Implemented · **Source:** [DEC-UX-10](../../design/principles.md#dec-ux-10) · **Screens:** [collections-start](../../design/screens/collections-start.html)

An unfolded Collection shows its first eight items, then "Show all" with the number of items, which shows the rest.

*Note of 2026-10-26: the Lenses of the Collection are listed too, after its Resources ([FR-CO-36](#fr-co-36)).*

<a id="fr-co-24"></a>
### FR-CO-24 · Search in the panel covers Collections and their Resources

**Status:** Implemented · **Source:** [DEC-UX-10](../../design/principles.md#dec-ux-10) · **Screens:** [collections-start](../../design/screens/collections-start.html)

Search in the panel filters the Collections and their Resources together. A Collection whose name matches stays listed as it was; a Collection that holds a matching Resource unfolds and shows only the matching Resources. When nothing matches, the panel says so.

*Note of 2026-10-26: the Lenses of the Collection are listed too, after its Resources ([FR-CO-36](#fr-co-36)).*

<a id="fr-co-36"></a>
### FR-CO-36 · An unfolded Collection lists its Lenses too

**Status:** Implemented · **Source:** Max, 2026-10-26 ([OP-UX-15](../../design/principles.md#op-ux-15)) · **Screens:** [collections-start](../../design/screens/collections-start.html)

An unfolded Collection lists, after its Resources and without a label of their own, the Lenses its Owner Unit added to it ([FR-CO-28](#fr-co-28)) that the User sees ([DEC-CO-16](#dec-co-16)), each with the icon of its kind, its name and its Level. Each group shows its first eight, then "Show all". Search in the panel covers the Lenses as well. Reports join later as a group of their own.

*Note of 2026-10-29, on building part 6a: the Lenses come from query, as the User may see them ([TR-LE-02](../technical/09-lenses.md#tr-le-02)).*

<a id="fr-co-37"></a>
### FR-CO-37 · The start screen of Collections finds Lenses too

**Status:** Implemented · **Source:** Max, 2026-10-26 · **Screens:** [collections-start](../../design/screens/collections-start.html)

Lenses have no section of their own; everything is reached through its Collection ([DEC-UX-66](../../design/principles.md#dec-ux-66)). The start screen of Collections therefore finds Lenses as well: a search by the words of a question over Collections, Resources and Lenses ([FR-SR-48](04-stacks-and-resources.md#fr-sr-48)); under "Yours", the Collections of the User's Owner Units and the Lenses of the User and their Owner Unit, those waiting for the Data Team among them ([FR-LE-09](09-lenses.md#fr-le-09)); and Lenses to discover, popular and new, next to the popular Collections.


*Note of 2026-10-28: without popular Collections or Lenses for now; only new Lenses ([DEC-UX-86](../../design/principles.md#dec-ux-86)).*

*Note of 2026-10-29: "New Lenses" are those published in the last 30 days in a public Collection, outside the User's own Owner Units ([DEC-UX-126](../../design/principles.md#dec-ux-126)); the results of the search are drawn first and built in part 6d ([OP-UX-45](../../design/principles.md#op-ux-45)).*

*Note of 2026-10-29, on building part 6c: "Yours" shows the Lenses of the User and their Owner Units, with when they last ran them, and a waiting, stopped or Broken one says so; "New Lenses" is built ([TR-LE-07](../technical/09-lenses.md#tr-le-07)). The search follows in part 6d, once its results are approved ([OP-UX-45](../../design/principles.md#op-ux-45)).*

*Note of 2026-10-29: the results of its search are decided ([DEC-UX-127](../../design/principles.md#dec-ux-127)).*

*Note of 2026-10-29, on building part 6d: its search is built as [TR-CO-06](../technical/03-collections.md#tr-co-06).*

## Folders

How a Collection keeps a growing number of Resources and Lenses easy to oversee ([DEC-CO-26](#dec-co-26)). The screens are in the [design](../../design/principles.md#page-of-a-collection). Specified on 2026-10-31, when the design was approved.

<a id="fr-co-38"></a>
### FR-CO-38 · A Collection holds folders

**Status:** Implemented · **Source:** Max, 2026-10-31 ([DEC-CO-26](#dec-co-26), [DEC-UX-156](../../design/principles.md#dec-ux-156)) · **Screens:** [collection-folder](../../design/screens/collection-folder.html), [collection-overview](../../design/screens/collection-overview.html)

Each folder, Resource and Lens of a Collection sits at the top of the Collection or in one folder of it, and a folder holds folders, as deep as needed. The panel shows the folders of an unfolded Collection first, each folding to what it holds, then what sits at its top; the page of a Collection shows only what sits at its top, with its folders, and a folder has a page of its own with what it holds: its folders first, then its Resources and Lenses, each A to Z. A Resource or a Lens the User does not see is not shown and not counted. New Resources and Lenses come in at the top of the Collection.

<a id="fr-co-39"></a>
### FR-CO-39 · The Owner Unit and the Data Team make, rename and delete folders

**Status:** Implemented · **Source:** Max, 2026-10-31 ([DEC-CO-26](#dec-co-26)) · **Screens:** [collection-folder](../../design/screens/collection-folder.html)

The Owner Unit of a Collection and the Data Team make a folder in the Collection or in one of its folders, rename it, and delete it. Only an empty folder is deleted: on a folder that holds something, Delete says so and deletes nothing. A name has 1 to 80 characters. Each of these goes into the Log of the Collection ([FR-CO-11](#fr-co-11)).

<a id="fr-co-40"></a>
### FR-CO-40 · What a Collection holds moves between its folders by dragging

**Status:** Implemented · **Source:** Max, 2026-10-31 ([DEC-UX-157](../../design/principles.md#dec-ux-157)) · **Screens:** [collection-folder](../../design/screens/collection-folder.html)

The Owner Unit and the Data Team move a Resource, a Lens or a folder by dragging its row onto a folder of the same Collection, in a list, in the panel or in the path above a page, or onto the Collection to put it at its top. A folder does not go into itself or into a folder inside it. A short line on screen says where it went, and the move goes into the Log of the Collection ([FR-CO-11](#fr-co-11)). Moving to another Collection stays as it is ([FR-CO-08](#fr-co-08)).

<a id="fr-co-41"></a>
### FR-CO-41 · A Collection has an intro in Markdown

**Status:** Implemented · **Source:** Max, 2026-10-31 ([DEC-UX-158](../../design/principles.md#dec-ux-158)) · **Screens:** [collection-overview](../../design/screens/collection-overview.html), [collection-edit](../../design/screens/collection-edit.html)

The Owner Unit and the Data Team write an intro to a Collection in Markdown, with a preview, when they edit it. The page of the Collection shows it under its head, as written: headings, bold, italic, lists, links and code, never HTML of its own. A change of the intro goes into the Log of the Collection ([FR-CO-11](#fr-co-11)).

<a id="fr-co-42"></a>
### FR-CO-42 · A folder has a description

**Status:** Implemented · **Source:** Max, 2026-11-02 ([DEC-UX-162](../../design/principles.md#dec-ux-162)) · **Screens:** [collection-folder](../../design/screens/collection-folder.html)

A folder has a description of its own: plain text of at most 500 characters, under its name on its page, as a Collection has. It may be empty. The Owner Unit and the Data Team write and change it, and its name, in place with a click; a change of either goes into the Log of the Collection ([FR-CO-11](#fr-co-11)).

<a id="fr-co-43"></a>
### FR-CO-43 · The Owner Unit takes a Resource out of its Collection before it is published

**Status:** Implemented · **Source:** Max, 2026-11-12 ([DEC-UX-214](../../design/principles.md#dec-ux-214), [DEC-PL-08](12-permissions-and-library-cards.md#dec-pl-08)) · **Screens:** [collection-folder](../../design/screens/collection-folder.html), [resource-overview](../../design/screens/resource-overview.html), [admin-permission-groups](../../design/screens/admin-permission-groups.html)

Whoever has the Permission "Remove Resources from a Collection" takes a Resource out of its Collection: for their own Owner Units, only one that is not published yet; with every Resource as its reach, published or not, as the Data Team does. It goes back to Without a Collection, out of its folder, with its descriptions and history; the Logs of the Resource and of the Collection say who took it out. Where it may, the button shows at the end of its row, on the page of the Collection and of its folder, and in its Danger zone; on a published Resource of their own the Danger zone says that only the Data Team takes it out now.

**Makes easy:** an Owner Unit refusing a Resource the Data Team added to its Collection before it vouches for it. **Makes hard:** a Resource that colleagues already rely on disappearing from its Collection without the Data Team.

*Note of 2026-12-12: a published Resource loses its Publication when it is taken out. Its Danger zone says so, and on the page of the Collection and of its folder the button at the end of its row asks first, above the table ([DEC-PL-44](12-permissions-and-library-cards.md#dec-pl-44), [TR-PL-26](../technical/12-permissions-and-library-cards.md#tr-pl-26), [OP-UX-194](../../design/principles.md#op-ux-194)).*

## The page of a Collection

What a User sees and does on the page of a Collection ([DEC-UX-13](../../design/principles.md#dec-ux-13), [DEC-UX-14](../../design/principles.md#dec-ux-14)). The screens are in the [design](../../design/principles.md#page-of-a-collection). Specified on 2026-10-23, when the design was approved.

<a id="fr-co-25"></a>
### FR-CO-25 · Clicking a Collection opens its page

**Status:** Implemented · **Source:** [DEC-UX-13](../../design/principles.md#dec-ux-13) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

Clicking a Collection in the panel opens its page and unfolds it in the panel ([FR-CO-18](#fr-co-18)).

<a id="fr-co-26"></a>
### FR-CO-26 · The page says what the Collection is and what needs attention

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

The page shows the icon, name and description of the Collection, its Owner Unit, whether it is private or public, the number of Resources and Lenses, and when and by whom it was created. To the Owner Unit and the Data Team it also shows what needs attention: a Level that dropped and waits for a Confirmation, open Signals, and Resources not published yet, each with a link to where it is solved.

*Note of 2026-10-28: built with what exists: the Resources not published yet need attention; a Level that dropped and open Signals join with parts 4 and 7, and the number of Lenses with part 6.*

*Note of 2026-12-11: once Clearance started for the Collection, the page no longer says whether it is private or public; whoever may change its Clearances finds the way to Who sees it in that place ([FR-CO-47](#fr-co-47)).*

<a id="fr-co-27"></a>
### FR-CO-27 · The page lists the Resources of the Collection

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

The page lists every Resource of the Collection that the User sees ([FR-SR-31](04-stacks-and-resources.md#fr-sr-31)), with its Display Name, Level, Publication, open Signals and last change.

*Note of 2026-10-28: built; Publication and open Signals show as not published and none until parts 4 and 7 build them, and the last change is the latest entry of the Log of the Resource.*

<a id="fr-co-28"></a>
### FR-CO-28 · The page lists the Lenses built on the Collection

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

The page lists the Lenses in the Collection, which its Owner Unit added ([DEC-CO-15](#dec-co-15)), with their name, type, what they are built on, their weight ([FR-LE-02](09-lenses.md#fr-le-02)) and their Level ([DEC-DH-10](../../overview/data-hub.md#dec-dh-10)).

*Note of 2026-10-23: without their weight, since [FR-LE-02](09-lenses.md#fr-le-02) is withdrawn ([DEC-UX-24](../../design/principles.md#dec-ux-24)).*

*Note of 2026-10-29, on building part 6a: the Lenses come from query, as the User may see them ([TR-LE-02](../technical/09-lenses.md#tr-le-02)).*

<a id="fr-co-29"></a>
### FR-CO-29 · A Lens is started from the page of a Collection

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

From the page of a Collection, its Owner Unit starts a new Lens in it ([DEC-CO-15](#dec-co-15)); nobody else can. Whether such a Lens may also use Resources of other Collections is open ([OP-CO-07](#op-co-07)), and so is how the story is asked first ([FR-LE-05](09-lenses.md#fr-le-05), [OP-LE-01](09-lenses.md#op-le-01)).

*Note of 2026-10-25: the Data Team can start one too ([DEC-CO-18](#dec-co-18)), and everyone may build Lenses on every Resource they can see ([DEC-CO-17](#dec-co-17)), so such a Lens can use Resources of other Collections.*

*Note of 2026-10-26: such a Lens may use Resources of other Collections, and a Lens made from a query goes into a Collection its author owns ([DEC-CO-20](#dec-co-20)).*

*Note of 2026-10-29: "New Lens" opens a new query, and "Make it a lens" on it offers this Collection first ([DEC-UX-123](../../design/principles.md#dec-ux-123)).*

*Note of 2026-10-29, on building part 6b: "New Lens" opens a new query that keeps the Collection, and "Make it a lens" offers it first ([TR-LE-04](../technical/09-lenses.md#tr-le-04)).*

<a id="fr-co-30"></a>
### FR-CO-30 · The details are edited on the page

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

The Owner Unit edits the details of the Collection on its page ([DEC-CO-15](#dec-co-15)); whether the Data Team does too, as [FR-CO-13](#fr-co-13) has it, is open ([OP-CO-12](#op-co-12)). The details are the name, description, icon, Owner Unit and whether it is private or public. Dissolving is offered there too, and only possible for an empty Collection ([FR-CO-10](#fr-co-10)).

*Note of 2026-10-25: the Data Team edits the details too, on every Collection ([DEC-CO-18](#dec-co-18)).*

*Note of 2026-12-11: once Clearance started for the Collection, private or public is no longer among the details ([FR-CO-48](#fr-co-48)).*

<a id="fr-co-31"></a>
### FR-CO-31 · A Data Admin adds Resources from the page

**Status:** Implemented · **Source:** [DEC-UX-14](../../design/principles.md#dec-ux-14) · **Screens:** [collection-add-relations](../../design/screens/collection-add-relations.html), [collection-add-resources](../../design/screens/collection-add-resources.html), [collection-overview](../../design/screens/collection-overview.html)

From the page of a Collection, a Data Admin picks one or more Resources without a Collection ([FR-SR-35](04-stacks-and-resources.md#fr-sr-35)) and adds them, and removes a Resource again ([FR-CO-14](#fr-co-14)). Only Resources without a Collection can be picked ([FR-CO-07](#fr-co-07), [FR-CO-08](#fr-co-08)). Every addition and removal goes into the Log.

*Note of 2026-10-30: a Data Admin picks one Resource at a time, with a radio button, and adds it ([DEC-UX-132](../../design/principles.md#dec-ux-132)).*

*Note of 2026-10-30: a Data Admin also adds a Resource that waits from its own page, with "Add to a collection": the same sheet, with as first step the choice of the Collection ([DEC-UX-131](../../design/principles.md#dec-ux-131)).*

*Note of 2026-10-25: adding takes two steps; the second records how each Resource picked is stored and the relation of every field ([FR-CO-33](#fr-co-33), [FR-CO-34](#fr-co-34)).*

*Note of 2026-10-28: built in one step for now: the Resources picked are added from the sheet; the second step, their Grain and relations, follows in part 3 of the [build order](../../design/build-order.md) ([FR-CO-33](#fr-co-33), [FR-CO-34](#fr-co-34)).*

*Note of 2026-10-28, later: the second step is built; the Resources picked are added with their Grain, model type, storage and mappings in one go ([FR-CO-33](#fr-co-33), [FR-CO-34](#fr-co-34)).*

<a id="fr-co-32"></a>
### FR-CO-32 · A link to something a User may not see looks like a link to nothing

**Status:** Proposed · **Source:** Max, 2026-10-24 · [design](../../design/principles.md#a-link-to-something-you-may-not-see) · **Screens:** [not-found](../../design/screens/not-found.html)

A link to a Collection, Resource, Lens or query that a User may not see opens the same page as a link to something that does not exist ([FR-CO-17](#fr-co-17), [FR-SR-31](04-stacks-and-resources.md#fr-sr-31), [DEC-CO-16](#dec-co-16)). The page does not say which of the two it is. It tells the User to ask whoever sent the link, and lets them search what they may see.

<a id="fr-co-33"></a>
### FR-CO-33 · Adding a Resource records its Grain and the mapping of every field

**Status:** Implemented · **Source:** Max, 2026-10-24 to 2026-10-26 · [design](../../design/principles.md#page-of-a-collection) · **Screens:** [collection-add-grain](../../design/screens/collection-add-grain.html), [collection-add-relations](../../design/screens/collection-add-relations.html)

After picking Resources ([FR-CO-31](#fr-co-31)), the Data Admin sees, per Resource, its Grain and every field with its type and description from dbt.

- **The Grain:** the fields that together identify each row, with one sentence ([DEC-RC-07](05-resource-card.md#dec-rc-07)).
- **The mapping of each field:**
  - **nothing;**
  - **`is`** the identity of an Entity: the field is the identity of an Entity the row is about, such as `listing.listingId` ([DEC-RC-06](05-resource-card.md#dec-rc-06));
  - **a relation type** of the Domain Model towards the identity of an Entity, such as `basedOn` `listing.listingId` ([DEC-RC-05](05-resource-card.md#dec-rc-05)). With more than one `is` field, it names the one it starts from.
  - **performed by:** the actor of an event, such as the `visitorId` of `homeLoanSimulation.generate`, read from the action in the Domain Model; one per event ([DEC-RC-14](05-resource-card.md#dec-rc-14)).

Data Hub shows the cardinality of each mapping and never asks for it ([DEC-RC-08](05-resource-card.md#dec-rc-08)), and refuses a relation type of one on an array column. *Changed on 2026-10-28: a Resource has no array columns; the ones of its model are left out and named ([DEC-SR-33](04-stacks-and-resources.md#dec-sr-33)).* A mapping is a reference, not a join: Data Hub links every Resource that carries the same identity ([FR-RC-09](05-resource-card.md#fr-rc-09)), and says how many that are. For a Resource built on a Colleciónes model, the Grain and the mappings come from the Domain Model; for another model, Data Hub derives the Grain from a `unique` test and suggests a mapping where the name of a field matches an identity of the Domain Model in use ([FR-AR-15](01-artifact-registry.md#fr-ar-15)). The Data Admin checks them and can change each one. No mapping is required. The Resources are added, with their Grain and mappings, in one go, and both go into the Log with the addition.

*Rewritten on 2026-10-26, after the discussion of relations and Grain with Max: "identifies each row" became `is` and the Grain, and "refers to" became the relation types of the Domain Model ([DEC-RC-05](05-resource-card.md#dec-rc-05) to [DEC-RC-08](05-resource-card.md#dec-rc-08)).*

*Note of 2026-10-28: next to the Grain, the Data Admin chooses the model type: `event`, `state`, `fact`, `dimension` or `aggregate` ([DEC-RC-10](05-resource-card.md#dec-rc-10)).*

*Note of 2026-11-15: proposed to change with [FR-CO-44](#fr-co-44): the model type gets a step of its own before the fields, and asks for the fields it needs.* *Note of 2026-11-16: changed so, with FR-CO-44.*

*Note of 2026-10-28: a field can also map to an Entity the Domain Model does not have; it then only links the Resources that carry the same one ([DEC-CO-21](#dec-co-21)).*

*Note of 2026-10-28, on building it: the step shows the relation types the Domain Model uses, each with the cardinality its vocabulary gives; a type that the Domain Model gives both one and many, such as `basedOn`, is shown as one or many per subject until the Domain Model settles it. How many Resources carry the same identity is said with the links themselves, on the Resource Card ([FR-RC-09](05-resource-card.md#fr-rc-09)). The Grain, the model type and the mappings are recorded as [TR-CO-05](../technical/03-collections.md#tr-co-05) and proposed as [TR-AR-10](../technical/01-artifact-registry.md#tr-ar-10).*

<a id="fr-co-34"></a>
### FR-CO-34 · Adding a Resource records how it is stored

**Status:** Implemented · **Source:** Max, 2026-10-25 · [design](../../design/principles.md#page-of-a-collection) · **Screens:** [collection-add-grain](../../design/screens/collection-add-grain.html)

In the same step as the relations ([FR-CO-33](#fr-co-33)), the Data Admin sees per Resource how it is stored: its partition column and the unit of its partitions, its cluster columns in their order, and whether a partition filter is required. Data Hub derives them where it can, from the dbt manifest of the model beneath the view, through the lineage, and from BigQuery ([OP-SR-12](04-stacks-and-resources.md#op-sr-12)), and marks them "From dbt". The Data Admin sets what cannot be derived and can correct the rest. A partition filter that BigQuery requires stays required; the Data Admin can also require one where BigQuery does not, so that Data Hub asks for a filter on the partition column in every query on the Resource. Data Hub uses them on the page of the Resource ([FR-SR-39](04-stacks-and-resources.md#fr-sr-39)) and in the Pre-flight ([FR-SR-40](04-stacks-and-resources.md#fr-sr-40)).

*Note of 2026-10-28, on building it: Data Hub derives the storage from the dbt manifest only, through the lineage ([TR-AR-03](../technical/01-artifact-registry.md#tr-ar-03)); reading it from BigQuery waits on [OP-SR-12](04-stacks-and-resources.md#op-sr-12). The facts come with the next run of a dbt project, or when a run is processed again.*


*Note of 2026-11-15: proposed to move, with the Grain, to a step of its own before the fields ([DEC-UX-262](../../design/principles.md#dec-ux-262)).* *Note of 2026-11-16: moved so, with [FR-CO-44](#fr-co-44).*

<a id="fr-co-44"></a>
### FR-CO-44 · The model type of a Resource is chosen first, and asks for its own fields

**Status:** Implemented · **Source:** Max, 2026-11-15 ([DEC-UX-262](../../design/principles.md#dec-ux-262)) · **Screens:** [collection-add-type](../../design/screens/collection-add-type.html), [collection-add-relations](../../design/screens/collection-add-relations.html)

After choosing a Resource ([FR-CO-31](#fr-co-31)), the Data Admin chooses its model type on a step of its own, before its fields ([DEC-RC-10](05-resource-card.md#dec-rc-10)). Each model type is shown with what one row is, why it exists, what may be added up, and the fields it asks for. Data Hub suggests one only when the Domain Model says it ([FR-AR-20](01-artifact-registry.md#fr-ar-20)), never from the words of a Colleciónes model ([DEC-RC-25](05-resource-card.md#dec-rc-25)); otherwise the Data Admin chooses it. The model type then asks for the fields a Resource of that kind needs:

| Model type | Asks for |
| --- | --- |
| `event` | When it happened: a date or timestamp. Required |
| `state` | What it is about: the field that identifies the thing. Required. When it was created and when it was last updated: two dates or timestamps. Optional. As of when: a date, for a state that keeps its history. Optional |
| `fact` | When it occurred: a date or timestamp. Required. Its measures: one or more numbers to add up. Required |
| `dimension` | What it describes: the field that identifies each thing. Required |
| `aggregate` | What it is grouped by: one or more fields. Required. Its period: a date, when it is grouped by time. Its counts and sums: every number field marked as adding up or as a unique count that is never added up. Required |
| `other` | One row is: the sentence of "One row per", in the step of the Grain ([DEC-RC-21](05-resource-card.md#dec-rc-21)). Required |

The Data Admin chooses them in the table of fields, as part of the definition of each field: what the field is for its model type. Data Hub offers a field only the roles its type fits, suggests them where it can, from the partition column, the Grain or a mapping `is`, and says where each suggestion came from. The Resource is added only once every required field is chosen. The fields are kept with the model type; the EDA reads them to choose its EDA-Probes ([OP-ED-03](15-eda.md#op-ed-03)).

**Makes easy:** recording what one row is and the fields it hangs on, so that everyone counts a Resource the right way and its EDA knows what to explore. **Makes hard:** adding a Resource whose model type is a guess, such as an `event` without the moment it happened, or a `state` without what it is about.

*Specified on 2026-11-15, by Max: the fields each model type asks for are confirmed.* *Note of 2026-11-16, by Max: a `state` also asks when it was created and last updated; every number field of an aggregate is marked; `other` takes the sentence of "One row per"; no model type is suggested from the words of a Colleciónes model ([DEC-RC-25](05-resource-card.md#dec-rc-25)).* *Note of 2026-11-16, by Max, in Dutch: for a `state`, when it was created and when it was last updated are not required; only what it is about is.* *Note of 2026-11-15: built together with the EDA ([EDA](15-eda.md)); the Grain and the storage come on a step of their own, before the fields ([DEC-UX-262](../../design/principles.md#dec-ux-262)).*

*Note of 2026-11-16, on building it: the sheet has four steps; the fields of the model type are chosen in the column "For the <type>" of the field table, and the catalogue refuses an addition whose model type is incomplete ([TR-CO-09](../technical/03-collections.md#tr-co-09)).*

<a id="fr-co-45"></a>
### FR-CO-45 · Resources to complete

**Status:** Implemented · **Source:** Max, 2026-11-16 ([DEC-CO-27](#dec-co-27)) · **Screens:** [collection-overview](../../design/screens/collection-overview.html), [resource-overview](../../design/screens/resource-overview.html)

The Data Team sees which Resources miss a field their model type asks for, or have no model type yet, each with what is missing and the fields Data Hub suggests. Opening one goes to "Edit relations", which reopens the steps from the model type on. Until it is complete, its EDA-Setup cannot start.

**Makes easy:** bringing the Resources added before FR-CO-44 up to it, one by one, with suggestions. **Makes hard:** exploring a Resource whose model type is a guess or incomplete.

*Note of 2026-11-16, on building it: the list says what each Resource misses; the suggestions show in the steps that "Complete it" opens, not in the list itself. That an EDA-Setup waits for it comes with the [EDA](15-eda.md).*

<a id="fr-co-35"></a>
### FR-CO-35 · The Data Team hands a Collection to any group

**Status:** Implemented · **Source:** Max, 2026-10-25 ([OP-CO-06](#op-co-06))

In the form to edit a Collection, a member of the Data Team can choose any Google group of the own Workspace domain as its Owner Unit, not only a group they are in themselves ([FR-CO-15](#fr-co-15)). This is how the Data Team hands a Collection to another Owner Unit, for example when its group is dissolved in Workspace ([EC-CO-01](#ec-co-01)). Choosing the group again also brings its name and address up to date ([OP-CO-08](../technical/03-collections.md#op-co-08)). The choice needs the groups of the whole domain, not only those of the User.

<a id="fr-co-46"></a>
### FR-CO-46 · A Dutch question finds the English texts about the data

**Status:** Implemented · **Source:** Max, 2026-11-28 ([DEC-DH-85](../../overview/data-hub.md#dec-dh-85), [DEC-CO-28](#dec-co-28)) · **Screens:** [collections-start](../../design/screens/collections-start.html)

The texts about the data are in English ([DEC-DH-85](../../overview/data-hub.md#dec-dh-85)), while colleagues often ask in Dutch. The search of Data Hub, on its start screen and for Claude, therefore knows the Dutch words of the business with their English term: a question with "kredietleads per bron" also searches "credit leads" and "source", so that it finds *Credit leads, attributed* as an English question does. Common Dutch words, such as "hoeveel", "per" and "de", count for nothing, as common English words already do. Names stay as they are: a name of a field or a Resource is searched as it is written. The term pairs are a list the Data Team keeps in the code ([DEC-CO-28](#dec-co-28)).

**Makes easy:** a colleague finding the right Resource in their own words, in Dutch or English. **Makes hard:** a Resource hidden from a Dutch question because its description is English, and an unrelated result found on a word as common as "hoeveel".

<a id="fr-co-47"></a>
### FR-CO-47 · The head of a Collection leads to Who sees it

**Status:** Implemented · **Source:** [DEC-UX-437](../../design/principles.md#dec-ux-437), [DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), redrawn on 2026-12-11 and agreed by Max on 2026-12-12 ([DEC-UX-452](../../design/principles.md#dec-ux-452), [OP-UX-175](../../design/principles.md#op-ux-175)) · **Screens:** [collection-overview](../../design/screens/collection-overview.html)

Once Clearance started for a Collection, its head no longer says whether it is private or public. In that place, whoever may change its Clearances (`clearances.manage` for the Collection, [DEC-PL-27](12-permissions-and-library-cards.md#dec-pl-27)) finds the way to Who sees it ([FR-PL-25](12-permissions-and-library-cards.md#fr-pl-25)), with the shield, how many Clearances it has, and a mark while a field of a confirmed Resource is not offered yet. The quick window of the page opens Who sees it, each of its tabs and New Clearance, for them alone. A colleague who may not change them sees the Owner Unit, and nothing in the place of private or public. Before Clearance starts for the Collection ([OP-PL-04](12-permissions-and-library-cards.md#op-pl-04)), the way in says private or public, as before ([DEC-PL-35](12-permissions-and-library-cards.md#dec-pl-35)).

**Makes easy:** an Owner finding who sees their Collection, and what needs labelling, from the page they already use.
**Makes hard:** a colleague reading "public" as "I see all of it", and an Owner looking in Edit more for a switch that no longer decides anything.

*Note of 2026-12-11: built for whoever may change its Clearances, with the quick window but without Movements in the Groups, which has no page yet. A colleague who may not change them still sees private or public, as before: the Collection does not say yet when Clearance started for it, and catalogue tells that only to whoever holds `clearances.manage` for it. The colleague's head follows once the Collection carries its start.*

*Note of 2026-12-12: a colleague who may not change its Clearances now sees its Owner Unit alone, before Clearance starts and after, as agreed in [DEC-UX-452](../../design/principles.md#dec-ux-452); the Collection tells everyone when Clearance started for it.*

<a id="fr-co-48"></a>
### FR-CO-48 · Once Clearance started, Edit more no longer makes a Collection private or public

**Status:** Implemented · **Source:** [DEC-PL-14](12-permissions-and-library-cards.md#dec-pl-14), [DEC-PL-32](12-permissions-and-library-cards.md#dec-pl-32), redrawn on 2026-12-11 and agreed by Max on 2026-12-12 ([DEC-UX-452](../../design/principles.md#dec-ux-452), [OP-UX-175](../../design/principles.md#op-ux-175)) · **Screens:** [collection-edit](../../design/screens/collection-edit.html)

Once Clearance started for a Collection, Edit more has no field for private or public: a line says that its Clearances decide who sees it, with the way to Who sees it for whoever may change them. catalogue keeps private or public in step with the Clearances and refuses a change of it. Until Clearance starts for the Collection, as for one without a confirmed Resource ([OP-PL-04](12-permissions-and-library-cards.md#op-pl-04)), the field stays as before ([FR-CO-16](#fr-co-16)).

**Makes easy:** changing who sees a Collection in one place, where the change is tested and kept in the Log.
**Makes hard:** opening a Collection to the whole company with one click past every Clearance, and two answers to who sees it that disagree.

*Note of 2026-12-11: built for whoever may change its Clearances; Edit more then sends no private or public, and the quick window no longer says that Edit more changes who sees it. Whoever may change the Collection but not its Clearances still finds the field, for the same reason as in [FR-CO-47](#fr-co-47); catalogue refuses the change once Clearance started.*

*Note of 2026-12-12: whoever may change the Collection but not its Clearances now reads the line too, without the number and the way to Who sees it, from when Clearance started as the Collection tells everyone ([DEC-UX-452](../../design/principles.md#dec-ux-452)).*

## Edge cases

<a id="ec-co-01"></a>
### EC-CO-01 · The Owner Unit is dissolved in Workspace

**Status:** Specified · **Source:** Max, 2026-10-28

Data Hub does not take this into account: it flags nothing and notifies nobody. The Collection then has no Owners left, and the Data Team hands it to another Owner Unit when it finds out ([FR-CO-35](#fr-co-35)), as for an Owner Unit that empties ([EC-UM-04](02-user-management.md#ec-um-04)).

<a id="ec-co-02"></a>
### EC-CO-02 · A Resource disappears

**Status:** Specified · **Source:** Max, 2026-10-28 ([OP-CO-05](#op-co-05))

It also disappears from its Collection, and that goes into the Log of the Collection.


*Note of 2026-10-28: reworded without the Stacks, which no longer exist ([DEC-DH-71](../../overview/data-hub.md#dec-dh-71)).*

## Out of scope

What someone may see and do beyond Collections ([Permissions and Excel keys](12-permissions-and-library-cards.md)), how the Level of a Resource is determined ([Maturity and release](06-maturity-and-release.md)), and which tables are Resources ([Resources](04-stacks-and-resources.md)).

## Open points

- [x] <a id="op-co-01"></a>**OP-CO-01** · Ask Daniel's team which set of SVG line icons they use, and adopt it. Candidates if they have no fixed set yet: Lucide, Tabler Icons or Phosphor. *Decided on 2026-10-19: Tabler Icons ([DEC-CO-13](#dec-co-13)).*
- [x] <a id="op-co-02"></a>**OP-CO-02** · Let Daniel know that Collections use the Paul Tol palette as a recognition colour in the interface, separate from the chart language. *Done on 2026-10-28, by Max.*
- [x] <a id="op-co-03"></a>**OP-CO-03** · Decide the first Collections, starting from the pilot with DigiKom and the agencies case. *Decided on 2026-10-25, by Max: no separate choice is needed; the first Collections are the ones the pilot makes first, with DigiKom and the agencies, and they are the first to be used.*
- [x] <a id="op-co-04"></a>**OP-CO-04** · Work out the line of thought of whether promotion happens within a Collection. *Done on 2026-10-28, by Max: promotion is the Data Team hardening a Lens or query into a dbt model ([DEC-DH-70](../../overview/open-themes.md#dec-dh-70)); the request for it is a Could ([OP-DH-27](../../overview/open-themes.md#op-dh-27)).*
- [x] <a id="op-co-05"></a>**OP-CO-05** · Confirm or adjust the edge cases above. *Decided on 2026-10-28, by Max: confirmed, with [EC-CO-01](#ec-co-01) changed so that Data Hub does not take a dissolved Owner Unit into account.*
- [x] <a id="op-co-06"></a>**OP-CO-06** · Decide how the Data Team hands a Collection to an Owner Unit it is not in itself, for example when the Owner Unit is dissolved in Workspace ([EC-CO-01](#ec-co-01)). Today, only a group of whoever changes the Owner Unit can be chosen ([FR-CO-15](#fr-co-15)). *Raised on 2026-10-19.* *Decided on 2026-10-25, by Max: in the form to edit a Collection, where the Data Team can choose any group of the domain as Owner Unit ([FR-CO-35](#fr-co-35)).*
- [x] <a id="op-co-07"></a>**OP-CO-07** · Decide who may see and build dashboards, Lenses and Reports, on the Resources of a Collection. Proposal of 2026-10-19: everyone may build on every Resource they can see, and a dashboard is visible only to whoever sees its Collection and every Resource under it, so that a public dashboard never shows a private Resource. *Raised on 2026-10-19.* *Note of 2026-10-23: only the Owner Unit adds Lenses to its Collection ([DEC-CO-15](#dec-co-15)); open remains whether such a Lens may use Resources of other Collections.* *Decided on 2026-10-23 for Lenses: a User sees a Lens only when they may use every Resource beneath it ([DEC-CO-16](#dec-co-16)). Reports and dashboards remain.* *Decided on 2026-10-25, by Max: everyone may build Lenses on every Resource they can see ([DEC-CO-17](#dec-co-17)). Reports and dashboards are not specified yet; they follow when their domain is.*
- [x] <a id="op-co-09"></a>**OP-CO-09** · The workshop of 2026-10-22 proposes that a private Collection is visible only to its owners, and to nobody else ([REQ-DH-COLL](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-coll)). [DEC-CO-10](#dec-co-10), [DEC-CO-11](#dec-co-11) and [FR-CO-17](#fr-co-17) let the Data Team see every private Collection too, so that it can add Resources and help their Owners. Decide whether that stays. *Raised while taking in the workshop of 2026-10-22.* *Decided on 2026-10-22: the Data Team keeps seeing private Collections ([DEC-CO-11](#dec-co-11)); "nobody else" in the workshop means no other colleagues.*
- [x] <a id="op-co-10"></a>**OP-CO-10** · The workshop of 2026-10-22 proposes that the Owner decides, per Resource, what is in a Collection and whether it is public ([REQ-DH-COLL](../../workshops/2026-10-22-data-agents-and-governance.md#req-dh-coll)). Publishing is already up to the Owner ([FR-SR-16](04-stacks-and-resources.md#fr-sr-16)); adding and removing Resources is up to the Data Team ([DEC-CO-08](#dec-co-08), [FR-CO-14](#fr-co-14)). Decide whether the Owner also chooses the Resources of their Collection. *Raised while taking in the workshop of 2026-10-22.* *Decided on 2026-10-22: the Data Team keeps adding and removing Resources ([DEC-CO-08](#dec-co-08)); the Owner decides per Resource whether it is published ([FR-SR-16](04-stacks-and-resources.md#fr-sr-16)).*
- [x] <a id="op-co-11"></a>**OP-CO-11** · Decide which Lenses the page of a Collection lists ([FR-CO-28](#fr-co-28)). Proposal: every Lens built on at least one of its Resources, so that a Lens over two Collections shows in both and needs no Collection of its own; this keeps a Collection a container of Resources ([DEC-DH-64](../../overview/data-hub.md#dec-dh-64)). *Raised on 2026-10-23.* *Decided on 2026-10-23: the Lenses its Owner Unit adds to it ([DEC-CO-15](#dec-co-15)).*
- [x] <a id="op-co-12"></a>**OP-CO-12** · Decide what the Data Team may do in a Collection it does not own. [DEC-CO-08](#dec-co-08) and [FR-CO-13](#fr-co-13), already built, let it edit every Collection; [DEC-CO-15](#dec-co-15) says that only who owns a Collection edits it and adds Lenses. Decide whether the Data Team keeps editing the details of every Collection, and whether it adds Lenses. Adding and removing Resources stays with the Data Admins either way. *Raised on 2026-10-23.* *Decided on 2026-10-25, by Max: the Data Team may do everything, in every Collection ([DEC-CO-18](#dec-co-18)).*
- [ ] <a id="op-co-13"></a>**OP-CO-13** · Decide whether a User can ask for access to something they may not see, and how ([FR-CO-32](#fr-co-32)). Asking on the page would tell them that it exists, which [FR-CO-17](#fr-co-17) rules out for a private Collection; and access comes from the Owner Unit, a group in Workspace ([FR-UM-09](02-user-management.md#fr-um-09)), or from a public Collection and a Publication. Proposal: no asking in Data Hub; whoever shared the link speaks to the owner. *Raised on 2026-10-24, while designing the page for a link to something a User may not see.* *Could, not in v1: set on 2026-10-28, by Max; in version 1 a User cannot ask for access in Data Hub, and the page tells them to ask whoever sent the link ([FR-CO-32](#fr-co-32)).*
- [x] <a id="op-co-14"></a>**OP-CO-14** · Decide what happens to a field that identifies something the Domain Model has no Entity for yet, such as the ID of an agency review ([FR-CO-33](#fr-co-33)): it stays without a relation until the Entity exists, or the Data Admin proposes the Entity from here. The design leaves it without a relation. *Raised on 2026-10-25, while designing the relations.* *Note of 2026-10-26: the design now shows two cases. A field such as `reviewId` maps to nothing and can still make up the Grain; a mapping to an Entity that is not in the Domain Model yet, such as `city.cityId`, is kept as written, marked as such, and linked once the Entity exists. To decide.* *Decided on 2026-10-28, by Max: the Data Admin may write an Entity and its identity that the Domain Model does not have; Data Hub only links the Resources that carry the same one ([DEC-CO-21](#dec-co-21)).*
- [x] <a id="op-co-15"></a>**OP-CO-15** · Decide where the relations of a Resource can be changed after it is added, and by whom: on the page of the Resource, by a Data Admin only, or also by its Owner ([FR-CO-33](#fr-co-33)). *Raised on 2026-10-25, while designing the relations.* *Decided on 2026-10-28, by Max: a Data Admin only, on the page of the Resource ([DEC-CO-22](#dec-co-22)); how it looks there is [OP-UX-36](../../design/principles.md#op-ux-36).*
- [x] <a id="op-co-16"></a>**OP-CO-16** · Decide how the icons of existing Collections move from Tabler to Phosphor ([DEC-CO-19](#dec-co-19)): the two sets name their icons differently. Proposal: map the names, by name and search words, and show the Data Team the icons without a match, to choose again. *Raised on 2026-10-25, while recording the decision.* *Decided on 2026-10-28, by Max: nothing moves; Data Hub starts from zero, so there are no existing icons to map.*
- [x] <a id="op-co-17"></a>**OP-CO-17** · Decide who chooses the weight of the icon of a Collection, now that the light weight is favoured and the others are possible ([DEC-CO-19](#dec-co-19)): whoever chooses the icon, next to it, or Data Hub, light everywhere. Proposal: light by default, with the weight to choose next to the icon. *Raised on 2026-10-25, while recording the decision.* *Decided on 2026-10-28, by Max: for now Data Hub uses only the light weight, so there is nothing to choose ([DEC-CO-19](#dec-co-19)).*
- [x] <a id="op-co-19"></a>**OP-CO-19** · Decide what happens when the author of a Lens owns no Collection yet ([DEC-CO-20](#dec-co-20)). Proposal: "Make it a lens" offers to make a Collection in the same step, private by default, for their own Owner Unit; anyone may create one ([FR-CO-12](#fr-co-12)). *Raised on 2026-10-26, in the review of Max.* *Decided on 2026-10-28, by Max: "Make it a lens" offers to make one in the same step ([DEC-CO-24](#dec-co-24)).*
- [x] <a id="op-co-20"></a>**OP-CO-20** · Decide whether the icon of a Collection becomes required, now that it is the only thing that sets a Collection apart ([DEC-CO-23](#dec-co-23), [FR-CO-05](#fr-co-05)). Proposal: yes. *Raised on 2026-10-28, in the review of Max.* *Decided on 2026-10-28, by Max: required ([DEC-CO-25](#dec-co-25)).*
- [x] <a id="op-co-21"></a>**OP-CO-21** · Decide where the Dutch search terms of the business are kept, each with its English term ([FR-CO-46](#fr-co-46)), such as kredietlead → credit lead, leadbron → lead source, pand → property, kantoor → office, makelaar → agency. Proposal: a list in the code of Data Hub (`@datahub/contracts`), which the Data Team extends with a pull request, seeded from the Domain Model and the words colleagues use in their Questions; a page in Admin to edit it can follow when the list changes often. *Raised on 2026-11-28, with [DEC-DH-85](../../overview/data-hub.md#dec-dh-85).* *Decided on 2026-11-28, by Max: as proposed ([DEC-CO-28](#dec-co-28)).*

## Builds on

- [Data Hub overview](../../overview/data-hub.md)
- [User management](02-user-management.md)
- [Maturity levels of data](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1361608858) (Confluence, Dutch)
- [Workshop data agents and governance, 2026-10-22](../../workshops/2026-10-22-data-agents-and-governance.md), and its [meeting notes](https://immoscoop.atlassian.net/wiki/spaces/DATA/pages/1378746422) (Confluence, Dutch)
