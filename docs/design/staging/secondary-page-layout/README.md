# Secondary page layout

**Status:** Draft · **Agreed:** – · **Prototype:** [users.html](users.html), with [secondary.css](secondary.css)

The layout of a governed page, as Max and Claude designed it for Clearance ([CL-D51](../clearance/README.md#what-max-decided)), is the secondary page layout: every admin page uses it, and the pages of the Data Admins are laid out again with it ([CL-D52](../clearance/README.md#what-max-decided)). The title stands in a panel of its own, in a colour, apart from the content, as the panel on the left is apart from the main area; a big outline icon, with everything else beside it; the content in the glass of every page, under it. This design draws the pages one at a time, starting with Users.

Placeholder data only, as on the screens.

## What Max decided

- **SP-D1 · The secondary page layout, for every admin page and the pages of the Data Admins.** From CL-D52. Max: *"this is a secondary page layout so we are going to use this on all admin pages (also the data a[dm]in pages need to be reformed)"*.
- **SP-D2 · A real colour, less strong than the ink, and an outline icon.** Max: *"The color less strong, the icon an outline icon please"* and *"It may be a color color so away from grey"*. Which colour is SP-P1.
- **SP-D3 · Users first.** Max: *"Then you may start with users"*.

## Proposals

What [users.html](users.html) draws, as a proposal until Max agrees.

- **SP-P1 · Indigo:** `#4F519E` in light and `#3F4086` in dark, with white on it at 7.0 : 1 and 9.2 : 1. No colour of Data Hub means it yet: red is urgent and orange a warning ([DEC-UX-16](../../principles.md#dec-ux-16)), teal is the ribbon of uat, and the colours of the Collections are slate, teal, ochre, olive, magenta and bordeaux. Blue, plum and green, each at least 5.5 : 1, are in the address: `?frame=blue`, `?frame=plum` and `?frame=green`; `?frame=ink` is the ink of before.
- **SP-P2 · The big icon is the icon of the page:** for Users the people of its entry in the panel Admin; for Who sees it, the shield. The colour says that the page is a secondary one; the icon says which.
- **SP-P3 · Users in the layout,** its content unchanged:
  - the title panel: the breadcrumb Admin, the title, the line under it, and the chip Data Hub uat;
  - the content panel: the search, the filter on the Permission group and the table;
  - the sheet of a User opens over both, as before.
- **SP-P4 · One stylesheet for every secondary page,** [secondary.css](secondary.css), which the builder moves into `base.css`, with the colour in `tokens.css`. The Clearance prototype draws the same layout with its own styles, from before this design.

## Open questions

- **SP-Q1 · Which pages.** The admin pages are Users, Permission groups, Excel keys, Webhooks and Withdrawn. Which are the pages of the Data Admins? Claude's guess, to check with Max: the sheets that add Resources to a Collection (the model type, the Grain and the relations), Groups, and Monitoring.
- **SP-Q2 · The seal on an admin page.** Who sees it carries the seal "Governed · every change is in the Log" ([CL-D49](../clearance/README.md#what-max-decided)). On Users that is not true yet: the [Log catalogue](../../../requirements/functional/log-catalogue.md) has no entry for a User or a Permission group, and Users keeps the history of the Permission group of each User on its sheet. Leave the seal off the admin pages, or put their changes in the Log too and give them the seal?

## What it changes in the docs

Once agreed, the builder:

- **Adds the secondary page layout** to [principles.md](../../principles.md), with CL-D51 of Clearance, its classes to `base.css` and its colour to `tokens.css`.
- **Lays out the admin pages** in `docs/design/screens/` with it, starting with [admin-users](../../screens/admin-users.html), and the pages of the Data Admins once SP-Q1 names them.
