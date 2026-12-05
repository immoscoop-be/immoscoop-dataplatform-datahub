# Nulls

**Status:** Agreed · **Agreed:** 2026-12-05, by Max, in the design conversation (not raised in `#datahub_feedback`) · **Prototype:** [nulls.html](nulls.html)

The result of the EDA-Probe Nulls on one field, in the result pane of the page of a cell ([DEC-UX-420](../../principles.md#dec-ux-420)). It shows not only how often the field is empty, but **what its empty rows have in common**: a source, a period, a product. Max: *"we want to figure out what makes these null rows, is it before a given date? is it specific for a certain source? what is most common with these nulls?"*

The example of the prototype: Orders, `price` empty in 1,400 of 41,866 rows, grouped by six Key Fields. Placeholder data only.

Switches of the prototype:
- `?zoom=lead_source`: zoomed into a Key Field;
- `&sel=website`: a value selected in it;
- `?case=few`: 23 empty rows;
- `?case=none`: never empty;
- `?case=role`: a field that holds a role of its model type;
- `?theme=dark`.

## What Max decided

- **N-D1 · A treemap of the empty rows is the result of Nulls; Where gaps cluster goes.** The rows where the field is empty form the set, grouped by the other Key Fields:
  - a box per Key Field, each in its own hue;
  - in each box, its values as tiles.

  Max, on the idea: *"this treemap is then divided over all the fields (green for field A, blue field B etc) the grouping of it's distinct value s then provide the size of its part. so if the third field is filled for 80 procent of one single block chances are you found where all your nulls live."* On the fork between Nulls and Where gaps cluster: *"option A"*.
- **N-D2 · Size is the common, shade is the cause.**
  - The size of a tile is its share of the empty rows: website holds 90% of them.
  - Its shade is how much more that is than its share of the filled rows, in points: 90% against 40% is +50. Only a positive difference glows; a value rarer among the empty rows stays pale.
  - The tile shows both shares: "90% · 40% filled".

  Max: *"indeed the cause is what the owner is looking for common is helping"*, and on the shades: *"your shades is a really really good idea"*.
- **N-D3 · Compared with the filled rows, in differences.**
  - The empty rows are compared with the rows where the field is filled, not with all rows.
  - The shade is a difference of shares, never a ratio: a ratio explodes on small values, so an office with 3 rows, 2 of them empty, would light up its whole box. A value with 2 rows weighs 2 rows.

  Max: *"what we actually need is how much this grouping then difers from the none-null population this means you should be working with the delta's on each group's value which is I think not so easy to explain but indeed correct"*, then *"1 ok 2 ok 3 ok"* on comparing with the filled rows, the two shares on a tile with the difference as its shade, and the intensity of a box (N-D4).
- **N-D4 · Equal boxes; the box that differs most leads.**
  - Every box holds all the empty rows, so all boxes are equally big.
  - What sets a box apart is how much its empty rows differ: the sum of the positive differences of its values, from 0% (the same mix as the filled rows, nothing to find) to 100% (a different mix altogether). Its head reads "the empty rows differ 50%".
  - The box that differs most comes first, top left.
  - The scale is fixed: full colour from +30 points. A field where nothing is going on stays pale, instead of the strongest field always glowing because the scale follows it.

  Max: *"the one that requires the most attention is that one with the highest intensity in color"*, and on the drawing: *"1 ok 2 ok"* on the equal boxes and the fixed scale.
- **N-D5 · The values visible in the overview; a click zooms, then selects.**
  - The overview already shows the value tiles of every box. Max: *"in the overview, YES"*.
  - A click on a box, or on a value in it, zooms into that Key Field, as in the treemap example of ECharts Max gave.
  - In the zoom, a click on a value selects it, read as a condition of the Row filter ([DEC-ED-79](../../../requirements/functional/15-eda.md#dec-ed-79)): "`price` is empty and `lead_source` = website". Under the chart: Zoom into this, Write a Note and Dig into it ([DEC-UX-424](../../principles.md#dec-ux-424)). A Note on it is the success.

  Max: *"the click you zoom in and get a secondary button somewhere to query/digg"*, *"the tile has Zoom into this, and Write a Note: a Note on it is the success"*, and on the drawing: *"5 ok"*.
- **N-D6 · Empty in another Key Field is a value of its own,** hatched, such as "(empty)" in `product`. It catches a feed that drops a block of fields at once. Max: *"3 ok"*.
- **N-D7 · The table Per Key Field under the treemap,** as the numbers of the skeleton: per Key Field how much its empty rows differ, the value they lean to most, its share of the empty rows and of the filled rows. It is also the view for those who do not read colour well. Max: *"4 ok"*.
- **N-D8 · Every Key Field by default, chosen in the settings form.** The form of the cell gets the setting "Group the empty rows by", every Key Field ticked. Max: *"all key fields but you have the possibility to choose your fields in the form"*.
- **N-D9 · A date in at most 10 forks, cut where the empty rows change.** Data Hub cuts first at the date that separates empty from filled best, then within the parts, as long as that helps, up to 10 forks. The forks are rounded to whole months and stay in the order of time: "Dec 2023 – Feb 2024". Max, earlier: *"I would split time up in forks, to discuss how, we just need to split the set in logical groups generating maybe a maximum of 10 sets"*; then *"agreed go"* on the seven points N-D9 to N-D15.
- **N-D10 · A number in bins, by the same rule:** cut where empty and filled separate, at most 10 bins, with round bounds ("0 – 50,000").
- **N-D11 · An id or a text with many values:** the 9 values with the most empty rows, and "the rest of the 403 values" as one tile, shaded by its own difference. At most 10 tiles per box, everywhere.
- **N-D12 · Few empty rows.**
  - Under 30 empty rows: no treemap, as shares of a handful of rows say nothing. The sentence, then the rows themselves, with Zoom into this on them.
  - No empty rows at all: only the sentence, "`price` is never empty".
- **N-D13 · No chart of the share empty over time.** A date Key Field is in the treemap as forks, which answers "before a given date". Settling ([DEC-ED-18](../../../requirements/functional/15-eda.md#dec-ed-18)) keeps the comparison between runs.
- **N-D14 · An empty field that holds a role of its model type.** It may never be empty ([DEC-ED-22](../../../requirements/functional/15-eda.md#dec-ed-22)). The sentence says so, and Data Hub proposes an Issue, filled in, which the Owner confirms or leaves: Data Hub never writes a Note itself. Without it the cell would stay colourless while a field that may never be empty is empty, as its colour comes from its Notes ([DEC-ED-78](../../../requirements/functional/15-eda.md#dec-ed-78)).
- **N-D15 · Real NULL only.** An empty text, "n/a" and 1900-01-01 stay in Disguised nulls ([FR-ED-19](../../../requirements/functional/15-eda.md#fr-ed-19)).
- **Next step, not now:** a second dimension inside a value, such as website by period. Max: *"adding a secondary dimension is for me the next step"*.

## What it changes in the docs

- [FR-ED-08](../../../requirements/functional/15-eda.md#fr-ed-08) changes:
  - on one field, as every EDA-Probe in edaV2;
  - the treemap of N-D1 to N-D5 and the table of N-D7 take the place of the row per field with its bar;
  - the setting of N-D8;
  - the edges of N-D12 and N-D14.

  Its *Makes easy* and *Makes hard* are to be written again. A proposal: easy, finding what the empty rows of a field have in common that the filled rows do not, a source, a period, a product, and putting a Note on it; hard, blaming a value that is simply common everywhere, such as `cc`, or missing the period after which a field stopped being filled.
- [DEC-ED-22](../../../requirements/functional/15-eda.md#dec-ed-22):
  - **Stays:** set on every Key Field, mapped ones too; Data Hub invents no share that is too much; a field that holds a role of its model type cannot be empty; what looks filled but is empty is left to Disguised nulls.
  - **Goes:** "has no parameters of its own", as N-D8 gives it one; "where the gaps sit to Where gaps cluster", as Nulls now shows it.
  - **Changes:** an empty role field no longer reads look at this, which [DEC-ED-78](../../../requirements/functional/15-eda.md#dec-ed-78) took away with the readings: Data Hub proposes an Issue instead (N-D14).
- [DEC-ED-18](../../../requirements/functional/15-eda.md#dec-ed-18): its last sentence, "Nulls per period within one EDA-Profile stay Where gaps cluster", becomes Nulls, a date Key Field cut in forks (N-D9). The comparison between runs stays with Settling.
- **Where gaps cluster goes** (N-D1). It has no requirement of its own; it stands in three places:
  - the row "Gaps · Where gaps cluster, by period or segment" in the catalogue of [15-eda.md](../../../requirements/functional/15-eda.md);
  - the column `cluster` in `docs/design/screens/edav2-grid.js`;
  - in `docs/design/screens/edav2-cell.js`, its setting "Look where they gather per" and its texts.
- **The texts of Nulls** in `docs/design/screens/edav2-cell.js` ("How many rows are filled and how many empty, as a share of all rows") change to the empty rows grouped by the Key Fields, and its settings gain "Group the empty rows by", checks with every Key Field ticked.
- [DEC-UX-420](../../principles.md#dec-ux-420): for this EDA-Probe the skeleton is the sentence, the treemap with its selection, and the table Per Key Field as its numbers.
- [DEC-UX-424](../../principles.md#dec-ux-424): its two names hold, Investigate in Query in the head of the result and Zoom into this on a part. Its point (1), "a click or a drag selects", holds in the zoom; in the overview, a click zooms into a Key Field (N-D5), as a treemap does.
- `docs/design/screens/eda-probe-nulls.html` and the illustration of Nulls in `docs/design/screens/edav2-grid.js` give way to this design.

## Open questions, raised while drawing the prototype

- **N-Q1 · How forks and bins are cut, in figures** (N-D9, N-D10). What "separates best" means, and when to stop: the smallest fork, such as 5% of the rows; the least gain for a cut to count; and whether a fork shorter than a month is rounded away.
- **N-Q2 · The figures of the drawing.** Are these right?
  - full colour from +30 points;
  - no treemap under 30 empty rows;
  - 9 values and the rest;
  - in the overview, a label only on a tile of at least 14% of the empty rows; a smaller tile keeps its shade and its tooltip.
- **N-Q3 · What it reads.** Grouping by every Key Field reads the table once per Key Field, or once with all groupings together. Proposal: one query per run, all groupings together, so that the Pre-flight counts one read.
- **N-Q4 · The setting of N-D8: per field, or for every field?** [DEC-ED-77](../../../requirements/functional/15-eda.md#dec-ed-77) names the settings that hold for every field of an EDA-Probe. Proposal: a setting of each field, as the Key Fields that explain the empty values of `price` need not be those of another field. A Key Field marked later is ticked by default.
- **N-Q5 · The Notes on the chart.** [DEC-UX-420](../../principles.md#dec-ux-420) draws the Notes on the chart, each over what it holds on. Proposal: a Note whose Scope is a value marks its tile with a small sign in the colour of its kind, in the overview as in the zoom. The prototype does not draw it yet.

## Drawn as a proposal, to confirm with Max

- **The band of a box** takes the same shade as its tiles, from how much its empty rows differ, so that the box that differs most is also the loudest; never paler than a light tint, so that every box stays visible. Max agreed the shade is the same trick at both levels: *"idd"*.
- **Zoomed in,** the breadcrumb above the treemap names the Key Field and how much it differs ("All Key Fields › `lead_source` · its empty rows differ 50%"), with the button All Key Fields; the box loses its band.
- **The tooltip of a tile:** its empty rows as a number, both shares and the difference in points ("+50 points").
- **The conditions of a selection:**
  - a fork of a date: "`created_at` is from 1 Dec 2023 until 29 Feb 2024";
  - empty in another Key Field: "`product` is empty";
  - the rest: "`office_id` is none of the 9 values shown";
  - under it: "1,260 rows · 90% of the empty rows, against 40% of the filled rows".
- **A row of the table** zooms into its Key Field and selects the value its empty rows lean to most.
- **The sentence:** "`price` is empty in 1,400 of 41,866 rows (3.3%). By `lead_source` its empty rows differ most from the filled ones, 50%: website holds 90% of them, against 40% of the filled rows."
- **Few empty rows** (`?case=few`): the first 8 rows, with the field and every Key Field ticked as columns, and "The first 8 of 23 rows; the query holds them all" beside Zoom into this.
- **The proposed Issue** (`?case=role`): a band under the sentence, "Data Hub proposes an Issue on `ordered_at`: Empty in 1,400 rows, while it holds the role When it happened of its model type and may never be empty. It is written only once you confirm it", with Write this Issue, which opens the sheet of a Note filled in, and Not now.
- **No Key Field ticked:** the treemap and the table go, and the sentence asks to tick a Key Field in the settings.
- **The field itself** is never one of the Key Fields it is grouped by.
