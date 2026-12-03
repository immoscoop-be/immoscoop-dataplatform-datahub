import { RELATIONSHIP_LIMITS, type Finding, type LinkGroup, type ManyToManyResult, type RelationFinding, type RelationshipKind, type RelationshipsResult } from '@datahub/contracts/eda';
import type { Language } from '@datahub/contracts/messages';
import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
import { number, percent } from './eda.js';

/**
 * The flow of Relationships hold (FR-ED-26, DEC-ED-52, DEC-ED-54, DEC-ED-55, DEC-ED-56, DEC-ED-64), laid out as the
 * prototypes draw it (`docs/design/screens/eda-probe-relationships.html` and `eda-probe-relationships-many.html`):
 * pure geometry and words, which `EdaRelationsChart.svelte` draws. On the left always the Resource of the EDA, on the
 * right the list its field is matched against. Every part of the flow names what it is, explains itself in its bubble
 * and opens in Query narrowed to it (DEC-UX-409, DEC-ED-45): a part without a relation finding opens the query of its
 * field.
 */

/** The width of the drawing, in the units of its viewBox. */
export const FLOW_WIDTH = 860;
/** The width of the query marker after a label (DEC-UX-408). */
export const MARKER_WIDTH = 14;
const W = FLOW_WIDTH;
const LX = 250;
const RX = 598;
const BW = 12;
const TOP = 6;
const HIGH = 300;
const LEAST = 7;
const RH = 5;
const P = 16;
const GAP_W = 6;
const COMB = 7;
const FADE = 190;
const NH = 3;
const PITCH = 14;
const SHOWN = RELATIONSHIP_LIMITS.first;
/** Where the names above the flow stand, as shares of its width: the left one ends where its blocks end, the right one starts where its blocks start. */
export const HEADS = { left: (LX + BW) / W, right: RX / W } as const;
// A many to many (DEC-ED-56): the gap between groups, the least height of a group, the height of never pointed at, and
// up to how many members a group of one number of links is parted per member.
const GAP = 12;
const MIN = 6;
const NEVER = 12;
const PARTS = 20;

export type Tone = 'primary' | 'secondary' | 'muted';

/** A piece of a label: words, or a value, which stands in mono as a name (NFR-LOC-03). */
export interface Span {
  text: string;
  mono?: boolean;
  strong?: boolean;
  tone?: Tone;
}

/** What the query marker after a label opens: a finding of the relationship, or, null, the query of the field. */
export interface Marker {
  finding: Finding | null;
  /** What it opens, for its label. */
  name: string;
}

export interface Label {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  tone: Tone;
  size?: number;
  spans: Span[];
  marker?: Marker;
}

export type Shape =
  | { kind: 'hit'; x: number; y: number; w: number; h: number }
  | { kind: 'block'; x: number; y: number; w: number; h: number; tone: 'teal' | 'warm' | 'none' | 'quiet' }
  | { kind: 'band'; d: string; tone: 'teal' | 'warm' }
  | { kind: 'fade'; x: number; y: number; w: number; h: number }
  | { kind: 'fadeBand'; d: string }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; tone: 'teal' | 'muted' | 'part'; dashed?: boolean }
  | { kind: 'dot'; cx: number; cy: number; tone: Tone };

/** A sentence of the interface by its key, its values as words and its names in mono. */
export interface Words {
  key: string;
  values?: Readonly<Record<string, string | number>>;
  names?: Readonly<Record<string, string>>;
}

/** The bubble of a part (DEC-UX-409): what kind of part it is, its name, what it holds and what its query reads. */
export interface Tip {
  head: Words;
  title: Words;
  text: Words;
  reads: Words;
}

/** A part of the flow: its shapes and labels, its bubble, where the bubble hangs, and what it opens in Query. */
export interface FlowPart {
  key: string;
  aria: string;
  tip: Tip;
  finding: Finding | null;
  shapes: Shape[];
  labels: Label[];
  anchor: { x: number; top: number; bottom: number };
  /** A group on the left of a many to many, by its index, which a tap chooses (DEC-ED-56). */
  group?: number;
  /** With a group chosen: chosen, a part of it, or one that steps back. */
  state?: 'picked' | 'dim' | 'off';
}

export interface Flow {
  height: number;
  parts: FlowPart[];
  aria: string;
  /** Which way the band of a row never pointed at fades into nothing: towards the left or the right. */
  fade: 'left' | 'right';
  legend: ('found' | 'none' | 'never' | 'twice')[];
}

/** The names a flow says: the Resource of the EDA, its list, and the field. */
export interface FlowNames {
  resource: string;
  list: string;
  field: string;
}

const r1 = (value: number) => Math.round(value * 10) / 10;

/** A band from one side to the other, from a0–b0 at x0 to a1–b1 at x1. */
export function bandPath(x0: number, a0: number, b0: number, x1: number, a1: number, b1: number): string {
  const m = (x0 + x1) / 2;
  return `M${r1(x0)},${r1(a0)} C${r1(m)},${r1(a0)} ${r1(m)},${r1(a1)} ${r1(x1)},${r1(a1)} L${r1(x1)},${r1(b1)} C${r1(m)},${r1(b1)} ${r1(m)},${r1(b0)} ${r1(x0)},${r1(b0)} Z`;
}

/** A value as a label shows it: an empty text as two quotes, a long one cut. */
export function valueName(value: string): string {
  if (value === '') return '""';
  return value.length > 28 ? `${value.slice(0, 27)}…` : value;
}

/** A sentence as the pieces of a label, its names in mono and in the colour of the text. */
function spans(
  key: string,
  values: Readonly<Record<string, string | number>> = {},
  names: Readonly<Record<string, string>> = {},
  look: Omit<Span, 'text'> = {},
  nameLook: Omit<Span, 'text'> = { mono: true, tone: 'primary' },
): Span[] {
  return tParts(key, values, names).map((part) => ('name' in part ? { text: valueName(part.name), ...nameLook } : { text: part.text, ...look }));
}

/** A number said strong in a label, such as how many rows of a group come from the one chosen. */
const STRONG: Omit<Span, 'text'> = { strong: true, tone: 'primary' };

/** A finding of the relationship, as eda takes it: its label, the whole table, and the part (TR-ED-16). */
export function relationFinding(label: string, relation: RelationFinding): Finding {
  return { label: label.length > 200 ? `${label.slice(0, 199)}…` : label, selection: { where: [] }, relation };
}

