import type { FieldOfType, ModelType, TypeField } from '@datahub/contracts/model-types';
import { dateFieldOf, reliableText } from '@datahub/contracts/reliable';
import type { Note } from '@datahub/contracts/notes';
import { listItem } from './eda-words.js';
import { noteLine } from './notes.js';
import { reliableOf } from './journey.js';
import { curate, SUMMARY, type SummaryPart, WEIGHT_MEANS, type Weight, WEIGHTS } from '@datahub/contracts/summary';

/** What the Summary of a Resource is made of, as the MCP reads it from catalogue and query. */
export interface SummaryFacts {
  displayName: string;
  key: string;
  levelName: string;
  published: boolean;
  page: string;
  collection: { name: string; owner: string } | null;
  description: string;
  fields: { name: string; dataType?: string | null }[];
  card: {
    businessDescription: string;
    intendedUse: string;
    /** One text in Markdown (DEC-RC-45). */
    pitfalls: string;
    /** Its Notes in force, the strongest first (DEC-RC-40). */
    notes: Note[];
    /** From its first row, or from a later day with why not earlier; null while not set (FR-RC-31). */
    reliableSince: { from: 'firstRow' | 'day'; day: string | null; why: string } | null;
    /** The Date Field chosen; null takes the one its table type gives (FR-RC-32). */
    dateField?: string | null;
    keyFields: string[];
  };
  details: {
    partition: { field: string; unit: string | null } | null;
    clusterBy: string[];
    grain: string[];
    grainSentence: string;
    /** One of the six, `other` among them (DEC-RC-21). */
    modelType: ModelType | null;
    /** The fields that hold a role of its model type, its Date Field among them (FR-CO-44, FR-RC-32). */
    typeFields?: TypeField[];
  };
  storage: { size?: string; partitions?: number | null } | null;
  publication: { publishedAt: string; publishedBy: string; confirmedAt: string; confirmedBy: string } | null;
  deprecation: { reason: string; insteadOf: { displayName: string } | null } | null;
  changes: { field: string; change: string }[];
  /** The threads on the Resource, the newest first, with their replies. */
  threads: Thread[];
  /** Its Log, the newest first. */
  log: { text: string; at: string }[];
  /** What it joins: per identity, the Resources that carry it too. */
  related: { field: string; identity: string; resources: { displayName: string }[] }[];
}

interface Said {
  writer: { name: string; as: string | null } | null;
  params: Record<string, string>;
  createdAt: string;
}

interface Thread extends Said {
  kind: string;
  state: string | null;
  replies: (Said & { kind: string })[];
}

const day = (at: string) => at.slice(0, 10);
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const ROLE: Record<string, string> = { owner: 'Owner', dataTeam: 'Data Team' };
const KIND: Record<string, string> = { question: 'Question', remark: 'Remark', signal: 'Signal' };

/**
 * A line of a part of the Summary. Claude reads its text; the MCP App draws it by its kind: a label of where what
 * follows comes from (shown as a chip, when it has one to show), Markdown, an item of a list, or a reply under an item.
 */
export interface SummaryLine {
  text: string;
  kind?: 'label' | 'markdown' | 'item' | 'reply';
  /** What the MCP App shows of a label, such as "From dbt"; nothing when left out. */
  shown?: string;
}

/** A part of the Summary with something in it, as Claude and the MCP App read it (FR-CL-25, FR-CL-26). */
export interface SummaryBlock {
  part: SummaryPart;
  weight: Weight;
  /** The name of its weight, such as "Read first", and its rank among the four, 1 to 4, for the MCP App to draw. */
  weightName: string;
  rank: number;
  /** Its number in the order to read; a deprecation, which comes first, has none. */
  number: number | null;
  title: string;
  lines: SummaryLine[];
}

