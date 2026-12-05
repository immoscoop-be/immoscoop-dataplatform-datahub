# Chart library for the interactive charts: Apache ECharts

> **Handover note**, written on 2026-12-05 after a separate conversation with Max on the charts of Data Hub. It is not a requirement file. The work on this branch turns it into decisions and open points with IDs of their own, changes the pages named below, and then removes this note. No IDs are assigned here, so that none clash with the work in progress.

## What Max decided

1. **The interactive charts of the web app are drawn with Apache ECharts.** They become real charts, not illustrations: a User interacts with a chart and moves forward from what they picked, such as opening a brushed range in Query. ECharts' own behaviour is the default, and Data Hub adds only what ECharts lacks. Max: *"less ours I think it's a good thing, let's use standards."*
2. **Every interactive chart of the web app uses ECharts,** not only those of the EDA. They are the charts of working with the data, such as an Owner digging into a Resource. **semgraph stays the Chart Server for the charts of the business:** Reports and the like, for dashboards, documents and Claude. Max: *"semgraph will be used in reports etc this is more on using graphs as business not the complex ones you have as an owner digging into your data."*
3. **A selection on a chart becomes a condition of the Row filter** ([DEC-RC-44](../requirements/functional/05-resource-card.md#dec-rc-44)), read as a sentence ([DEC-UX-413](principles.md#dec-ux-413)), with the next steps that already exist: Open in Query ([DEC-ED-45](../requirements/functional/15-eda.md#dec-ed-45), [FR-ED-22](../requirements/functional/15-eda.md#fr-ed-22)) and Dig ([FR-ED-20](../requirements/functional/15-eda.md#fr-ed-20)). The details are worked out while implementing.
4. **Cross-filtering,** a brush in one chart that filters the other charts on the page, is for later and not part of this decision.
5. **The theme:** the design tokens become an ECharts theme, which ECharts' theme builder makes easy. Max: *"given you got a theme builder online tokens won't be an issue."*

The chart types needed: histogram, bars and stacked shares, lines and areas over time, scatter, box plot, heatmap, bars with a margin, sankey, treemap and cluster tree, each with a brush where it picks a range. ECharts has all of them: the cluster tree through its `tree` series, the margins through a custom series.

## Why ECharts

Compared on 2026-12-05:

- **Dropped:** Observable Plot (no brush, sankey or treemap), Vega-Lite in the browser (no sankey, treemap or tree), Chart.js (canvas only, few chart types), LayerCake (scales only), Unovis (no tree, a small community). React-only libraries and Highcharts (a paid licence) were not considered.
- **The final two:** ECharts and LayerChart. Both cover the chart types. LayerChart, built for Svelte, keeps every part of a chart our own; ECharts is the most solid and the most standard: an Apache project, everything out of the box, and not tied to Svelte. Max chose ECharts.

What was checked, on 2026-12-05:

| | |
| --- | --- |
| Version and licence | `echarts` 6.1.0, Apache-2.0; it depends on `zrender` 6.1.0 and `tslib` |
| Size | About 778 KB minified, 263 KB gzipped, for bar, line, scatter, boxplot, heatmap, sankey, treemap, tree and custom, with grid, tooltip, brush, dataZoom, aria, markLine, markArea, visualMap, legend and dataset and the SVG renderer, imported from `echarts/core` |
| Content-Security-Policy | The SVG renderer sets styles through `element.style.cssText`, which the `style-src 'self' 'nonce-…'` of the web app allows; ECharts needs no `eval` |
| Theme | `chart.setTheme()` switches the theme live, for light and dark |
| Brush | The `brush` component (`lineX`, `lineY`, `rect`, `polygon`) with the events `brushSelected` and `brushEnd`; `dataZoom` for zooming |
| Without a browser | `ssr: true` with `renderToSVGString()` draws a chart in Node |

## What this changes in the docs

- [DEC-PF-23](../requirements/technical/00-platform.md#dec-pf-23) says that the web app has no chart library of its own and that semgraph draws every chart. A new decision changes that: ECharts in the web app for the interactive charts, semgraph for the charts of the business. Keep [web](../architecture/services/web.md) and [semgraph](../architecture/services/semgraph.md) in step: the responsibility of semgraph "Drawing every chart of Data Hub" no longer holds.
- [DEC-UX-325](principles.md#dec-ux-325), the charts of the EDA are illustrations and do not use semgraph, no longer holds: they become real charts, drawn with ECharts.
- [DEC-UX-332](principles.md#dec-ux-332), a chart of the EDA never grows beyond the size it is drawn at: to check whether it still holds for real charts.
- [DEC-UX-409](principles.md#dec-ux-409), a part of a chart explains itself in the bubble of the ⓘ and never in a tip that follows the pointer: to settle against ECharts' standard tooltip, which can open on a click, stay open while the pointer is on it (`enterable`) and hold a button.
- The EDA in Claude stays without charts ([DEC-UX-329](principles.md#dec-ux-329)); this decision does not change it.
- The charts drawn by hand, `apps/web/client/src/screens/Eda*Chart.svelte`, give way to ECharts once their designs with ECharts are final.

## Open points to raise

- **Where the line falls** between ECharts and semgraph for a chart that is both, such as a chart on the page of a Lens that a User could brush: [semgraph](../architecture/services/semgraph.md) now names Lenses among its users.
- **The bubble of the ⓘ or ECharts' tooltip:** whether [DEC-UX-409](principles.md#dec-ux-409) stays as it is or follows ECharts' standard tooltip.
- **The keyboard:** the parts of an ECharts chart take no keyboard focus; its `aria` option describes the chart in words. How a keyboard User reaches a part and makes a selection. One candidate: the Row filter is the keyboard path, as anything that can be brushed can be typed there.
- **A cluster tree picks fields, not rows:** what its next step is, such as running Correlations between Key Fields on those fields.

## Proposed in the conversation, to settle while implementing

- **What is brushed is what is queried:** BigQuery or the eda service computes the bins, quartiles and clusters, never the browser on a sample; a brush snaps to the edges of the bins, so that the count a selection shows is the count its query returns.
- **Loaded where it is used:** import from `echarts/core` only the charts and components in use, and load the chart code only on the screens that show a chart, so that the rest of the web app does not carry it.
- **The SVG renderer by default:** sharp text in Poppins, testable, and checked against the Content-Security-Policy; the canvas renderer only for a chart with very many points.
- **The theme from the tokens:** a light and a dark ECharts theme generated from [tokens.css](tokens.css), so that a change of a token reaches the charts, in the order principles, tokens, code. The theme builder serves to try it out; the page loads nothing from another address, so ECharts and its themes are part of the build.
- **The prototypes with the real library:** the prototypes in [screens](screens/) load ECharts as a vendored file, as they do Milkdown (`screens/vendor/milkdown-7.23.1.js`), so that a prototype is drawn by the library the build uses.
- **One family with semgraph:** the colours and rules of the chart language in `services/semgraph/tokens/`, such as a bar that starts at zero and never an average of averages, hold for the charts of ECharts too, so that the two look and behave alike.
- **A small Svelte wrapper** mounts a chart, sets its theme, follows its size and disposes of it; tests draw a chart in Node with `renderToSVGString()` rather than on a canvas in jsdom.