/** A range of links in words: one number, or from–to. */
export function rangeName(group: Pick<LinkGroup, 'from' | 'to'>, language: Language): string {
  return group.from === group.to ? number(group.from, language) : `${number(group.from, language)}–${number(group.to, language)}`;
}

const hit = (x: number, y: number, w: number, h: number): Shape => ({ kind: 'hit', x: r1(x), y: r1(y), w: r1(w), h: r1(h) });
const plain = (spansOf: Span[]) => spansOf.map((span) => span.text).join('');

// ----------------------------------------------------------------------------------------------------------------
// Many to one, and one to many, the same mirrored (DEC-ED-55)

/**
 * Many to one, and one to many mirrored: on the side whose weight is drawn a block per value on at least 2% of its rows,
 * as tall as its rows, with only its number; the other values in the tail, one block. On the other side a small block
 * per row each value finds, with its name, so that every band narrows from a weight into one row; the tail flows into a
 * group under a bracket that shows its first 5 and then "N more". Under them, greyed out, the rows never pointed at,
 * each with a band back towards the weight that fades into nothing; at the very bottom the values that find no row,
 * each with its name and number, into "no row in …". A value that finds two rows or more is warm, its rows counted.
 */
function oneSided(result: RelationshipsResult, names: FlowNames, language: Language): Flow {
  const flip = result.weight === 'right';
  const weighed = flip ? names.list : names.resource;
  const other = flip ? names.resource : names.list;
  const MX = flip ? RX : LX;
  const OX = flip ? LX : RX;
  const wEdge = flip ? MX : MX + BW;
  const oEdge = flip ? OX + BW : OX;
  const bx = flip ? OX + BW + COMB : OX - COMB;
  const wAnchor = flip ? 'start' : 'end';
  const oAnchor = flip ? 'end' : 'start';
  const wX = flip ? MX + BW + 8 : MX - 8;
  const oX = flip ? OX - 8 : OX + BW + 8;
  const flow = (wa: number, wb: number, ra: number, rb: number, x = oEdge) => (flip ? bandPath(x, ra, rb, wEdge, wa, wb) : bandPath(wEdge, wa, wb, x, ra, rb));
  const wHit = (y: number, h: number) => (flip ? hit(MX - 2, y, W - MX + 2, h) : hit(0, y, MX + BW + 2, h));
  const oHit = (y: number, h: number) => (flip ? hit(0, y, OX + BW + 2, h) : hit(OX - 2, y, W - OX + 2, h));
  const row = (y: number, tone: 'teal' | 'warm' | 'quiet' = 'teal'): Shape => ({ kind: 'block', x: OX, y: r1(y), w: BW, h: RH, tone });
  const block = (x: number, y: number, h: number, tone: 'teal' | 'warm' | 'none' | 'quiet' = 'teal'): Shape => ({ kind: 'block', x, y: r1(y), w: BW, h: r1(h), tone });
  const wAnchorAt = (top: number, bottom: number) => ({ x: MX + BW / 2, top, bottom });
  const oAnchorAt = (top: number, bottom: number) => ({ x: OX + BW / 2, top, bottom });
  const whole = (flip ? result.right.rows : result.left.rows) || result.found + result.none.rows;
  const share = (rows: number) => percent(rows, whole, language);
  const k = result.found > 0 ? HIGH / result.found : 0;
  const reads = (one: boolean): Words => ({ key: one ? 'eda.rel.reads.value' : 'eda.rel.reads.values', values: { other } });
  const valueFinding = (value: string) => relationFinding(t('eda.rel.finding.value', { value, field: names.field }), { kind: 'value', value });
  const marker = (finding: Finding | null, name: string): Marker => ({ finding, name });
  const parts: FlowPart[] = [];

  // The weight side: the values on their own, then the tail.
  interface Placed {
    value: string | null;
    rows: number;
    finds: number;
    wy: number;
    wh: number;
    ry: number;
    slots: number[];
    more: number | null;
  }
  const values: Placed[] = result.top.map((one) => ({ value: one.value, rows: one.rows, finds: one.finds, wy: 0, wh: 0, ry: 0, slots: [], more: null }));
  if (result.tail.values > 0) values.push({ value: null, rows: result.tail.rows, finds: 1, wy: 0, wh: 0, ry: 0, slots: [], more: null });
  let y = 0;
  for (const one of values) {
    one.wy = y;
    one.wh = Math.max(one.rows * k, 2);
    y += one.wh + GAP_W;
  }
  const wSpan = values.length > 0 ? y - GAP_W : 0;
  // The row side: a row per value, then the group of the tail, its first rows and a slot for "N more".
  y = 0;
  for (const one of values) {
    if (one.value !== null) {
      one.ry = y;
      y += P;
      continue;
    }
    y += 8;
    const shown = result.tail.first.slice(0, SHOWN);
    one.slots = shown.map((_, index) => y + index * P);
    one.more = result.tail.values > shown.length ? y + shown.length * P : null;
    y = (one.more ?? one.slots.at(-1) ?? y) + P;
  }
  const rSpan = values.length > 0 ? y - P + RH : 0;
  // The shorter side is centred on the taller one.
  const wOff = TOP + Math.max(0, (rSpan - wSpan) / 2);
  const rOff = TOP + Math.max(0, (wSpan - rSpan) / 2);
  for (const one of values) {
    one.wy += wOff;
    one.ry += rOff;
    one.slots = one.slots.map((slot) => slot + rOff);
    if (one.more !== null) one.more += rOff;
  }

  // "N more" with its dots, on the row side.
  const more = (key: string, yc: number, count: number, tip: Tip, finding: Finding, tone: Tone): FlowPart => {
    const label = spans('eda.rel.more', { count }, {}, { tone });
    return {
      key,
      aria: plain(label),
      tip,
      finding,
      shapes: [oHit(yc - 7, 14), ...[0, 1, 2].map((dot): Shape => ({ kind: 'dot', cx: r1(OX + 2.5 + dot * 3.5), cy: r1(yc), tone }))],
      labels: [{ x: oX, y: yc, anchor: oAnchor, tone, spans: label, marker: marker(finding, plain(label)) }],
      anchor: oAnchorAt(yc - 3, yc + 3),
    };
  };

  // Greyed out, the rows never pointed at, under the rows: each with a band back towards the weight that fades.
  const rEnd = rOff + rSpan;
  const neverShown = result.never.first.slice(0, SHOWN);
  const nSlots = neverShown.map((_, index) => rEnd + 18 + index * P);
  const nMore = result.never.values > neverShown.length ? rEnd + 18 + neverShown.length * P : null;
  const nEnd = nMore ?? nSlots.at(-1) ?? rEnd;
  neverShown.forEach((value, index) => {
    const ys = nSlots[index] ?? 0;
    const fx = flip ? oEdge : oEdge - FADE;
    const label: Span[] = [{ text: valueName(value), mono: true, tone: 'muted' }];
    const finding = valueFinding(value);
    parts.push({
      key: `n${index}`,
      aria: t('eda.rel.aria.never', { value, other, weighed }),
      tip: {
        head: { key: 'eda.rel.tip.head.never' },
        title: { key: 'eda.rel.tip.never.title', values: { other }, names: { value } },
        text: { key: 'eda.rel.tip.never.text', values: { weighed } },
        reads: reads(true),
      },
      finding,
      shapes: [oHit(ys - 5, RH + 10), hit(fx, ys - 3, FADE, RH + 6), { kind: 'fade', x: fx, y: r1(ys), w: FADE, h: RH }, row(ys, 'quiet')],
      labels: [{ x: oX, y: ys + RH / 2, anchor: oAnchor, tone: 'muted', spans: label, marker: marker(finding, value) }],
      anchor: oAnchorAt(ys, ys + RH),
    });
  });
  if (nMore !== null) {
    const count = result.never.values - neverShown.length;
    const finding = relationFinding(t('eda.rel.finding.never', { other }), { kind: 'never' });
    parts.push(
      more(
        'neverMore',
        nMore + RH / 2,
        count,
        {
          head: { key: 'eda.rel.tip.head.never' },
          title: { key: 'eda.rel.tip.neverMore.title', values: { count } },
          text: { key: 'eda.rel.tip.neverMore.text', values: { weighed, total: result.never.values } },
          reads: reads(false),
        },
        finding,
        'muted',
      ),
    );
  }

  // The values and the rows they point to.
  const valueTip = (value: string, rows: number, finds: number): Tip => ({
    head: { key: 'eda.rel.tip.head.value' },
    title: finds >= 2 ? { key: 'eda.rel.tip.twice.title', values: { other, finds }, names: { value } } : { key: 'eda.rel.tip.value.title', values: { other }, names: { value } },
    text: { key: finds >= 2 ? 'eda.rel.tip.twice.text' : 'eda.rel.tip.value.text', values: { weighed, rows, finds, share: share(rows) } },
    reads: reads(true),
  });
  values.forEach((one, index) => {
    if (one.value !== null) {
      const twice = one.finds >= 2;
      const tone = twice ? 'warm' : 'teal';
      const label = twice ? spans('eda.rel.label.twice', { finds: one.finds }, { value: one.value }) : [{ text: valueName(one.value), mono: true, tone: 'primary' as const }];
      const finding = valueFinding(one.value);
      parts.push({
        key: `v${index}`,
        aria: t(twice ? 'eda.rel.aria.twice' : 'eda.rel.aria.value', { value: one.value, rows: one.rows, finds: one.finds, weighed, other }),
        tip: valueTip(one.value, one.rows, one.finds),
        finding,
        shapes: [wHit(one.wy - 2, one.wh + 4), oHit(one.ry - 5, RH + 10), { kind: 'band', d: flow(one.wy, one.wy + one.wh, one.ry, one.ry + RH), tone }, block(MX, one.wy, one.wh), row(one.ry, tone)],
        labels: [
          { x: wX, y: one.wy + one.wh / 2, anchor: wAnchor, tone: 'primary', spans: [{ text: number(one.rows, language) }] },
          { x: oX, y: one.ry + RH / 2, anchor: oAnchor, tone: 'secondary', spans: label, marker: marker(finding, one.value) },
        ],
        anchor: wAnchorAt(one.wy, one.wy + one.wh),
      });
      return;
    }
    // The tail: one block, its band into the middle of the bracket of its group, at the height of one row.
    const first = one.slots[0] ?? one.more ?? 0;
    const last = one.more ?? one.slots.at(-1) ?? first;
    const mid = (first + last) / 2;
    const top = first - 4;
    const bottom = last + RH + 4;
    const tailFinding = relationFinding(t('eda.rel.finding.tail', { field: names.field, count: result.tail.values }), { kind: 'tail' });
    const firstWords = result.tail.first.map((value) => `${value.value} ${number(value.rows, language)}`).join(' · ');
    const lines: Shape[] = [
      { kind: 'line', x1: bx, y1: r1(first + RH / 2), x2: bx, y2: r1(last + RH / 2), tone: 'teal' },
      ...one.slots.map((slot): Shape => ({ kind: 'line', x1: bx, y1: r1(slot + RH / 2), x2: oEdge, y2: r1(slot + RH / 2), tone: 'teal' })),
      ...(one.more !== null ? [{ kind: 'line', x1: bx, y1: r1(one.more + RH / 2), x2: oEdge, y2: r1(one.more + RH / 2), tone: 'teal', dashed: true } as Shape] : []),
    ];
    parts.push({
      key: 'tail',
      aria: t('eda.rel.aria.tail', { count: result.tail.values, rows: result.tail.rows }),
      tip: {
        head: { key: 'eda.rel.tip.head.tail' },
        title: { key: 'eda.rel.tip.tail.title', values: { count: result.tail.values } },
        text: { key: 'eda.rel.tip.tail.text', values: { first: firstWords, rows: result.tail.rows, weighed } },
        reads: reads(false),
      },
      finding: tailFinding,
      shapes: [
        wHit(one.wy - 2, one.wh + 4),
        flip ? hit(oEdge, top, COMB + 4, bottom - top) : hit(bx - 4, top, COMB + 4, bottom - top),
        { kind: 'band', d: flow(one.wy, one.wy + one.wh, mid, mid + RH, bx), tone: 'teal' },
        block(MX, one.wy, one.wh),
        ...lines,
      ],
      labels: [{ x: wX, y: one.wy + one.wh / 2, anchor: wAnchor, tone: 'primary', spans: [{ text: number(one.rows, language) }] }],
      anchor: wAnchorAt(one.wy, one.wy + one.wh),
    });
    one.slots.forEach((slot, place) => {
      const value = result.tail.first[place];
      if (!value) return;
      const finding = valueFinding(value.value);
      parts.push({
        key: `t${place}`,
        aria: t('eda.rel.aria.value', { value: value.value, rows: value.rows, finds: 1, weighed, other }),
        tip: valueTip(value.value, value.rows, 1),
        finding,
        shapes: [oHit(slot - 5, RH + 10), row(slot)],
        labels: [{ x: oX, y: slot + RH / 2, anchor: oAnchor, tone: 'secondary', spans: [{ text: valueName(value.value), mono: true, tone: 'primary' }], marker: marker(finding, value.value) }],
        anchor: oAnchorAt(slot, slot + RH),
      });
    });
    if (one.more !== null) {
      const count = result.tail.values - one.slots.length;
      parts.push(
        more(
          'tailMore',
          one.more + RH / 2,
          count,
          { head: { key: 'eda.rel.tip.head.tail' }, title: { key: 'eda.rel.tip.tailMore.title', values: { count } }, text: { key: 'eda.rel.tip.tailMore.text', values: { shown: one.slots.length } }, reads: reads(false) },
          tailFinding,
          'secondary',
        ),
      );
    }
  });

  // At the very bottom, the values that find no row, with their name and number, into "no row in …".
  let height = Math.max(wOff + wSpan, nEnd + RH) + 10;
  if (result.none.values > 0) {
    const most = result.none.most.slice(0, SHOWN);
    const extra = result.none.values > most.length ? 1 : 0;
    const lines = Math.max(most.length, 1);
    const boxH = lines * NH + (lines - 1) * 1.5 + 6;
    const mid = Math.max(wOff + wSpan + 26 + NH / 2 + ((most.length + extra - 1) * PITCH) / 2, nEnd + 20 + boxH / 2);
    const yu = mid - NH / 2 - ((most.length + extra - 1) * PITCH) / 2;
    const boxY = mid - boxH / 2;
    const noneFinding = relationFinding(t('eda.rel.finding.none', { field: names.field, other }), { kind: 'none' });
    most.forEach((value, index) => {
      const yv = yu + index * PITCH;
      const ys = boxY + 3 + index * (NH + 1.5);
      const finding = valueFinding(value.value);
      parts.push({
        key: `u${index}`,
        aria: t('eda.rel.aria.none', { value: value.value, rows: value.rows, weighed, other }),
        tip: {
          head: { key: 'eda.rel.tip.head.none' },
          title: { key: 'eda.rel.tip.none.title', values: { other }, names: { value: value.value } },
          text: { key: 'eda.rel.tip.none.text', values: { weighed, rows: value.rows, share: share(value.rows) } },
          reads: reads(true),
        },
        finding,
        shapes: [wHit(yv - 5.5, NH + 11), { kind: 'band', d: flow(yv, yv + NH, ys, ys + NH), tone: 'warm' }, block(MX, yv, NH, 'warm')],
        labels: [{ x: wX, y: yv + NH / 2, anchor: wAnchor, tone: 'secondary', spans: spans('eda.rel.label.none', { rows: number(value.rows, language) }, { value: value.value }), marker: marker(finding, value.value) }],
        anchor: wAnchorAt(yv, yv + NH),
      });
    });
    if (extra > 0) {
      const count = result.none.values - most.length;
      const yv = yu + most.length * PITCH;
      const label = spans('eda.rel.more', { count }, {}, { tone: 'secondary' });
      parts.push({
        key: 'noneMore',
        aria: plain(label),
        tip: {
          head: { key: 'eda.rel.tip.head.none' },
          title: { key: 'eda.rel.tip.noneMore.title', values: { count } },
          text: { key: 'eda.rel.tip.noneMore.text', values: { shown: most.length } },
          reads: reads(false),
        },
        finding: noneFinding,
        shapes: [wHit(yv - 5.5, NH + 11), ...[0, 1, 2].map((dot): Shape => ({ kind: 'dot', cx: r1(MX + 2.5 + dot * 3.5), cy: r1(yv + NH / 2), tone: 'secondary' }))],
        labels: [{ x: wX, y: yv + NH / 2, anchor: wAnchor, tone: 'secondary', spans: label, marker: marker(noneFinding, plain(label)) }],
        anchor: wAnchorAt(yv, yv + NH),
      });
    }
    const title = spans('eda.rel.noRowIn', { name: other }, {}, { strong: true, tone: 'primary' });
    parts.push({
      key: 'none',
      aria: t('eda.rel.aria.noneAll', { other, values: result.none.values, rows: result.none.rows }),
      tip: {
        head: { key: 'eda.rel.tip.head.none' },
        title: { key: 'eda.rel.noRowIn', values: { name: other } },
        text: { key: 'eda.rel.tip.noneAll.text', values: { values: result.none.values, rows: result.none.rows, share: share(result.none.rows) }, names: { field: names.field } },
        reads: reads(false),
      },
      finding: noneFinding,
      shapes: [oHit(boxY - 4, boxH + 8), block(OX, boxY, boxH, 'none')],
      labels: [
        { x: oX, y: boxY + boxH / 2 - 6, anchor: oAnchor, tone: 'primary', spans: title, marker: marker(noneFinding, plain(title)) },
        { x: oX, y: boxY + boxH / 2 + 7, anchor: oAnchor, tone: 'muted', size: 10, spans: spans('eda.rel.noRow.count', { values: result.none.values, rows: result.none.rows }, {}, { tone: 'muted' }) },
      ],
      anchor: oAnchorAt(boxY, boxY + boxH),
    });
    height = Math.max(yu + (most.length + extra - 1) * PITCH + NH, boxY + boxH) + 10;
  }
  const twice = result.twice.values > 0;
  return {
    height: Math.ceil(Math.max(height, TOP + 20)),
    parts,
    aria: t(flip ? 'eda.rel.aria.oneToMany' : 'eda.rel.aria.manyToOne', {
      field: names.field,
      weighed,
      other,
      top: result.top.length,
      tail: result.tail.values,
      never: result.never.values,
      none: result.none.values,
      noneRows: result.none.rows,
      twice: result.twice.values,
    }),
    fade: flip ? 'left' : 'right',
    legend: ['found', ...(twice ? (['twice'] as const) : []), 'none', 'never'],
  };
}

