import type { LearningCardFit, MessageButton, MessageItem, MessageParameter, MessageType, SubjectKind } from './messages.js';

/**
 * The Message Catalogue: every type of Message in Data Hub, who sends it and who receives it, its
 * texts, its Learning Card and what it asks (DEC-CV-07, FR-CV-10). It is the source of
 * docs/requirements/functional/message-catalogue.md, which `pnpm docs:build` generates from it.
 *
 * A Message ID is fixed: never renumbered or reused. `MSG-CNV` is a Message on any object, the other
 * prefixes name the kind of its object: `COL` a Collection, `RES` a Resource, `LEN` a Lens, `QRY` a
 * query, `RPT` a Report, `KEY` an Excel key, `USR` a User, `LRN` a Learning Card. Templates use `{name}` for a value and the ICU forms `{name, select, …}` and
 * `{name, plural, …}`; a choice stays on one line.
 */

const lines = (...parts: string[]): string => parts.join('\n');

/** Every kind of object takes a Question, a Remark and a reply (FR-CV-07, FR-LR-06). */
const ANY_OBJECT: readonly SubjectKind[] = ['collection', 'resource', 'lens', 'query', 'learningCard'];

const OPEN_IN_CONTEXT: MessageButton = {
  label: { nl: 'Openen in context', en: 'Open in context' },
  opens: 'The page of its object as it is, with the Message in a floating window over it (FR-CV-09)',
};

const ACCEPT: MessageButton = {
  label: { nl: 'Aanvaarden', en: 'Accept' },
  opens: 'Decides in the floating window: the Lens is published, or the query may run',
  for: ['dataTeam'],
};

const REFUSE: MessageButton = {
  label: { nl: 'Weigeren', en: 'Refuse' },
  opens: 'Decides in the floating window, after a reason, which is needed for a refusal',
  for: ['dataTeam'],
};

const OPEN_RESOURCE: MessageButton = {
  label: { nl: 'Resource openen', en: 'Open the resource' },
  opens: 'The page of the Resource',
};

/** What a query reads: the Pre-flight and the ranges of DEC-SR-29, explained by K5.6 (DEC-LR-35). */
const SIZE_CARD: LearningCardFit = {
  fit: 'named',
  card: { number: 'K5.6', title: 'What a query costs' },
  why: 'The Message is about how much a query reads: partitions, the Pre-flight and its three ranges (DEC-SR-29), and why a Lens waits for the Data Team.',
};

const SIZE: readonly MessageParameter[] = [
  { name: 'reads', type: 'size', about: 'What one run reads, in bytes' },
  { name: 'threshold', type: 'size', about: 'The threshold it is above, in bytes: 100 MB for large and 1 GB for very large, to start with (DEC-SR-29)' },
];

/** BigQuery tells the partitions a run reads only for some tables, so a line that holds them may be left out. */
const PARTITIONS: readonly MessageParameter[] = [
  { name: 'partitions', type: 'count', about: 'How many partitions one run reads, when BigQuery tells', optional: true },
  { name: 'partitionsTotal', type: 'count', about: 'How many partitions there are, when BigQuery tells', optional: true },
];

/** A field added, removed, renamed or retyped since the last Confirmation (FR-MR-12). */
const FIELD_CHANGES: MessageItem = {
  fields: [
    { name: 'field', type: 'name', about: 'The field, by its name now' },
    {
      name: 'change',
      type: 'choice',
      about: 'What happened to it; a field added that arrived hidden for colleagues is addedHidden (FR-RC-57)',
      values: ['added', 'addedHidden', 'removed', 'renamed', 'retyped'],
    },
    { name: 'old', type: 'name', about: 'Its former name, or its former type', optional: true },
    { name: 'new', type: 'name', about: 'Its new type', optional: true },
  ],
  text: {
    nl: {
      plain:
        "{field} {change, select, added {toegevoegd} addedHidden {toegevoegd, verborgen voor collega's} removed {verwijderd} renamed {hernoemd, was {old}} other {van type {old} naar {new}}}",
      rich: "- `{field}`: {change, select, added {toegevoegd} addedHidden {toegevoegd, verborgen voor collega's tot je het toont bij Kolommen} removed {verwijderd} renamed {hernoemd; het heette `{old}`} other {het type veranderde van `{old}` naar `{new}`}}",
    },
    en: {
      plain: '{field} {change, select, added {added} addedHidden {added, hidden for colleagues} removed {removed} renamed {renamed, was {old}} other {retyped from {old} to {new}}}',
      rich: '- `{field}`: {change, select, added {added} addedHidden {added, hidden for colleagues until you show it on Columns} removed {removed} renamed {renamed; it was `{old}`} other {its type changed from `{old}` to `{new}`}}',
    },
  },
};

/** The roles of a model type (FR-CO-44), as in `modelTypes.ts`: the catalogue imports nothing at run time. */
const TYPE_ROLES = ['happenedAt', 'about', 'createdAt', 'updatedAt', 'asOf', 'occurredAt', 'measure', 'describes', 'groupedBy', 'period', 'addsUp', 'uniqueCount'];

/** A field that held a role of the model type of its Resource and is gone, removed or renamed in dbt (DEC-RC-23). */
const TYPE_FIELDS_GONE: MessageItem = {
  fields: [
    { name: 'field', type: 'name', about: 'The field that is gone, by its name before' },
    { name: 'role', type: 'choice', about: 'The role it held for the model type', values: TYPE_ROLES },
  ],
  text: {
    nl: {
      plain:
        '{field}, {role, select, happenedAt {wanneer het gebeurde} about {waarover het gaat} createdAt {wanneer het werd aangemaakt} updatedAt {wanneer het laatst werd bijgewerkt} asOf {op welk moment het gold} occurredAt {wanneer het zich voordeed} measure {een meetwaarde} describes {wat het beschrijft} groupedBy {waarop gegroepeerd wordt} period {de periode} addsUp {een telling of som die optelt} uniqueCount {een unieke telling}}',
      rich: '- `{field}`: {role, select, happenedAt {wanneer het gebeurde} about {waarover het gaat} createdAt {wanneer het werd aangemaakt} updatedAt {wanneer het laatst werd bijgewerkt} asOf {op welk moment het gold} occurredAt {wanneer het zich voordeed} measure {een meetwaarde} describes {wat het beschrijft} groupedBy {waarop gegroepeerd wordt} period {de periode} addsUp {een telling of som die optelt} uniqueCount {een unieke telling}}',
    },
    en: {
      plain:
        '{field}, {role, select, happenedAt {when it happened} about {what it is about} createdAt {when it was created} updatedAt {when it was last updated} asOf {as of when} occurredAt {when it occurred} measure {a measure} describes {what it describes} groupedBy {what it is grouped by} period {its period} addsUp {a count or sum that adds up} uniqueCount {a unique count}}',
      rich: '- `{field}`: {role, select, happenedAt {when it happened} about {what it is about} createdAt {when it was created} updatedAt {when it was last updated} asOf {as of when} occurredAt {when it occurred} measure {a measure} describes {what it describes} groupedBy {what it is grouped by} period {its period} addsUp {a count or sum that adds up} uniqueCount {a unique count}}',
    },
  },
};

/** A Note Data Hub removed, as a field of its conditions left its Resource (DEC-UX-425). */
const NOTE_GONE: MessageItem = {
  fields: [
    { name: 'code', type: 'name', about: 'Its Note Code, which stays taken' },
    { name: 'title', type: 'text', about: 'Its title' },
    { name: 'fields', type: 'name', about: 'The fields of its conditions that left the Resource, by their names before, joined by a comma' },
  ],
  text: {
    nl: { plain: '{code} op {fields}: {title}', rich: '- `{code}` op `{fields}`: {title}' },
    en: { plain: '{code} on {fields}: {title}', rich: '- `{code}` on `{fields}`: {title}' },
  },
};

/** One thing a User gains or loses with another Permission group, a line as identity writes it (FR-PL-12). */
const CHANGE_LINE: MessageItem = {
  fields: [{ name: 'line', type: 'text', about: 'One thing, as identity writes it' }],
  text: { nl: { plain: '{line}', rich: '- {line}' }, en: { plain: '{line}', rich: '- {line}' } },
};

/** An Excel key that ends soon: its workbook, the Lens it opens, or every Lens for a key of before, and its last day (DEC-CH-07). */
const KEY_ENDING: MessageItem = {
  fields: [
    { name: 'name', type: 'name', about: 'The workbook the key is for' },
    { name: 'scope', type: 'choice', about: 'Whether it opens one Lens, or every Lens, as a key of before', values: ['lens', 'every'] },
    { name: 'lens', type: 'object', about: 'The Lens it opens', optional: true },
    { name: 'ends', type: 'date', about: 'Its last day' },
  ],
  text: {
    nl: { plain: '{name} ({scope, select, lens {{lens}} other {elke Lens}}, tot {ends})', rich: '- **{name}**, {scope, select, lens {voor {lens}} other {voor elke Lens}}: tot {ends}' },
    en: { plain: '{name} ({scope, select, lens {{lens}} other {every Lens}}, until {ends})', rich: '- **{name}**, {scope, select, lens {for {lens}} other {for every Lens}}: until {ends}' },
  },
};

/** What a Permission group allows has no card of its own yet: Permission groups are new (DEC-PL-01). */
const PERMISSIONS_CARD: LearningCardFit = {
  fit: 'named',
  card: { number: 'K5.10', title: 'What your Permission group allows' },
  why: 'The Message is about the Permission group of a User: what they may do in Data Hub, and why something is not there for them (DEC-LR-35).',
};

/** What a Broken Lens or query reads that no longer exists: a Resource, or a column of one (DEC-DH-67). */
const MISSING: MessageItem = {
  fields: [
    { name: 'kind', type: 'choice', about: 'What no longer exists', values: ['resource', 'column'] },
    { name: 'resource', type: 'object', about: 'The Resource, or the Resource of the column' },
    { name: 'column', type: 'name', about: 'The column, when a column is missing', optional: true },
  ],
  text: {
    nl: {
      plain: '{kind, select, resource {de resource {resource}} other {de kolom {column} van {resource}}}',
      rich: '- {kind, select, resource {de resource {resource}} other {de kolom `{column}` van {resource}}}',
    },
    en: {
      plain: '{kind, select, resource {the resource {resource}} other {the column {column} of {resource}}}',
      rich: '- {kind, select, resource {the resource {resource}} other {the column `{column}` of {resource}}}',
    },
  },
};

const BROKEN: readonly MessageParameter[] = [
  { name: 'since', type: 'date', about: 'The day of the dbt run, the daily check or the failed run that found it' },
  { name: 'count', type: 'count', about: 'How many Resources and columns it reads are missing' },
  { name: 'missing', type: 'list', about: 'Every Resource and column it reads that no longer exists; what goes missing later joins it', item: MISSING },
];

/** No card explains yet what happens downstream when a Resource or a column disappears. */
const BROKEN_CARD: LearningCardFit = {
  fit: 'named',
  card: { number: 'K5.7', title: 'Broken: when what you read disappears' },
  why: 'The Message is about a Resource or a column that no longer exists, what that does to everything built on it, the red dot, and how it works again (DEC-DH-67, DEC-LR-35).',
};

const BROKEN_STATES = ['broken', 'works again'];

