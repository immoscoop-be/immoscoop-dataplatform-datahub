<script lang="ts">
  import type { Finding, RelationshipsResult } from '@datahub/contracts/eda';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import { number } from '../lib/eda.js';
  import { FLOW_WIDTH, flowOf, HEADS, type FlowNames, type FlowPart, type Label, MARKER_WIDTH, rangeName, twiceFinding, unpairedFinding } from '../lib/edaRelations.js';

  /**
   * The flow of Relationships hold on its card (DEC-ED-52, DEC-ED-54): above it only the names of the two Resources,
   * each with its query marker (DEC-UX-408); the flow over the width of the card, its parts drawn as
   * `lib/edaRelations.ts` lays them out; its legend; under it the quiet notes of the values that find two rows or more,
   * and of a many to many the entities without any pair (DEC-ED-66). Every part explains itself in its bubble, which
   * opens when the pointer rests on it for a second, at once on focus or a tap, and closes on leaving, Escape or
   * scrolling, with Open in Query narrowed to it (DEC-UX-409, DEC-ED-45); in edaV2 Zoom into this, or Investigate in
   * Query for a part that is all of its field (DEC-UX-424). In a many to many a tap on a group on the left
   * chooses it, and a second tap or Escape lets it go (DEC-ED-56).
   */
  let {
    result,
    names,
    onfinding,
    onfield,
    onlist,
    zoom = false,
  }: {
    result: RelationshipsResult;
    names: FlowNames;
    /** Opens a part of the relationship in Query, narrowed to it; without it, a part offers no query. */
    onfinding?: (finding: Finding) => void;
    /** Opens the query of the field, for a part that is all of it and for the name of the Resource. */
    onfield?: () => void;
    /** A new query on the list, for its name. */
    onlist?: () => void;
    /** edaV2: a part is Zoom into this, all of the field Investigate in Query, both in the query sheet (DEC-UX-424). */
    zoom?: boolean;
  } = $props();

  const language = $derived(currentLanguage());
  /** The group on the left of a many to many that is chosen. */
  let chosen = $state<number | null>(null);
  const flow = $derived(flowOf(result, names, language, chosen));
  const many = $derived(result.drawn === 'manyToMany' ? result.many : null);
  const picked = $derived(many && chosen !== null ? (many.left[chosen] ?? null) : null);
  const fadeId = `rel-fade-${Math.random().toString(36).slice(2, 9)}`;
  const canQuery = (part: FlowPart) => (part.finding ? onfinding !== undefined : onfield !== undefined);
  /** The name of the query on a part, or on all of the field, with what it is. */
  const markerName = (name: string, finding: boolean) =>
    !zoom ? t('eda.rel.marker', { name }) : finding ? t('edaV2.zoom.of', { name }) : t('edaV2.investigate.of', { name });
  function query(finding: Finding | null): void {
    if (finding) onfinding?.(finding);
    else onfield?.();
  }

  // The width of a label, measured once drawn, for the query marker after it; estimated where it cannot be measured.
  let widths = $state<Record<string, number>>({});
  const estimate = (label: Label) => label.spans.reduce((sum, span) => sum + span.text.length * (span.mono ? 6.6 : 6.1), 0) * ((label.size ?? 11) / 11);
  const textOf = (label: Label) => label.spans.map((span) => span.text).join('');
  function measure(node: SVGTextElement, key: string) {
    let at = key;
    const read = () => {
      const width = typeof node.getComputedTextLength === 'function' ? node.getComputedTextLength() : 0;
      if (width > 0 && widths[at] !== width) widths = { ...widths, [at]: width };
    };
    read();
    void document.fonts?.ready.then(read);
    return {
      update(next: string) {
        at = next;
        read();
      },
    };
  }
  /** Where the label stands and where its marker goes: before its end for a label that ends at a block, after it otherwise. */
  function placeOf(label: Label, key: string): { x: number; marker: number | null } {
    if (!label.marker) return { x: label.x, marker: null };
    if (label.anchor === 'end') return { x: label.x - MARKER_WIDTH - 2, marker: label.x - MARKER_WIDTH };
    if (label.anchor === 'start') return { x: label.x, marker: label.x + (widths[key] ?? estimate(label)) + 4 };
    return { x: label.x, marker: null };
  }

  // The bubble of a part (DEC-UX-409): its part, and where it hangs, under the part or above it near the foot of the window.
  let wrap: HTMLElement | undefined = $state();
  let svg: SVGSVGElement | undefined = $state();
  let bubble: HTMLElement | undefined = $state();
  let open = $state<{ key: string; x: number; y: number; above: boolean } | null>(null);
  const openPart = $derived(open ? (flow.parts.find((part) => part.key === open?.key) ?? null) : null);
  let resting: ReturnType<typeof setTimeout> | undefined;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  function show(part: FlowPart): void {
    clearTimeout(resting);
    clearTimeout(leaving);
    const box = wrap?.getBoundingClientRect();
    const drawn = svg?.getBoundingClientRect();
    const scale = drawn && drawn.width > 0 ? drawn.width / FLOW_WIDTH : 1;
    const left = (drawn?.left ?? 0) - (box?.left ?? 0);
    const top = (drawn?.top ?? 0) - (box?.top ?? 0);
    const width = box?.width ?? 0;
    const x = Math.max(0, Math.min(left + part.anchor.x * scale - 160, Math.max(width - 320, 0)));
    const below = top + part.anchor.bottom * scale + 8;
    const above = (drawn?.top ?? 0) + part.anchor.bottom * scale + 220 > (typeof window === 'undefined' ? Infinity : window.innerHeight);
    open = { key: part.key, x, y: above ? top + part.anchor.top * scale - 8 : below, above };
  }
  function rest(part: FlowPart): void {
    clearTimeout(leaving);
    clearTimeout(resting);
    if (open?.key === part.key) return;
    resting = setTimeout(() => show(part), 1000);
  }
  function leave(): void {
    clearTimeout(resting);
    clearTimeout(leaving);
    leaving = setTimeout(() => (open = null), 300);
  }
  function stay(): void {
    clearTimeout(leaving);
  }
  function close(): void {
    clearTimeout(resting);
    clearTimeout(leaving);
    open = null;
  }
  /** A tap or Enter: a group on the left of a many to many is chosen or let go; any other part opens its bubble. */
  function tap(part: FlowPart): void {
    if (part.group !== undefined) {
      chosen = chosen === part.group ? null : part.group;
      return;
    }
    show(part);
  }
  function key(event: KeyboardEvent, part: FlowPart): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (part.group !== undefined) {
        tap(part);
        return;
      }
      show(part);
      requestAnimationFrame(() => bubble?.querySelector<HTMLElement>('button, a')?.focus());
    }
  }
  function marked(event: Event, finding: Finding | null): void {
    event.stopPropagation();
    close();
    query(finding);
  }
  function markedKey(event: KeyboardEvent, finding: Finding | null): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    marked(event, finding);
  }
  const BAND_OPACITY = { teal: 0.22, warm: 0.4 } as const;
  const LEGEND = { found: 'eda.rel.legend.found', none: 'eda.rel.legend.none', never: 'eda.rel.legend.never', twice: 'eda.rel.legend.twice' } as const;
  const TONES = { primary: 'var(--text-primary)', secondary: 'var(--text-secondary)', muted: 'var(--text-muted)' } as const;
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key !== 'Escape') return;
    if (open) close();
    else chosen = null;
  }}
  onscroll={() => {
    if (open) close();
  }}
  onclick={(event) => {
    if (!open) return;
    const target = event.target as Element | null;
    if (target?.closest?.('.rel-bubble') || wrap?.contains(target)) return;
    close();
  }}