// ----------------------------------------------------------------------------------------------------------------
// One to one (DEC-ED-64)

/**
 * One to one, also a many to one whose every value occurs once (DEC-ED-62, DEC-ED-64): a block on each side joined by
 * one band, the rows that find their one row; apart from it the rows that find none and those that find two or more,
 * each into a box of its own; on the right, quiet, the rows never pointed at.
 */
function oneToOne(result: RelationshipsResult, names: FlowNames, language: Language): Flow {
  const { resource, list, field } = names;
  const twiceRows = result.twice.rows;
  const once = Math.max(result.found - twiceRows, 0);
  const k = HIGH / Math.max(result.left.rows, result.right.rows, 1);
  const fh = Math.max(once * k, once > 0 ? 2 : 0);
  const th = twiceRows > 0 ? Math.max(twiceRows * k, 1.5) : 0;
  const nb = result.none.rows > 0 ? Math.max(result.none.rows * k, 1.5) : 0;
  const lh = fh + th + nb;
  const rh = Math.max(result.right.rows * k, fh + (result.never.rows > 0 ? 3 : 0));
  const share = (rows: number) => percent(rows, result.left.rows || result.found + result.none.rows, language);
  const leftAnchor = (top: number, bottom: number) => ({ x: LX + BW / 2, top, bottom });
  const rightAnchor = (top: number, bottom: number) => ({ x: RX + BW / 2, top, bottom });
  const fieldReads: Words = { key: 'eda.rel.reads.field', values: { other: list }, names: { field } };
  const parts: FlowPart[] = [];
  const leftShapes: Shape[] = [hit(0, TOP - 3, LX + BW + 2, lh + 6)];
  if (fh > 0) leftShapes.push({ kind: 'block', x: LX, y: TOP, w: BW, h: r1(fh), tone: 'teal' });
  if (th > 0) leftShapes.push({ kind: 'block', x: LX, y: r1(TOP + fh), w: BW, h: r1(th), tone: 'warm' });
  if (nb > 0) leftShapes.push({ kind: 'block', x: LX, y: r1(TOP + fh + th), w: BW, h: r1(nb), tone: 'warm' });
  parts.push({
    key: 'all',
    aria: t('eda.rel.aria.all', { name: resource, rows: result.left.rows }),
    tip: {
      head: { key: 'eda.rel.tip.head.all' },
      title: { key: 'eda.rel.tip.all.title', values: { name: resource, rows: result.left.rows } },
      text: { key: 'eda.rel.tip.all.text', values: { found: once, none: result.none.rows, twice: twiceRows, list } },
      reads: fieldReads,
    },
    finding: null,
    shapes: leftShapes,
    labels: [{ x: LX - 8, y: TOP + lh / 2, anchor: 'end', tone: 'secondary', size: 12, spans: [{ text: resource, strong: true, tone: 'primary' }, { text: ` · ${number(result.left.rows, language)}` }] }],
    anchor: leftAnchor(TOP, TOP + lh),
  });
  if (fh > 0) {
    parts.push({
      key: 'one',
      aria: t('eda.rel.aria.one', { count: once, resource, list }),
      tip: { head: { key: 'eda.rel.tip.head.one' }, title: { key: 'eda.rel.tip.one.title', values: { count: once } }, text: { key: 'eda.rel.tip.one.text', values: { resource, list } }, reads: fieldReads },
      finding: null,
      shapes: [{ kind: 'band', d: bandPath(LX + BW, TOP, TOP + fh, RX, TOP, TOP + fh), tone: 'teal' }, hit(RX - 2, TOP - 3, BW + 4, fh + 6), { kind: 'block', x: RX, y: TOP, w: BW, h: r1(fh), tone: 'teal' }],
      labels: [{ x: (LX + BW + RX) / 2, y: TOP + fh / 2, anchor: 'middle', tone: 'primary', spans: spans('eda.rel.label.one', { count: once }) }],
      anchor: { x: (LX + BW + RX) / 2, top: TOP, bottom: TOP + fh },
    });
  }
  // The name of the list beside its block, part of no part.
  const neverH = rh - fh - 1;
  if (result.never.values > 0 && neverH > 0) {
    const finding = relationFinding(t('eda.rel.finding.never', { other: list }), { kind: 'never' });
    const label = spans('eda.rel.label.never', { count: result.never.rows }, {}, { tone: 'muted' });
    parts.push({
      key: 'never',
      aria: plain(label),
      tip: {
        head: { key: 'eda.rel.tip.head.never' },
        title: { key: 'eda.rel.tip.neverAll.title', values: { count: result.never.rows, other: list } },
        text: { key: 'eda.rel.tip.neverAll.text', values: { weighed: resource } },
        reads: { key: 'eda.rel.reads.values', values: { other: list } },
      },
      finding,
      shapes: [hit(RX - 2, TOP + fh + 1, W - RX + 2, neverH), { kind: 'block', x: RX, y: r1(TOP + fh + 1), w: BW, h: r1(neverH), tone: 'quiet' }],
      labels: [{ x: RX + BW + 8, y: TOP + fh + 1 + neverH / 2 + (neverH > 30 ? 0 : 8), anchor: 'start', tone: 'muted', spans: label, marker: { finding, name: plain(label) } }],
      anchor: rightAnchor(TOP + fh + 1, TOP + rh),
    });
  }
  // Apart: the rows that find two rows or more, then those that find none, each into a box of its own.
  let ny = TOP + Math.max(rh, lh) + 14;
  const apart = (key: 'twice' | 'none', rows: number, values: number, from: number, thick: number, box: 'warm' | 'none') => {
    const nm = ny + LEAST / 2;
    const finding = relationFinding(t(key === 'twice' ? 'eda.rel.finding.twice' : 'eda.rel.finding.none', { field, other: list }), { kind: key });
    const label = spans(key === 'twice' ? 'eda.rel.label.twiceAll' : 'eda.rel.label.noneAll', { rows });
    parts.push({
      key,
      aria: t(key === 'twice' ? 'eda.rel.aria.twiceAll' : 'eda.rel.aria.noneAll', { other: list, values, rows }),
      tip: {
        head: { key: key === 'twice' ? 'eda.rel.tip.head.twice' : 'eda.rel.tip.head.none' },
        title: { key: key === 'twice' ? 'eda.rel.label.twiceAll' : 'eda.rel.label.noneAll', values: { rows } },
        text: { key: key === 'twice' ? 'eda.rel.tip.twiceAll.text' : 'eda.rel.tip.noneOne.text', values: { list, share: share(rows) }, names: { field } },
        reads: { key: 'eda.rel.reads.values', values: { other: list } },
      },
      finding,
      shapes: [
        hit(RX - 2, ny - 5, W - RX + 2, LEAST + 10),
        { kind: 'band', d: bandPath(LX + BW, from, from + thick, RX, nm - thick / 2, nm + thick / 2), tone: 'warm' },
        { kind: 'block', x: RX, y: r1(ny), w: BW, h: LEAST, tone: box },
      ],
      labels: [{ x: RX + BW + 8, y: nm, anchor: 'start', tone: 'secondary', spans: label, marker: { finding, name: plain(label) } }],
      anchor: rightAnchor(ny, ny + LEAST),
    });
    ny += LEAST + 16;
  };
  if (th > 0) apart('twice', twiceRows, result.twice.values, TOP + fh, th, 'warm');
  if (nb > 0) apart('none', result.none.rows, result.none.values, TOP + fh + th, nb, 'none');
  // The name of the list and its rows, beside its block.
  parts.push({
    key: 'list',
    aria: t('eda.rel.aria.all', { name: list, rows: result.right.rows }),
    tip: {
      head: { key: 'eda.rel.tip.head.list' },
      title: { key: 'eda.rel.tip.all.title', values: { name: list, rows: result.right.rows } },
      text: { key: 'eda.rel.tip.list.text', values: { found: once, never: result.never.rows, resource } },
      reads: fieldReads,
    },
    finding: null,
    shapes: [],
    labels: [{ x: RX + BW + 8, y: TOP + Math.min(fh, rh) / 2, anchor: 'start', tone: 'secondary', size: 12, spans: [{ text: list, strong: true, tone: 'primary' }, { text: ` · ${number(result.right.rows, language)}` }] }],
    anchor: rightAnchor(TOP, TOP + fh),
  });
  return {
    height: Math.ceil(Math.max(ny - 16 + LEAST, TOP + Math.max(rh, lh)) + 8),
    parts,
    aria: t('eda.rel.aria.oneToOne', { resource, list, left: result.left.rows, right: result.right.rows, found: once, none: result.none.rows, twice: twiceRows, never: result.never.rows }),
    fade: 'right',
    legend: ['found', ...(twiceRows > 0 ? (['twice'] as const) : []), 'none', 'never'],
  };
}