/** A thread as an item, with what the Owner and the Data Team answered under it as replies. */
function threadLines(thread: Thread): SummaryLine[] {
  const role = (said: Said) => (said.writer?.as && ROLE[said.writer.as] ? `, ${ROLE[said.writer.as]}` : '');
  const state = thread.state ? `, ${thread.state}` : '';
  const lines: SummaryLine[] = [{ kind: 'item', text: `${KIND[thread.kind] ?? thread.kind}${state}, ${thread.writer?.name ?? ''}${role(thread)}, ${day(thread.createdAt)}: ${thread.params.text ?? ''}` }];
  for (const reply of thread.replies) {
    // Its closing says who closed it and why, whoever closed it (FR-CV-16); an answer only from the Owner Unit or the Data Team.
    if (reply.kind === 'closing') lines.push({ kind: 'reply', text: `Closed by ${reply.writer?.name ?? ''}${role(reply)}, ${day(reply.createdAt)}${reply.params.text ? `: ${reply.params.text}` : '.'}` });
    else if (reply.writer?.as && ROLE[reply.writer.as]) lines.push({ kind: 'reply', text: `${reply.writer.name}${role(reply)}, ${day(reply.createdAt)}: ${reply.params.text ?? ''}` });
  }
  return lines;
}

/** The title of each part, as the page names it. */
const TITLE: Record<SummaryPart, string> = {
  deprecated: 'Deprecated',
  whatItIs: 'What it is',
  oneRow: 'One row is',
  useFor: 'Use it for',
  queryCheaply: 'How to query it cheaply',
  joins: 'What it joins',
  fields: 'Its fields',
  watchOut: 'Watch out',
  notes: 'Reliable since, Notes',
  qa: 'Q&A of the Owner and the Data Team',
  standing: 'Where it stands',
  colleagues: 'What colleagues noted',
  changes: 'What changed lately',
};

/**
 * The parts of the Summary of a Resource (FR-CL-25): in the order of the Summary, each with its weight (DEC-RC-17); a part
 * with nothing in it is left out, as on the page. Claude reads them as text, the MCP App draws them (FR-CL-26).
 */
export function summaryParts(given: SummaryFacts): SummaryBlock[] {
  // A piece that catalogue or query did not give leaves its part out, never the Summary.
  const facts: SummaryFacts = {
    ...given,
    fields: given.fields ?? [],
    details: given.details ?? { partition: null, clusterBy: [], grain: [], grainSentence: '', modelType: null },
    publication: given.publication ?? null,
    deprecation: given.deprecation ?? null,
    changes: given.changes ?? [],
  };
  const { card, details, storage } = facts;
  const pitfalls = typeof card.pitfalls === 'string' ? card.pitfalls.trim() : '';
  const notes = Array.isArray(card.notes) ? card.notes : [];
  const { qa, colleagues } = curate(facts.threads);
  const plain = (text: string): SummaryLine => ({ text });
  const item = (text: string): SummaryLine => ({ kind: 'item', text });
  const gap: SummaryLine = { text: '' };
  // Reliable Since, read on its Date Field, stands first in the part of the Notes (DEC-UX-296, FR-RC-31).
  const reliable = reliableOf(card.reliableSince);
  const dateField = dateFieldOf(card.dateField ?? null, details.modelType, details.typeFields ?? [], facts.fields.map((field) => ({ name: field.name, dataType: field.dataType ?? null })) as FieldOfType[]).field;
  const body: Record<SummaryPart, SummaryLine[]> = {
    deprecated: facts.deprecation ? [plain(`${facts.deprecation.reason}${facts.deprecation.insteadOf ? ` Use ${facts.deprecation.insteadOf.displayName} instead.` : ''} It still works.`)] : [],
    whatItIs: [
      ...(card.businessDescription ? [{ kind: 'label', text: 'Business Description, from the Owner, in Markdown:', shown: 'From the Owner' } as SummaryLine, { kind: 'markdown', text: card.businessDescription } as SummaryLine, gap] : []),
      ...(facts.description ? [{ kind: 'label', text: 'Description, from dbt:', shown: 'From dbt' } as SummaryLine, plain(facts.description)] : []),
    ],
    oneRow:
      details.grain.length || details.modelType
        ? [
            plain(
              [
                details.grain.length ? `${upper(details.grainSentence || details.grain.join(' × '))} (${details.grain.join(', ')})` : '',
                details.modelType ? `Model type: ${details.modelType}` : '',
              ]
                .filter(Boolean)
                .join('. ') + '.',
            ),
          ]
        : [],
    useFor: card.intendedUse ? [{ kind: 'label', text: 'Intended use, from the Owner, in Markdown:' }, { kind: 'markdown', text: card.intendedUse }] : [],
    queryCheaply: [
      ...(details.partition ? [plain(`Partitioned by ${details.partition.field}${details.partition.unit ? `, a partition per ${details.partition.unit}` : ''}${storage?.partitions ? `, ${storage.partitions} partitions` : ''}: always filter on it.`)] : []),
      ...(details.clusterBy.length ? [plain(`Clustered by ${details.clusterBy.join(', then ')}.`)] : []),
      ...(storage?.size ? [plain(`Size: ${storage.size}.`)] : []),
      ...(card.keyFields.length ? [plain(`Key fields: ${card.keyFields.join(', ')}.`)] : []),
    ],
    joins: facts.related
      .filter((entry) => entry.resources.length > 0)
      // A Resource that carries the identity in two fields is named once (FR-RC-09).
      .map((entry) => item(`${entry.identity} on ${entry.field}: ${[...new Set(entry.resources.map((resource) => resource.displayName))].join(', ')}`)),
    fields: facts.fields.length ? [plain(`${facts.fields.length} fields, each in \`fields\` with its type, its Business Description and its description from dbt.`)] : [],
    // The pitfalls as one text in Markdown (DEC-RC-45).
    watchOut: pitfalls ? [{ kind: 'label', text: 'Pitfalls, from the Owner, in Markdown:' } as SummaryLine, { kind: 'markdown', text: pitfalls } as SummaryLine] : [],
    // The Notes in force one item each, with their Note Code, its body nested under it (DEC-RC-42, FR-RC-47).
    notes: [
      ...(reliable ? [plain(`Reliable since: ${reliableText(reliable, dateField).replace(/\.$/, '')}.${reliable.from === 'day' ? ' Do not read earlier data as reliable.' : ''}`)] : []),
      ...(notes.length ? [{ kind: 'label', text: 'Notes in force, from the Owner Unit and the Data Team; read one in full with get_note:', shown: 'Notes in force' } as SummaryLine] : []),
      ...notes.map((note) => item(note.body ? `${noteLine(note)}\n${note.body}` : noteLine(note))),
    ],
    qa: qa.flatMap(threadLines),
    standing: [
      plain(
        [
          facts.levelName,
          facts.publication ? `published ${day(facts.publication.publishedAt)} by ${facts.publication.publishedBy}, confirmed ${day(facts.publication.confirmedAt)} by ${facts.publication.confirmedBy}` : 'not published',
        ].join(', ') + '.',
      ),
      ...(facts.changes.length ? [plain(`Changed since its last Confirmation: ${facts.changes.map((change) => `${change.field} ${change.change}`).join(', ')}.`)] : []),
    ],
    colleagues: colleagues.flatMap(threadLines),
    changes: facts.log.slice(0, 5).map((entry) => item(`${day(entry.at)}: ${entry.text}`)),
  };
  let number = 0;
  return SUMMARY.filter(({ part }) => body[part].length > 0).map(({ part, weight }) => ({
    part,
    weight,
    weightName: WEIGHT_MEANS[weight].name,
    rank: WEIGHTS.indexOf(weight) + 1,
    number: part === 'deprecated' ? null : ++number,
    title: TITLE[part],
    lines: body[part],
  }));
}