/>

<div class="flow" bind:this={wrap}>
  {#if many}
    <p class="caption" aria-live="polite">
      {#if picked}
        {t('eda.rel.pick.chosen', { range: rangeName(picked, language), members: picked.members, rows: picked.rows })}
      {:else}{t('eda.rel.pick.none')}{/if}
    </p>
  {/if}
  <!-- Above the flow only the names of the two Resources, each with its query marker (DEC-ED-54, DEC-UX-408). -->
  <div class="heads">
    <span class="head" style:right="{100 - HEADS.left * 100}%"
      >{names.resource}{#if onfield}<button type="button" class="q-mark" aria-label={zoom ? t('edaV2.investigate.of', { name: names.resource }) : t('eda.rel.head.query', { name: names.resource })} title={t('eda.rel.head.field', { field: names.field })} onclick={() => onfield?.()}
          ><Icon name="terminal-window-fill" /></button
        >{/if}</span
    >
    <span class="head" style:left="{HEADS.right * 100}%"
      >{names.list}{#if onlist}<button type="button" class="q-mark" aria-label={t('eda.rel.head.query', { name: names.list })} title={t('eda.rel.head.list', { name: names.list })} onclick={() => onlist?.()}
          ><Icon name="terminal-window-fill" /></button
        >{/if}</span
    >
  </div>
  <svg class="sk-svg" class:has-pick={chosen !== null} bind:this={svg} viewBox="0 0 {FLOW_WIDTH} {flow.height}" role="group" aria-label={flow.aria}>
    <defs>
      <linearGradient id={fadeId} x1={flow.fade === 'right' ? 0 : 1} x2={flow.fade === 'right' ? 1 : 0} y1="0" y2="0">
        <stop offset="0" stop-color="var(--text-muted)" stop-opacity="0" />
        <stop offset="1" stop-color="var(--text-muted)" stop-opacity="0.32" />
      </linearGradient>
    </defs>
    {#each flow.parts as part (part.key)}
      <g
        class="sk"
        class:on={open?.key === part.key}
        class:off={part.state === 'off'}
        class:dim={part.state === 'dim'}
        class:picked={part.state === 'picked'}
        class:pick={part.group !== undefined}
        data-part={part.key}
        tabindex="0"
        role="button"
        aria-haspopup="dialog"
        aria-expanded={open?.key === part.key}
        aria-pressed={part.group !== undefined ? chosen === part.group : undefined}
        aria-label={part.aria}
        onpointerenter={() => rest(part)}
        onpointerleave={leave}
        onfocus={() => show(part)}
        onclick={() => tap(part)}
        onkeydown={(event) => key(event, part)}
      >
        {#each part.shapes as shape, index (index)}
          {#if shape.kind === 'hit'}
            <rect class="hit" x={shape.x} y={shape.y} width={shape.w} height={shape.h} />
          {:else if shape.kind === 'block'}
            {#if shape.tone === 'quiet'}
              <rect class="stub" x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.h > 5 ? 2 : 1} />
            {:else if shape.tone === 'none'}
              <rect class="none-box" x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="2" />
            {:else}
              <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.h > 5 ? 2 : 1} fill={shape.tone === 'warm' ? 'var(--signal-warn)' : 'var(--col-teal)'} />
            {/if}
          {:else if shape.kind === 'band'}
            <path class="hit" d={shape.d} />
            <path class="band" d={shape.d} fill={shape.tone === 'warm' ? 'var(--signal-warn)' : 'var(--col-teal)'} fill-opacity={BAND_OPACITY[shape.tone]} />
          {:else if shape.kind === 'fade'}
            <rect class="fade" x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill="url(#{fadeId})" />
          {:else if shape.kind === 'fadeBand'}
            <path class="fade" d={shape.d} fill="url(#{fadeId})" />
          {:else if shape.kind === 'line'}
            <line
              x1={shape.x1}
              y1={shape.y1}
              x2={shape.x2}
              y2={shape.y2}
              stroke={shape.tone === 'teal' ? 'var(--col-teal)' : shape.tone === 'part' ? 'var(--surface-solid)' : 'var(--text-muted)'}
              stroke-width={shape.tone === 'part' ? 1.5 : 1.2}
              stroke-dasharray={shape.dashed ? '2 2' : undefined}
            />
          {:else if shape.kind === 'dot'}
            <circle cx={shape.cx} cy={shape.cy} r="1.1" fill={TONES[shape.tone]} />
          {/if}
        {/each}
        {#each part.labels as label, index (index)}
          {@const at = `${part.key}:${index}`}
          {@const place = placeOf(label, at)}
          <text x={place.x} y={label.y} dy="0.35em" font-size={label.size ?? 11} text-anchor={label.anchor} fill={TONES[label.tone]} use:measure={`${at}|${textOf(label)}`}
            >{#each label.spans as span, piece (piece)}<tspan class:mono={span.mono} font-weight={span.strong ? 500 : undefined} fill={span.tone ? TONES[span.tone] : undefined}>{span.text}</tspan>{/each}</text
          >
          {#if label.marker && place.marker !== null && (label.marker.finding ? onfinding : onfield)}
            {@const marker = label.marker}
            <g
              class="sk-qm"
              role="button"
              tabindex="0"
              aria-label={markerName(marker.name, marker.finding !== null)}
              transform="translate({place.marker},{label.y})"
              onclick={(event) => marked(event, marker.finding)}
              onkeydown={(event) => markedKey(event, marker.finding)}
            >
              <title>{markerName(marker.name, marker.finding !== null)}</title>
              <rect x="0" y="-6" width={MARKER_WIDTH} height="12" rx="3" class="qm-back" />
              <rect x="1.5" y="-4.5" width="11" height="9" rx="1.8" fill={TONES[label.tone]} />
              {#if zoom && marker.finding}
                <!-- A magnifying glass with a plus, as Zoom into this draws it (DEC-UX-424). -->
                <path d="M7.6,0.9 l2.2,2.2 M5,-1.2 h2.4 M6.2,-2.4 v2.4" stroke="var(--surface-solid)" stroke-width="1.1" fill="none" stroke-linecap="round" />
                <circle cx="6.2" cy="-1.2" r="2.5" stroke="var(--surface-solid)" stroke-width="1.1" fill="none" />
              {:else}
                <path d="M4,-2 l2,2 l-2,2 M7.5,2 h3" stroke="var(--surface-solid)" stroke-width="1.1" fill="none" stroke-linecap="round" stroke-linejoin="round" />
              {/if}
            </g>
          {/if}
        {/each}
      </g>
    {/each}
  </svg>
  <div class="legend">
    {#each flow.legend as item (item)}<span class={item}>{t(LEGEND[item])}</span>{/each}
  </div>
  {#if result.twice.values > 0 && result.drawn !== 'oneToOne'}
    <!-- The values that find two rows or more: a join doubles their rows (FR-ED-26). -->
    <p class="note warm">
      <Icon name="warning-circle-fill" />
      <span
        ><Sentence key="eda.rel.twice.note" values={{ values: result.twice.values, rows: result.twice.rows, other: result.weight === 'right' ? names.resource : names.list }} />{#if onfinding}<button
            type="button"
            class="q-mark"
            aria-label={markerName(t('eda.rel.finding.twice', { field: names.field, other: names.list }), true)}
            onclick={() => onfinding?.(twiceFinding(names.field, names.list))}><Icon name={zoom ? 'magnifying-glass-plus' : 'terminal-window-fill'} /></button
          >{/if}</span
      >
    </p>
  {/if}
  {#if many?.unpaired}
    {@const unpaired = many.unpaired}
    <!-- A row of the other Entity without any pair has no row here, so no flow draws it (DEC-ED-66). -->
    <p class="note">
      <Icon name="info" />
      <span
        ><Sentence key="eda.rel.unpaired" values={{ count: unpaired.values, list: unpaired.list.displayName, resource: names.resource }} />{#if onfinding}<button
            type="button"
            class="q-mark"
            aria-label={markerName(t('eda.rel.finding.unpaired', { list: unpaired.list.displayName, resource: names.resource }), true)}
            onclick={() => onfinding?.(unpairedFinding(unpaired.list.displayName, names.resource))}><Icon name={zoom ? 'magnifying-glass-plus' : 'terminal-window-fill'} /></button
          >{/if}</span
      >
    </p>
  {/if}
  {#if open && openPart}
    {@const part = openPart}
    <div
      class="rel-bubble"
      class:above={open.above}
      role="dialog"
      tabindex="-1"
      aria-label={t('eda.rel.bubble', { name: part.aria })}
      style:left="{open.x}px"
      style:top="{open.y}px"
      bind:this={bubble}
      onpointerenter={stay}
      onpointerleave={leave}
      onfocusout={(event) => {
        if (!bubble?.contains(event.relatedTarget as Node | null)) leave();
      }}
    >
      <span class="bubble-head"><Sentence key={part.tip.head.key} values={part.tip.head.values} names={part.tip.head.names} /></span>
      <b><Sentence key={part.tip.title.key} values={part.tip.title.values} names={part.tip.title.names} /></b>
      <p><Sentence key={part.tip.text.key} values={part.tip.text.values} names={part.tip.text.names} /></p>
      {#if canQuery(part)}
        <div class="bubble-foot">
          <Button
            variant="outline"
            onclick={() => {
              const finding = part.finding;
              close();
              query(finding);
            }}
            >{#if !zoom}<Icon name="terminal-window" />{t('eda.query.open')}{:else if part.finding}<Icon name="magnifying-glass-plus" />{t('edaV2.zoom')}{:else}<Icon
                name="terminal-window"
              />{t('edaV2.investigate')}{/if}</Button
          >
          <span><Sentence key={part.tip.reads.key} values={part.tip.reads.values} names={part.tip.reads.names} /></span>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .flow { position: relative; min-width: 0; }
  .caption { margin: 0 0 10px; font-size: var(--text-meta); color: var(--text-muted); }
  /* Above it the names of the two Resources: the left one ends where its blocks end, the right one starts where its
     blocks start (DEC-ED-54). */
  .heads { position: relative; height: 24px; font-size: var(--text-small); font-weight: var(--weight-medium); color: var(--text-primary); }
  .head { position: absolute; top: 0; white-space: nowrap; }
  /* The query marker after a name (DEC-UX-408): the Query icon of the rail, in the colour of its text. */
  .q-mark { display: inline-flex; align-items: center; margin-left: 3px; padding: 1px 2px; border: 0; border-radius: var(--radius-mark); background: none; font-size: 0.86em; line-height: 1; vertical-align: 0.08em; color: currentColor; cursor: pointer; }
  .q-mark:hover, .q-mark:focus-visible { background: var(--tint-active); outline: none; }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  text { font-family: var(--font-family); font-weight: 400; }
  tspan.mono { font-family: var(--font-mono); }
  /* A part lights up on a hover, and while its bubble is open; the others step back (DEC-UX-409). */
  g.sk { cursor: pointer; outline: none; }
  g.sk .hit { fill: transparent; }
  g.sk path.hit { stroke: transparent; stroke-width: 6; }
  g.sk:is(:hover, :focus-visible, .on) .band { fill-opacity: 0.6; }
  .sk-svg:has(g.sk:is(:hover, :focus-visible, .on)) g.sk:not(:hover, :focus-visible, .on) .band { fill-opacity: 0.1; }
  g.sk .stub { fill: var(--tint-active); }
  g.sk:is(:hover, :focus-visible, .on) .stub { fill: var(--text-muted); }
  g.sk:focus-visible rect.hit:first-of-type { stroke: var(--text-secondary); stroke-width: 1; }
  g.sk .none-box { fill: color-mix(in srgb, var(--signal-warn) 14%, transparent); stroke: var(--signal-warn); stroke-width: 1.2; stroke-dasharray: 3 2; }
  g.sk .fade { opacity: 0.7; }
  g.sk:is(:hover, :focus-visible, .on) .fade { opacity: 1; }
  /* A group chosen in a many to many: its bands stay, the others fade to a tenth (DEC-ED-56). */
  g.sk.off .band { fill-opacity: 0.06; }
  g.sk.dim { opacity: 0.45; }
  g.sk.picked rect:not(.hit) { stroke: var(--text-primary); stroke-width: 1; }
  .sk-qm { cursor: pointer; outline: none; }
  .sk-qm .qm-back { fill: transparent; }
  .sk-qm:is(:hover, :focus-visible) .qm-back { fill: var(--tint-active); }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .legend > span { display: inline-flex; gap: 6px; align-items: center; }
  .legend > span::before { content: ''; display: inline-block; width: 12px; height: 8px; border-radius: var(--radius-mark); background: var(--col-teal); }
  .legend > span.none::before { background: color-mix(in srgb, var(--signal-warn) 14%, transparent); outline: 1.2px dashed var(--signal-warn); outline-offset: -1.2px; }
  .legend > span.twice::before { background: var(--signal-warn); }
  .legend > span.never::before { background: var(--tint-active); }
  .note { display: flex; gap: 8px; align-items: flex-start; margin: 12px 4px 0; font-size: var(--text-meta); line-height: 1.5; color: var(--text-muted); }
  .note :global(.icon) { margin-top: 2px; flex: none; }
  .note.warm { color: var(--signal-warn); }
  .note.warm .q-mark { color: var(--text-secondary); }
  /* The bubble of a part, as the pop-out of the ⓘ, narrower (DEC-UX-54, DEC-UX-409). */
  .rel-bubble { position: absolute; z-index: 6; width: 320px; box-sizing: border-box; padding: 10px 12px 8px; border-radius: var(--radius-lg); background: var(--surface-solid);
    box-shadow: var(--glass-shadow), 0 0 0 1px var(--tint-active); font-size: var(--text-small); outline: none; }
  .rel-bubble.above { transform: translateY(-100%); }
  .bubble-head { display: block; font-size: var(--text-meta); color: var(--text-muted); }
  .rel-bubble b { display: block; margin-top: 2px; font-weight: var(--weight-medium); }
  .rel-bubble p { margin: 4px 0 8px; color: var(--text-secondary); line-height: 1.45; }
  .bubble-foot { display: flex; align-items: center; gap: 10px; padding-top: 8px; border-top: 1px solid var(--tint-active); }
  .bubble-foot :global(.button) { flex: none; white-space: nowrap; }
  .bubble-foot span { font-size: var(--text-meta); color: var(--text-muted); line-height: 1.35; }
</style>
