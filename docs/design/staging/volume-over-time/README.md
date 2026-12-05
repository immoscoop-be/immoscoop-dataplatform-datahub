# Volume over time

**Status:** Agreed · **Agreed:** 2026-12-05, by Max, in the design conversation (not raised in `#datahub_feedback`) · **Prototype:** [volume-over-time.html](volume-over-time.html)

The result of the EDA-Probe Volume over time on a date, in the result pane of the page of a cell ([DEC-UX-420](../../principles.md#dec-ux-420)). Max: *"the over time should provide you a proper idea of the outliers of the number of occurences of a date/datetime."*

Switches of the prototype: `?zoom=period` (after Zoom in on the strange period), `?drawn=7` (drawn per 7 days), `?theme=dark`.

## What Max decided

- **V-D1 · The volume of the date, never a sum.** The EDA-Probe counts the rows per day of the date it is set on. It counts no sum of a field that adds up, for an aggregate or a fact neither, and so has no setting for one. Max: *"this probe is all about looking at volume for the given field, not at sums of certain fields so sum of lead count should be left out."*
- **V-D2 · Per day, drawn per block.** The chart is a line of the rows per day; Drawn switches it to 7, 14, 21 or 28 days, from a Monday as before. The axis stays in calendar days: a block is a point on its first day, so its points do not sit on the month lines. Max: *"idealy the time period still shows the calendar days the points are then simply not aligned which is ok."*
- **V-D3 · At most 365 points, with the zoom chart always under it.** The chart shows at most 365 points at a time. The zoom chart under it, the slider of ECharts, always shows the whole history as a filled line, with the window of what the chart shows: its handles show a shorter period, and dragging the window moves it. When the whole history fits in 365 points, the window covers all of it. Max: *"the chart does not show more then 365 records, if there are more underneath the chart an 'zoom' chart"*, and later, on a screenshot of the earlier chart with a window over the whole history, that the zoom bar belongs there as well. 365 points, not days: drawn per 7 days, seven years fit.
- **V-D4 · The chart over the whole width.**
- **V-D5 · Two halves under the chart.** On the left the common numbers: the average, the standard deviation, P25, the median and P75, for each block size, over the whole history; on the right the strange cases. Each takes half the width.
- **V-D6 · Strange cases on the data itself.** They are found on the days, whatever the chart is drawn per. Max: *"these are strange cases on your data, the 7 days is a way of visualizing."*
- **V-D7 · Strange is outside a moving window.** A day is strange when its rows fall outside P25 − 1.5 × IQR to P75 + 1.5 × IQR of the 28 days around it, the 14 before and the 14 after; a day without rows always is. Strange days of one kind in a row join into one strange period. Max: *"wouldn't we only declare as strange as soon as it drops out of a moving window"*, and the window and the band as proposed: *"ok"*. Each is Higher, Lower or Without rows; the list shows the most strange first and filters on the three.
- **V-D8 · Strange cases are not drawn on the chart.** They are listed, and each can be zoomed into. A day without rows is not hatched either: the line falls to 0, and the day is in the list. Max: *"the strange periods should not be drawn on the diagram, they should just be able to be 'zoomed' upon."*
- **V-D9 · Zoom in on a strange case.** The chart shows the case and a quarter of its length on either side: from `from − (until − from) × 0.25` to `until + (until − from) × 0.25`, rounded up to whole days, and at least 7 days on either side, so that a single day shows with two weeks around it. The case is selected, so that both its own Zoom into this and that of the view are at hand; Back to 365 days returns.
- **V-D10 · Zoom into this on every view.** What the chart shows has Zoom into this, which names its period, and so has a selection: a query on it, which opens in the query sheet over the page, as every query of the EDA does ([DEC-ED-80](../../../requirements/functional/15-eda.md#dec-ed-80), [DEC-UX-421](../../principles.md#dec-ux-421)); the prototype only says so. Only the button is designed here; what the query does is for the work on this branch. Max: *"every view on the chart enables a 'zoom into this' which is basically a query (we just design the button, the actual query functionality i will discuss in the other chat)."*
- **V-D11 · The numbers per week and How calm go.** The common numbers per block size take their place.
- **V-D12 · Hover and selection.** The standard tooltip of ECharts shows the values of a point; a click or a drag selects, and the selection is read under the chart as a condition of the Row filter with what to do next ([DEC-ED-79](../../../requirements/functional/15-eda.md#dec-ed-79)).

## What it changes in the docs

- [FR-ED-09](../../../requirements/functional/15-eda.md#fr-ed-09): the rows per day only, without the sum; per day by default, the blocks only for the drawing; the period without rows no longer hatched; the common numbers and the strange cases; at most 365 points with the zoom chart. Its *Makes easy* and *Makes hard* to be written again around the strange cases.
- [DEC-ED-23](../../../requirements/functional/15-eda.md#dec-ed-23): the sum of the field that adds up goes, and How calm per unit becomes the common numbers per block size. **It also turns round "Data Hub flags only a period without any row; a dip is for the Owner to judge, as Data Hub invents no level that is too low":** with V-D7 Data Hub names a dip as Lower when it falls outside the days around it. The builder records that as a change of that decision, not silently.
- [DEC-UX-387](../../principles.md#dec-ux-387): the numbers per week and How calm in one line go (V-D11).
- [DEC-ED-45](../../../requirements/functional/15-eda.md#dec-ed-45): the finding "a period without rows on the chart" becomes the list of strange cases, each with Zoom in; its query is Zoom into this (V-D10).
- [DEC-ED-77](../../../requirements/functional/15-eda.md#dec-ed-77): the measure of Volume over time is no longer a setting that holds for every field (V-D1).
- [DEC-UX-420](../../principles.md#dec-ux-420): for this EDA-Probe the strip of numbers becomes the two halves (V-D5). The selection keeps Write a Note and Dig into it, and the lane of the Notes over their periods, as [DEC-UX-420](../../principles.md#dec-ux-420) has them; its query is named Zoom into this here, where [DEC-UX-420](../../principles.md#dec-ux-420) says Investigate in Query, narrowed to it: one name to choose.
- [OP-UX-161](../../principles.md#op-ux-161): this design uses the standard tooltip of ECharts for the values and puts the actions in the selection under the chart, as a proposal for that open point.
- `docs/design/screens/edav2-volume.js`, the earlier drawing of this result, gives way to this design.

## Open questions, raised while drawing the prototype

- **V-Q1 · A weekly rhythm.** With weekends clearly quieter, the 28 days around a day hold 20 weekdays and 8 weekend days, so P25 lies at the level of the weekdays and an ordinary weekend day falls outside the band. In a first run of the prototype, with 38 rows a weekday and 30 a weekend day, 10 of the 15 strange cases were plain weekend days, such as Sunday 15 Feb with 25 rows against P25 33 and P75 38. Ways out, for Max: compare a day with the same weekday among the days around it (the 4 before and the 4 after); take out the weekly rhythm before comparing; or a wider band. The prototype now uses data with a mild weekly rhythm.
- **V-Q2 · Chance.** A band of 1.5 × IQR also catches about 1 day in 140 of data with nothing strange in it, 2 to 3 days a year: in the prototype 5 of its 11 cases, such as Saturday 4 Apr with 30 rows. Most strange first keeps them at the bottom of the list. A band of 3 × IQR catches almost none by chance, and fewer real ones.
- **V-Q3 · Long stretches.** A stretch longer than about a quarter of the window lifts the window with it: a centred window of 28 days catches a stretch of 5 days, as in the prototype, but not a plateau of 14.
- **V-Q4 · Small numbers.** With a few rows a day the band is only a few whole rows wide: in a first run with about 11 rows a day, ordinary days of 8 and of 14 rows were strange. A smallest width of the band may be needed.

## Drawn as a proposal, to confirm with Max

- **Zoom in draws per day,** as the strange cases are days.
- **The tooltip** names the day or the block, its rows, and that a click selects it.
- **A selection snaps to whole blocks** of the drawing, as `edav2-volume.js` does, so that what is selected is what its query returns; read as "`created_at` is from 26 Oct 2026 until 30 Oct 2026", with its days and rows under it.
- **Most strange first:** by how far a case lies outside the band, counted in IQRs of its window.
- **A strange case outside what the chart shows** says so; Zoom in moves the window to it.
- **A strange case a Note holds on** shows the code of that Note, such as GAP-31 on the day without rows: it was looked at already.
- **The lane of the Notes** stays on top of the chart, as [DEC-UX-420](../../principles.md#dec-ux-420) has it; it did not come up in the design conversation.