export const MESSAGE_CATALOGUE: readonly MessageType[] = [
  // Messages a person writes, on any object: the text is theirs; the catalogue holds the frame of
  // it wherever it shows outside its object, such as a notification.
  {
    id: 'MSG-CNV-01',
    title: 'Question',
    kind: 'question',
    subjects: ANY_OBJECT,
    from: 'user',
    to: ['owner', 'participants'],
    when: 'A User asks something about an object, from "Messages" on its page, or with "Ask a question" on a Resource.',
    status: 'Implemented',
    sources: ['FR-CV-03', 'FR-CV-07', 'FR-SR-29', 'FR-LR-06', 'FR-CV-16'],
    parameters: [],
    text: {
      nl: {
        plain: '{writer} stelde een vraag over de {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** stelde een vraag over de {subjectKind} {subject}', '', '> {text}'),
      },
      en: {
        plain: '{writer} asked a question about the {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** asked a question about the {subjectKind} {subject}', '', '> {text}'),
      },
    },
    learningCard: { fit: 'byWriter', why: 'Whoever answers can add the card that explains the answer (FR-LR-07).' },
    action: {
      asks: 'answer',
      of: ['owner'],
      what: 'Who answers for the object answers it in context, with the object in view. Any colleague who may see the object can answer too (FR-CV-05).',
      buttons: [OPEN_IN_CONTEXT],
      states: ['open', 'answered', 'closed'],
      done: 'The first reply makes it answered and notifies its writer (MSG-CNV-04). Its writer, the Owner Unit and the Data Team can also close it, with an optional line why, which tells its writer when someone else closed it (MSG-CNV-07); the same people can reopen it.',
    },
    example: {
      writer: 'Karel Leys',
      subjectKind: 'lens',
      subject: 'Leads per source name',
      text: 'Mailing brings only 3.8% of the leads this year; last year it was close to 10%. Did something change in how mailing leads are tagged?',
    },
  },
  {
    id: 'MSG-CNV-02',
    title: 'Remark',
    kind: 'remark',
    subjects: ANY_OBJECT,
    from: 'user',
    to: ['owner', 'participants'],
    when: 'A User leaves a remark or a tip on an object, from "Messages" on its page.',
    status: 'Implemented',
    sources: ['FR-CV-03', 'FR-CV-07', 'FR-SR-29', 'FR-LR-06', 'DEC-CV-09'],
    parameters: [],
    text: {
      nl: {
        plain: '{writer} schreef een opmerking bij de {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** schreef een opmerking bij de {subjectKind} {subject}', '', '> {text}'),
      },
      en: {
        plain: '{writer} left a remark on the {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** left a remark on the {subjectKind} {subject}', '', '> {text}'),
      },
    },
    learningCard: {
      fit: 'byWriter',
      why: 'The writer can add a card, as the Data Team does when it tells about a new card or a Quest, on that card (FR-LR-07).',
    },
    action: {
      asks: 'nothing',
      what: 'A Remark informs and asks for nothing; whoever wants to can reply.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      writer: 'Ruth Aerts',
      subjectKind: 'resource',
      subject: 'Weekly lead volume',
      text: 'For the monthly report, filter on lead_week rather than on the submission date: it reads a tenth of the data.',
    },
  },
  {
    id: 'MSG-CNV-03',
    title: 'Signal',
    kind: 'signal',
    subjects: ['resource', 'lens'],
    from: 'user',
    to: ['owner', 'dataTeam'],
    when: 'A User reports that something seems odd about the data of a Resource or a Lens, from "Messages" on its page.',
    status: 'Implemented',
    sources: ['FR-SR-30', 'FR-CV-03', 'FR-CV-07', 'FR-CV-16'],
    openPoints: ['OP-SR-14'],
    parameters: [],
    text: {
      nl: {
        plain: '{writer} gaf een signaal: er lijkt iets vreemd aan de data van de {subjectKind} {subject}. “{text}”',
        rich: lines('**{writer}** gaf een signaal: er lijkt iets vreemd aan de data van de {subjectKind} {subject}', '', '> {text}'),
      },
      en: {
        plain: '{writer} gave a signal: something seems odd in the data of the {subjectKind} {subject}. “{text}”',
        rich: lines('**{writer}** gave a signal: something seems odd in the data of the {subjectKind} {subject}', '', '> {text}'),
      },
    },
    learningCard: {
      fit: 'byWriter',
      why: 'Whoever answers can add a card; for a Signal that turns out to be no error, K4.4 Reporting an error or a doubt explains the way.',
    },
    action: {
      asks: 'act',
      of: ['owner', 'dataTeam'],
      what: 'The Owner and the Data Team look into it. Either replies with what they found, or makes it an Anomaly on the Resource Card, which then holds it (FR-SR-30).',
      buttons: [
        OPEN_IN_CONTEXT,
        {
          label: { nl: 'Maak er een anomalie van', en: 'Make it an anomaly' },
          opens: 'The Known Behaviour of the Resource, with a new Anomaly filled in from the Signal (OP-SR-14)',
          for: ['owner', 'dataTeam'],
        },
      ],
      states: ['open', 'answered', 'anomaly', 'closed'],
      done: 'A reply answers it; made an Anomaly, it links to the Anomaly. Either notifies its writer. Its writer, the Owner Unit and the Data Team can also close it, with an optional line why (MSG-CNV-07), and reopen it.',
    },
    example: {
      writer: 'Karel Leys',
      subjectKind: 'resource',
      subject: 'Weekly lead volume',
      text: 'The count for the source partner dropped to zero in the week of 13 Oct. We usually see about forty leads there.',
    },
  },
  {
    id: 'MSG-CNV-04',
    title: 'Reply',
    kind: 'reply',
    subjects: ANY_OBJECT,
    from: 'user',
    to: ['writer', 'participants'],
    when: 'Someone who may see the object replies to a Message on it.',
    status: 'Implemented',
    sources: ['FR-CV-01', 'FR-CV-03', 'FR-CV-04'],
    parameters: [],
    text: {
      nl: {
        plain: '{writer} antwoordde over de {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** antwoordde over de {subjectKind} {subject}', '', '> {text}'),
      },
      en: {
        plain: '{writer} replied about the {subjectKind} {subject}: “{text}”',
        rich: lines('**{writer}** replied about the {subjectKind} {subject}', '', '> {text}'),
      },
    },
    learningCard: { fit: 'byWriter', why: 'A reply is where a card helps most: an answer with the card that explains it (FR-LR-07).' },
    action: {
      asks: 'nothing',
      what: 'A reply answers a Question and asks nothing itself; it can be replied to in turn.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      writer: 'An Claes',
      subjectKind: 'lens',
      subject: 'Leads per source name',
      text: 'Yes: since March, leads from the newsletter count as mailing only when they come in through its link. The figures before March count more.',
    },
  },
  {
    id: 'MSG-CNV-05',
    title: 'Decision on a Request',
    kind: 'decision',
    subjects: ['resource', 'lens', 'query'],
    from: 'dataTeam',
    to: ['writer', 'joiners', 'author'],
    when: 'A member of the Data Team accepts or refuses a Request (MSG-LEN-01, MSG-LEN-03, MSG-QRY-01, MSG-RES-10, MSG-RES-12). The decision is its reply.',
    status: 'Implemented',
    sources: ['FR-CV-08', 'FR-LE-09', 'DEC-SR-29', 'DEC-SR-36', 'FR-CV-17', 'DEC-ED-60'],
    parameters: [
      { name: 'outcome', type: 'choice', about: 'The decision', values: ['accepted', 'refused'] },
      { name: 'text', type: 'text', about: 'The reason; needed for a refusal', optional: true },
      {
        name: 'about',
        type: 'choice',
        about: 'What a Request on a Resource asked: a description from dbt corrected (MSG-RES-10), or a list of an Entity (MSG-RES-12)',
        values: ['description', 'list'],
        optional: true,
      },
    ],
    text: {
      nl: {
        plain: lines('{writer} heeft de aanvraag voor de {subjectKind} {subject} {outcome, select, accepted {aanvaard} other {geweigerd}}.', '“{text}”'),
        rich: lines(
          '**{writer} heeft de aanvraag voor de {subjectKind} {subject} {outcome, select, accepted {aanvaard} other {geweigerd}}**',
          '',
          '> {text}',
          '',
          '{outcome, select, accepted {{subjectKind, select, lens {De lens is gepubliceerd.} resource {{about, select, list {Het datateam voegt een lijst toe of zet er een voor de aanvrager open; Data Hub sluit de aanvraag zodra ze er is.} other {De beschrijving wordt aangepast in dbt.}}} other {De query mag draaien.}}} other {{subjectKind, select, lens {De lens blijft ongepubliceerd: pas hem aan en stuur hem opnieuw.} resource {{about, select, list {Er komt geen lijst: het veld blijft buiten de EDA-Probe.} other {De beschrijving blijft zoals ze is.}}} other {De query draait niet: laat hem minder lezen en draai hem opnieuw.}}}}',
        ),
      },
      en: {
        plain: lines('{writer} {outcome, select, accepted {accepted} other {refused}} the request on the {subjectKind} {subject}.', '“{text}”'),
        rich: lines(
          '**{writer} {outcome, select, accepted {accepted} other {refused}} the request on the {subjectKind} {subject}**',
          '',
          '> {text}',
          '',
          '{outcome, select, accepted {{subjectKind, select, lens {The lens is published.} resource {{about, select, list {The data team adds a list or opens one to its writer; Data Hub closes the request once it is there.} other {The description is to be corrected in dbt.}}} other {The query may run.}}} other {{subjectKind, select, lens {The lens stays unpublished: change it and send it again.} resource {{about, select, list {No list comes: the field stays out of the EDA-Probe.} other {The description stays as it is.}}} other {The query does not run: make it read less and run it again.}}}}',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'The Data Team can add a card to its reason, such as one on what a query reads.' },
    action: {
      asks: 'nothing',
      what: 'It tells the writer of the Request, and who joined it, the decision; a refused Lens or query is theirs to change.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      writer: 'Dirk Vos',
      subjectKind: 'lens',
      subject: 'Credit funnel by region',
      outcome: 'accepted',
      text: 'It reads 31 GB, but it runs once a quarter and nothing smaller answers the question.',
    },
  },
  {
    id: 'MSG-CNV-06',
    title: 'A Request lapsed',
    kind: 'dataHub',
    subjects: ['lens', 'query'],
    from: 'dataHub',
    to: ['writer', 'author'],
    when: 'The Data Team did not decide on a Request within its timeout (DEC-LE-05). A Request has no timeout (DEC-LE-15).',
    status: 'Withdrawn',
    sources: ['DEC-LE-05', 'DEC-LE-15'],
    parameters: [{ name: 'days', type: 'count', about: 'The working days the Data Team had to decide' }],
    text: {
      nl: {
        plain: 'De aanvraag voor de {subjectKind} {subject} is vervallen: het datateam besliste niet binnen {days, plural, one {# werkdag} other {# werkdagen}}.',
        rich: lines(
          '**De aanvraag voor de {subjectKind} {subject} is vervallen**',
          '',
          'Het datateam besliste niet binnen {days, plural, one {# werkdag} other {# werkdagen}}. {subjectKind, select, lens {De lens blijft ongepubliceerd; pas hem aan, of stuur hem opnieuw zoals hij is.} other {De query draaide niet; laat hem minder lezen, of stuur hem opnieuw.}}',
        ),
      },
      en: {
        plain: 'The request on the {subjectKind} {subject} lapsed: the data team did not decide within {days, plural, one {# working day} other {# working days}}.',
        rich: lines(
          '**The request on the {subjectKind} {subject} lapsed**',
          '',
          'The data team did not decide within {days, plural, one {# working day} other {# working days}}. {subjectKind, select, lens {The lens stays unpublished; change it, or send it again as it is.} other {The query did not run; make it read less, or send it again.}}',
        ),
      },
    },
    learningCard: SIZE_CARD,
    action: {
      asks: 'act',
      of: ['writer', 'author'],
      what: 'Its writer changes the Lens or the query, or sends the Request again.',
      buttons: [OPEN_IN_CONTEXT],
      states: ['lapsed', 'sentAgain'],
      done: 'A new Request starts over; the lapsed one stays in the conversation.',
    },
    example: { subjectKind: 'lens', subject: 'Leads per source, all weeks', days: 5 },
  },
  {
    id: 'MSG-CNV-07',
    title: 'A Question or Signal closed',
    kind: 'closing',
    subjects: ANY_OBJECT,
    from: 'user',
    to: ['writer'],
    when: 'Its writer, the Owner Unit of its object or the Data Team closes an open Question or Signal when nothing more is needed, even without an answer. It stands in the conversation as its closing, with who closed it, when, and an optional line why.',
    status: 'Implemented',
    sources: ['FR-CV-16', 'DEC-CV-13'],
    parameters: [],
    text: {
      nl: {
        plain: lines('{writer} sloot het bericht over de {subjectKind} {subject}.', '“{text}”'),
        rich: lines('**{writer} sloot het bericht over de {subjectKind} {subject}**', '', '> {text}'),
      },
      en: {
        plain: lines('{writer} closed the message on the {subjectKind} {subject}.', '“{text}”'),
        rich: lines('**{writer} closed the message on the {subjectKind} {subject}**', '', '> {text}'),
      },
    },
    learningCard: { fit: 'byWriter', why: 'Whoever closes it can add the card that explains why nothing more is needed.' },
    action: {
      asks: 'nothing',
      what: 'It tells the writer of the Question or Signal that it was closed, and why; they, the Owner Unit and the Data Team can reopen it.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      writer: 'Maxime Passenier',
      subjectKind: 'lens',
      subject: 'Leads per source name',
      text: 'Mailing leads are tagged per campaign since September; see the new Lens Leads per campaign.',
    },
  },

  // Collections
  {
    id: 'MSG-COL-01',
    title: 'A Collection has no Owner any more',
    kind: 'dataHub',
    subjects: ['collection'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'The Owner Unit of a Collection is dissolved in Workspace, or has no members left, at a Synchronisation.',
    status: 'Withdrawn',
    sources: ['EC-CO-01', 'EC-UM-01', 'EC-UM-04'],
    openPoints: ['OP-MR-04'],
    parameters: [
      { name: 'group', type: 'group', about: 'The Owner Unit it had' },
      { name: 'cause', type: 'choice', about: 'What happened to it', values: ['dissolved', 'empty'] },
    ],
    text: {
      nl: {
        plain: 'De collection {subject} heeft geen owner meer: de owner unit {group} {cause, select, dissolved {werd opgeheven in Workspace} other {heeft geen leden meer}}.',
        rich: lines(
          '**De collection {subject} heeft geen owner meer**',
          '',
          'De owner unit, {group}, {cause, select, dissolved {werd opgeheven in Workspace} other {heeft geen leden meer}}. De resources blijven zoals ze zijn, maar niemand staat er nog voor in tot de collection een nieuwe owner unit heeft. Kies er een met wie het domein overnam.',
        ),
      },
      en: {
        plain: 'The collection {subject} has no owner any more: its owner unit {group} {cause, select, dissolved {was dissolved in Workspace} other {has no members left}}.',
        rich: lines(
          '**The collection {subject} has no owner any more**',
          '',
          'Its owner unit, {group}, {cause, select, dissolved {was dissolved in Workspace} other {has no members left}}. Its resources stay as they are, but nobody vouches for them until the collection has a new owner unit. Choose one with whoever took over the domain.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: 'K3.2', title: 'Ownership at Immoscoop' },
      why: 'Who owns what at Immoscoop, and why a Collection needs an Owner that vouches for it.',
    },
    action: {
      asks: 'act',
      of: ['dataTeam'],
      what: 'The Data Team gives the Collection a new Owner Unit, with whoever took over the domain.',
      buttons: [{ label: { nl: 'Collection openen', en: 'Open the collection' }, opens: 'The page of the Collection, at its Owner Unit' }],
      states: ['open', 'resolved'],
      done: 'With a new Owner Unit, it shows the new Owner.',
    },
    example: { subject: 'Agencies', group: 'agency-team', cause: 'dissolved' },
  },
  {
    id: 'MSG-COL-02',
    title: 'Personal data opened through a Clearance',
    kind: 'dataHub',
    subjects: ['collection'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'Who may manage the Clearances of a Collection saves one, other than `.owner` and `.datateam`, whose grants now give a personal Classification they did not give before, a new Clearance included; or which All Users or an application now holds while its grants give personal data. The same save asks to confirm first when it reaches All Users or an application (FR-PL-27).',
    per: 'One per save that opens personal data. Who saved it is not told.',
    status: 'Implemented',
    sources: ['DEC-PL-15', 'FR-PL-27', 'TR-PL-21'],
    openPoints: ['OP-PL-11'],
    parameters: [
      { name: 'clearance', type: 'name', about: 'The Clearance, by its full name, such as `credit-leads.sales-be`' },
      { name: 'classifications', type: 'name', about: 'The personal Classifications it opens, joined by a comma' },
      {
        name: 'reach',
        type: 'choice',
        about: 'Who it opens to: All Users, its applications, or its other holders, Users or Groups',
        values: ['allUsers', 'applications', 'holders'],
      },
      { name: 'applications', type: 'name', about: 'The applications that hold it, joined by a comma, when it is for applications', optional: true },
      { name: 'actor', type: 'person', about: 'Who saved it' },
    ],
    text: {
      nl: {
        plain:
          'Persoonsgegevens van {subject} gingen open: de Clearance {clearance} geeft nu {classifications} aan {reach, select, allUsers {All Users} applications {de applicaties {applications}} other {haar houders}}.',
        rich: lines(
          '**Persoonsgegevens van {subject} gingen open**',
          '',
          '{actor} bewaarde de Clearance `{clearance}`: die geeft nu {classifications} aan {reach, select, allUsers {All Users} applications {de applicaties {applications}} other {haar houders}}, in de vorm die de lijnen geven. De wijziging staat in de log van de collection.',
        ),
      },
      en: {
        plain:
          'Personal data of {subject} opened: the Clearance {clearance} now gives {classifications} to {reach, select, allUsers {All Users} applications {the applications {applications}} other {its holders}}.',
        rich: lines(
          '**Personal data of {subject} opened**',
          '',
          '{actor} saved the Clearance `{clearance}`: it now gives {classifications} to {reach, select, allUsers {All Users} applications {the applications {applications}} other {its holders}}, in the form its lines give. The change is in the log of the collection.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: '4.4.2', title: 'Sensitivity and personal data' },
      why: 'The Message is about personal data that a Clearance opens: what counts as personal data, and why the Data Team keeps an eye on who sees it.',
    },
    action: {
      asks: 'nothing',
      what: 'The Data Team reads who now sees the personal data, and asks the Owner about it where it does not fit; the Owner hands out the Clearances without anyone approving them (DEC-PL-15).',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: { subject: 'Credit leads', clearance: 'credit-leads.sales-be', classifications: 'personal-data, contact', reach: 'holders', applications: '', actor: 'Sam Example' },
  },

  // Resources
  {
    id: 'MSG-RES-01',
    title: 'A new Resource waits for a Collection',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'A Registration: a run of a Source Job brings a table that an exposure with the tag `datahub` depends on.',
    per: 'One per Resource, never one per run (DEC-CV-10).',
    status: 'Implemented',
    sources: ['FR-SR-10', 'DEC-SR-12', 'DEC-SR-27', 'DEC-CV-10'],
    parameters: [
      { name: 'exposure', type: 'name', about: 'The exposure it came in through' },
      { name: 'project', type: 'name', about: 'The dbt project of the exposure' },
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
    ],
    text: {
      nl: {
        plain: '{subject} kwam binnen via de exposure {exposure} en wacht op een collection.',
        rich: lines(
          '**{subject} kwam binnen via een exposure en wacht op een collection**',
          '',
          'De dbt-run van {run} registreerde hem via de exposure `{exposure}` in `{project}`. Tot het datateam hem aan een collection toevoegt, ziet alleen het datateam hem; daarna neemt de owner van die collection het over.',
        ),
      },
      en: {
        plain: '{subject} came in through the exposure {exposure} and waits for a collection.',
        rich: lines(
          '**{subject} came in through an exposure and waits for a collection**',
          '',
          'The dbt run of {run} registered it through the exposure `{exposure}` in `{project}`. Until the data team adds it to a collection, only the data team sees it; then the owner of that collection takes it from there.',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: 'K5.1', title: 'What a resource is' },
      why: 'Named in the design of Messages (DEC-UX-79): how an exposure makes a table a Resource.',
    },
    action: {
      asks: 'act',
      of: ['dataTeam'],
      what: 'The Data Team adds the Resource to a Collection, in Data Hub, never in the dbt project (FR-CO-14, DEC-SR-27).',
      buttons: [{ label: { nl: 'Aan een collection toevoegen', en: 'Add to a collection' }, opens: 'The page of the Resource, waiting, with the choice of a Collection' }],
      states: ['waiting', 'inCollection'],
      done: 'In a Collection, it shows that Collection, and its Owner is told (MSG-RES-08).',
    },
    example: { subject: 'Saved searches', exposure: 'datahub_saved_searches', project: 'immoscoop_dbt', run: '2026-10-26' },
  },
  {
    id: 'MSG-RES-02',
    title: 'Descriptions changed in dbt',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'An Artifact Set changes the description from dbt of a Resource, or of one of its fields. A Change further upstream stays an entry in the Log (FR-AR-12).',
    per: 'One per Resource and Artifact Set, with every description that changed.',
    status: 'Implemented',
    sources: ['FR-RC-17', 'DEC-RC-03', 'FR-LR-38'],
    parameters: [
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
      { name: 'count', type: 'count', about: 'How many descriptions changed' },
      {
        name: 'changes',
        type: 'list',
        about: 'Every description that changed',
        item: {
          fields: [
            { name: 'on', type: 'choice', about: 'Whether it describes the table or a field', values: ['table', 'field'] },
            { name: 'field', type: 'name', about: 'The field, when it describes one', optional: true },
            { name: 'before', type: 'text', about: 'The description from dbt before' },
            { name: 'after', type: 'text', about: 'The description from dbt now' },
            { name: 'hasBusiness', type: 'choice', about: 'Whether a Business Description stands next to it', values: ['yes', 'no'] },
            { name: 'business', type: 'text', about: 'The Business Description next to it', optional: true },
          ],
          text: {
            nl: {
              plain: '{on, select, table {De tabel} other {{field}}}: “{before}” werd “{after}”',
              rich: lines(
                '**{on, select, table {De tabel} other {`{field}`}}**',
                '- Vroeger, in dbt: ~~{before}~~',
                '- Nu, in dbt: {after}',
                '- {hasBusiness, select, yes {Je businessbeschrijving: {business}} other {Je hebt hier geen businessbeschrijving.}}',
              ),
            },
            en: {
              plain: '{on, select, table {The table} other {{field}}}: “{before}” became “{after}”',
              rich: lines(
                '**{on, select, table {The table} other {`{field}`}}**',
                '- Before, in dbt: ~~{before}~~',
                '- Now, in dbt: {after}',
                '- {hasBusiness, select, yes {Your business description: {business}} other {You have no business description here.}}',
              ),
            },
          },
        },
      },
    ],
    text: {
      nl: {
        plain: lines(
          '{count, plural, one {Eén beschrijving} other {# beschrijvingen}} van {subject} {count, plural, one {is} other {zijn}} gewijzigd in dbt. Je businessbeschrijvingen blijven zoals ze zijn, en er wordt niets van je gevraagd.',
          '{changes}',
        ),
        rich: lines(
          '**{count, plural, one {Eén beschrijving} other {# beschrijvingen}} van {subject} {count, plural, one {is} other {zijn}} gewijzigd in dbt**',
          '',
          'Dat gebeurde in de dbt-run van {run}. Je businessbeschrijvingen blijven zoals ze zijn, ernaast: lees ze opnieuw, en pas ze aan waar ze niet meer passen. Er wordt niets van je gevraagd, en het level en de publicatie veranderen niet.',
          '',
          '{changes}',
        ),
      },
      en: {
        plain: lines(
          '{count, plural, one {One description} other {# descriptions}} of {subject} changed in dbt. Your business descriptions stay as they are, and nothing is asked of you.',
          '{changes}',
        ),
        rich: lines(
          '**{count, plural, one {One description} other {# descriptions}} of {subject} changed in dbt**',
          '',
          'It happened in the dbt run of {run}. Your business descriptions stay as they are, next to them: read them again, and change yours where it no longer fits. Nothing is asked of you, and the level and the publication do not change.',
          '',
          '{changes}',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: 'K3.4', title: 'Where definitions live' },
      why: 'Named by FR-RC-17: why dbt and the Owner each describe a field, and why to read yours again when the one from dbt changes.',
    },
    action: {
      asks: 'nothing',
      what: 'It asks for no review (DEC-RC-03); the Owner may change their Business Descriptions.',
      buttons: [
        {
          label: { nl: 'Businessbeschrijvingen aanpassen', en: 'Edit business descriptions' },
          opens: 'The Columns tab of the Resource, in editing, with the changed fields marked',
          for: ['owner'],
        },
      ],
      done: 'When it is read.',
    },
    example: {
      subject: 'Weekly lead volume',
      run: '2026-10-25',
      count: 2,
      changes: [
        {
          on: 'table',
          before: 'One row per week and lead source with the number of credit leads sent to KBC. A lead counts in the week it was first submitted.',
          after: 'One row per week and lead source with the number of credit leads sent to KBC. A lead counts in the week it was first submitted, not when it was followed up. Test and duplicate requests are excluded.',
          hasBusiness: 'yes',
          business: 'The number of credit leads we send to KBC each week, per lead source. Use it to follow the trend and to compare sources; it counts leads, not people.',
        },
        {
          on: 'field',
          field: 'lead_count',
          before: 'Number of credit leads sent to KBC',
          after: 'Number of credit leads sent to KBC, without test and duplicate requests',
          hasBusiness: 'no',
        },
      ],
    },
  },
  {
    id: 'MSG-RES-03',
    title: 'The schema changed since the last Confirmation',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'An Artifact Set adds, removes, renames or retypes a field of a Resource after its last Confirmation.',
    per: 'One per Resource and Artifact Set; all point to its one warning.',
    status: 'Implemented',
    sources: ['FR-MR-12', 'DEC-MR-08', 'DEC-DH-66', 'FR-LR-38'],
    parameters: [
      { name: 'confirmed', type: 'date', about: 'The day of its last Confirmation' },
      { name: 'level', type: 'level', about: 'Its Level, which stays' },
      { name: 'count', type: 'count', about: 'How many fields changed' },
      { name: 'changes', type: 'list', about: 'Every field that changed', item: FIELD_CHANGES },
    ],
    text: {
      nl: {
        plain: '{count, plural, one {Een veld} other {# velden}} van {subject} {count, plural, one {is} other {zijn}} gewijzigd sinds je de resource bekrachtigde: {changes}. Het level blijft {level}; markeer de wijziging als gezien op de pagina.',
        rich: lines(
          '**{count, plural, one {Een veld} other {# velden}} van {subject} {count, plural, one {is} other {zijn}} gewijzigd sinds je de resource bekrachtigde op {confirmed}**',
          '',
          '{changes}',
          '',
          'Iedereen die de resource ziet, ziet een waarschuwing met wat er veranderde, tot jij of het datateam die als gezien markeert. Het level blijft {level}, en ook de publicatie: een nieuwe bekrachtiging is niet nodig. Een lens of query die een verwijderd veld nodig heeft, werkt niet meer; je kan de consumenten van de resource verwittigen.',
        ),
      },
      en: {
        plain: '{count, plural, one {A field} other {# fields}} of {subject} changed since you confirmed it: {changes}. Its level stays {level}; mark the change as seen on its page.',
        rich: lines(
          '**{count, plural, one {A field} other {# fields}} of {subject} changed since you confirmed it on {confirmed}**',
          '',
          '{changes}',
          '',
          'Everyone who sees the resource sees a warning with what changed, until you or the data team mark it as seen. Its level stays {level}, and so does its publication: no new confirmation is needed. A lens or a query that needs a removed field stops working; you can tell the consumers of the resource.',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: '4.3.2', title: 'Versions and agreements with users' },
      why: 'Named in the design of Messages (DEC-UX-79): what a change means for those who rely on the Resource, and how to agree on it.',
    },
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'The Owner marks the warning seen; the Data Team can too, on the page of the Resource (FR-MR-12). The Owner may tell the Consumers (MSG-RES-07).',
      buttons: [
        { label: { nl: 'Waarschuwing openen', en: 'Open the warning' }, opens: 'The page of the Resource, at its warning' },
        { label: { nl: 'Markeren als gezien', en: 'Mark as seen' }, opens: 'Marks the warning seen, in place' },
        {
          label: { nl: 'Consumenten verwittigen', en: 'Notify the consumers' },
          opens: 'A new notice to the Consumers, with the changes filled in (MSG-RES-07)',
          for: ['owner'],
        },
      ],
      states: ['open', 'seen'],
      done: 'Seen, the warning goes and the Message shows who saw it; changes before that join the same warning (FR-MR-12).',
    },
    example: {
      subject: 'Weekly lead volume',
      confirmed: '2026-09-12',
      level: '4 · Explored',
      count: 2,
      changes: [
        { field: 'lead_channel', change: 'added' },
        { field: 'lead_count', change: 'retyped', old: 'INT64', new: 'NUMERIC' },
      ],
    },
  },
  {
    id: 'MSG-RES-04',
    title: 'The logic changed',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'An Artifact Set changes the code of the Node of a Resource, or of a Node it depends on: a filter or a join, with the same schema.',
    per: 'One per Resource and Artifact Set.',
    status: 'Implemented',
    sources: ['DEC-DH-27', 'DEC-LN-04', 'FR-AR-12'],
    parameters: [
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
      { name: 'node', type: 'name', about: 'The Node whose code changed' },
      { name: 'distance', type: 'count', about: 'How many steps upstream of the Resource that Node is; 0 for its own' },
    ],
    text: {
      nl: {
        plain: 'De logica achter {subject} is gewijzigd in dbt, in {node}. De velden blijven dezelfde; kijk of hun beschrijvingen nog kloppen.',
        rich: lines(
          '**De logica achter {subject} is gewijzigd in dbt**',
          '',
          'De dbt-run van {run} wijzigde de code van `{node}`, {distance, plural, =0 {de tabel van de resource zelf} one {één stap stroomopwaarts} other {# stappen stroomopwaarts}}. De velden blijven dezelfde, maar wat ze bevatten kan verschillen: een filter of een join veranderde. Lees de beschrijvingen opnieuw, de jouwe en die uit dbt. Het level en de publicatie blijven zoals ze zijn.',
        ),
      },
      en: {
        plain: 'The logic behind {subject} changed in dbt, in {node}. Its fields stay the same; check that their descriptions still hold.',
        rich: lines(
          '**The logic behind {subject} changed in dbt**',
          '',
          'The dbt run of {run} changed the code of `{node}`, {distance, plural, =0 {the table of the resource itself} one {one step upstream} other {# steps upstream}}. Its fields stay the same, but what they hold may differ: a filter or a join changed. Read the descriptions again, yours and those from dbt. The level and the publication stay as they are.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: '4.3.1', title: 'Changing a definition, keeping trust' },
      why: 'A change in logic changes what a field counts without changing its name.',
    },
    action: {
      asks: 'nothing',
      what: 'The Owner reads the descriptions again, and changes theirs where they no longer fit; nothing more is needed.',
      buttons: [{ label: { nl: 'Geschiedenis openen', en: 'Open the history' }, opens: 'The History tab of the Resource, filtered on Changes' }],
      done: 'When it is read.',
    },
    example: { subject: 'Weekly lead volume', run: '2026-10-25', node: 'int_credit_leads', distance: 1 },
  },
  {
    id: 'MSG-RES-05',
    title: 'The Level dropped',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'The Level of a Resource drops: a description goes missing, its EDA goes, its last active check is switched off, or it leaves its Collection above 2 · Described.',
    status: 'Implemented',
    sources: ['FR-MR-09', 'DEC-SR-08', 'DEC-MR-08', 'DEC-PL-33', 'DEC-PL-44'],
    openPoints: ['OP-MR-04'],
    parameters: [
      { name: 'from', type: 'level', about: 'The Level it had' },
      { name: 'to', type: 'level', about: 'The Level it has now' },
      { name: 'cause', type: 'choice', about: 'Why it dropped', values: ['description', 'eda', 'check', 'collection'] },
      { name: 'field', type: 'name', about: 'The field without a description, when that is the cause', optional: true },
      { name: 'collection', type: 'name', about: 'The Collection it left, when that is the cause', optional: true },
      { name: 'published', type: 'choice', about: 'Whether it is published', values: ['yes', 'no'] },
    ],
    text: {
      nl: {
        plain: '{subject} is gezakt van {from} naar {to}: {cause, select, description {er ontbreekt een beschrijving} eda {haar EDA is weg} collection {hij verliet zijn Collection} other {de laatste actieve check werd uitgeschakeld}}.',
        rich: lines(
          '**{subject} is gezakt van {from} naar {to}**',
          '',
          '{cause, select, description {Er ontbreekt een beschrijving in dbt, en geen businessbeschrijving vult dat aan.} eda {Haar EDA is weg.} collection {Hij werd uit de Collection {collection} gehaald, en zijn bekrachtiging daar geldt niet langer.} other {De laatste actieve check werd uitgeschakeld.}}',
          '- Veld zonder beschrijving: `{field}`',
          '',
          '{published, select, yes {Hij blijft gepubliceerd, en iedereen die hem ziet, ziet het lagere level: op de resource en op elke lens en elk report die erop steunen. } other {}}{cause, select, collection {In een nieuwe Collection bevestigt zijn nieuwe Owner hem.} other {Zodra de oorzaak weg is, stijgt hij opnieuw, en je bekrachtiging blijft gelden.}}',
        ),
      },
      en: {
        plain: '{subject} dropped from {from} to {to}: {cause, select, description {a description is missing} eda {its EDA is gone} collection {it left its Collection} other {its last active check was switched off}}.',
        rich: lines(
          '**{subject} dropped from {from} to {to}**',
          '',
          '{cause, select, description {A description is missing in dbt, and no business description covers it.} eda {Its EDA is gone.} collection {It was taken out of the Collection {collection}, and its confirmation there no longer holds.} other {Its last active check was switched off.}}',
          '- Field without a description: `{field}`',
          '',
          '{published, select, yes {It stays published, and everyone who sees it sees the lower level, on the resource and on every lens and report built on it. } other {}}{cause, select, collection {In a new Collection, its new Owner confirms it.} other {When the cause is gone, it rises again, and your confirmation still holds.}}',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: 'K5.2', title: 'The Level of a Resource' },
      why: 'What each Level stands for, and what makes a Resource rise and drop; confirmed on 2026-10-29 (DEC-LR-29, DEC-LR-30).',
    },
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'The Owner takes the cause away: a description, the EDA or a check. The Publication stays (DEC-SR-08), but for a Resource that leaves its Collection, which loses it (DEC-PL-44).',
      buttons: [{ label: { nl: 'Naar de oorzaak', en: 'Go to the cause' }, opens: 'The page of the Resource at the cause: the Columns tab, the EDA tab or its checks' }],
      states: ['open', 'restored'],
      done: 'When the Level rises again, it shows that it is restored.',
    },
    example: { subject: 'Weekly lead volume', from: '4 · Explored', to: '1 · Available', cause: 'description', field: 'lead_channel', published: 'yes' },
  },
  {
    id: 'MSG-RES-06',
    title: 'A Resource was withdrawn',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'An Artifact Set no longer has an exposure with the tag `datahub` that depends on a Resource in a Collection.',
    status: 'Implemented',
    sources: ['DEC-SR-26', 'DEC-CV-12'],
    parameters: [{ name: 'run', type: 'date', about: 'The day of the run of the Source Job' }],
    text: {
      nl: {
        plain: '{subject} werd ingetrokken: geen enkele exposure met de tag datahub steunt er nog op. Alleen het datateam en de owner zien hem nog.',
        rich: lines(
          '**{subject} werd ingetrokken**',
          '',
          'Sinds de dbt-run van {run} steunt geen enkele exposure met de tag `datahub` er nog op. Alleen het datateam en de owner zien hem nog, gemarkeerd als ingetrokken. Hij houdt zijn collection, zijn bekrachtigingen en zijn log, en komt terug zoals hij was zodra een exposure er weer op steunt.',
          '',
          'Was dat niet de bedoeling? Vraag het aan het datateam.',
        ),
      },
      en: {
        plain: '{subject} was withdrawn: no exposure with the tag datahub depends on it any more. Only the data team and its owner still see it.',
        rich: lines(
          '**{subject} was withdrawn**',
          '',
          'Since the dbt run of {run}, no exposure with the tag `datahub` depends on it any more. Only the data team and its owner still see it, marked as withdrawn. It keeps its collection, its confirmations and its log, and comes back as it was when an exposure depends on it again.',
          '',
          'If that was not intended, ask the data team.',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: 'K5.11', title: 'Deprecated or withdrawn' },
      why: 'The Message says a Resource was withdrawn: the card explains what withdrawn means, who still sees it, what happens to what reads it, and how it comes back (DEC-LR-37).',
    },
    action: {
      asks: 'nothing',
      what: 'If it was not intended, the Owner asks the Data Team, which restores the exposure in the dbt project.',
      buttons: [OPEN_RESOURCE],
      done: 'When it is read; the Resource comes back by itself with an exposure (DEC-SR-26).',
    },
    example: { subject: 'Agency reviews', run: '2026-10-27' },
  },
  {
    id: 'MSG-RES-07',
    title: 'The Owner tells the Consumers about a change',
    kind: 'notice',
    subjects: ['resource'],
    from: 'owner',
    to: ['consumers'],
    when: 'The Owner tells the Consumers of a Resource about a change to its fields, from its warning (MSG-RES-03).',
    status: 'Proposed',
    sources: ['FR-LN-02', 'FR-LN-03', 'FR-MR-12'],
    parameters: [
      { name: 'group', type: 'group', about: 'The Owner Unit the writer is in' },
      { name: 'changes', type: 'list', about: 'The fields that changed, filled in from the warning', item: FIELD_CHANGES },
    ],
    text: {
      nl: {
        plain: lines('{writer} van {group} laat je weten dat {subject} gewijzigd is: {changes}.', '“{text}”'),
        rich: lines(
          '**{subject} is gewijzigd**',
          '',
          '{writer} van {group}, de owner, laat het je weten, omdat je de resource gebruikt in een lens of een report.',
          '',
          '> {text}',
          '',
          '{changes}',
        ),
      },
      en: {
        plain: lines('{writer} of {group} tells you that {subject} changed: {changes}.', '“{text}”'),
        rich: lines(
          '**{subject} changed**',
          '',
          '{writer} of {group}, its owner, tells you, as you use the resource in a lens or a report.',
          '',
          '> {text}',
          '',
          '{changes}',
        ),
      },
    },
    learningCard: {
      fit: 'byWriter',
      why: 'The Owner may add a card; 4.3.3 Announcing and phasing out explains how to tell users about a change.',
    },
    action: {
      asks: 'nothing',
      what: 'The Consumers check the Lenses and Reports they built on it, and can reply on the Resource.',
      buttons: [{ label: { nl: 'Resource openen', en: 'Open the resource' }, opens: 'The page of the Resource, at its warning' }],
      done: 'When it is read.',
    },
    example: {
      writer: 'An Claes',
      group: 'credit-team',
      subjectKind: 'resource',
      subject: 'Weekly lead volume',
      text: 'lead_count is now NUMERIC, so that a lead shared by two sources counts half for each. A lens that sums it needs no change.',
      changes: [{ field: 'lead_count', change: 'retyped', old: 'INT64', new: 'NUMERIC' }],
    },
  },
  {
    id: 'MSG-RES-08',
    title: 'A Resource arrived in your Collection',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'The Data Team adds a Resource to a Collection (FR-CO-14). Who added it is not told, also when they are in the Owner Unit (TR-LN-02).',
    status: 'Implemented',
    sources: ['DEC-SR-27', 'FR-CO-14', 'DEC-SR-07', 'DEC-CV-11'],
    parameters: [
      { name: 'collection', type: 'object', about: 'The Collection it is in now' },
      { name: 'actor', type: 'person', about: 'The member of the Data Team who added it' },
      { name: 'level', type: 'level', about: 'Its Level' },
    ],
    text: {
      nl: {
        plain: '{subject} zit nu in je collection {collection}. Hij staat op {level} en is niet gepubliceerd: alleen je team en het datateam zien hem.',
        rich: lines(
          '**{subject} zit nu in je collection {collection}**',
          '',
          '{actor} van het datateam voegde hem toe. Hij staat op {level} en is nog niet gepubliceerd, dus alleen je team en het datateam zien hem. Lees zijn beschrijvingen, voeg de jouwe toe waar ze helpen, en publiceer hem wanneer hij klopt: publiceren is je eerste bekrachtiging.',
        ),
      },
      en: {
        plain: '{subject} is now in your collection {collection}. It is at {level} and not published: only your team and the data team see it.',
        rich: lines(
          '**{subject} is now in your collection {collection}**',
          '',
          '{actor} of the data team added it. It is at {level} and not yet published, so only your team and the data team see it. Read its descriptions, add your own where they help, and publish it when it is right: publishing it is your first confirmation.',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: '4.7.1', title: 'Owning a Resource' },
      why: 'What the Owner takes on with a Resource: vouching for it, describing it and publishing it; confirmed on 2026-10-29 (DEC-LR-29).',
    },
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'The Owner reads the Resource, adds Business Descriptions where they help, and publishes it from Described (DEC-SR-07).',
      buttons: [OPEN_RESOURCE, { label: { nl: 'Publiceren', en: 'Publish' }, opens: 'Publish on the page of the Resource, from Described', for: ['owner'] }],
      states: ['open', 'published'],
      done: 'Published, it shows so.',
    },
    example: { subject: 'Saved searches', collection: 'Web visits', actor: 'Dirk Vos', level: '2 · Described' },
  },
  {
    id: 'MSG-RES-09',
    title: 'A field of its model type is gone',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'An Artifact Set removes or renames a field that holds a role of the model type of a Resource in a Collection.',
    per: 'One per Resource and Artifact Set; all point to its one warning.',
    status: 'Implemented',
    sources: ['FR-RC-29', 'DEC-RC-23'],
    parameters: [
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
      { name: 'modelType', type: 'name', about: 'Its model type, such as event or aggregate' },
      { name: 'level', type: 'level', about: 'Its Level, which stays' },
      { name: 'count', type: 'count', about: 'How many fields that held a role are gone' },
      { name: 'gone', type: 'list', about: 'Every field that is gone, with the role it held', item: TYPE_FIELDS_GONE },
    ],
    text: {
      nl: {
        plain: '{count, plural, one {Een veld} other {# velden}} van het modeltype van {subject} {count, plural, one {is} other {zijn}} verdwenen: {gone}. Het level blijft {level}; kies een ander veld voor elke rol.',
        rich: lines(
          '**{count, plural, one {Een veld} other {# velden}} van het modeltype van {subject} {count, plural, one {is} other {zijn}} verdwenen**',
          '',
          'De dbt-run van {run} verwijderde of hernoemde {count, plural, one {een veld} other {velden}} waar het modeltype `{modelType}` om vraagt:',
          '',
          '{gone}',
          '',
          'Iedereen die de resource ziet, ziet een waarschuwing met de rol, tot een veld die rol weer heeft. Het level blijft {level}, en ook de publicatie. Kies met Grain en relaties bewerken een ander veld voor elke rol; tot dan staat de resource bij de resources om te vervolledigen.',
        ),
      },
      en: {
        plain: '{count, plural, one {A field} other {# fields}} of the model type of {subject} {count, plural, one {is} other {are}} gone: {gone}. Its level stays {level}; choose another field for each role.',
        rich: lines(
          '**{count, plural, one {A field} other {# fields}} of the model type of {subject} {count, plural, one {is} other {are}} gone**',
          '',
          'The dbt run of {run} removed or renamed {count, plural, one {a field} other {fields}} that its model type `{modelType}` asks for:',
          '',
          '{gone}',
          '',
          'Everyone who sees the resource sees a warning that names the role, until a field holds it again. Its level stays {level}, and so does its publication. Choose another field for each role with Edit Grain and relations; until then, the resource is listed to complete.',
        ),
      },
    },
    learningCard: {
      fit: 'named',
      card: { number: '2.3.6', title: 'Five model types, and what each means for counting' },
      why: 'The card that explains the model types, listed wherever a model type shows (FR-LR-39): what one row is, and so what each role of a model type is for.',
    },
    action: {
      asks: 'act',
      of: ['dataTeam'],
      what: 'A Data Admin chooses another field for each role with Edit Grain and relations, which reopens the steps from the model type on (DEC-CO-27, DEC-UX-107, DEC-UX-341).',
      buttons: [
        { label: { nl: 'Waarschuwing openen', en: 'Open the warning' }, opens: 'The page of the Resource, at its warning' },
        { label: { nl: 'Grain en relaties bewerken', en: 'Edit Grain and relations' }, opens: 'Edit Grain and relations of the Resource, from the step of the model type on', for: ['dataTeam'] },
      ],
      states: ['open', 'chosen'],
      done: 'Once a field holds each role again, the warning goes and the Resource leaves the list to complete (FR-RC-29, FR-CO-45).',
    },
    example: {
      subject: 'Weekly lead volume',
      run: '2026-11-15',
      modelType: 'aggregate',
      level: '4 · Explored',
      count: 1,
      gone: [{ field: 'week_start', role: 'period' }],
    },
  },
  {
    id: 'MSG-RES-10',
    title: 'A description from dbt seems wrong',
    kind: 'request',
    subjects: ['resource'],
    from: 'user',
    to: ['dataTeam', 'owner'],
    when: 'A User who may write Messages on a Resource presses "Seems wrong?" next to a description from dbt, of the Resource or of one of its fields, and sends the form (FR-CV-17, DEC-CV-14).',
    per: 'One per description while it waits: a colleague who finds the same description wrong joins it, with their words if they wrote any, and sending again changes nothing.',
    status: 'Implemented',
    sources: ['FR-CV-17', 'DEC-CV-14', 'DEC-UX-338'],
    parameters: [
      { name: 'on', type: 'choice', about: 'Whether it is the description of the table or of one of its fields', values: ['table', 'field'] },
      { name: 'field', type: 'name', about: 'The field whose description it is', optional: true },
      { name: 'quoted', type: 'text', about: 'The description as dbt had it when it was sent' },
      { name: 'text', type: 'text', about: 'What is wrong with it, in the words of its writer' },
      { name: 'should', type: 'text', about: 'What it should say, in the words of its writer; filled in with the Business Description when there is one', optional: true },
    ],
    text: {
      nl: {
        plain: lines('{writer} vindt dat de beschrijving uit dbt van {on, select, field {het veld {field} van {subject}} other {{subject}}} niet klopt.', '“{text}”'),
        rich: lines(
          '**{writer} vindt dat de beschrijving uit dbt van {on, select, field {het veld `{field}` van {subject}} other {{subject}}} niet klopt**',
          '',
          '**Nu in dbt:** {quoted}',
          '',
          '**Wat niet klopt:** {text}',
          '',
          '**Wat er zou moeten staan:** {should}',
          '',
          'Het datateam aanvaardt de melding, om de beschrijving in dbt aan te passen, of weigert ze met de reden. Tot dan ziet iedereen bij de beschrijving dat ze gemeld is.',
        ),
      },
      en: {
        plain: lines('{writer} finds that the description from dbt of {on, select, field {the field {field} of {subject}} other {{subject}}} seems wrong.', '“{text}”'),
        rich: lines(
          '**{writer} finds that the description from dbt of {on, select, field {the field `{field}` of {subject}} other {{subject}}} seems wrong**',
          '',
          '**In dbt now:** {quoted}',
          '',
          '**What is wrong:** {text}',
          '',
          '**What it should say:** {should}',
          '',
          'The data team accepts it, to correct the description in dbt, or refuses it with why. Until then, everyone sees at the description that it is reported.',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'Its writer says what is wrong and what it should say; the description and its field come from dbt.' },
    action: {
      asks: 'decide',
      of: ['dataTeam'],
      what: 'A member of the Data Team reads the description in context and decides: Accept, to correct it in dbt, or Refuse, with why. While it waits, every reader sees at the description that it is reported; once accepted, that it is to be corrected in dbt (FR-CV-17).',
      buttons: [
        { label: OPEN_IN_CONTEXT.label, opens: 'The page of the Resource, with the Request in a floating window over it (FR-CV-09)' },
        { ...ACCEPT, opens: 'Decides in the floating window: the description is to be corrected in dbt' },
        { ...REFUSE, opens: 'Decides in the floating window, after a reason, which is needed for a refusal; the line at the description goes' },
      ],
      states: ['waiting', 'accepted', 'refused', 'corrected'],
      done: 'The decision is its reply (MSG-CNV-05), which notifies its writer and who joined it. When the description changes in dbt, while it waits or once accepted, Data Hub closes it itself (MSG-RES-11).',
    },
    example: {
      writer: 'Mia Peeters',
      subject: 'Weekly lead volume',
      on: 'field',
      field: 'lead_count',
      quoted: 'Number of credit leads sent to KBC, without test and duplicate requests',
      text: '"Duplicate requests" reads as if someone who applies twice counts once. Only an exact copy of the same request is taken out.',
      should: 'How many credit leads went to KBC that week from this source. Someone who applies twice counts twice.',
    },
  },
  {
    id: 'MSG-RES-11',
    title: 'A reported description was corrected in dbt',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['writer', 'joiners'],
    when: 'A new Current Version changes a description from dbt that a Request reported as wrong (MSG-RES-10), while it waits or once it was accepted (FR-CV-17, FR-RC-17).',
    per: 'One per Request: its last reply, which closes it.',
    status: 'Implemented',
    sources: ['FR-CV-17', 'DEC-CV-14', 'FR-RC-17'],
    parameters: [
      { name: 'on', type: 'choice', about: 'Whether it is the description of the table or of one of its fields', values: ['table', 'field'] },
      { name: 'field', type: 'name', about: 'The field whose description it is', optional: true },
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
      { name: 'after', type: 'text', about: 'The description as dbt has it now; empty when dbt no longer describes it', optional: true },
    ],
    text: {
      nl: {
        plain: 'De gemelde beschrijving uit dbt van {on, select, field {het veld {field} van {subject}} other {{subject}}} is aangepast in dbt.',
        rich: lines(
          '**De gemelde beschrijving van {on, select, field {het veld `{field}` van {subject}} other {{subject}}} is aangepast in dbt**',
          '',
          'De dbt-run van {run} veranderde de beschrijving die als fout gemeld was. Data Hub sloot de melding daarmee.',
          '',
          '**Nu in dbt:** {after}',
        ),
      },
      en: {
        plain: 'The reported description from dbt of {on, select, field {the field {field} of {subject}} other {{subject}}} was corrected in dbt.',
        rich: lines(
          '**The reported description of {on, select, field {the field `{field}` of {subject}} other {{subject}}} was corrected in dbt**',
          '',
          'The dbt run of {run} changed the description that was reported as wrong. Data Hub closed the request with it.',
          '',
          '**In dbt now:** {after}',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: 'K2.4', title: 'dbt' },
      why: 'The card on dbt, where the Data Team writes the descriptions that a run brings to Data Hub; the term dbt carries it wherever it shows (DEC-UX-340).',
    },
    action: {
      asks: 'nothing',
      what: 'It tells who sent the Request and who joined it that the description was corrected; the line at the description goes.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      subject: 'Weekly lead volume',
      on: 'field',
      field: 'lead_count',
      run: '2026-11-27',
      after: 'How many credit leads went to KBC that week from this source. Someone who applies twice counts twice.',
    },
  },

  {
    id: 'MSG-RES-12',
    title: 'A list of an Entity is asked for',
    kind: 'request',
    subjects: ['resource'],
    from: 'user',
    to: ['dataTeam', 'owner'],
    when: 'On Relationships hold, a field mapped to an Entity finds no Resource that lists that Entity among those its User may see, and the User presses Ask the Data Team and sends the form (DEC-ED-60, FR-ED-26).',
    per: 'One per writer, Resource and identity while it is open, waiting or accepted: sending again gives that one back.',
    status: 'Implemented',
    sources: ['FR-ED-26', 'DEC-ED-60'],
    parameters: [
      { name: 'field', type: 'name', about: 'The field of the Resource that Relationships hold matches against a list' },
      { name: 'identity', type: 'name', about: 'What the field is mapped to, as entity.identifier, such as office.officeId' },
      { name: 'entity', type: 'name', about: 'The Entity of that identity, such as office: the rows of the list asked for' },
    ],
    text: {
      nl: {
        plain: lines('{writer} vraagt het datateam een lijst van {entity}, om {field} van {subject} mee te vergelijken.', '“{text}”'),
        rich: lines(
          '**{writer} vraagt het datateam een lijst van `{entity}`**',
          '',
          '> {text}',
          '',
          '- Relationships hold legt `{field}` van {subject}, gekoppeld aan `{identity}`, naast een resource met één rij per `{entity}`: {writer} ziet er geen.',
          '',
          'Het datateam antwoordt met wat het deed: een lijst toegevoegd, er een opengezet voor wie ze vroeg, of dat er geen bestaat. Data Hub sluit de aanvraag zelf zodra er een lijst van `{entity}` is voor wie ze vroeg.',
        ),
      },
      en: {
        plain: lines('{writer} asks the data team for a list of {entity}, to match {field} of {subject} against.', '“{text}”'),
        rich: lines(
          '**{writer} asks the data team for a list of `{entity}`**',
          '',
          '> {text}',
          '',
          '- Relationships hold matches `{field}` of {subject}, mapped to `{identity}`, against a resource with one row per `{entity}`: {writer} sees none.',
          '',
          'The data team answers with what it did: a list added, one opened to who asked, or that none exists. Data Hub closes the request itself once a list of `{entity}` is there for who asked.',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'Its writer says what the EDA needs; Data Hub fills it in from the field and its mapping, and the Data Team can add a card to its answer.' },
    action: {
      asks: 'decide',
      of: ['dataTeam'],
      what: 'A member of the Data Team adds a Resource that lists the Entity to a Collection, or has the Owner of one let the writer see it, and accepts; or refuses, with why, when none exists. The Owner of the Resource is told, and asked nothing (DEC-ED-60).',
      buttons: [
        { label: OPEN_IN_CONTEXT.label, opens: 'The page of the Resource, with the Request in a floating window over it (FR-CV-09)' },
        { ...ACCEPT, opens: 'Decides in the floating window: a list is added or opened to its writer' },
        { ...REFUSE, opens: 'Decides in the floating window, after a reason, which is needed for a refusal: no list comes' },
      ],
      states: ['waiting', 'accepted', 'refused', 'listed'],
      done: 'The decision is its reply (MSG-CNV-05), which notifies its writer. Once a Resource that lists the Entity is there for its writer, while it waits or once accepted, Data Hub closes it itself (MSG-RES-13); until then the field stays out of the run, not covered.',
    },
    example: {
      writer: 'An Claes',
      subject: 'Credit leads',
      field: 'office_id',
      identity: 'office.officeId',
      entity: 'office',
      text: 'The EDA of Credit leads needs a list of office to match office_id against: a resource with one row per office.officeId. I see none. Can one be added to a collection, or opened to me?',
    },
  },
  {
    id: 'MSG-RES-13',
    title: 'A list asked for is there',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['writer'],
    when: 'A Resource that lists the Entity a Request asked a list of (MSG-RES-12) is there for its writer, while it waits or once it was accepted: Data Hub finds it when its writer opens their Messages, or reads the lists of Relationships hold (DEC-ED-60).',
    per: 'One per Request: its last reply, which closes it.',
    status: 'Implemented',
    sources: ['FR-ED-26', 'DEC-ED-60'],
    parameters: [
      { name: 'field', type: 'name', about: 'The field of the Resource that Relationships hold matches against a list' },
      { name: 'identity', type: 'name', about: 'What the field is mapped to, as entity.identifier' },
      { name: 'entity', type: 'name', about: 'The Entity of that identity' },
      { name: 'list', type: 'name', about: 'The Display Name of a Resource that lists it, which its writer sees' },
    ],
    text: {
      nl: {
        plain: 'Er is een lijst van {entity} voor je: {list}. Relationships hold kan {field} van {subject} er nu mee vergelijken.',
        rich: lines(
          '**Er is een lijst van `{entity}` voor je**',
          '',
          '{list} heeft één rij per `{identity}`. Data Hub sloot je aanvraag daarmee.',
          '',
          '`{field}` van {subject} loopt mee met Opnieuw uitvoeren op Relationships hold.',
        ),
      },
      en: {
        plain: 'A list of {entity} is there for you: {list}. Relationships hold can now match {field} of {subject} against it.',
        rich: lines(
          '**A list of `{entity}` is there for you**',
          '',
          '{list} has one row per `{identity}`. Data Hub closed your request with it.',
          '',
          '`{field}` of {subject} runs with Run again on Relationships hold.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: '3.1.1', title: 'Entities and relations' },
      why: 'A list of an Entity is a Resource whose rows are that Entity, which a field relates to; the card explains Entities and the relations between them.',
    },
    action: {
      asks: 'nothing',
      what: 'It tells who sent the Request that a list is there; the field runs on Relationships hold with Run again.',
      buttons: [OPEN_IN_CONTEXT],
      done: 'When it is read.',
    },
    example: {
      subject: 'Credit leads',
      field: 'office_id',
      identity: 'office.officeId',
      entity: 'office',
      list: 'Offices',
    },
  },
  {
    id: 'MSG-RES-14',
    title: 'Notes removed as their field left',
    kind: 'dataHub',
    subjects: ['resource'],
    from: 'dataHub',
    to: ['owner'],
    when: 'An Artifact Set leaves a Resource in a Collection without a field that a condition of one of its Notes in force names, and Data Hub removes those Notes (DEC-UX-425, FR-RC-54).',
    per: 'One per Resource and Artifact Set that removed Notes; it names every Note removed.',
    status: 'Implemented',
    sources: ['FR-RC-54', 'DEC-UX-425'],
    parameters: [
      { name: 'run', type: 'date', about: 'The day of the run of the Source Job' },
      { name: 'count', type: 'count', about: 'How many Notes Data Hub removed' },
      { name: 'notes', type: 'list', about: 'Every Note removed, with the fields of its conditions that left', item: NOTE_GONE },
    ],
    text: {
      nl: {
        plain: 'Data Hub verwijderde {count, plural, one {een note} other {# notes}} van {subject}, omdat de resource een veld van {count, plural, one {haar voorwaarden} other {hun voorwaarden}} verloor: {notes}',
        rich: lines(
          '**Data Hub verwijderde {count, plural, one {een note} other {# notes}} van {subject}**',
          '',
          'Bij de dbt-run van {run} had de resource geen veld meer dat een voorwaarde van {count, plural, one {deze note} other {deze notes}} noemt:',
          '',
          '{notes}',
          '',
          'Een verwijderde note blijft in de geschiedenis, met haar code, die voorgoed bezet blijft; ze wordt nooit opnieuw geopend. Geldt een note nog, bijvoorbeeld voor een veld dat hernoemd werd? Schrijf ze dan opnieuw.',
        ),
      },
      en: {
        plain: 'Data Hub removed {count, plural, one {a note} other {# notes}} of {subject}, as a field of {count, plural, one {its conditions} other {their conditions}} left the resource: {notes}',
        rich: lines(
          '**Data Hub removed {count, plural, one {a note} other {# notes}} of {subject}**',
          '',
          'At the dbt run of {run}, the resource no longer had a field that a condition of {count, plural, one {this note} other {these notes}} names:',
          '',
          '{notes}',
          '',
          'A removed note stays in the history, with its code, which stays taken for good; it is never opened again. Does a note still hold, for instance on a field that was renamed? Then write it anew.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: 'K5.3', title: 'The Known Gaps of a Resource' },
      why: 'The Notes took the place of the Known Gaps (DEC-RC-42): the card explains why what is known about the rows of a Resource is written down, and where it shows.',
    },
    action: {
      asks: 'nothing',
      what: 'It tells the Owner Unit which Notes Data Hub removed and why; a Note that still holds is written anew (DEC-UX-425).',
      buttons: [OPEN_RESOURCE],
      done: 'When it is read; a removed Note is never opened again.',
    },
    example: {
      subject: 'Weekly lead volume',
      run: '2026-12-05',
      count: 1,
      notes: [{ code: 'GAP-142', title: 'No source for fair leads before 2025.', fields: 'lead_source' }],
    },
  },

  // Lenses
  {
    id: 'MSG-LEN-01',
    title: 'Request to accept a very large Lens',
    kind: 'request',
    subjects: ['lens'],
    from: 'user',
    to: ['dataTeam'],
    when: 'The author of a Lens that reads more than 1 GB in one run sends it to the Data Team with "Send to the data team" (FR-LE-09).',
    status: 'Implemented',
    sources: ['FR-LE-08', 'FR-LE-09', 'FR-CV-08', 'DEC-LE-05'],
    parameters: [...SIZE, ...PARTITIONS, { name: 'smaller', type: 'size', about: 'What one run reads at most with a default for From, when Data Hub can tell', optional: true }],
    text: {
      nl: {
        plain: lines('{writer} vraagt het datateam de lens {subject} te aanvaarden: één run leest {reads}, boven {threshold}.', '“{text}”'),
        rich: lines(
          '**{writer} vraagt het datateam de lens {subject} te aanvaarden**',
          '',
          '> {text}',
          '',
          '- Eén run leest **{reads}**: zeer groot, boven {threshold}',
          '- Hij leest {partitions} van de {partitionsTotal} partities',
          '- Met een standaardwaarde voor From hoogstens {smaller}',
          '',
          'Tot het datateam beslist, ziet alleen {writer} de lens, en past niemand hem aan.',
        ),
      },
      en: {
        plain: lines('{writer} asks the data team to accept the lens {subject}: one run reads {reads}, above {threshold}.', '“{text}”'),
        rich: lines(
          '**{writer} asks the data team to accept the lens {subject}**',
          '',
          '> {text}',
          '',
          '- One run reads **{reads}**: very large, above {threshold}',
          '- It reads {partitions} of {partitionsTotal} partitions',
          '- With a default for From, at most {smaller}',
          '',
          'Until the data team decides, only {writer} sees the lens, and nobody changes it.',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'Its author writes why the Lens needs to read this much; the facts beneath come from Data Hub.' },
    action: {
      asks: 'decide',
      of: ['dataTeam'],
      what: 'A member of the Data Team decides in context, with the size check of the Lens in view: Accept publishes it, Refuse needs a reason. Until then the Lens is frozen (DEC-LE-05).',
      buttons: [OPEN_IN_CONTEXT, ACCEPT, REFUSE],
      states: ['waiting', 'accepted', 'refused', 'withdrawn'],
      done: 'The decision is its reply (MSG-CNV-05), which notifies its writer. It waits until the Data Team decides (DEC-LE-15), or until the Lens is deleted, which withdraws it (FR-LE-18).',
    },
    example: {
      writer: 'Mia Peeters',
      subjectKind: 'lens',
      subject: 'Leads per source, all weeks',
      text: 'Please accept this lens. For the yearly review with KBC; it runs once a month.',
      reads: 6_200_000_000,
      threshold: 1_000_000_000,
      partitions: 312,
      partitionsTotal: 312,
      smaller: 840_000_000,
    },
  },
  {
    id: 'MSG-LEN-02',
    title: 'A Lens grew into large',
    kind: 'dataHub',
    subjects: ['lens'],
    from: 'dataHub',
    to: ['author'],
    when: 'A run of a Lens reads more than 100 MB, while it was made in the range below.',
    status: 'Implemented',
    sources: ['FR-LE-10', 'FR-LE-08', 'FR-SR-40'],
    parameters: [...SIZE, { name: 'column', type: 'name', about: 'The partition column, when a filter on it would make the Lens read less (FR-SR-40)', optional: true }],
    text: {
      nl: {
        plain: 'De lens {subject} is groot geworden: één run leest nu {reads}, boven {threshold}. Hij blijft draaien.',
        rich: lines(
          '**De lens {subject} is groot geworden**',
          '',
          'Eén run leest nu **{reads}**, boven {threshold}, meer dan toen hij gemaakt werd. Hij blijft draaien zoals hij is, en er wordt niets van je gevraagd.',
          '',
          'Een filter op `{column}`, de partitiekolom, laat hem minder lezen.',
        ),
      },
      en: {
        plain: 'The lens {subject} grew into large: one run now reads {reads}, above {threshold}. It keeps running.',
        rich: lines(
          '**The lens {subject} grew into large**',
          '',
          'One run now reads **{reads}**, above {threshold}, more than when it was made. It keeps running as it is, and nothing is asked of you.',
          '',
          'A filter on `{column}`, the partition column, would make it read less.',
        ),
      },
    },
    learningCard: SIZE_CARD,
    action: {
      asks: 'nothing',
      what: 'Its author can make it read less, but need not.',
      buttons: [{ label: { nl: 'Lens openen', en: 'Open the lens' }, opens: 'The page of the Lens, where its Owner Unit edits it' }],
      done: 'When it is read.',
    },
    example: { subject: 'Leads per source name', reads: 240_000_000, threshold: 100_000_000, column: 'lead_week' },
  },
  {
    id: 'MSG-LEN-03',
    title: 'A Lens grew into very large',
    kind: 'request',
    subjects: ['lens'],
    from: 'dataHub',
    to: ['dataTeam', 'owner'],
    when: 'A run of a Lens reads more than 1 GB, while it was made or last accepted in a range below. Data Hub sends the Request itself (FR-CV-08), and the Lens stops until it is accepted again (DEC-LE-11).',
    status: 'Implemented',
    sources: ['FR-LE-10', 'FR-CV-08', 'DEC-LE-11'],
    parameters: [...SIZE, ...PARTITIONS],
    text: {
      nl: {
        plain: 'De lens {subject} is zeer groot geworden: één run leest nu {reads}, boven {threshold}. Hij draait niet meer tot het datateam hem opnieuw aanvaardt.',
        rich: lines(
          '**De lens {subject} is zeer groot geworden**',
          '',
          'Eén run leest nu **{reads}**, boven {threshold}: meer dan in het bereik waarin hij gemaakt of laatst aanvaard werd. Hij draait niet meer tot het datateam hem opnieuw aanvaardt.',
          '',
          '- Hij leest {partitions} van de {partitionsTotal} partities',
        ),
      },
      en: {
        plain: 'The lens {subject} grew into very large: one run now reads {reads}, above {threshold}. It does not run until the data team accepts it again.',
        rich: lines(
          '**The lens {subject} grew into very large**',
          '',
          'One run now reads **{reads}**, above {threshold}: more than in the range it was made or last accepted in. It does not run until the data team accepts it again.',
          '',
          '- It reads {partitions} of {partitionsTotal} partitions',
        ),
      },
    },
    learningCard: SIZE_CARD,
    action: {
      asks: 'decide',
      of: ['dataTeam'],
      what: 'As for a Request by its author (MSG-LEN-01): the Data Team accepts or refuses it in context. Meanwhile the Lens does not run (DEC-LE-11).',
      buttons: [OPEN_IN_CONTEXT, ACCEPT, REFUSE],
      states: ['waiting', 'accepted', 'refused', 'withdrawn'],
      done: 'The decision is its reply (MSG-CNV-05), which notifies the author of the Lens.',
    },
    example: { subject: 'Leads per source name', reads: 1_400_000_000, threshold: 1_000_000_000, partitions: 104, partitionsTotal: 104 },
  },
  {
    id: 'MSG-LEN-04',
    title: 'A Lens on your Resource became public',
    kind: 'dataHub',
    subjects: ['lens'],
    from: 'dataHub',
    to: ['resourceOwners'],
    when: 'A Lens is made public (FR-LN-04). Before that, there is no Message.',
    per: 'One per Resource beneath the Lens, to its Owner.',
    status: 'Proposed',
    sources: ['FR-LN-04', 'DEC-LE-09'],
    parameters: [{ name: 'resource', type: 'object', about: 'The Resource of the receiver that the Lens builds on' }],
    text: {
      nl: {
        plain: 'De lens {subject} is nu publiek. Hij steunt op je resource {resource}.',
        rich: lines(
          '**De lens {subject} is nu publiek**',
          '',
          'Hij steunt op {resource}, waarvan jouw team owner is: iedereen die de lens mag zien, leest die data nu via hem. Er wordt niets van je gevraagd; een vraag of opmerking over de lens hoort in zijn berichten.',
        ),
      },
      en: {
        plain: 'The lens {subject} is now public. It builds on your resource {resource}.',
        rich: lines(
          '**The lens {subject} is now public**',
          '',
          'It builds on {resource}, which your team owns: everyone who may see the lens now reads that data through it. Nothing is asked of you; a question or a remark about the lens goes in its messages.',
        ),
      },
    },
    learningCard: {
      fit: 'proposed',
      card: { number: '4.5.1', title: 'Who consumes outside your domain' },
      why: 'A public Lens brings the data of the Resource to people outside the domain of its Owner.',
    },
    action: {
      asks: 'nothing',
      what: 'The Owner of the Resource now knows who reads its data, and can ask or remark on the Lens.',
      buttons: [{ label: { nl: 'Lens openen', en: 'Open the lens' }, opens: 'The page of the Lens' }],
      done: 'When it is read.',
    },
    example: { subject: 'Credit funnel by region', resource: 'Weekly lead volume' },
  },

  {
    id: 'MSG-LEN-05',
    title: 'A Lens is Broken',
    kind: 'dataHub',
    subjects: ['lens'],
    from: 'dataHub',
    to: ['owner'],
    when: 'A Lens reads a Resource or a column that no longer exists: Data Hub finds it after a new Current Version, in its daily check, or when a run fails (FR-SR-52).',
    per: 'One per Lens, however much of what it reads is missing; what goes missing later joins it.',
    status: 'Implemented',
    sources: ['DEC-DH-67', 'FR-LE-17', 'FR-SR-52'],
    parameters: [...BROKEN],
    text: {
      nl: {
        plain: 'De lens {subject} werkt niet meer. Bestaat niet meer: {missing}. Hij werkt weer vanzelf zodra dat terug is.',
        rich: lines(
          '**De lens {subject} werkt niet meer**',
          '',
          'Sinds {since} {count, plural, one {bestaat dit} other {bestaan deze}} niet meer:',
          '',
          '{missing}',
          '',
          'Niemand kan de lens nog laten draaien, en overal waar hij staat, draagt hij een rode stip. Rapporten met deze lens werken ook niet meer. Komt wat ontbreekt terug, dan werkt hij weer vanzelf en hoor je het hier. Komt het niet terug, pas dan de query van de lens aan.',
        ),
      },
      en: {
        plain: 'The lens {subject} is broken. No longer there: {missing}. It works again by itself when that comes back.',
        rich: lines(
          '**The lens {subject} is broken**',
          '',
          'Since {since}, {count, plural, one {this no longer exists} other {these no longer exist}}:',
          '',
          '{missing}',
          '',
          'Nobody can run the lens now, and wherever it is listed, it carries a red dot. Reports with this lens are broken too. If what is missing comes back, it works again by itself and you hear it here. If it does not, change the query of the lens.',
        ),
      },
    },
    learningCard: BROKEN_CARD,
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'The Owner Unit repairs the Lens from its query (DEC-LE-04), or asks the Data Team whether what is missing comes back. Nothing is needed when it does.',
      buttons: [
        { label: { nl: 'Lens openen', en: 'Open the lens' }, opens: 'The page of the Lens, with what is missing on top' },
        { label: { nl: 'Query openen', en: 'Open its query' }, opens: 'Query, with the query the Lens is made from', for: ['owner'] },
      ],
      states: BROKEN_STATES,
      done: 'When the Lens runs again, because what was missing exists again or its query changed it, Data Hub closes the Message itself: it shows since when the Lens works, and that notifies its Owner Unit.',
    },
    example: { subject: 'Leads per source name', since: '2026-10-28', count: 1, missing: [{ kind: 'column', resource: 'Weekly lead volume', column: 'lead_channel' }] },
  },

  {
    id: 'MSG-LEN-06',
    title: 'A Lens was deleted',
    kind: 'dataHub',
    subjects: ['lens'],
    from: 'dataHub',
    to: ['lensUsers'],
    when: 'Its Owner Unit or the Data Team deletes a Lens, with Delete on its Edit (FR-LE-18).',
    per: 'One per Lens, for everyone who ran it in the 30 days before, also from Excel; never who deleted it.',
    status: 'Implemented',
    sources: ['FR-LE-18', 'DEC-LE-21'],
    parameters: [
      { name: 'actor', type: 'person', about: 'Who deleted it' },
      { name: 'reason', type: 'text', about: 'Why, as they wrote it', optional: true },
    ],
    text: {
      nl: {
        plain: lines('{actor} verwijderde de lens {subject}. Hij draait niet meer, ook niet in Excel.', '“{reason}”'),
        rich: lines(
          '**{actor} verwijderde de lens {subject}**',
          '',
          '> {reason}',
          '',
          'Hij draait niet meer, ook niet in Excel, en staat nergens meer. Zijn runs en de berichten erop blijven bewaard. Zoek een andere lens die je vraag beantwoordt, of schrijf je eigen query.',
        ),
      },
      en: {
        plain: lines('{actor} deleted the lens {subject}. It no longer runs, also not in Excel.', '“{reason}”'),
        rich: lines(
          '**{actor} deleted the lens {subject}**',
          '',
          '> {reason}',
          '',
          'It no longer runs, also not in Excel, and is listed nowhere. Its runs and the messages on it are kept. Look for another lens that answers your question, or write your own query.',
        ),
      },
    },
    learningCard: { fit: 'named', card: { number: 'K5.8', title: 'A Lens or your own query' }, why: 'Who used the Lens needs another way to their answer: finding a Lens that answers the question, or writing their own query (DEC-LR-35).' },
    action: {
      asks: 'nothing',
      what: 'Who used it looks for another Lens that answers their question, or writes their own query; an Excel that read it gets no data from it any more.',
      buttons: [{ label: { nl: 'Collectie openen', en: 'Open the collection' }, opens: 'The Collection the Lens was in' }],
      done: 'When it is read.',
    },
    example: { subject: 'Leads per source name', actor: 'Mia Peeters', reason: 'Replaced by the lens Leads per source, week by week.' },
  },

  // Queries
  // An Excel key, made on My page: only its User sees the Messages about it (FR-PL-03, DEC-DH-79).
  {
    id: 'MSG-KEY-01',
    title: 'An Excel key expires within a month',
    kind: 'dataHub',
    subjects: ['excelKey'],
    from: 'dataHub',
    to: ['author'],
    when: 'An Excel key that is not revoked expires within a month; Data Hub looks once a day. Replaced on 2026-12-02 by MSG-KEY-03, one Message a month for every key that ends (DEC-CH-07).',
    per: 'One per key.',
    status: 'Withdrawn',
    sources: ['FR-PL-03', 'DEC-DH-79', 'DEC-CH-07'],
    parameters: [{ name: 'expires', type: 'date', about: 'The day the key stops' }],
    text: {
      nl: {
        plain: 'Je Excel key {subject} vervalt op {expires}. Maak op My page een nieuwe en zet die in Excel.',
        rich: lines(
          '**Je Excel key {subject} vervalt op {expires}**',
          '',
          'Daarna haalt Excel er geen gegevens meer mee op. Maak op My page een nieuwe key en zet die in Excel in de plaats van deze.',
        ),
      },
      en: {
        plain: 'Your Excel key {subject} expires on {expires}. Make a new one on My page and put it in Excel.',
        rich: lines(
          '**Your Excel key {subject} expires on {expires}**',
          '',
          'After that, Excel no longer gets data with it. Make a new key on My page and put it in Excel in the place of this one.',
        ),
      },
    },
    learningCard: { fit: 'named', card: { number: 'K5.9', title: 'A Lens in Excel' }, why: 'The Message is about the key with which Excel gets the result of a Lens: the Excel key, Power Query and refreshing (DEC-CH-03, DEC-LR-35).' },
    action: {
      asks: 'nothing',
      what: 'Its User can make a new key on My page and put it in Excel, before this one stops.',
      buttons: [{ label: { nl: 'My page openen', en: 'Open My page' }, opens: 'My page, at its Excel keys' }],
      done: 'When it is read; the key stops on its day whatever happens.',
    },
    example: { subject: 'Excel on my laptop', expires: '2027-10-31' },
  },
  {
    id: 'MSG-KEY-02',
    title: 'The Data Team revoked an Excel key',
    kind: 'dataHub',
    subjects: ['excelKey'],
    from: 'dataHub',
    to: ['author'],
    when: 'Someone of the Data Team revokes the Excel key of another User, in Admin.',
    per: 'One per key.',
    status: 'Implemented',
    sources: ['FR-PL-03', 'DEC-DH-79'],
    parameters: [{ name: 'actor', type: 'person', about: 'Who of the Data Team revoked it' }],
    text: {
      nl: {
        plain: '{actor} van het Data Team trok je Excel key {subject} in. Excel haalt er geen gegevens meer mee op.',
        rich: lines(
          '**{actor} van het Data Team trok je Excel key {subject} in**',
          '',
          'Excel haalt er vanaf nu geen gegevens meer mee op. Heb je hem nog nodig, maak dan een nieuwe op de pagina van zijn Lens, met Open in Excel, of vraag {actor} waarom.',
        ),
      },
      en: {
        plain: '{actor} of the Data Team revoked your Excel key {subject}. Excel no longer gets data with it.',
        rich: lines(
          '**{actor} of the Data Team revoked your Excel key {subject}**',
          '',
          'From now on, Excel gets no data with it. If you still need it, make a new one on the page of its Lens, with Open in Excel, or ask {actor} why.',
        ),
      },
    },
    learningCard: { fit: 'named', card: { number: 'K5.9', title: 'A Lens in Excel' }, why: 'The Message is about the key with which Excel gets the result of a Lens: the Excel key, Power Query and refreshing (DEC-CH-03, DEC-LR-35).' },
    action: {
      asks: 'nothing',
      what: 'Its User makes a new key on the page of its Lens, with Open in Excel, if they still need one.',
      buttons: [{ label: { nl: 'My page openen', en: 'Open My page' }, opens: 'My page, at its Excel keys' }],
      done: 'When it is read.',
    },
    example: { subject: 'Sales dashboard, shared drive', actor: 'Dirk Vos' },
  },
  {
    id: 'MSG-KEY-03',
    title: 'Excel keys end soon',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['author'],
    when: 'In the first days of a month, a User has Excel keys that are not stopped and end before the end of the next month; Data Hub looks once a day and lists each key once.',
    per: 'One per User and month in which a key of theirs ends; only that User sees it.',
    status: 'Implemented',
    sources: ['FR-PL-03', 'DEC-CH-07', 'OP-UX-144'],
    parameters: [
      { name: 'count', type: 'count', about: 'How many of their keys end' },
      { name: 'keys', type: 'list', about: 'Each key that ends: its workbook, its Lens and its last day', item: KEY_ENDING },
    ],
    text: {
      nl: {
        plain: '{count, plural, one {Je Excel key eindigt binnenkort} other {# Excel keys van je eindigen binnenkort}}: {keys}. Maak een nieuwe op de pagina van de Lens, met Open in Excel.',
        rich: lines(
          '**{count, plural, one {Je Excel key eindigt binnenkort} other {# Excel keys van je eindigen binnenkort}}**',
          '',
          '{keys}',
          '',
          'Daarna haalt dat werkboek geen gegevens meer op. Maak op de pagina van de Lens een nieuwe key, met Open in Excel, en zet die in het werkboek in de plaats van de oude.',
        ),
      },
      en: {
        plain: '{count, plural, one {Your Excel key ends soon} other {# of your Excel keys end soon}}: {keys}. Make a new one on the page of the Lens, with Open in Excel.',
        rich: lines(
          '**{count, plural, one {Your Excel key ends soon} other {# of your Excel keys end soon}}**',
          '',
          '{keys}',
          '',
          'After that, the workbook gets no more data. Make a new key on the page of the Lens, with Open in Excel, and put it in the workbook in the place of the old one.',
        ),
      },
    },
    learningCard: { fit: 'named', card: { number: 'K5.9', title: 'A Lens in Excel' }, why: 'The Message is about the keys with which Excel gets the result of a Lens: the Excel key, OData and refreshing (DEC-CH-03, DEC-LR-35).' },
    action: {
      asks: 'nothing',
      what: 'Its User makes a new key on the page of each Lens, with Open in Excel, and puts it in its workbook, before the old one ends.',
      buttons: [{ label: { nl: 'Mijn Excel keys', en: 'My Excel keys' }, opens: 'My page, at its Excel keys' }],
      done: 'When it is read; each key stops on its day whatever happens.',
    },
    example: {
      subject: 'An Claes',
      count: 2,
      keys: [
        { name: 'Q4 review.xlsx', scope: 'lens', lens: 'Leads per source name', ends: '2027-10-31' },
        { name: 'Old laptop', scope: 'every', ends: '2027-11-12' },
      ],
    },
  },
  // A User: what Data Hub tells about their Permission group (FR-PL-12, EC-PL-03), and the Data Team of a new User (FR-PL-16).
  {
    id: 'MSG-USR-01',
    title: 'A User was moved to another Permission group',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['author'],
    when: 'The Data Team moves a User to another Permission group on Users, in Admin, or deletes their Permission group, whose Users go to the group chosen. A change of the Permissions of their whole group sends none: the Data Team announces it itself.',
    per: 'One per User and move; only that User sees it.',
    status: 'Implemented',
    sources: ['FR-PL-12', 'DEC-UX-192', 'TR-PL-07'],
    parameters: [
      { name: 'actor', type: 'person', about: 'Who of the Data Team moved them, or deleted their Permission group' },
      { name: 'from', type: 'name', about: 'The Permission group they were in' },
      { name: 'to', type: 'name', about: 'The Permission group they are in now' },
      { name: 'deleted', type: 'choice', about: 'Whether their Permission group was deleted', values: ['yes', 'no'] },
      { name: 'gained', type: 'count', about: 'How many things they can do now that they could not before', optional: true },
      { name: 'gains', type: 'list', about: 'What they can do now that they could not before, a line each as identity writes it', optional: true, item: CHANGE_LINE },
      { name: 'lost', type: 'count', about: 'How many things they can no longer do', optional: true },
      { name: 'losses', type: 'list', about: 'What they can no longer do, a line each as identity writes it', optional: true, item: CHANGE_LINE },
    ],
    text: {
      nl: {
        plain: lines(
          '{deleted, select, yes {Je Permission group {from} werd verwijderd: {actor} van het Data Team zette je in {to}.} other {{actor} van het Data Team zette je in de Permission group {to}; je zat in {from}.}}',
          'Je kan nu ook: {gains}.',
          'Je kan niet meer: {losses}.',
        ),
        rich: lines(
          '**{deleted, select, yes {Je Permission group {from} werd verwijderd} other {Je zit nu in de Permission group {to}}}**',
          '',
          '{deleted, select, yes {{actor} van het Data Team verwijderde {from} en zette je in {to}.} other {{actor} van het Data Team zette je erin; je zat in {from}.}} Je Owner Units blijven dezelfde. Het geldt binnen 15 minuten, in de webapp, in Claude en in Excel.',
          '',
          '{gained, plural, one {Dit kan je nu ook:} other {Deze # dingen kan je nu ook:}}',
          '{gains}',
          '',
          '{lost, plural, one {Dit kan je niet meer:} other {Deze # dingen kan je niet meer:}}',
          '{losses}',
        ),
      },
      en: {
        plain: lines(
          '{deleted, select, yes {Your Permission group {from} was deleted: {actor} of the Data Team put you in {to}.} other {{actor} of the Data Team put you in the Permission group {to}; you were in {from}.}}',
          'You can now also: {gains}.',
          'You can no longer: {losses}.',
        ),
        rich: lines(
          '**{deleted, select, yes {Your Permission group {from} was deleted} other {You are now in the Permission group {to}}}**',
          '',
          '{deleted, select, yes {{actor} of the Data Team deleted {from} and put you in {to}.} other {{actor} of the Data Team put you in it; you were in {from}.}} Your Owner Units stay the same. It takes effect within 15 minutes, in the web app, in Claude and in Excel.',
          '',
          '{gained, plural, one {You can now also do this:} other {You can now also do these # things:}}',
          '{gains}',
          '',
          '{lost, plural, one {You can no longer do this:} other {You can no longer do these # things:}}',
          '{losses}',
        ),
      },
    },
    learningCard: PERMISSIONS_CARD,
    action: {
      asks: 'nothing',
      what: 'The User reads what changed for them; whoever needs another Permission group asks the Data Team.',
      buttons: [{ label: { nl: 'My page openen', en: 'Open My page' }, opens: 'My page' }],
      done: 'When it is read.',
    },
    example: {
      subject: 'An Claes',
      actor: 'Dirk Vos',
      from: 'Lens user',
      to: 'Business analyst',
      deleted: 'no',
      gained: 2,
      gains: [{ line: 'Make and run queries, in Query and through Claude' }, { line: 'Make a query a Lens, in a Collection of your Owner Units' }],
    },
  },
  {
    id: 'MSG-USR-02',
    title: 'A member of the Data Team got Admin back',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'No User of Admin can still sign in, for example after leaving, and a member of `datahub-datateam@` signs in: they get Admin, so that the Role Group stays a way back in.',
    per: 'One per User who gets Admin back this way.',
    status: 'Implemented',
    sources: ['EC-PL-03', 'FR-PL-08'],
    parameters: [],
    text: {
      nl: {
        plain: '{subject} kreeg de Permission group Admin terug: geen enkele User van Admin kon nog aanmelden.',
        rich: lines(
          '**{subject} kreeg de Permission group Admin terug**',
          '',
          'Geen enkele User van Admin kon nog aanmelden, bijvoorbeeld na een vertrek. Toen {subject}, lid van `datahub-datateam@`, aanmeldde, kreeg die Admin, zodat iemand Data Hub kan beheren. Kijk op Users, in Admin, wie Admin hoort te hebben.',
        ),
      },
      en: {
        plain: '{subject} got the Permission group Admin back: no User of Admin could still sign in.',
        rich: lines(
          '**{subject} got the Permission group Admin back**',
          '',
          'No User of Admin could still sign in, for example after leaving. When {subject}, a member of `datahub-datateam@`, signed in, they got Admin, so that someone can manage Data Hub. Check on Users, in Admin, who should have Admin.',
        ),
      },
    },
    learningCard: PERMISSIONS_CARD,
    action: {
      asks: 'nothing',
      what: 'The Data Team checks on Users, in Admin, who should have Admin; the User keeps it until someone moves them.',
      buttons: [{ label: { nl: 'Users openen', en: 'Open Users' }, opens: 'Users, in Admin, with the User opened', for: ['dataTeam'] }],
      done: 'When it is read.',
    },
    example: { subject: 'Dirk Vos' },
  },
  {
    id: 'MSG-USR-03',
    title: 'A new User signed in for the first time',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['dataTeam'],
    when: 'Someone signs in to Data Hub for the first time, in the web app, through Claude or for Excel: Data Hub makes them a User, in the default Permission group (FR-PL-04).',
    per: 'One per new User. The new User does not see it: it is for who manages Users.',
    status: 'Implemented',
    sources: ['FR-PL-16', 'FR-PL-04'],
    parameters: [
      { name: 'email', type: 'name', about: 'Their Google address' },
      { name: 'group', type: 'name', about: 'The Permission group they got: the default when they signed in' },
    ],
    text: {
      nl: {
        plain: '{subject} ({email}) meldde voor het eerst aan bij Data Hub en kreeg de Permission group {group}.',
        rich: lines(
          '**{subject} meldde voor het eerst aan bij Data Hub**',
          '',
          '{subject} ({email}) is nu een User, in {group}, de standaard Permission group. Kijk op Users, in Admin, of die past, en kies er een andere als {subject} meer of minder nodig heeft.',
        ),
      },
      en: {
        plain: '{subject} ({email}) signed in to Data Hub for the first time and got the Permission group {group}.',
        rich: lines(
          '**{subject} signed in to Data Hub for the first time**',
          '',
          '{subject} ({email}) is now a User, in {group}, the default Permission group. Check on Users, in Admin, whether it fits, and choose another if {subject} needs more or less.',
        ),
      },
    },
    learningCard: PERMISSIONS_CARD,
    action: {
      asks: 'nothing',
      what: 'The Data Team checks on Users, in Admin, whether the default Permission group fits the new User, and moves them if not (FR-PL-07).',
      buttons: [{ label: { nl: 'Users openen', en: 'Open Users' }, opens: 'Users, in Admin, with the User opened', for: ['dataTeam'] }],
      done: 'When it is read.',
    },
    example: { subject: 'An Claes', email: 'an.claes@immoscoop.be', group: 'Lens user' },
  },
  {
    id: 'MSG-QRY-01',
    title: 'Request to run a very large query',
    kind: 'request',
    subjects: ['query'],
    from: 'user',
    to: ['dataTeam'],
    when: 'The Pre-flight of a query, or a preview, reads more than 1 GB, and the User sends it to the Data Team (DEC-SR-29).',
    status: 'Implemented',
    sources: ['DEC-SR-29', 'DEC-SR-36', 'FR-SR-37', 'FR-CV-08'],
    parameters: [...SIZE],
    text: {
      nl: {
        plain: lines('{writer} vraagt het datateam de query {subject} te laten draaien: hij leest {reads}, boven {threshold}.', '“{text}”'),
        rich: lines(
          '**{writer} vraagt het datateam de query {subject} te laten draaien**',
          '',
          '> {text}',
          '',
          '- Hij leest **{reads}**: zeer groot, boven {threshold}',
        ),
      },
      en: {
        plain: lines('{writer} asks the data team to run the query {subject}: it reads {reads}, above {threshold}.', '“{text}”'),
        rich: lines(
          '**{writer} asks the data team to run the query {subject}**',
          '',
          '> {text}',
          '',
          '- It reads **{reads}**: very large, above {threshold}',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'The User writes why the query needs to read this much; the facts beneath come from Data Hub.' },
    action: {
      asks: 'decide',
      of: ['dataTeam'],
      what: 'A member of the Data Team decides in context, with the SQL and its Pre-flight in view; Refuse needs a reason. Accepting lets its writer run that query above the limit, also after its SQL changes (DEC-SR-36). The User sends it from the bar of the Pre-flight, with an optional word (DEC-UX-116).',
      buttons: [
        { label: OPEN_IN_CONTEXT.label, opens: 'Query, with the query and its Pre-flight, and the Request in a floating window over it (FR-CV-09)' },
        ACCEPT,
        REFUSE,
      ],
      states: ['waiting', 'accepted', 'refused'],
      done: 'The decision is its reply (MSG-CNV-05), which notifies its writer.',
    },
    example: {
      writer: 'Karel Leys',
      subjectKind: 'query',
      subject: 'Partner leads since 2019',
      text: 'For the five-year review of the partner deal; it runs once.',
      reads: 4_800_000_000,
      threshold: 1_000_000_000,
    },
  },
  {
    id: 'MSG-QRY-02',
    title: 'A query is Broken',
    kind: 'dataHub',
    subjects: ['query'],
    from: 'dataHub',
    to: ['owner'],
    when: 'A query reads a Resource or a column that no longer exists: Data Hub finds it after a new Current Version, in its daily check, or when a run fails (FR-SR-52).',
    per: 'One per query, however much of what it reads is missing; what goes missing later joins it.',
    status: 'Implemented',
    sources: ['DEC-DH-67', 'FR-SR-53', 'FR-SR-52'],
    parameters: [...BROKEN],
    text: {
      nl: {
        plain: 'Je query {subject} werkt niet meer. Bestaat niet meer: {missing}. Hij werkt weer vanzelf zodra dat terug is.',
        rich: lines(
          '**Je query {subject} werkt niet meer**',
          '',
          'Sinds {since} {count, plural, one {bestaat dit} other {bestaan deze}} niet meer:',
          '',
          '{missing}',
          '',
          'Hij kan niet meer draaien en draagt een rode stip. Je SQL blijft staan: pas hem aan, of wacht tot wat ontbreekt terug is; dan werkt hij weer vanzelf en hoor je het hier.',
        ),
      },
      en: {
        plain: 'Your query {subject} is broken. No longer there: {missing}. It works again by itself when that comes back.',
        rich: lines(
          '**Your query {subject} is broken**',
          '',
          'Since {since}, {count, plural, one {this no longer exists} other {these no longer exist}}:',
          '',
          '{missing}',
          '',
          'It cannot run now, and it carries a red dot. Your SQL stays: change it, or wait until what is missing comes back; then it works again by itself and you hear it here.',
        ),
      },
    },
    learningCard: BROKEN_CARD,
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'Who made the query changes its SQL, or waits for what is missing to come back. Using other Resources is a new query (DEC-UX-73).',
      buttons: [{ label: { nl: 'Query openen', en: 'Open the query' }, opens: 'Query, with the query and what is missing on top' }],
      states: BROKEN_STATES,
      done: 'When the query runs again, because what was missing exists again or its SQL changed, Data Hub closes the Message itself: it shows since when the query works, and that notifies who made it.',
    },
    example: {
      subject: 'Partner leads in September',
      since: '2026-10-28',
      count: 2,
      missing: [
        { kind: 'column', resource: 'Weekly lead volume', column: 'lead_channel' },
        { kind: 'resource', resource: 'Partner contracts' },
      ],
    },
  },

  {
    id: 'MSG-QRY-03',
    title: 'A Project is shared with you',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['author'],
    when: 'Someone in a Project of Query adds a colleague to it (FR-SR-65).',
    per: 'One per colleague added; only they see it.',
    status: 'Implemented',
    sources: ['FR-SR-65', 'DEC-SR-47', 'DEC-UX-286', 'OP-UX-101'],
    parameters: [
      { name: 'actor', type: 'person', about: 'Who added them' },
      { name: 'project', type: 'name', about: 'The name of the Project' },
      { name: 'queries', type: 'count', about: 'How many queries it holds' },
      { name: 'canRun', type: 'choice', about: 'Whether their Permission group lets them make and run queries', values: ['yes', 'no'] },
    ],
    text: {
      nl: {
        plain: '{actor} deelde het Project {project} met je, met {queries, plural, one {# query} other {# queries}}.',
        rich: lines(
          '**{actor} deelde het Project {project} met je**',
          '',
          'Het telt {queries, plural, one {# query} other {# queries}}. Wie erin zit, opent, wijzigt en draait ze, elk met de eigen rechten. {canRun, select, no {Je Permission group laat je geen queries maken of draaien: je leest ze en hun SQL, maar draait of wijzigt ze niet.} other {}}',
        ),
      },
      en: {
        plain: '{actor} shared the Project {project} with you, with {queries, plural, one {# query} other {# queries}}.',
        rich: lines(
          '**{actor} shared the Project {project} with you**',
          '',
          'It holds {queries, plural, one {# query} other {# queries}}. Everyone in it opens, changes and runs them, each with their own rights. {canRun, select, no {Your Permission group does not let you make or run queries: you read them and their SQL, but do not run or change them.} other {}}',
        ),
      },
    },
    learningCard: { fit: 'proposed', card: { number: 'K5.8', title: 'A Lens or your own query' }, why: 'A query a team keeps coming back to may answer better as a Lens, for everyone.' },
    action: {
      asks: 'nothing',
      what: 'The colleague opens the Project: it is then active, its queries the row on top of Query.',
      buttons: [{ label: { nl: 'Project openen', en: 'Open the Project' }, opens: 'Query, the page of the Project' }],
      done: 'When it is read.',
    },
    example: { subject: 'Karel Leys', actor: 'Maxime Passenier', project: 'Credit leads Q4', queries: 14, canRun: 'yes' },
  },
  {
    id: 'MSG-QRY-04',
    title: 'You were taken out of a Project',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['author'],
    when: 'Someone in a Project of Query takes a colleague out of it; leaving it oneself sends none (FR-SR-65).',
    per: 'One per colleague taken out; only they see it.',
    status: 'Implemented',
    sources: ['FR-SR-65', 'OP-UX-101'],
    parameters: [
      { name: 'actor', type: 'person', about: 'Who took them out' },
      { name: 'project', type: 'name', about: 'The name of the Project' },
    ],
    text: {
      nl: {
        plain: '{actor} haalde je uit het Project {project}. De queries die je maakte, blijven van jou.',
        rich: lines('**{actor} haalde je uit het Project {project}**', '', 'Je ziet het niet meer, en ook niet de queries van anderen erin. De queries die je zelf maakte, blijven van jou, in je historiek.'),
      },
      en: {
        plain: '{actor} took you out of the Project {project}. The queries you made stay yours.',
        rich: lines('**{actor} took you out of the Project {project}**', '', 'You no longer see it, nor the queries of others in it. The queries you made yourself stay yours, in your history.'),
      },
    },
    learningCard: { fit: 'proposed', card: { number: 'K5.8', title: 'A Lens or your own query' }, why: 'A query a team keeps coming back to may answer better as a Lens, for everyone.' },
    action: { asks: 'nothing', what: 'Nothing: whoever needs it again asks someone in it to add them.', buttons: [], done: 'When it is read.' },
    example: { subject: 'Lotte Dewulf', actor: 'An Claes', project: 'Credit leads Q4' },
  },
  {
    id: 'MSG-QRY-05',
    title: 'A Project you are in was deleted',
    kind: 'dataHub',
    subjects: ['user'],
    from: 'dataHub',
    to: ['author'],
    when: 'Someone in a Project of Query deletes it; everyone else in it gets one (FR-SR-66).',
    per: 'One per colleague in the Project, besides who deleted it.',
    status: 'Implemented',
    sources: ['FR-SR-66', 'OP-UX-100'],
    parameters: [
      { name: 'actor', type: 'person', about: 'Who deleted it' },
      { name: 'project', type: 'name', about: 'The name of the Project' },
      { name: 'reason', type: 'text', about: 'Why, as they wrote it', optional: true },
      { name: 'mine', type: 'count', about: 'How many of its queries they made, which stay theirs' },
    ],
    text: {
      nl: {
        plain: '{actor} verwijderde het Project {project}. Je {mine, plural, one {# query blijft} other {# queries blijven}} van jou.',
        rich: lines(
          '**{actor} verwijderde het Project {project}**',
          '',
          '{reason}',
          '',
          '{mine, plural, =0 {Je maakte er zelf geen queries in.} one {De query die je erin maakte, blijft van jou, in je historiek.} other {De # queries die je erin maakte, blijven van jou, in je historiek.}} De queries van anderen zie je niet meer.',
        ),
      },
      en: {
        plain: '{actor} deleted the Project {project}. Your {mine, plural, one {# query stays} other {# queries stay}} yours.',
        rich: lines(
          '**{actor} deleted the Project {project}**',
          '',
          '{reason}',
          '',
          '{mine, plural, =0 {You made no queries in it yourself.} one {The query you made in it stays yours, in your history.} other {The # queries you made in it stay yours, in your history.}} You no longer see the queries of others.',
        ),
      },
    },
    learningCard: { fit: 'proposed', card: { number: 'K5.8', title: 'A Lens or your own query' }, why: 'A query a team keeps coming back to may answer better as a Lens, for everyone.' },
    action: { asks: 'nothing', what: 'Nothing: their own queries are in their history.', buttons: [], done: 'When it is read.' },
    example: { subject: 'Karel Leys', actor: 'An Claes', project: 'Credit leads Q4', reason: 'The review is done; the quarter is closed.', mine: 4 },
  },

  // Reports
  {
    id: 'MSG-RPT-01',
    title: 'A Report is Broken',
    kind: 'dataHub',
    subjects: ['report'],
    from: 'dataHub',
    to: ['owner'],
    when: 'A Lens of a Report becomes Broken (DEC-DH-67).',
    per: 'One per Report, however many of its Lenses are Broken; a Lens that breaks later joins it.',
    status: 'Proposed',
    sources: ['DEC-DH-67', 'FR-SR-52'],
    parameters: [
      { name: 'since', type: 'date', about: 'The day its first Lens broke' },
      { name: 'count', type: 'count', about: 'How many of its Lenses are Broken' },
      {
        name: 'lenses',
        type: 'list',
        about: 'Its Broken Lenses',
        item: {
          fields: [{ name: 'lens', type: 'object', about: 'A Broken Lens of the Report' }],
          text: { nl: { plain: '{lens}', rich: '- {lens}' }, en: { plain: '{lens}', rich: '- {lens}' } },
        },
      },
    ],
    text: {
      nl: {
        plain: 'Het rapport {subject} werkt niet meer. Lenzen die niet meer werken: {lenses}. Het werkt weer vanzelf zodra al zijn lenzen weer werken.',
        rich: lines(
          '**Het rapport {subject} werkt niet meer**',
          '',
          'Sinds {since} {count, plural, one {werkt deze lens} other {werken deze lenzen}} erin niet meer, omdat wat {count, plural, one {hij leest} other {ze lezen}} niet meer bestaat:',
          '',
          '{lenses}',
          '',
          'Overal waar het rapport staat, draagt het een rode stip. Het werkt weer vanzelf zodra al zijn lenzen weer werken, en dan hoor je het hier.',
        ),
      },
      en: {
        plain: 'The report {subject} is broken. Broken lenses in it: {lenses}. It works again by itself when all its lenses work again.',
        rich: lines(
          '**The report {subject} is broken**',
          '',
          'Since {since}, {count, plural, one {this lens} other {these lenses}} in it {count, plural, one {is} other {are}} broken, because what {count, plural, one {it reads} other {they read}} no longer exists:',
          '',
          '{lenses}',
          '',
          'Wherever the report is listed, it carries a red dot. It works again by itself when all its lenses work again, and you hear it here.',
        ),
      },
    },
    learningCard: BROKEN_CARD,
    action: {
      asks: 'act',
      of: ['owner'],
      what: 'The Owner Unit of the Report waits for its Lenses to work again, or takes a Broken Lens out of the Report. Each Lens has its own Message to its own Owner Unit (MSG-LEN-05).',
      buttons: [{ label: { nl: 'Rapport openen', en: 'Open the report' }, opens: 'The page of the Report, with its Broken Lenses marked' }],
      states: BROKEN_STATES,
      done: 'When all its Lenses work again, Data Hub closes the Message itself: it shows since when the Report works, and that notifies its Owner Unit.',
    },
    example: { subject: 'Credit leads, monthly', since: '2026-10-28', count: 1, lenses: [{ lens: 'Leads per source name' }] },
  },
  // Learning Cards: a card coming soon can be asked for (FR-LR-41).
  {
    id: 'MSG-LRN-01',
    title: 'A colleague wants a card',
    kind: 'request',
    subjects: ['learningCard'],
    from: 'user',
    to: ['owner'],
    when: 'A User presses "I want this card" on a Learning Card coming soon: in the Learning Centre, in a pop-out, or in the family of a card (FR-LR-41).',
    per: 'One per card while it is coming soon; a colleague who wants it too joins it, and pressing again changes nothing.',
    status: 'Proposed',
    sources: ['FR-LR-41', 'DEC-LR-33'],
    parameters: [{ name: 'askers', type: 'count', about: 'How many Users want the card so far' }],
    text: {
      nl: {
        plain: '{writer} wil de learning card {subject}, die binnenkort komt ({askers, plural, one {# collega} other {# collega’s}} tot nu toe).',
        rich: lines(
          '**{writer} wil de learning card {subject}**',
          '',
          'Ze komt binnenkort; {askers, plural, one {# collega wil} other {# collega’s willen}} ze tot nu toe.',
          '',
          '> {text}',
        ),
      },
      en: {
        plain: '{writer} wants the learning card {subject}, coming soon ({askers, plural, one {# colleague} other {# colleagues}} so far).',
        rich: lines(
          '**{writer} wants the learning card {subject}**',
          '',
          'It is coming soon; {askers, plural, one {# colleague wants} other {# colleagues want}} it so far.',
          '',
          '> {text}',
        ),
      },
    },
    learningCard: { fit: 'byWriter', why: 'The Message is about a card still to write: the Data Team answers with when it comes, and the card itself is the answer.' },
    action: {
      asks: 'answer',
      of: ['owner'],
      what: 'The Data Team plans the card, or says when it comes; a data colleague can take it up with the learning-card skill.',
      buttons: [{ label: { nl: 'Kaart openen', en: 'Open the card' }, opens: 'The card in the Learning Centre, coming soon, with how many colleagues want it' }],
      states: ['open', 'answered', 'closed'],
      done: 'A reply makes it answered and notifies everyone who wants the card. When the card is written, Data Hub closes the request itself with a line that the card is there, which notifies them too.',
    },
    example: {
      writer: 'Lotte Peeters',
      subjectKind: 'learning card',
      subject: 'K3.2 Ownership at Immoscoop',
      askers: 3,
      text: 'Every new colleague in our team asks who owns which data.',
    },
  },
];