// ----------------------------------------------------------------------------------------------------------------
// Many to many (DEC-ED-56, DEC-ED-65)

/**
 * A many to many, grouped by how many links each side has: on the left the entities of the Resource by how many values
 * of the field each has, on the right the values that find their row by how many entities point at them, then the
 * values never pointed at and those that find no row. A group is as tall as its rows, its members times their links;
 * a group of one number of links with at most 20 members is parted per member. A band per pair of groups. A tap on a
 * group on the left chooses it: its bands stay, the others step back, and each group on the right says how many of its
 * rows come from it.
 */
function manyToMany(result: RelationshipsResult, many: ManyToManyResult, names: FlowNames, language: Language, chosen: number | null): Flow {
  const { resource, list, field } = names;
  const entities = many.entities.join(' + ');
  const noneRows = result.none.rows;
  const linkedNone = many.links.filter((link) => link.right === null).reduce((sum, link) => sum + link.rows, 0);
  const leftRows = many.left.reduce((sum, group) => sum + group.rows, 0);
  const rightRows = many.right.reduce((sum, group) => sum + group.rows, 0);
  const U = HIGH / Math.max(leftRows, rightRows + Math.max(noneRows, linkedNone), 1);
  const avg = (group: LinkGroup) => number(group.members > 0 ? group.rows / group.members : 0, language);
  const groupFinding = (side: 'left' | 'right', group: LinkGroup) =>
    relationFinding(t(side === 'left' ? 'eda.rel.finding.groupLeft' : 'eda.rel.finding.groupRight', { field, range: rangeName(group, language), members: group.members }), {
      kind: 'group',
      side,
      from: group.from,
      to: group.to,
    });
  interface Node {
    index: number;
    y: number;
    h: number;
    group: LinkGroup | null;
    tone: 'teal' | 'none' | 'quiet';
  }
  let y = TOP;
  const left: Node[] = [];
  many.left.forEach((group, index) => {
    if (group.members === 0) return;
    const h = Math.max(group.rows * U, MIN);
    left.push({ index, y, h, group, tone: 'teal' });
    y += h + GAP;
  });
  const leftEnd = left.length > 0 ? y - GAP : TOP;
  y = TOP;
  const right: Node[] = [];
  many.right.forEach((group, index) => {
    if (group.members === 0) return;
    const h = Math.max(group.rows * U, MIN);
    right.push({ index, y, h, group, tone: 'teal' });
    y += h + GAP;
  });
  y += 6;
  const never: Node | null = result.never.values > 0 ? { index: -1, y, h: NEVER, group: null, tone: 'quiet' } : null;
  if (never) y += NEVER + GAP;
  const none: Node | null = noneRows > 0 || linkedNone > 0 ? { index: -2, y, h: Math.max(Math.max(noneRows, linkedNone) * U, MIN), group: null, tone: 'none' } : null;
  if (none) y += none.h + GAP;
  const rightEnd = y - GAP;

  // The bands, each leaving its group in the order of the other side, so that they cross as little as they can.
  const leftAt = new Map(left.map((node) => [node.index, node]));
  const rightAt = new Map(right.map((node) => [node.index, node]));
  const links = many.links
    .map((link) => ({ ...link, from: leftAt.get(link.left), to: link.right === null ? none : rightAt.get(link.right), y0: 0, y1: 0 }))
    .filter((link): link is typeof link & { from: Node; to: Node } => link.from !== undefined && link.to !== undefined && link.to !== null && link.rows > 0);
  const order = (node: Node) => (node.index < 0 ? Number.MAX_SAFE_INTEGER : node.index);
  const taken = new Map<Node, number>();
  const take = (node: Node, rows: number) => {
    const at = taken.get(node) ?? node.y;
    taken.set(node, at + rows * U);
    return at;
  };
  [...links].sort((a, b) => order(a.from) - order(b.from) || order(a.to) - order(b.to)).forEach((link) => (link.y0 = take(link.from, link.rows)));
  [...links].sort((a, b) => order(a.to) - order(b.to) || order(a.from) - order(b.from)).forEach((link) => (link.y1 = take(link.to, link.rows)));

  const picked = chosen !== null && leftAt.has(chosen) ? chosen : null;
  const parts: FlowPart[] = [];
  const middle = (LX + BW + RX) / 2;
  const noneName = t('eda.rel.noRowIn', { name: list });
  const sideName = (side: 'left' | 'right', group: LinkGroup) => t(side === 'left' ? 'eda.rel.label.groupLeft' : 'eda.rel.label.groupRight', { range: rangeName(group, language), members: group.members, avg: avg(group) });
  for (const link of links) {
    const fromGroup = link.from.group as LinkGroup;
    const toGroup = link.to.group;
    const thick = link.rows * U;
    const finding = relationFinding(
      toGroup
        ? t('eda.rel.finding.band', { field, from: rangeName(fromGroup, language), to: rangeName(toGroup, language) })
        : t('eda.rel.finding.bandNone', { field, from: rangeName(fromGroup, language), list }),
      { kind: 'band', left: { from: fromGroup.from, to: fromGroup.to }, right: toGroup ? { from: toGroup.from, to: toGroup.to } : null },
    );
    const mid = (link.y0 + link.y1) / 2;
    parts.push({
      key: `b${link.from.index}-${link.to.index}`,
      aria: t('eda.rel.aria.band', { rows: link.rows, from: rangeName(fromGroup, language), to: toGroup ? rangeName(toGroup, language) : noneName }),
      tip: {
        head: { key: 'eda.rel.tip.head.band' },
        title: { key: 'eda.rel.tip.band.title', values: { rows: link.rows } },
        text: toGroup
          ? { key: 'eda.rel.tip.band.text', values: { from: rangeName(fromGroup, language), to: rangeName(toGroup, language), list }, names: { field } }
          : { key: 'eda.rel.tip.bandNone.text', values: { from: rangeName(fromGroup, language), list }, names: { field } },
        reads: { key: 'eda.rel.reads.pairs' },
      },
      finding,
      shapes: [{ kind: 'band', d: bandPath(LX + BW, link.y0, link.y0 + thick, RX, link.y1, link.y1 + thick), tone: toGroup ? 'teal' : 'warm' }],
      labels: [],
      anchor: { x: middle, top: mid, bottom: mid + thick },
      ...(picked !== null && link.from.index !== picked ? { state: 'off' as const } : {}),
    });
  }
  // The rows never pointed at: a band back towards the left that fades into nothing.
  const parting = (node: Node, x: number): Shape[] => {
    const group = node.group;
    if (!group || group.from !== group.to || group.members < 2 || group.members > PARTS) return [];
    return Array.from({ length: group.members - 1 }, (_, index): Shape => {
      const at = r1(node.y + (node.h * (index + 1)) / group.members);
      return { kind: 'line', x1: x, y1: at, x2: x + BW, y2: at, tone: 'part' };
    });
  };
  for (const node of left) {
    const group = node.group as LinkGroup;
    const finding = groupFinding('left', group);
    const label = spans('eda.rel.label.groupLeft', { range: rangeName(group, language), members: group.members, avg: avg(group) });
    const cy = node.y + node.h / 2;
    parts.push({
      key: `l${node.index}`,
      aria: t(picked === node.index ? 'eda.rel.aria.groupLeft.picked' : 'eda.rel.aria.groupLeft', { name: sideName('left', group) }),
      tip: {
        head: { key: 'eda.rel.tip.head.group', values: { name: resource } },
        title: { key: 'eda.rel.tip.groupLeft.title', values: { range: rangeName(group, language), members: group.members, avg: avg(group) } },
        text:
          many.entities.length > 0
            ? { key: 'eda.rel.tip.groupLeft.text', values: { members: group.members, range: rangeName(group, language), avg: avg(group), rows: group.rows }, names: { entities, field } }
            : { key: 'eda.rel.tip.groupLeft.rows', values: { members: group.members }, names: { field } },
        reads: { key: 'eda.rel.reads.group' },
      },
      finding,
      shapes: [hit(0, node.y - 2, LX + BW + 2, node.h + 4), { kind: 'block', x: LX, y: r1(node.y), w: BW, h: r1(node.h), tone: 'teal' }, ...parting(node, LX)],
      labels: [{ x: LX - 8, y: cy, anchor: 'end', tone: 'secondary', spans: label, marker: { finding, name: plain(label) } }],
      anchor: { x: LX + BW / 2, top: node.y, bottom: node.y + node.h },
      group: node.index,
      ...(picked === null ? {} : { state: picked === node.index ? ('picked' as const) : ('dim' as const) }),
    });
  }
  const fromPicked = (node: Node) => (picked === null ? 0 : links.filter((link) => link.to === node && link.from.index === picked).reduce((sum, link) => sum + link.rows, 0));
  for (const node of right) {
    const group = node.group as LinkGroup;
    const finding = groupFinding('right', group);
    const part = fromPicked(node);
    const label =
      picked === null
        ? spans('eda.rel.label.groupRight', { range: rangeName(group, language), members: group.members, avg: avg(group) })
        : spans('eda.rel.label.groupRight.from', { range: rangeName(group, language), rows: group.rows }, { part: number(part, language) }, {}, STRONG);
    parts.push({
      key: `r${node.index}`,
      aria: t('eda.rel.aria.groupRight', { name: sideName('right', group) }),
      tip: {
        head: { key: 'eda.rel.tip.head.group', values: { name: list } },
        title: { key: 'eda.rel.tip.groupRight.title', values: { range: rangeName(group, language), members: group.members, avg: avg(group) } },
        text: { key: 'eda.rel.tip.groupRight.text', values: { members: group.members, range: rangeName(group, language), avg: avg(group), rows: group.rows, list }, names: { field } },
        reads: { key: 'eda.rel.reads.group' },
      },
      finding,
      shapes: [hit(RX - 2, node.y - 2, W - RX + 2, node.h + 4), { kind: 'block', x: RX, y: r1(node.y), w: BW, h: r1(node.h), tone: 'teal' }, ...parting(node, RX)],
      labels: [{ x: RX + BW + 8, y: node.y + node.h / 2, anchor: 'start', tone: 'secondary', spans: label, marker: { finding, name: plain(label) } }],
      anchor: { x: RX + BW / 2, top: node.y, bottom: node.y + node.h },
      ...(picked !== null && part === 0 ? { state: 'dim' as const } : {}),
    });
  }
  if (never) {
    const finding = relationFinding(t('eda.rel.finding.never', { other: list }), { kind: 'never' });
    const label = spans('eda.rel.label.neverMany', { count: result.never.values }, {}, { tone: 'muted' });
    const x0 = LX + BW + (RX - LX - BW) * 0.38;
    parts.push({
      key: 'never',
      aria: plain(label),
      tip: {
        head: { key: 'eda.rel.tip.head.never' },
        title: { key: 'eda.rel.tip.neverAll.title', values: { count: result.never.values, other: list } },
        text: { key: 'eda.rel.tip.neverAll.text', values: { weighed: resource } },
        reads: { key: 'eda.rel.reads.values', values: { other: list } },
      },
      finding,
      shapes: [
        { kind: 'fadeBand', d: bandPath(x0, never.y + 2, never.y + NEVER - 2, RX, never.y + 2, never.y + NEVER - 2) },
        hit(RX - 2, never.y - 2, W - RX + 2, NEVER + 4),
        { kind: 'block', x: RX, y: r1(never.y), w: BW, h: NEVER, tone: 'quiet' },
      ],
      labels: [{ x: RX + BW + 8, y: never.y + NEVER / 2, anchor: 'start', tone: 'muted', spans: label, marker: { finding, name: plain(label) } }],
      anchor: { x: RX + BW / 2, top: never.y, bottom: never.y + NEVER },
    });
  }
  if (none) {
    const finding = relationFinding(t('eda.rel.finding.none', { field, other: list }), { kind: 'none' });
    const part = picked === null ? null : fromPicked(none);
    const label =
      part === null
        ? [...spans('eda.rel.noRowIn', { name: list }, {}, { strong: true, tone: 'primary' }), { text: ' · ' }, ...spans('eda.rel.noRow.count', { values: result.none.values, rows: noneRows })]
        : [...spans('eda.rel.noRowIn', { name: list }, {}, { strong: true, tone: 'primary' }), { text: ' · ' }, ...spans('eda.rel.label.groupRight.of', { rows: noneRows }, { part: number(part, language) }, {}, STRONG)];
    parts.push({
      key: 'none',
      aria: t('eda.rel.aria.noneAll', { other: list, values: result.none.values, rows: noneRows }),
      tip: {
        head: { key: 'eda.rel.tip.head.none' },
        title: { key: 'eda.rel.noRowIn', values: { name: list } },
        text: { key: 'eda.rel.tip.noneAll.text', values: { values: result.none.values, rows: noneRows, share: percent(noneRows, result.left.rows, language) }, names: { field } },
        reads: { key: 'eda.rel.reads.values', values: { other: list } },
      },
      finding,
      shapes: [hit(RX - 2, none.y - 2, W - RX + 2, none.h + 4), { kind: 'block', x: RX, y: r1(none.y), w: BW, h: r1(none.h), tone: 'none' }],
      labels: [{ x: RX + BW + 8, y: none.y + none.h / 2, anchor: 'start', tone: 'secondary', spans: label, marker: { finding, name: plain(label) } }],
      anchor: { x: RX + BW / 2, top: none.y, bottom: none.y + none.h },
      ...(part === 0 ? { state: 'dim' as const } : {}),
    });
  }
  return {
    height: Math.ceil(Math.max(leftEnd, rightEnd) + TOP),
    parts,
    aria: t('eda.rel.aria.manyToMany', { resource, list, left: left.length, right: right.length, never: result.never.values, none: result.none.values }),
    fade: 'right',
    legend: ['found', 'none', 'never'],
  };
}

