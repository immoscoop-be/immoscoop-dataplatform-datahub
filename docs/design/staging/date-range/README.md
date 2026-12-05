# Date range

**Status:** Agreed · **Agreed:** 2026-12-05, by Max, in the design conversation (not raised in `#datahub_feedback`) · **Prototype:** [date-range.html](date-range.html)

The result of the EDA-Probe Date range on one date field, in the result pane of the page of a cell ([DEC-UX-420](../../principles.md#dec-ux-420)). As every EDA-Probe in edaV2, it is about one field: the dates of that field, never several dates side by side. Max: *"once again we now organize around 1 field so this is imply for one 1 field."*

Switches of the prototype:
- `?case=week`: `week_start` of an aggregate, 3 weeks behind;
- `?case=almost`: the same, with one value on a Tuesday;
- `?rs=none`: no Reliable Since on the Resource Card;
- `?sel=week`: a week selected;
- `?theme=dark`.

## What Max decided

- **R-D1 · Three questions on one field.** Date range answers three questions:
  - Is it still loaded?
  - Since when can you trust it?
  - What step does the date take?

  The shape of the history and its strange periods are for Volume over time. Max, on the third: *"keep line 3"*.
- **R-D2 · The dates, not a chart.** Three tiles: the first value, the Reliable Since of the Resource Card and today, in the order they come.
  - Between two tiles: the period with its length, its rows and its share of the rows, and Zoom into this on it.
  - The Today tile names the last value and the rows so far.
  - When Reliable Since lies before the first value, the period between them says "nothing before the first value".

  Max: *"the first are just the dates not in a chart visualising the first date, the reliable since date and today with it's volumes"*, *"you also include the row count before reliable since"* and *"each of these periods can be queried"*. On the Today tile naming the last value and the rows so far: *"yes"*.
- **R-D3 · The last 8 weeks.** Under the dates, a chart of the last 8 weeks:
  - a bar a step: a bar a day, or a bar a week for a date that holds weeks;
  - the limit of the setting, and today;
  - what is behind in orange;
  - the current step, not complete, dashed.

  Max, on an earlier drawing that magnified the end: *"the idea of the end is a good one"*. Then: *"the chart below just shows the last 8 weeks. it is visually much simpler and provides the same information."*
- **R-D4 · The verdict and its setting at the head of the chart**, as the chart is what they judge.
  - The verdict: Up to date · expected, or Behind · 3 weeks · look at this. "By how much" counts the whole steps between the last value and the current step.
  - Beside it, the setting "Behind when older than".
  - Its default follows the step: a day gives two days, a week two weeks, a month two months.

  Max: *"ok"*.
- **R-D5 · The step in one line under the dates,** with its evidence: a time on most values, all values on one weekday, or all on one day of the month. It also says what follows from it for Date range: the default of R-D4. A date that is almost a week keeps a week as its step: the values off it are a finding of their own, with Zoom into this, such as 3 rows on Tuesday 2 Apr 2024. Max: *"ok"*.
- **R-D6 · Selection.** A click or a drag selects whole steps, read as a condition of the Row filter, with Zoom into this, Write a Note and Dig into it, as on Volume over time ([DEC-ED-86](../../../requirements/functional/15-eda.md#dec-ed-86)). Max: *"ok"*.
- **R-D7 · Every query in the query sheet.** The query of the EDA-Probe, of a period, of a value off the step and of a selection opens in the query sheet over the page ([DEC-ED-80](../../../requirements/functional/15-eda.md#dec-ed-80), [DEC-UX-421](../../principles.md#dec-ux-421)). The prototype only says so.

## What it changes in the docs

- [FR-ED-18](../../../requirements/functional/15-eda.md#fr-ed-18) changes:
  - on one field;
  - the dates with the periods between them, their rows and Zoom into this;
  - the last 8 weeks;
  - the step;
  - the timeline with today and Reliable Since goes.

  Its *Makes easy* and *Makes hard* are to be written again. A proposal: easy, seeing at once whether a date is still loaded, since when it can be trusted and what step it takes; hard, taking a table that stopped weeks ago for a quiet one, or the months before Reliable Since for reliable ones.
- [DEC-ED-34](../../../requirements/functional/15-eda.md#dec-ed-34):
  - **Stays:** "each date added has its own result", as a cell per field, and "Reliable Since is shown, not read".
  - **Goes:** "on a timeline that marks today and the Reliable Since of the Resource Card"; the dates and the last 8 weeks take its place.
  - **Changes:** its rule for up to date ("the current period or the one before; for a day, today or yesterday") becomes the setting of R-D4, with its default following the step.
- **The setting "Behind when the last date is older than"** is drawn in `docs/design/screens/edav2-cell.js` with a default by model type: two weeks for an aggregate, else two days. No decision records it yet.
  - With R-D4 its default follows the step, and it sits at the head of the chart.
  - It stays a setting of each field: it is not one of the settings that hold for every field of [DEC-ED-77](../../../requirements/functional/15-eda.md#dec-ed-77).
- [DEC-ED-58](../../../requirements/functional/15-eda.md#dec-ed-58) is unchanged: Date range still runs on a date added while no field holds the date the model type names.
- [OP-ED-50](../../../requirements/functional/15-eda.md#op-ed-50): the step of R-D5 is what its option 1 needs, counting a date per the period it holds. The prototype deliberately says nothing about Volume over time, so as not to decide that open point by drawing it; Max decides it there.
- [DEC-UX-420](../../principles.md#dec-ux-420): for this EDA-Probe, the skeleton is the sentence, the dates, then the chart of the last 8 weeks with its selection; there is no strip of numbers.
- [OP-UX-161](../../principles.md#op-ux-161) and [OP-UX-163](../../principles.md#op-ux-163) hold here as on Volume over time: the standard tooltip of ECharts, and one name for Zoom into this and Investigate in Query.
- `docs/design/screens/eda-probe-daterange.html` and the drawing of Date range in `docs/design/screens/edav2-draw.js` give way to this design.

## Open questions, raised while drawing the prototype

- **R-Q1 · How the step is found, in figures.** These three are not settled:
  - from which share of values a date has a time (the prototype: 99.8%);
  - how many values may lie off one weekday before a date is no longer almost a week (the prototype: 1 of 306);
  - whether a month means the 1st only, or also the last day of the month, and whether quarters and years are steps too.
- **R-Q2 · A value after today.** [DEC-ED-34](../../../requirements/functional/15-eda.md#dec-ed-34) leaves a date in the future to Impossible values, but the last value of the field would then lie after today. Proposal: the Today tile names the last value up to today, and says how many values lie after it, pointing to Impossible values.
- **R-Q3 · A selection of steps without rows.** Selecting the weeks behind reads "3 weeks · no rows"; Zoom into this on it returns nothing. Proposal: a selection without rows offers Write a Note and Dig into it, but no Zoom into this.

## Drawn as a proposal, to confirm with Max

- **No Reliable Since on the Resource Card:** the dates are the first value and today, with one period, "no Reliable Since on its Resource Card", and its Zoom into this (`?rs=none`).
- **Lengths of a period:** in months under two years ("14 months"), in years and months from two years ("5 years 11 months").
- **The share of a period** is that of the rows ("4,765 rows · 39%").
- **A week names its ISO week** in the tiles, on the axis and in the selection ("w45 · 2 Nov").
- **The current step:**
  - dashed, its rows so far;
  - a week without rows yet draws nothing;
  - the tooltip says "no rows yet".
- **No lane of Notes on the chart,** unlike Volume over time: a Note on a period is rarer here, and the Notes table under the result lists them.
