<script lang="ts">
  import type { NullsBox, NullsTile, NullsV2, Selection } from '@datahub/contracts/eda';
  import type { TypeRole } from '@datahub/contracts/model-types';
  import { type Note, NOTE_PREFIX, NOTE_TYPES, type NoteType } from '@datahub/contracts/notes';
  import { baseType, type Condition, type FilterField } from '@datahub/contracts/row-filter';
  import { NOTE_LOOK } from '@datahub/ui/components/notes.js';
  import { withOpacity } from '@datahub/ui/foundations/chartTheme.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { token } from '@datahub/ui/foundations/tokens.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Chart from '@datahub/ui/primitives/Chart.svelte';
  import { chartTip } from '@datahub/ui/primitives/chartTip.js';
  import type { ChartElementEvent, ChartOption } from '@datahub/ui/primitives/echarts.js';
  import { onMount, type Snippet, tick } from 'svelte';
  import {
    emptyConditions,
    emptySelection,
    hueOf,
    LABEL_FROM,
    leanOf,
    loudOf,
    monthsOf,
    notesOnTile,
    NULLS_HUES,
    type NullsHue,
    type NullsSelection,
    opacityOf,
    shareDigits,
    tileConditions,
    tileKey,
    tileOf,
    tileSelection,
    valueConditions,
  } from '../lib/edaNulls.js';
  import { monthSpanWords } from '../lib/edaV2Results.js';
  import type { EdaPart } from '../lib/routes.js';
  import { ROLE_KEYS } from '../lib/typeFields.js';
  import EdaSelectionBar from './EdaSelectionBar.svelte';

  /**
   * The result of Nulls on a field, on the page of its cell (DEC-ED-95 to DEC-ED-105, FR-ED-08), as drawn in
   * docs/design/screens/edav2-nulls.js: what Data Hub says; for an empty field that holds a role of its model type, the
   * Issue Data Hub proposes (DEC-ED-104); a treemap of its empty rows over the Key Fields it groups them by, a box per Key
   * Field, the one whose empty rows differ most first, its tiles sized by their share of the empty rows and shaded by how
   * much more that is than among the filled rows (DEC-ED-96, DEC-ED-97); a click zooms into a Key Field, there a click on
   * a tile selects it (DEC-ED-98), read as a condition of the Row filter with what to do next (DEC-ED-79); under it the
   * table Per Key Field (DEC-ED-100). Under 30 empty rows, the rows themselves; without any, only the sentence (DEC-ED-102).
   * The figures are eda's (TR-ED-24). The proposed Issue gives the `issue` snippet the sentence it proposes, which Write
   * this Issue takes as its title.
   *
   * Given the Notes the Notes table under it lists, a Note whose Scope is the value of a tile alone marks that tile with
   * its sign (DEC-ED-113, DEC-ED-116): its Note Code as a small chip on paper in the colour of its kind, the strongest
   * first when several hold on one tile and the others counted, its kind alone on a tile too small to name; the tooltip of
   * the tile names the code and the title of each. In the overview as in the zoom; a click on the tile zooms or selects as
   * before, as the chip is no button of its own: a Note opens from the Notes table. Write a Note on a tile gives the
   * `note` snippet that Scope, the value of the tile alone: the Note is about the field, which says it is empty there.
   */
  let {
    result,
    field,
    fields,
    groupings,
    part,
    digHref,
    onzoom,
    onsettings,
    keyFieldsHref,
    notes,
    note,
    issue,
  }: {
    result: NullsV2;
    field: string;
    /** The fields of the Resource, for the sentence of the Row filter and the kind of each Key Field. */
    fields: readonly FilterField[];
    /** How many Key Fields the empty rows of the field can be grouped by (DEC-ED-101): those it grouped by, unless given. */
    groupings?: number;
    /** The part of the result the address names, shown again as the page opens: a tile, or the few empty rows. */
    part?: EdaPart;
    digHref?: (selection: Selection) => string;
    /** Opens the query of a part of the result in the query sheet: on a click it runs, from the address it shows its last run. */
    onzoom?: (finding: { label: string; selection: Selection }, part: EdaPart, run: boolean) => void;
    /** Opens the settings of the cell, where Group the empty rows by is set (DEC-ED-101). */
    onsettings?: () => void;
    /**
     * Where the Key Fields of the Resource are chosen on its Resource Card, for who may choose them: without a Key Field
     * to group the empty rows by, the result points there (DEC-ED-115).
     */
    keyFieldsHref?: string;
    /** The Notes the Notes table under it lists: each whose Scope is the value of a tile alone marks it (DEC-ED-116); without them, none. */
    notes?: readonly Note[];
    /**
     * Write a Note on the tile selected, in the selection bar: given the tile and the Scope of a Note on it, the conditions
     * of its value alone, without the field being empty, which the selection bar and Zoom into this keep (DEC-ED-116).
     */
    note?: Snippet<[NullsSelection, Condition[]]>;
    /** Write this Issue, the Issue Data Hub proposes (DEC-ED-104), given it in words: a Note the Owner confirms. */
    issue?: Snippet<[{ field: string; empty: number; role: TypeRole; title: string }]>;
  } = $props();

  const language = $derived(currentLanguage());
  const LOCALE = { nl: 'nl-BE', en: 'en-GB' } as const;
  const count = (value: number) => new Intl.NumberFormat(LOCALE[language]).format(value);
  /** A number of a bound or a cell: as the language writes it, without rounding it away. */
  const numberWords = (value: number) => new Intl.NumberFormat(LOCALE[language], { maximumFractionDigits: 10 }).format(value);
  /** A share as the treemap shows it: whole from 1%, finer under it. */
  const pct = (share: number) => {
    const digits = shareDigits(share);
    return `${new Intl.NumberFormat(LOCALE[language], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(share * 100)}%`;
  };
  /** Points of difference between two shares. */
  const points = (difference: number) => new Intl.NumberFormat(LOCALE[language], { maximumFractionDigits: shareDigits(difference) }).format(difference * 100);

  // Where it is zoomed into, what is selected, and whether the Issue proposed was put aside for now.
  let zoomKey = $state<string | null>(null);
  let selected = $state<NullsSelection | null>(null);
  let putAside = $state(false);
  let treemap = $state<HTMLElement | undefined>();

  const boxes = $derived(result.boxes);
  const boxOf = (key: string): NullsBox | undefined => boxes.find((box) => box.field === key);
  const zoomed = $derived(zoomKey === null ? undefined : boxOf(zoomKey));
  const selectedTile = $derived(selected ? tileOf(boxOf(selected.key), selected.tile) : undefined);
  const few = $derived(result.empty > 0 && result.few !== null);
  /** How many Key Fields it grouped by, and how many it could (DEC-ED-101). */
  const grouped = $derived(result.by.length);
  const groupable = $derived(Math.max(groupings ?? 0, grouped));
  /** Whether the Resource has no Key Field yet the empty rows of the field can be grouped by, rather than none ticked (DEC-ED-115). */
  const keyless = $derived(groupings === 0 && grouped === 0);

  // ----------------------------------------------------------------------------------------------------------------
  // The colours the treemap draws beyond its theme, read from the tokens of the page, again when it turns light or dark;
  // the treemap draws again when the font of its words has loaded, as ECharts measures a word once.
  let themed = $state(0);
  onMount(() => {
    const observer = new MutationObserver(() => (themed += 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    void document.fonts?.ready.then(() => (themed += 1));
    restore();
    return () => observer.disconnect();
  });
  const colours = $derived.by(() => {
    void themed;
    const read = (name: `--${string}`, fallback: string) => (typeof document === 'undefined' ? fallback : token(name) || fallback);
    return {
      text: read('--text-primary', '#34302C'),
      muted: read('--text-muted', '#8C857E'),
      paper: read('--surface-solid', '#FFFFFF'),
      // White words on a loud colour, in both themes.
      onColour: read('--text-on-urgent', '#FFFFFF'),
      hues: Object.fromEntries(NULLS_HUES.map((hue) => [hue, read(hue, '#4A7698')])) as Record<NullsHue, string>,
      // The colour of each kind of Note, for its sign on a tile (DEC-ED-116).
      kinds: { issue: read(NOTE_LOOK.issue.colour, '#C4432F'), gap: read(NOTE_LOOK.gap.colour, '#4A7698'), observation: read(NOTE_LOOK.observation.colour, '#5E5852') } as Record<NoteType, string>,
    };
  });
  const faint = (colour: string, opacity: number): string => {
    try {
      return withOpacity(colour, opacity);
    } catch {
      return colour;
    }
  };
  const hue = (key: string) => colours.hues[hueOf(result.by, key)];

  // ----------------------------------------------------------------------------------------------------------------
  // The words of a tile: a value, the empty value, the rest, a fork of months or a bin between round bounds.
  function labelOf(tile: NullsTile): string {
    switch (tile.kind) {
      case 'value':
        return String(tile.value);
      case 'empty':
        return t('edaV2.nl.tile.empty');
      case 'rest':
        return t('edaV2.nl.tile.rest', { count: tile.values });
      case 'fork': {
        const months = monthsOf(tile);
        return monthSpanWords(`${months.first}-01`, `${months.last}-01`, language);
      }
      case 'bin':
        // One bin, where no cut separates the empty rows from the filled ones (DEC-ED-109): every value.
        if (tile.from === null && tile.before === null) return t('edaV2.nl.tile.any');
        if (tile.from === null) return t('edaV2.nl.tile.under', { to: numberWords(tile.before ?? 0) });
        if (tile.before === null) return t('edaV2.nl.tile.from', { from: numberWords(tile.from) });
        return t('edaV2.nl.tile.bin', { from: numberWords(tile.from), to: numberWords(tile.before) });
    }
  }
  /** Words in the rich text of ECharts, where a brace starts a style. */
  const rich = (text: string) => text.replace(/[{}]/g, '');

  // ----------------------------------------------------------------------------------------------------------------
  // The Notes on a tile (DEC-ED-113, DEC-ED-116): those the Notes table lists whose Scope is the value of the tile alone,
  // the strongest first. Its sign is the chip of the first, in the rich text style of its kind, the others counted; on a
  // tile too small to name, its kind alone.
  const notesOf = (key: string, tile: NullsTile): Note[] => (notes && notes.length > 0 ? notesOnTile(notes, valueConditions(key, tile, fields)) : []);
  const signOf = (marks: readonly Note[], named: boolean): string => {
    const first = marks[0];
    if (!first) return '';
    const style = NOTE_LOOK[first.type].tone;
    return named ? `{${style}|${rich(first.code)}${marks.length > 1 ? ` +${marks.length - 1}` : ''}}` : `{${style}|${NOTE_PREFIX[first.type]}}`;
  };

  // ----------------------------------------------------------------------------------------------------------------
  // What Data Hub says (DEC-ED-102, DEC-ED-104): how often it is empty, the role it holds, and the Key Field its empty
  // rows differ most by, with the value they lean to most.
  const share = $derived.by(() => {
    const part = result.rows > 0 ? result.empty / result.rows : 0;
    return `${new Intl.NumberFormat(LOCALE[language], { minimumFractionDigits: part < 0.001 ? 2 : 1, maximumFractionDigits: part < 0.001 ? 2 : 1 }).format(part * 100)}%`;
  });
  const roleWords = $derived(result.role ? t(ROLE_KEYS[result.role]) : '');
  /** The Issue Data Hub proposes, in words: the title it starts with once written (DEC-ED-104). */
  const proposal = $derived(t('edaV2.nl.issue.title', { count: result.empty, role: roleWords }));
  const first = $derived(boxes[0]);
  const firstLean = $derived(first ? leanOf(first) : undefined);

  // ----------------------------------------------------------------------------------------------------------------
  // The treemap (DEC-ED-96, DEC-ED-97): a box per Key Field, all equally big, its band as loud as its empty rows differ;
  // its tiles sized by their share of the empty rows and shaded by how much more that is than among the filled rows.
  const boxId = (key: string) => JSON.stringify([key]);
  const tileId = (key: string, tile: NullsTile) => JSON.stringify([key, tileKey(tile)]);
  const idOf = (id: unknown): { key: string; tile?: string } | null => {
    try {
      const [key, tile] = JSON.parse(String(id)) as [string, string?];
      return typeof key === 'string' ? { key, ...(typeof tile === 'string' ? { tile } : {}) } : null;
    } catch {
      return null;
    }
  };

  function nodeOf(box: NullsBox, big: boolean) {
    const colour = hue(box.field);
    const loud = loudOf(box.differ);
    const differ = t('edaV2.nl.box.differ', { differ: pct(box.differ) });
    return {
      id: boxId(box.field),
      name: box.field,
      value: 100,
      itemStyle: { color: faint(colour, 0.06), borderColor: faint(colour, Math.max(0.22, opacityOf(box.differ / 0.3))) },
      // Zoomed in, the line above the treemap names the Key Field instead of the band.
      upperLabel: {
        show: !big,
        height: 30,
        padding: [0, 10],
        verticalAlign: 'middle',
        formatter: () => `{f|${rich(box.field)}}{m|${rich(differ)}}`,
        rich: {
          f: { color: loud ? colours.onColour : colours.text, fontWeight: 600, fontSize: 13, padding: [0, 10, 0, 0] },
          m: { color: loud ? faint(colours.onColour, 0.88) : colours.muted, fontSize: 11.5 },
        },
      },
      children: box.tiles.map((tile) => {
        const opacity = opacityOf(tile.shade);
        const on = selected?.key === box.field && selected.tile === tileKey(tile);
        const empty = tile.kind === 'empty';
        const label = rich(labelOf(tile));
        const named = tile.emptyShare >= (big ? LABEL_FROM.zoom : LABEL_FROM.overview);
        const marks = notesOf(box.field, tile);
        const sign = marks.length > 0 ? `${signOf(marks, true)}  ` : '';
        return {
          id: tileId(box.field, tile),
          name: labelOf(tile),
          value: Math.max(tile.emptyShare * 100, 0.01),
          itemStyle: {
            color: faint(colour, opacity),
            borderColor: on ? colours.text : colours.paper,
            borderWidth: on ? 3 : 1,
            // The empty value of the Key Field is hatched: a value of its own (DEC-ED-99).
            ...(empty ? { decal: { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [3, 5], rotation: -Math.PI / 4, color: faint(colours.paper, 0.6) } } : {}),
          },
          // In the overview a tile too small to read keeps its shade and its tooltip, without words (OP-ED-55); the sign of a
          // Note shows on it all the same, its kind alone, in the overview as in the zoom (DEC-ED-116).
          label: {
            show: named || marks.length > 0,
            color: opacity > 0.5 && !empty ? colours.onColour : colours.text,
            ...(empty && named ? { backgroundColor: faint(colours.paper, 0.92), borderRadius: 4, padding: [5, 8] } : {}),
            ...(named ? {} : { padding: [6, 6] }),
            formatter: () =>
              !named
                ? signOf(marks, false)
                : big
                  ? `${sign}{n|${label}}\n{s|${rich(t('edaV2.nl.tile.es', { es: pct(tile.emptyShare) }))}}\n{s|${rich(t('edaV2.nl.tile.fs', { fs: pct(tile.filledShare) }))}}`
                  : `${sign}{n|${label}}\n{s|${rich(t('edaV2.nl.tile.share', { es: pct(tile.emptyShare), fs: pct(tile.filledShare) }))}}`,
          },
        };
      }),
    };
  }

  /** The tooltip of a box or a tile: its rows and shares, the code and title of each Note on it, and what a click does. */
  function tip(params: unknown): string {
    const at = idOf((params as { data?: { id?: unknown } }).data?.id);
    const box = at ? boxOf(at.key) : undefined;
    if (!at || !box) return '';
    const tile = at.tile === undefined ? undefined : tileOf(box, at.tile);
    if (!tile) return chartTip({ head: box.field, lines: [t('edaV2.nl.tip.box', { differ: pct(box.differ) })], ...(zoomKey === null ? { hint: t('edaV2.nl.tip.zoomIn') } : {}) });
    const more = tile.emptyShare - tile.filledShare;
    return chartTip({
      head: `${box.field} · ${labelOf(tile)}`,
      lines: [
        t('edaV2.nl.tip.rows', { count: tile.empty, es: pct(tile.emptyShare) }),
        t('edaV2.nl.tip.filled', { fs: pct(tile.filledShare), more: more > 0 ? t('edaV2.nl.tip.more', { points: points(more) }) : t('edaV2.nl.tip.notMore') }),
      ],
      notes: notesOf(box.field, tile).map((one) => ({ code: one.code, title: one.title, type: one.type })),
      hint: zoomKey === null ? t('edaV2.nl.tip.zoom', { key: box.field }) : t('edaV2.nl.tip.select'),
    });
  }

  const option = $derived.by((): ChartOption => {
    void themed;
    const big = zoomed !== undefined;
    const shown = zoomed ? [zoomed] : boxes;
    return {
      animationDurationUpdate: 450,
      tooltip: { confine: true, formatter: tip },
      series: [
        {
          id: 'tm',
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          sort: false,
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          squareRatio: 1.25,
          label: {
            show: true,
            position: 'insideTopLeft',
            padding: [7, 9],
            overflow: 'truncate',
            ellipsis: '…',
            rich: {
              n: { fontSize: big ? 14 : 12.5, fontWeight: 600, lineHeight: big ? 20 : 17 },
              s: { fontSize: big ? 12 : 11, lineHeight: 15 },
              // The sign of a Note: a small chip on paper, its border and words in the colour of its kind (DEC-ED-116).
              ...Object.fromEntries(
                NOTE_TYPES.map((type) => [
                  NOTE_LOOK[type].tone,
                  { backgroundColor: colours.paper, color: colours.kinds[type], borderColor: colours.kinds[type], borderWidth: 1, borderRadius: 4, padding: [2, 5], fontSize: 10.5, fontWeight: 600, lineHeight: 16 },
                ]),
              ),
            },
          },
          levels: [{ itemStyle: { color: colours.paper, borderColor: colours.paper, borderWidth: 0, gapWidth: 8 } }, { itemStyle: { borderWidth: 1.5, gapWidth: 2 } }, { itemStyle: { gapWidth: 0 } }],
          data: shown.map((box) => nodeOf(box, big)),
        },
      ],
    } as ChartOption;
  });
  const description = $derived(t('edaV2.nl.chart.label', { field, empty: count(result.empty), count: boxes.length }));

  // ----------------------------------------------------------------------------------------------------------------
  // Zoom and select (DEC-ED-98): in the overview a click zooms into a Key Field; there a click on a tile selects it, and
  // a click on the tile selected lets go of it. A row of the table zooms into its Key Field and selects the tile its
  // empty rows lean to most.
  function zoomTo(key: string | null): void {
    zoomKey = key !== null && boxOf(key) ? key : null;
    selected = null;
  }
  function select(key: string, tile: string | null): void {
    if (!boxOf(key)) return;
    zoomKey = key;
    selected = tile === null || (selected?.key === key && selected.tile === tile) ? null : { key, tile };
  }
  function clicked(event: ChartElementEvent): void {
    const at = idOf((event.data as { id?: unknown } | undefined)?.id);
    if (!at) return;
    if (zoomKey === null) zoomTo(at.key);
    else if (at.tile !== undefined) select(at.key, at.tile);
  }
  async function fromTable(box: NullsBox): Promise<void> {
    const lean = leanOf(box);
    if (!lean) return;
    zoomKey = box.field;
    selected = { key: box.field, tile: tileKey(lean) };
    await tick();
    treemap?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }

  /** The selection as the Row filter reads it, and what it holds. */
  const conditionsOf = (one: NullsSelection) => {
    const tile = tileOf(boxOf(one.key), one.tile);
    return tile ? tileConditions(field, one.key, tile, fields) : emptyConditions(field);
  };
  const countsOf = (one: NullsSelection) => {
    const tile = tileOf(boxOf(one.key), one.tile);
    return tile ? t('edaV2.nl.sel.counts', { count: tile.empty, es: pct(tile.emptyShare), fs: pct(tile.filledShare) }) : '';
  };

  /** Zoom into this: the query of the empty rows of a tile, or of the few empty rows (DEC-ED-98, DEC-ED-102). */
  function zoomInto(one: NullsSelection | 'few', run = true): void {
    if (one === 'few') {
      onzoom?.({ label: t('edaV2.nl.finding.few', { count: result.empty }), selection: emptySelection(field) }, { kind: 'few' }, run);
      return;
    }
    const tile = tileOf(boxOf(one.key), one.tile);
    if (!tile) return;
    onzoom?.({ label: t('edaV2.nl.finding.tile', { key: one.key, tile: labelOf(tile) }), selection: tileSelection(field, one.key, tile, fields) }, { kind: 'tile', key: one.key, tile: one.tile }, run);
  }

  /** Back from Query: the part the address names shown again, and its query opened without running it. */
  function restore(): void {
    if (part?.kind === 'few' && few) zoomInto('few', false);
    else if (part?.kind === 'tile' && tileOf(boxOf(part.key), part.tile)) {
      zoomKey = part.key;
      selected = { key: part.key, tile: part.tile };
      zoomInto(selected, false);
    }
  }

  // ----------------------------------------------------------------------------------------------------------------
  // The few empty rows (DEC-ED-102): the first 8, the field empty in each, a number as the language writes it.
  const FIRST_ROWS = 8;
  const typeOf = (name: string) => baseType(fields.find((one) => one.name === name)?.type ?? 'STRING');
  const isNumber = (name: string) => ['INT64', 'NUMERIC', 'BIGNUMERIC', 'FLOAT64'].includes(typeOf(name));
  const cellWords = (name: string, value: string | null) => {
    if (value === null) return null;
    // A whole number by its digits, so that an id beyond 2^53 keeps every one (DEC-ED-115).
    if (isNumber(name) && /^-?\d+$/.test(value)) return new Intl.NumberFormat(LOCALE[language]).format(BigInt(value));
    const number = Number(value);
    return isNumber(name) && value.trim() !== '' && Number.isFinite(number) ? numberWords(number) : value;
  };
</script>

<!-- Write a Note on the tile selected: its Scope the value of the tile alone, without the field being empty (DEC-ED-116). -->
{#snippet noteOnTile(one: NullsSelection)}
  {@const tile = tileOf(boxOf(one.key), one.tile)}
  {#if tile}{@render note?.(one, valueConditions(one.key, tile, fields))}{/if}
{/snippet}

<div class="nl">
  <p class="says">
    {#if result.empty === 0}
      <Sentence key="edaV2.nl.says.never" names={{ field }} values={{ count: result.rows }} />
    {:else}
      <Sentence key="edaV2.nl.says.head" names={{ field }} values={{ empty: count(result.empty), rows: result.rows, share }} />
      {#if result.role}{' '}{t('edaV2.nl.says.role', { role: roleWords })}{/if}
      {#if few}
        {' '}{t('edaV2.nl.says.few')}
      {:else if (!first || !firstLean) && keyless}
        <!-- No Key Field to group by: to the Resource Card, where who may choose its Key Fields does so (DEC-ED-115). -->
        {' '}{t('edaV2.nl.says.noKey')}{#if keyFieldsHref}{' '}<a class="tocard" href={keyFieldsHref}>{t('edaV2.nl.says.noKey.card')}<Icon name="arrow-up-right" /></a>{/if}
      {:else if !first || !firstLean}
        {' '}{t('edaV2.nl.says.tick')}
      {:else if firstLean.kind === 'empty'}
        {' '}<Sentence key="edaV2.nl.says.leanEmpty" names={{ key: first.field }} values={{ differ: pct(first.differ), es: pct(firstLean.emptyShare), fs: pct(firstLean.filledShare) }} />
      {:else}
        {' '}<Sentence key="edaV2.nl.says.lean" names={{ key: first.field }} values={{ differ: pct(first.differ), value: labelOf(firstLean), es: pct(firstLean.emptyShare), fs: pct(firstLean.filledShare) }} />
      {/if}
    {/if}
  </p>

  {#if result.issue && result.role && result.empty > 0 && !putAside}
    <!-- The Issue Data Hub proposes (DEC-ED-104): written only once the Owner confirms it. -->
    <div class="issue" role="status">
      <Icon name="warning-fill" />
      <p><Sentence key="edaV2.nl.issue" names={{ field }} values={{ quote: proposal }} /></p>
      <span class="acts">
        {@render issue?.({ field, empty: result.empty, role: result.role, title: proposal })}
        <Button variant="outline" onclick={() => (putAside = true)}>{t('edaV2.nl.issue.not')}</Button>
      </span>
    </div>
  {/if}

  {#if result.empty === 0}
    <!-- Never empty: only the sentence (DEC-ED-102). -->
  {:else if few && result.few}
    {@const rows = result.few}
    <section class="box" aria-label={t('edaV2.nl.few.label')}>
      <div class="bhead">
        <h3><Sentence key="edaV2.nl.few.title" names={{ field }} values={{ count: result.empty }} /></h3>
        <span class="meta">{t('edaV2.nl.few.about')}</span>
      </div>
      <div class="wrap">
        <table class="rows">
          <thead>
            <tr>{#each rows.fields as name (name)}<th scope="col" class:num={isNumber(name)}><code>{name}</code></th>{/each}</tr>
          </thead>
          <tbody>
            {#each rows.rows.slice(0, FIRST_ROWS) as row, index (index)}
              <tr>
                {#each rows.fields as name, at (name)}
                  {@const words = name === field ? null : cellWords(name, row[at] ?? null)}
                  {#if words === null}<td class="empty">{t('edaV2.nl.few.empty')}</td>{:else}<td class:num={isNumber(name)}>{words}</td>{/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <div class="more">
        <span class="meta">{rows.rows.length > FIRST_ROWS ? t('edaV2.nl.few.more', { shown: FIRST_ROWS, count: result.empty }) : t('edaV2.nl.few.all')}</span>
        {#if onzoom}
          <Button title={t('edaV2.nl.few.zoom.title', { count: result.empty, field })} onclick={() => zoomInto('few')}><Icon name="magnifying-glass-plus" />{t('edaV2.zoom')}</Button>
        {/if}
      </div>
    </section>
  {:else if boxes.length > 0}
    <section class="box" aria-label={t('edaV2.nl.box.label')} bind:this={treemap}>
      <div class="tools">
        <span class="legend"><span class="size" aria-hidden="true"><i></i><i></i></span>{t('edaV2.nl.legend.size')}</span>
        <span class="legend"><span class="ramp" aria-hidden="true"></span>{t('edaV2.nl.legend.colour')}</span>
        <span class="right">
          {#if zoomed}
            <Button variant="outline" onclick={() => zoomTo(null)}><Icon name="arrow-left" />{t('edaV2.nl.back')}</Button>
            <span class="crumb">{t('edaV2.nl.back')} › <b style:color={hue(zoomed.field)}>{zoomed.field}</b> · {t('edaV2.nl.crumb.differ', { differ: pct(zoomed.differ) })}</span>
          {/if}
          <button type="button" class="grouped" title={t('edaV2.nl.grouped.title')} onclick={() => onsettings?.()}>
            {grouped === groupable ? t('edaV2.nl.grouped.all', { count: grouped }) : t('edaV2.nl.grouped.some', { count: grouped, total: groupable })}
          </button>
        </span>
      </div>
      <div class="ec">
        <Chart {option} {description} height={440} onclick={clicked} />
      </div>
      <EdaSelectionBar
        {field}
        {fields}
        selection={selectedTile ? selected : null}
        hint={zoomed ? t('edaV2.nl.hint.zoom', { note: note ? 'yes' : 'no' }) : t('edaV2.nl.hint.overview')}
        conditions={conditionsOf}
        counts={countsOf}
        zoom={onzoom && selected ? () => selected && zoomInto(selected) : undefined}
        digHref={selected && selectedTile && digHref ? digHref(tileSelection(field, selected.key, selectedTile, fields)) : undefined}
        onclear={() => (selected = null)}
        note={note ? noteOnTile : undefined}
      />
    </section>

    <section class="box" aria-label={t('edaV2.nl.table')}>
      <div class="bhead"><h3>{t('edaV2.nl.table')}</h3><span class="meta">{t('edaV2.nl.table.about')}</span></div>
      <div class="wrap">
        <table class="keys">
          <thead>
            <tr>
              <th scope="col">{t('edaV2.nl.table.key')}</th>
              <th scope="col" class="num">{t('edaV2.nl.table.differ')}</th>
              <th scope="col">{t('edaV2.nl.table.lean')}</th>
              <th scope="col" class="num">{t('edaV2.nl.table.es')}</th>
              <th scope="col" class="num">{t('edaV2.nl.table.fs')}</th>
            </tr>
          </thead>
          <tbody>
            {#each boxes as box (box.field)}
              {@const lean = leanOf(box)}
              {#if lean}
                <tr class:on={zoomKey === box.field}>
                  <td>
                    <!-- The whole row is this button: it zooms into the Key Field and selects the tile its empty rows lean to most. -->
                    <button type="button" class="rowbtn" title={t('edaV2.nl.table.row', { key: box.field, value: labelOf(lean) })} onclick={() => fromTable(box)}>
                      <span class="sw" style:background={faint(hue(box.field), opacityOf(lean.shade))} style:border-color={hue(box.field)}></span><code>{box.field}</code>
                    </button>
                  </td>
                  <td class="num">{pct(box.differ)}</td>
                  <td>{#if lean.kind === 'empty'}<i>{labelOf(lean)}</i>{:else}{labelOf(lean)}{/if}</td>
                  <td class="num">{pct(lean.emptyShare)}</td>
                  <td class="num">{pct(lean.filledShare)}</td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}
</div>

<style>
  /* White frames on the grey of the result, as the prototype has them (edav2-nulls.css). */
  .nl { display: grid; gap: 12px; min-width: 0; }
  .says { margin: 0; max-width: 78ch; font-size: var(--text-body, 14px); line-height: 1.55; }
  .tocard > :global(.icon) { margin-left: 4px; vertical-align: -2px; }
  .box { padding: 12px 16px 14px; border-radius: var(--radius-md); background: var(--surface-solid); min-width: 0; }
  .bhead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
  .bhead h3 { margin: 0; font-size: var(--text-section); font-weight: var(--weight-semibold); }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  code { font-family: var(--font-mono); font-size: 0.88em; }

  /* The Issue Data Hub proposes, for an empty field that holds a role of its model type (DEC-ED-104). */
  .issue { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-urgent) 9%, var(--surface-solid)); font-size: var(--text-small); }
  .issue > :global(.icon) { color: var(--signal-urgent); font-size: 18px; }
  .issue p { flex: 1 1 420px; margin: 0; line-height: 1.5; }
  .acts { display: inline-flex; flex-wrap: wrap; gap: 6px; }

  /* The tools of the treemap: the legend, and on the right where it is zoomed into and what it is grouped by. */
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; min-height: 32px; font-size: var(--text-meta); color: var(--text-secondary); }
  .legend { display: inline-flex; align-items: center; gap: 8px; }
  .size { display: inline-flex; align-items: flex-end; gap: 2px; }
  .size i { display: inline-block; width: 9px; height: 9px; border: 1px solid var(--col-slate); border-radius: var(--radius-mark); background: color-mix(in srgb, var(--col-slate) 22%, transparent); }
  .size i + i { width: 15px; height: 15px; }
  .ramp { display: inline-block; width: 64px; height: 12px; border-radius: var(--radius-mark); background: linear-gradient(90deg, color-mix(in srgb, var(--col-slate) 10%, transparent), var(--col-slate)); }
  .right { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-left: auto; }
  .crumb { color: var(--text-muted); }
  .crumb b { font-weight: var(--weight-semibold); }
  .grouped { padding: 0; border: 0; background: none; font: inherit; color: var(--text-muted); cursor: pointer; }
  .grouped:hover { color: var(--text-primary); text-decoration: underline; }
  .ec { margin-top: 8px; }
  .box > :global(.selon), .box > :global(.hint) { margin: 12px -16px -14px; }

  /* The numbers: per Key Field, a row that zooms into it and selects the tile its empty rows lean to most. */
  .wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: var(--text-small); font-variant-numeric: tabular-nums; }
  th, td { text-align: left; border-bottom: 1px solid var(--tint-hover); white-space: nowrap; }
  .keys th, .keys td { padding: 8px; }
  .rows th, .rows td { padding: 6px 8px; }
  thead th { font-weight: var(--weight-medium); font-size: var(--text-meta); color: var(--text-muted); white-space: normal; vertical-align: bottom; }
  .num { text-align: right; }
  tbody tr:last-child td { border-bottom: 0; }
  .keys tbody tr { position: relative; }
  .keys tbody tr:hover td, .keys tbody tr.on td { background: var(--tint-hover); }
  .rowbtn { display: inline-flex; align-items: center; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; text-align: left; }
  .rowbtn::after { content: ''; position: absolute; inset: 0; }
  .rowbtn:focus-visible { outline: none; }
  .keys tbody tr:has(.rowbtn:focus-visible) { outline: 2px solid var(--text-primary); outline-offset: -2px; }
  .sw { display: inline-block; width: 11px; height: 11px; margin-right: 8px; border: 1px solid; border-radius: var(--radius-mark); }

  /* Few empty rows: the rows themselves, the field empty in each. */
  .rows td.empty { color: var(--text-muted); font-style: italic; }
  .more { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin-top: 10px; font-size: var(--text-small); }
  @media (max-width: 860px) { .right { margin-left: 0; } }
</style>