/** The flow of a result, as it is drawn (DEC-ED-62, DEC-ED-64); for a many to many with a group on the left chosen. */
export function flowOf(result: RelationshipsResult, names: FlowNames, language: Language, chosen: number | null = null): Flow {
  if (result.drawn === 'manyToMany' && result.many) return manyToMany(result, result.many, names, language, chosen);
  if (result.drawn === 'oneToOne') return oneToOne(result, names, language);
  return oneSided(result, names, language);
}

/**
 * The kind of a relationship in words (DEC-UX-407): its name, the line of what it relates, and that line for a field
 * without a list, which names the Entity it points at.
 */
export const KIND_TEXTS: Readonly<Record<RelationshipKind, { name: string; line: string; entity: string }>> = {
  manyToOne: { name: 'eda.rel.kind.manyToOne', line: 'eda.rel.kind.manyToOne.line', entity: 'eda.rel.kind.manyToOne.entity' },
  oneToMany: { name: 'eda.rel.kind.oneToMany', line: 'eda.rel.kind.oneToMany.line', entity: 'eda.rel.kind.oneToMany.entity' },
  oneToOne: { name: 'eda.rel.kind.oneToOne', line: 'eda.rel.kind.oneToOne.line', entity: 'eda.rel.kind.oneToOne.entity' },
  manyToMany: { name: 'eda.rel.kind.manyToMany', line: 'eda.rel.kind.manyToMany.line', entity: 'eda.rel.kind.manyToMany.entity' },
};

