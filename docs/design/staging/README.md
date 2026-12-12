# Staging: designs agreed with Max, waiting for the builder

This folder holds the designs that Max and Claude agree on in a separate design conversation, one EDA-Probe at a time, so that the work on this branch takes them over without the two conversations ever writing the same file. Nothing here is a requirement, a decision or a screen yet: the builder turns each design into them, with IDs of its own.

## How it works

1. The design conversation draws a design in the chat first, as a wireframe, until Max agrees. Only then does it write here.
2. Each design is a folder of its own, such as `volume-over-time/`, with:
   - `README.md`: its status, what Max decided, what it changes in the docs, the open questions, and what is drawn as a proposal only;
   - an HTML prototype, which loads the tokens and the base styles of [docs/design](../), and ECharts from [screens/vendor](../screens/vendor/).
3. **Status** is the contract:
   - *Draft*: still being designed; the builder leaves it alone.
   - *Agreed*: Max agreed; the builder takes it over.
4. **The builder** takes over a design that is *Agreed*: it turns it into decisions, requirements, open points and a screen in `docs/design/screens/`, with real IDs, and deletes the folder of that design in the same commit.

## Rules

- Only the design conversation writes in this folder; the builder only reads it and deletes a design it took over.
- A design here gives no IDs. Its decisions and questions carry labels of their own, such as V-D1 and V-Q1, which never look like an ID of the requirements.
- An ID that exists already is linked to its anchor, as everywhere in `docs/`.
- The prototypes here are not read as screens by `pnpm docs:check`, which reads only `docs/design/screens/`.
- The design conversation fetches and merges before every push, and commits nothing outside this folder.

## Designs

| Design | Status | Agreed |
| --- | --- | --- |
| Volume over time | Taken over on 2026-12-05, into [FR-ED-09](../../requirements/functional/15-eda.md#fr-ed-09), [DEC-ED-81](../../requirements/functional/15-eda.md#dec-ed-81) to [DEC-ED-86](../../requirements/functional/15-eda.md#dec-ed-86) and [edav2-resource](../screens/edav2-resource.html) with `?resource=leads&cell=volume.created_at` | 2026-12-05 |
| Date range | Taken over on 2026-12-05, into [FR-ED-18](../../requirements/functional/15-eda.md#fr-ed-18), [DEC-ED-87](../../requirements/functional/15-eda.md#dec-ed-87) to [DEC-ED-92](../../requirements/functional/15-eda.md#dec-ed-92) and [edav2-resource](../screens/edav2-resource.html) with `?resource=leads&cell=daterange.created_at` | 2026-12-05 |
| Nulls | Taken over on 2026-12-05, into [FR-ED-08](../../requirements/functional/15-eda.md#fr-ed-08), [DEC-ED-95](../../requirements/functional/15-eda.md#dec-ed-95) to [DEC-ED-105](../../requirements/functional/15-eda.md#dec-ed-105) and [edav2-resource](../screens/edav2-resource.html) with `?resource=leads&cell=nulls.asking_price` | 2026-12-05 |
| [Clearance](clearance/README.md) | Agreed in part: [the concept](clearance/concept.html) and prototypes 1 to 3, taken over on 2026-12-11 into the screens [collection-clearances](../screens/collection-clearances.html), [collection-clearance](../screens/collection-clearance.html), [collection-classification](../screens/collection-classification.html), [resource-labelling](../screens/resource-labelling.html) and [query-sources](../screens/query-sources.html), with [FR-PL-18](../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-18) to [FR-PL-32](../../requirements/functional/12-permissions-and-library-cards.md#fr-pl-32), [FR-SR-79](../../requirements/functional/04-stacks-and-resources.md#fr-sr-79) to [FR-SR-87](../../requirements/functional/04-stacks-and-resources.md#fr-sr-87) and [DEC-UX-437](../principles.md#dec-ux-437) to [DEC-UX-450](../principles.md#dec-ux-450); of prototype 4, adding a member to a Group taken over on 2026-12-12 into [groups](../screens/groups.html) ([DEC-UX-456](../principles.md#dec-ux-456)); the rest of prototype 4 still to draw | 2026-12-11, the model and prototypes 1 to 3 |
| Secondary page layout | Taken over on 2026-12-11, into [Secondary pages](../principles.md#secondary-pages), [DEC-UX-434](../principles.md#dec-ux-434) to [DEC-UX-436](../principles.md#dec-ux-436), [OP-UX-172](../principles.md#op-ux-172), [OP-UX-173](../principles.md#op-ux-173) and the five screens of Admin, such as [admin-users](../screens/admin-users.html) | 2026-12-11 |