/**
 * A line as Claude reads it: an item and a reply under it as a list in Markdown, an item of several lines nested under
 * its first, such as a Note with its body.
 */
const asText = (line: SummaryLine) => (line.kind === 'item' ? listItem(line.text) : line.kind === 'reply' ? listItem(line.text, 1) : line.text);

/**
 * The Summary of a Resource as Claude reads it (FR-CL-25): its parts in the order of the Summary, each with its weight,
 * and what that weight asks of Claude (DEC-RC-17); a part with nothing in it is left out, as on the page.
 */
export function summaryText(given: SummaryFacts): string {
  const lines = [
    `# ${given.displayName}`,
    `Resource in Data Hub${given.collection ? ` · Collection ${given.collection.name} · Owner ${given.collection.owner}` : ''} · ${given.levelName} · ${given.published ? 'Published' : 'Not published'}`,
    `Key: ${given.key}`,
    `Page: ${given.page}`,
    '',
    'The Summary of this Resource: read its parts in this order. Each part says its weight:',
    ...WEIGHTS.map((weight: Weight) => `- ${WEIGHT_MEANS[weight].name}: ${WEIGHT_MEANS[weight].asks}`),
  ];
  for (const block of summaryParts(given)) {
    const heading = block.number === null ? block.title : `${block.number}. ${block.title}`;
    lines.push('', `## ${heading} (${WEIGHT_MEANS[block.weight].name.toLowerCase()})`, ...block.lines.map(asText));
  }
  return lines.join('\n');
}