/** The Entity of an identity, `entity.identifier`: what a field without a list points at. */
export const entityOf = (identity: string): string => identity.split('.')[0] ?? identity;

/** The values that find two rows or more, as a finding (DEC-ED-45). */
export const twiceFinding = (field: string, list: string): Finding => relationFinding(t('eda.rel.finding.twice', { field, other: list }), { kind: 'twice' });

/** The entities without any pair, as a finding (DEC-ED-66): counted in the list of the other field of the Grain. */
export const unpairedFinding = (list: string, resource: string): Finding => relationFinding(t('eda.rel.finding.unpaired', { list, resource }), { kind: 'unpaired' });

/** The lower bounds of the groups of a side, as typed: whole numbers from 1, each above the one before; null if not. */
export function boundsFrom(typed: readonly string[]): number[] | null {
  const bounds = typed.map((one) => one.trim()).filter((one) => one !== '').map(Number);
  if (bounds.length === 0 || bounds.length > RELATIONSHIP_LIMITS.groups) return null;
  if (!bounds.every((bound) => Number.isSafeInteger(bound) && bound >= 1)) return null;
  if (bounds[0] !== 1 || bounds.some((bound, index) => index > 0 && bound <= (bounds[index - 1] as number))) return null;
  return bounds;
}

/** A name for BigQuery between backticks, a backtick in it escaped. */
const quoted = (name: string): string => `\`${name.replaceAll('`', '\\`')}\``;

/**
 * The SQL of a new query on a list (DEC-ED-50, DEC-UX-408), prepared to play with: a CTE of its whole rows and one of
 * its rows per identifier, the field that carries the identity, its whole rows as the result.
 */
export function listSql(key: string, field: string, name: string): string {
  return `-- ${name.replaceAll('\n', ' ')}: its whole rows, and its rows per ${field}.
with whole_rows as (
  select *
  from ${quoted(key)}
),
rows_per_identifier as (
  select ${quoted(field)}, count(*) as row_count
  from whole_rows
  group by ${quoted(field)}
)
select *
from whole_rows`;
}
