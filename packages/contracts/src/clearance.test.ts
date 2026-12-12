import { describe, expect, it } from 'vitest';
import {
  type Clearance,
  type Classification,
  type CollectionFacts,
  type FieldsPick,
  collectionSlug,
  COMMON,
  DEFAULT_K,
  FIXED_CLASSIFICATIONS,
  fixedForm,
  type Form,
  formOn,
  fullName,
  holds,
  type Line,
  moreClosed,
  nameProblem,
  parseHolders,
  parseLines,
  PERSONAL_DATA,
  personalGranted,
  personalOpening,
  problemsOf,
  type ResourceFacts,
  type ResourcesPick,
  rowSeen,
  type Runner,
  type Sight,
  sightOf,
  suggestClassification,
} from './clearance.js';
import type { Condition } from './rowFilter.js';

// The example of the design: Credit leads, of the Credit team. Placeholder names only.

const CLASSIFICATIONS: readonly Classification[] = [
  ...FIXED_CLASSIFICATIONS,
  { name: 'contact', personal: true },
  // Not personal, but sensitive: it stays shut until someone grants it (DEC-PL-19).
  { name: 'margins', personal: false },
];

const LEADS: ResourceFacts = {
  id: 'leads',
  published: true,
  fields: [
    { name: 'lead_id', classification: 'common' },
    { name: 'region', classification: 'common' },
    { name: 'amount', classification: 'common' },
    { name: 'margin', classification: 'margins' },
    { name: 'customer_email', classification: 'personal-data' },
    { name: 'customer_phone', classification: 'contact' },
    { name: 'notes', classification: null },
  ],
};
const SIMULATIONS: ResourceFacts = {
  id: 'simulations',
  published: true,
  fields: [
    { name: 'sim_id', classification: 'common' },
    { name: 'region', classification: 'common' },
    { name: 'customer_email', classification: 'personal-data' },
  ],
};
const DRAFT: ResourceFacts = { id: 'draft', published: false, fields: [{ name: 'draft_id', classification: 'common' }] };
const RESOURCES = { leads: LEADS, simulations: SIMULATIONS, draft: DRAFT } as const;
const COLLECTION: CollectionFacts = { resources: Object.values(RESOURCES), classifications: CLASSIFICATIONS };

const FLANDERS: Condition[] = [{ field: 'region', operator: 'eq', values: ['Flanders'] }];
const EVERY = { every: true } as const;

const OWNER: Clearance = {
  name: 'credit-leads.owner',
  automatic: 'owner',
  holders: [{ group: 'credit-team' }],
  lines: [{ kind: 'grant', resources: EVERY, rows: [], fields: EVERY, form: 'view' }],
};
const DATATEAM: Clearance = { name: 'credit-leads.datateam', automatic: 'datateam', holders: [{ group: 'datateam' }], lines: [] };
/** The template for the whole company: every Resource, `common` (DEC-PL-19, DEC-PL-21). */
const COMPANY: Clearance = {
  name: 'credit-leads.company',
  automatic: null,
  holders: [{ allUsers: true }],
  lines: [{ kind: 'grant', resources: EVERY, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' }],
};
const SALES_BE: Clearance = {
  name: 'credit-leads.sales-be',
  automatic: null,
  holders: [{ group: 'sales-be' }],
  lines: [
    { kind: 'grant', resources: { resource: 'leads' }, rows: FLANDERS, fields: EVERY, form: 'view' },
    { kind: 'grant', resources: { resource: 'leads' }, rows: [], fields: { only: [{ personal: true }] }, form: 'masked' },
  ],
};
const EXTERNALS: Clearance = {
  name: 'credit-leads.externals',
  automatic: null,
  holders: [{ group: 'externals' }],
  lines: [{ kind: 'block', resources: EVERY, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'masked' }],
};
const MARKETING: Clearance = {
  name: 'credit-leads.marketing',
  automatic: null,
  holders: [{ group: 'marketing' }],
  lines: [
    {
      kind: 'totals',
      resource: 'leads',
      rows: [],
      k: DEFAULT_K,
      groupBy: ['region'],
      measures: [
        { field: 'lead_id', measure: 'count' },
        { field: 'amount', measure: 'sum' },
      ],
      filterOn: ['region'],
    },
  ],
};
const CRM_SYNC: Clearance = {
  name: 'credit-leads.crm-sync',
  automatic: null,
  holders: [{ application: 'crm-sync' }],
  lines: [{ kind: 'grant', resources: { resource: 'leads' }, rows: [], fields: { only: [{ field: 'lead_id' }, { field: 'customer_email' }] }, form: 'hashed' }],
};
const PIET_ONLY: Clearance = {
  name: 'credit-leads.no-simulations',
  automatic: null,
  holders: [{ user: 'piet' }],
  // Every Resource but one, every field but personal data; `gone` left the Collection and drops out (EC-PL-06).
  lines: [{ kind: 'grant', resources: { every: true, except: ['simulations', 'gone'] }, rows: [], fields: { every: true, except: [{ personal: true }] }, form: 'view' }],
};
const ALL = [OWNER, DATATEAM, COMPANY, SALES_BE, EXTERNALS, MARKETING, CRM_SYNC, PIET_ONLY];

const RUTH: Runner = { user: 'ruth', groups: ['credit-team'] };
const KIM: Runner = { user: 'kim', groups: ['sales-be', 'externals'] };
const PIET: Runner = { user: 'piet', groups: [] };
const LOU: Runner = { user: 'lou', groups: [] };
const DANA: Runner = { user: 'dana', groups: ['datateam', 'externals'] };
const MO: Runner = { user: 'mo', groups: ['marketing'] };
const CRM: Runner = { application: 'crm-sync' };
const MAILER: Runner = { application: 'lead-mailer' };

const ROWS = { flanders: { region: 'Flanders' }, wallonia: { region: 'Wallonia' } } as const;
/** Whether the conditions of a Row filter hold on a row; the example uses only `is`. */
const on =
  (row: Readonly<Record<string, string>>) =>
  (rows: readonly Condition[]): boolean =>
    rows.every((condition) => condition.operator === 'eq' && row[condition.field] === condition.values[0]);

const sight = (runner: Runner, resource: ResourceFacts, clearances: readonly Clearance[] = ALL): Sight =>
  sightOf({ resource, classifications: CLASSIFICATIONS, clearances, runner });
const fieldOf = (seen: Sight, name: string) => {
  const field = seen.fields.find((one) => one.field === name);
  if (!field) throw new Error(`no field ${name}`);
  return field;
};
const seenAs = (runner: Runner, resource: ResourceFacts, field: string, row: keyof typeof ROWS = 'wallonia', clearances: readonly Clearance[] = ALL) =>
  formOn(fieldOf(sight(runner, resource, clearances), field), on(ROWS[row]));

type Case = [string, Runner, keyof typeof RESOURCES, string, keyof typeof ROWS, Form, string | null];

describe('what a holder sees of a Resource (FR-PL-23, TR-PL-11)', () => {
  const cases: Case[] = [
    // Only All Users: the template for the whole company grants `common`, nothing else (DEC-PL-19).
    ['All Users see a common field', LOU, 'leads', 'lead_id', 'wallonia', 'view', 'credit-leads.company'],
    ['All Users do not see personal data', LOU, 'leads', 'customer_email', 'wallonia', 'none', null],
    ['a sensitive Classification that is not personal stays shut', LOU, 'leads', 'margin', 'wallonia', 'none', null],
    ['a field Not Offered reaches nobody but the Owner Unit and the Data Team', LOU, 'leads', 'notes', 'wallonia', 'none', null],
    ['a Resource not published yet reaches nobody else either', LOU, 'draft', 'draft_id', 'wallonia', 'none', null],
    ['every Resource includes the others of the Collection', LOU, 'simulations', 'sim_id', 'wallonia', 'view', 'credit-leads.company'],
    // A User by name, on every Resource but one and every field but personal data.
    ['the first of two grants alike names the form', PIET, 'leads', 'lead_id', 'wallonia', 'view', 'credit-leads.company'],
    ['every field but personal data opens a sensitive one', PIET, 'leads', 'margin', 'wallonia', 'view', 'credit-leads.no-simulations'],
    ['every field but personal data leaves out personal data', PIET, 'leads', 'customer_phone', 'wallonia', 'none', null],
    ['every field does not reach a field Not Offered', PIET, 'leads', 'notes', 'wallonia', 'none', null],
    ['the Resource excepted is not reached', PIET, 'simulations', 'customer_email', 'wallonia', 'none', null],
    ['the Resource excepted keeps what other Clearances give', PIET, 'simulations', 'region', 'wallonia', 'view', 'credit-leads.company'],
    // Applications are never All Users, and see only what is theirs.
    ['an application is not one of All Users', MAILER, 'leads', 'lead_id', 'wallonia', 'none', null],
    ['an application sees the fields named for it, in their form', CRM, 'leads', 'customer_email', 'wallonia', 'hashed', 'credit-leads.crm-sync'],
    ['an application sees no field not named for it', CRM, 'leads', 'region', 'wallonia', 'none', null],
    ['a field by its name reaches only its own Resource', CRM, 'simulations', 'customer_email', 'wallonia', 'none', null],
    // The Owner Unit, through `.owner`.
    ['the Owner Unit sees a field Not Offered', RUTH, 'leads', 'notes', 'wallonia', 'view', 'credit-leads.owner'],
    ['the Owner Unit sees a Resource not published yet', RUTH, 'draft', 'draft_id', 'wallonia', 'view', 'credit-leads.owner'],
    ['the Owner Unit sees personal data', RUTH, 'leads', 'customer_email', 'wallonia', 'view', 'credit-leads.owner'],
    // The Data Team is never capped (EC-PL-05).
    ['the Data Team is not capped by a block of another Group', DANA, 'leads', 'customer_email', 'wallonia', 'view', 'credit-leads.datateam'],
    ['the Data Team sees a field Not Offered', DANA, 'leads', 'notes', 'wallonia', 'view', 'credit-leads.datateam'],
    ['the Data Team sees a Resource not published yet', DANA, 'draft', 'draft_id', 'wallonia', 'view', 'credit-leads.datateam'],
    // Per row first, then per field; a ceiling through one Group caps a grant through another (DEC-PL-22).
    ['a grant on its rows is capped by a block', KIM, 'leads', 'customer_email', 'flanders', 'masked', 'credit-leads.externals'],
    ['on other rows the grant alike names the form', KIM, 'leads', 'customer_email', 'wallonia', 'masked', 'credit-leads.sales-be'],
    ['a personal Classification of its own is capped too', KIM, 'leads', 'customer_phone', 'flanders', 'masked', 'credit-leads.externals'],
    ['a field not personal is not capped by a block on personal data', KIM, 'leads', 'margin', 'flanders', 'view', 'credit-leads.sales-be'],
    ['the rows of a grant decide where it holds', KIM, 'leads', 'margin', 'wallonia', 'none', null],
    ['a grant of the whole company holds on every row', KIM, 'leads', 'amount', 'wallonia', 'view', 'credit-leads.company'],
    ['a grant on rows does not open a field Not Offered', KIM, 'leads', 'notes', 'flanders', 'none', null],
    ['lines on one Resource do not reach another', KIM, 'simulations', 'customer_email', 'flanders', 'none', null],
    // Only in totals (DEC-PL-23).
    ['a field to group by shows in totals', MO, 'leads', 'region', 'wallonia', 'totals', 'credit-leads.marketing'],
    ['a field measured shows in totals', MO, 'leads', 'amount', 'wallonia', 'totals', 'credit-leads.marketing'],
    ['a field counted shows in totals', MO, 'leads', 'lead_id', 'wallonia', 'totals', 'credit-leads.marketing'],
    ['a field the line in totals does not list is not seen', MO, 'leads', 'margin', 'wallonia', 'none', null],
    ['in totals needs a grant too', MO, 'leads', 'customer_email', 'wallonia', 'none', null],
    ['in totals holds only on its own Resource', MO, 'simulations', 'region', 'wallonia', 'view', 'credit-leads.company'],
  ];

  it.each(cases)('%s', (_label, runner, resource, field, row, form, by) => {
    expect(seenAs(runner, RESOURCES[resource], field, row)).toEqual({ form, by });
  });

  it('holds no Clearance: sees nothing', () => {
    expect(sight(LOU, LEADS, []).fields.every((field) => formOn(field, () => true).form === 'none')).toBe(true);
  });

  it('gives the lines in totals that bear on the Resource, with their k', () => {
    expect(sight(MO, LEADS).totals).toEqual([
      { rows: [], k: 5, groupBy: ['region'], measures: MARKETING.lines[0]?.kind === 'totals' ? MARKETING.lines[0].measures : [], filterOn: ['region'], by: 'credit-leads.marketing' },
    ]);
    expect(sight(MO, SIMULATIONS).totals).toEqual([]);
  });

  it('shows only the rows of a line in totals in totals', () => {
    const marketing: Clearance = { ...MARKETING, lines: [{ kind: 'totals', resource: 'leads', rows: FLANDERS, k: 10, groupBy: ['region'], measures: [], filterOn: [] }] };
    const clearances = [COMPANY, marketing];
    expect(seenAs(MO, LEADS, 'region', 'flanders', clearances)).toEqual({ form: 'totals', by: 'credit-leads.marketing' });
    expect(seenAs(MO, LEADS, 'region', 'wallonia', clearances)).toEqual({ form: 'view', by: 'credit-leads.company' });
    expect(sight(MO, LEADS, clearances).totals[0]?.k).toBe(10);
  });

  it('gives the period of a date field a line in totals groups by, only of a field it groups by (DEC-SR-58)', () => {
    const line = { kind: 'totals', resource: 'leads', rows: [], k: 5, groupBy: ['region', 'created_at'], periods: [{ field: 'created_at', per: 'week' }, { field: 'region', per: 'day' }], measures: [], filterOn: [] } as const;
    const weekly: Clearance = { ...MARKETING, lines: [{ ...line, groupBy: ['created_at'] }] };
    expect(sight(MO, LEADS, [COMPANY, weekly]).totals[0]?.periods).toEqual([{ field: 'created_at', per: 'week' }]);
    const none: Clearance = { ...MARKETING, lines: [{ ...line, groupBy: ['region'], periods: [{ field: 'created_at', per: 'week' }] }] };
    expect(sight(MO, LEADS, [COMPANY, none]).totals[0]).not.toHaveProperty('periods');
  });

  it('lets the Owner narrow .owner, but every field still reaches the fields Not Offered (DEC-PL-17)', () => {
    const owner: Clearance = { ...OWNER, lines: [{ kind: 'grant', resources: EVERY, rows: [], fields: { every: true, except: [{ personal: true }] }, form: 'view' }] };
    expect(seenAs(RUTH, LEADS, 'customer_email', 'wallonia', [owner])).toEqual({ form: 'none', by: null });
    expect(seenAs(RUTH, LEADS, 'notes', 'wallonia', [owner])).toEqual({ form: 'view', by: 'credit-leads.owner' });
  });
});

describe('the form on a row: the most open grant, capped by the most closed ceiling (DEC-PL-22)', () => {
  const field = (rules: { kind: 'grant' | 'ceiling'; form: Form; by: string }[]) => ({ field: 'f', classification: 'common', rules: rules.map((rule) => ({ ...rule, rows: [] })) });

  it('takes the most open grant', () => {
    expect(formOn(field([{ kind: 'grant', form: 'hashed', by: 'a' }, { kind: 'grant', form: 'view', by: 'b' }]), () => true)).toEqual({ form: 'view', by: 'b' });
  });

  it('takes the most closed ceiling', () => {
    const rules = field([{ kind: 'grant', form: 'view', by: 'a' }, { kind: 'ceiling', form: 'masked', by: 'b' }, { kind: 'ceiling', form: 'hashed', by: 'c' }]);
    expect(formOn(rules, () => true)).toEqual({ form: 'hashed', by: 'c' });
  });

  it('names the grant when the ceiling is not more closed', () => {
    expect(formOn(field([{ kind: 'grant', form: 'hashed', by: 'a' }, { kind: 'ceiling', form: 'masked', by: 'b' }]), () => true)).toEqual({ form: 'hashed', by: 'a' });
  });

  it('sees nothing without a grant, whatever the ceilings', () => {
    expect(formOn(field([{ kind: 'ceiling', form: 'masked', by: 'b' }]), () => true)).toEqual({ form: 'none', by: null });
  });

  it('orders the forms from view to not seen', () => {
    expect(moreClosed('view', 'masked')).toBe('masked');
    expect(moreClosed('hashed', 'masked')).toBe('hashed');
    expect(moreClosed('totals', 'hashed')).toBe('totals');
    expect(moreClosed('totals', 'none')).toBe('none');
  });
});

describe('one form for every row, or one per row (DEC-PL-24)', () => {
  it('fixes the form of a field whose rules have no Row filter', () => {
    expect(fixedForm(fieldOf(sight(LOU, LEADS), 'lead_id'))).toEqual({ form: 'view', by: 'credit-leads.company' });
    expect(fixedForm(fieldOf(sight(CRM, LEADS), 'customer_email'))).toEqual({ form: 'hashed', by: 'credit-leads.crm-sync' });
  });

  it('gives no one form when a rule has a Row filter, even where it changes nothing', () => {
    expect(fixedForm(fieldOf(sight(KIM, LEADS), 'margin'))).toBeNull();
    expect(fixedForm(fieldOf(sight(KIM, LEADS), 'amount'))).toBeNull();
  });

  it('leaves out a row where no field is seen', () => {
    expect(rowSeen(sight(KIM, LEADS), on(ROWS.flanders))).toBe(true);
    expect(rowSeen(sight(MAILER, LEADS), on(ROWS.flanders))).toBe(false);
    const closed: Clearance = { name: 'credit-leads.closed', automatic: null, holders: [{ group: 'sales-be' }], lines: [{ kind: 'block', resources: { resource: 'leads' }, rows: FLANDERS, fields: EVERY, ceiling: 'none' }] };
    expect(rowSeen(sight(KIM, LEADS, [...ALL, closed]), on(ROWS.flanders))).toBe(false);
    expect(rowSeen(sight(KIM, LEADS, [...ALL, closed]), on(ROWS.wallonia))).toBe(true);
  });
});

describe('who holds a Clearance (DEC-PL-16)', () => {
  it('holds by name, through a Group, or as one of All Users', () => {
    expect(holds(PIET_ONLY, PIET)).toBe(true);
    expect(holds(PIET_ONLY, LOU)).toBe(false);
    expect(holds(SALES_BE, KIM)).toBe(true);
    expect(holds(SALES_BE, PIET)).toBe(false);
    expect(holds(COMPANY, LOU)).toBe(true);
  });

  it('holds an application by name only, never as one of All Users', () => {
    expect(holds(CRM_SYNC, CRM)).toBe(true);
    expect(holds(CRM_SYNC, MAILER)).toBe(false);
    expect(holds(COMPANY, CRM)).toBe(false);
    expect(holds(OWNER, CRM)).toBe(false);
  });
});

describe('every Collection starts with two fixed Classifications (DEC-PL-19)', () => {
  it('has common, never personal data, and personal-data, always', () => {
    expect(FIXED_CLASSIFICATIONS).toEqual([
      { name: 'common', personal: false },
      { name: 'personal-data', personal: true },
    ]);
  });
});

describe('a Clearance is checked before it is saved (TR-PL-12)', () => {
  const grant = { kind: 'grant', rows: [], form: 'view' } as const;
  const block = { kind: 'block', rows: [], ceiling: 'none' } as const;
  const clearance = (lines: Clearance['lines'], holders: Clearance['holders'] = [{ group: 'sales-be' }]): Clearance => ({ name: 'credit-leads.x', automatic: null, holders, lines });

  it('finds nothing wrong with the Clearances of the example', () => {
    for (const one of ALL) expect(problemsOf(one, COLLECTION)).toEqual([]);
  });

  it('holds people or applications, never both', () => {
    expect(problemsOf(clearance([], [{ group: 'sales-be' }, { application: 'crm-sync' }]), COLLECTION)).toEqual([{ problem: 'mixedHolders' }]);
  });

  it('needs one Resource for a Row filter or a field by its name (DEC-PL-21)', () => {
    expect(problemsOf(clearance([{ ...grant, resources: EVERY, rows: FLANDERS, fields: EVERY }]), COLLECTION)).toEqual([{ problem: 'rowsNeedOneResource', line: 0 }]);
    expect(problemsOf(clearance([{ ...grant, resources: EVERY, fields: { only: [{ field: 'region' }] } }]), COLLECTION)).toEqual([{ problem: 'fieldNeedsOneResource', line: 0, field: 'region' }]);
    expect(problemsOf(clearance([{ ...grant, resources: EVERY, fields: { every: true, except: [{ field: 'notes' }] } }]), COLLECTION)).toEqual([{ problem: 'fieldNeedsOneResource', line: 0, field: 'notes' }]);
  });

  it('allows a Classification and every personal Classification on every Resource', () => {
    expect(problemsOf(clearance([{ ...grant, resources: EVERY, fields: { only: [{ classification: 'contact' }, { personal: true }] } }]), COLLECTION)).toEqual([]);
  });

  it('allows except in a grant only', () => {
    expect(problemsOf(clearance([{ ...grant, resources: { every: true, except: ['simulations'] }, fields: { every: true, except: [{ personal: true }] } }]), COLLECTION)).toEqual([]);
    expect(problemsOf(clearance([{ ...block, resources: { every: true, except: ['simulations'] }, fields: EVERY }]), COLLECTION)).toEqual([{ problem: 'exceptOnlyInGrants', line: 0 }]);
    expect(problemsOf(clearance([{ ...block, resources: EVERY, fields: { every: true, except: [{ personal: true }] } }]), COLLECTION)).toEqual([{ problem: 'exceptOnlyInGrants', line: 0 }]);
  });

  it('names a Resource, field and Classification of the Collection', () => {
    expect(problemsOf(clearance([{ ...grant, resources: { resource: 'nope' }, fields: EVERY }]), COLLECTION)).toEqual([{ problem: 'unknownResource', line: 0, resource: 'nope' }]);
    expect(problemsOf(clearance([{ ...grant, resources: { resource: 'leads' }, fields: { only: [{ field: 'sim_id' }] } }]), COLLECTION)).toEqual([{ problem: 'unknownField', line: 0, field: 'sim_id' }]);
    expect(problemsOf(clearance([{ ...grant, resources: EVERY, fields: { only: [{ classification: 'board-minutes' }] } }]), COLLECTION)).toEqual([{ problem: 'unknownClassification', line: 0, classification: 'board-minutes' }]);
  });

  it('lets a Resource that left the Collection drop out of an except (EC-PL-06)', () => {
    expect(problemsOf(clearance([{ ...grant, resources: { every: true, except: ['gone'] }, fields: EVERY }]), COLLECTION)).toEqual([]);
  });

  it('checks a line in totals: its k, and its fields on its Resource', () => {
    const totals = { kind: 'totals', resource: 'leads', rows: [], groupBy: ['region'], measures: [], filterOn: [] } as const;
    expect(problemsOf(clearance([{ ...totals, k: 0 }]), COLLECTION)).toEqual([{ problem: 'badK', line: 0 }]);
    expect(problemsOf(clearance([{ ...totals, k: 2.5 }]), COLLECTION)).toEqual([{ problem: 'badK', line: 0 }]);
    expect(problemsOf(clearance([{ ...totals, k: 3, measures: [{ field: 'sim_id', measure: 'count' }] }]), COLLECTION)).toEqual([{ problem: 'unknownField', line: 0, field: 'sim_id' }]);
  });
});

describe('a line its rules do not allow is read the most closed way (EC-PL-07, TR-PL-12)', () => {
  const as = (lines: Clearance['lines']): Clearance[] => [COMPANY, { name: 'credit-leads.flawed', automatic: null, holders: [{ group: 'sales-be' }], lines }];

  it('gives nothing through a grant with a Row filter on every Resource', () => {
    const clearances = as([{ kind: 'grant', resources: EVERY, rows: FLANDERS, fields: EVERY, form: 'view' }]);
    expect(seenAs(KIM, LEADS, 'customer_email', 'flanders', clearances)).toEqual({ form: 'none', by: null });
  });

  it('gives nothing through a grant with a field by its name on every Resource', () => {
    const clearances = as([{ kind: 'grant', resources: EVERY, rows: [], fields: { only: [{ field: 'customer_email' }] }, form: 'view' }]);
    expect(seenAs(KIM, LEADS, 'customer_email', 'wallonia', clearances)).toEqual({ form: 'none', by: null });
  });

  it('applies a block on every Resource to every row, without its except', () => {
    const clearances = as([{ kind: 'block', resources: { every: true, except: ['leads'] }, rows: FLANDERS, fields: { every: true, except: [{ classification: 'common' }] }, ceiling: 'none' }]);
    expect(seenAs(KIM, LEADS, 'region', 'wallonia', clearances)).toEqual({ form: 'none', by: 'credit-leads.flawed' });
  });

  it('applies a field by its name in a block on every Resource that has it', () => {
    const clearances = as([{ kind: 'block', resources: EVERY, rows: [], fields: { only: [{ field: 'region' }] }, ceiling: 'hashed' }]);
    expect(seenAs(KIM, SIMULATIONS, 'region', 'wallonia', clearances)).toEqual({ form: 'hashed', by: 'credit-leads.flawed' });
  });

  it('takes the default k for a line in totals without a whole k from 1', () => {
    const clearances = [COMPANY, { ...MARKETING, lines: [{ kind: 'totals', resource: 'leads', rows: [], k: 0, groupBy: ['region'], measures: [], filterOn: [] } as const] }];
    expect(sight(MO, LEADS, clearances).totals[0]?.k).toBe(DEFAULT_K);
  });
});

describe('names, input and suggestions for the service that keeps Clearances (TR-PL-14)', () => {
  it('takes an own name of small letters and digits, a hyphen between words', () => {
    expect(nameProblem('sales-be')).toBeNull();
    expect(nameProblem('team2')).toBeNull();
    expect(nameProblem('Sales')).toMatch(/small letters/);
    expect(nameProblem('sales--be')).toMatch(/small letters/);
    expect(nameProblem('-sales')).toMatch(/small letters/);
    expect(nameProblem('')).toMatch(/1 to 60/);
    expect(nameProblem('a'.repeat(61))).toMatch(/1 to 60/);
    expect(nameProblem(7)).toMatch(/1 to 60/);
  });

  it('writes the full name from the name of the Collection (DEC-PL-16)', () => {
    expect(collectionSlug('Credit leads')).toBe('credit-leads');
    expect(collectionSlug('Prévisions & Co')).toBe('previsions-co');
    expect(collectionSlug('***')).toBe('collection');
    expect(fullName('Credit leads', 'sales-be')).toBe('credit-leads.sales-be');
  });

  it('reads the lines a request sends', () => {
    const lines = parseLines([
      { kind: 'grant', resources: { every: true }, fields: { every: true, except: [{ personal: true }] }, form: 'view' },
      { kind: 'block', resources: { resource: 'r-1' }, rows: [{ field: 'region', operator: 'eq', values: ['BE'] }], fields: { only: [{ field: 'phone' }] }, ceiling: 'hashed' },
      { kind: 'totals', resource: 'r-1', groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'countDistinct' }] },
      { kind: 'totals', resource: 'r-1', groupBy: ['created_at'], periods: [{ field: 'created_at', per: 'week' }], measures: [] },
    ]);
    expect(lines).toEqual([
      { kind: 'grant', resources: { every: true }, rows: [], fields: { every: true, except: [{ personal: true }] }, form: 'view' },
      { kind: 'block', resources: { resource: 'r-1' }, rows: [{ field: 'region', operator: 'eq', values: ['BE'] }], fields: { only: [{ field: 'phone' }] }, ceiling: 'hashed' },
      { kind: 'totals', resource: 'r-1', rows: [], k: DEFAULT_K, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'countDistinct' }], filterOn: [] },
      { kind: 'totals', resource: 'r-1', rows: [], k: DEFAULT_K, groupBy: ['created_at'], periods: [{ field: 'created_at', per: 'week' }], measures: [], filterOn: [] },
    ]);
  });

  it('says which line is wrong, and why', () => {
    expect(parseLines({})).toBe('The lines are a list.');
    expect(parseLines([{ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'view' }, { kind: 'allow' }])).toBe('Line 2: A line is a grant, a block or totals.');
    expect(parseLines([{ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'none' }])).toMatch(/^Line 1: A grant gives one of view, masked, hashed/);
    expect(parseLines([{ kind: 'block', resources: { every: true }, fields: { every: true }, ceiling: 'view' }])).toMatch(/^Line 1: A block lets through at most/);
    expect(parseLines([{ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'view', ceiling: 'none' }])).toBe('Line 1: A grant has no ceiling.');
    expect(parseLines([{ kind: 'totals', resource: 'r-1', measures: 'count' }])).toBe('Line 1: Its measures are a list.');
    expect(parseLines([{ kind: 'totals', resource: 'r-1', measures: [{ field: 'x', measure: 'median' }] }])).toMatch(/^Line 1: A measure is/);
    expect(parseLines([{ kind: 'totals', resource: 'r-1', periods: [{ field: 'created_at', per: 'year' }] }])).toMatch(/^Line 1: Its periods are a list of \{ field, per \}/);
    expect(parseLines([{ kind: 'totals', resource: 'r-1', periods: [{ field: 'd', per: 'day' }, { field: 'd', per: 'week' }] }])).toBe('Line 1: The field d has one period.');
    expect(parseLines(Array.from({ length: 101 }, () => ({ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'view' })))).toBe('A Clearance has at most 100 lines.');
  });

  it('reads the holders, each once', () => {
    expect(parseHolders([{ group: 'g-1' }, { user: 'u-1' }, { group: 'g-1' }, { allUsers: true }, { application: 'crm' }])).toEqual([
      { group: 'g-1' },
      { user: 'u-1' },
      { allUsers: true },
      { application: 'crm' },
    ]);
    expect(parseHolders([{ group: 'g-1', user: 'u-1' }])).toMatch(/^A holder is/);
    expect(parseHolders([{ allUsers: false }])).toMatch(/^A holder is/);
    expect(parseHolders('g-1')).toBe('The holders are a list.');
  });

  it('suggests a Classification from the name of a field (DEC-PL-25)', () => {
    expect(suggestClassification({ name: 'email', hidden: false })).toEqual({ classification: PERSONAL_DATA, why: 'email' });
    expect(suggestClassification({ name: 'contact_email_address', hidden: false })).toEqual({ classification: PERSONAL_DATA, why: 'email' });
    expect(suggestClassification({ name: 'phone_number', hidden: false })).toEqual({ classification: PERSONAL_DATA, why: 'phone' });
    expect(suggestClassification({ name: 'GSM', hidden: false })).toEqual({ classification: PERSONAL_DATA, why: 'phone' });
    expect(suggestClassification({ name: 'first_name', hidden: false })).toEqual({ classification: PERSONAL_DATA, why: 'name' });
    expect(suggestClassification({ name: 'region', hidden: false })).toEqual({ classification: COMMON, why: null });
    expect(suggestClassification({ name: 'emailed_at_count', hidden: false })).toEqual({ classification: COMMON, why: null });
    // A field hidden today stays out of sight: Not Offered.
    expect(suggestClassification({ name: 'region', hidden: true })).toEqual({ classification: null, why: 'hidden' });
  });
});

describe('what a save opens of personal data (DEC-PL-15, FR-PL-27)', () => {
  const PERSONAL = CLASSIFICATIONS.filter((one) => one.personal).map((one) => one.name);
  const classificationOf = (resource: string, field: string) =>
    COLLECTION.resources.find((one) => one.id === resource)?.fields.find((one) => one.name === field)?.classification ?? null;
  const grant = (fields: FieldsPick, resources: ResourcesPick = EVERY): Line => ({ kind: 'grant', resources, rows: [], fields, form: 'masked' });

  it('reads which personal Classifications the grants give: by name, as personal, every field but some, or a field by its name', () => {
    expect([...personalGranted(COMPANY.lines, PERSONAL, classificationOf)]).toEqual([]);
    expect([...personalGranted([grant({ only: [{ classification: 'contact' }] })], PERSONAL, classificationOf)]).toEqual(['contact']);
    expect([...personalGranted([grant({ only: [{ personal: true }] })], PERSONAL, classificationOf)]).toEqual(PERSONAL);
    expect([...personalGranted([grant({ every: true, except: [{ classification: PERSONAL_DATA }] })], PERSONAL, classificationOf)]).toEqual(['contact']);
    expect([...personalGranted([grant({ only: [{ field: 'customer_phone' }] }, { resource: 'leads' })], PERSONAL, classificationOf)]).toEqual(['contact']);
    // A block opens nothing.
    expect([...personalGranted([{ kind: 'block', resources: EVERY, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'masked' }], PERSONAL, classificationOf)]).toEqual([]);
  });

  it('opens a personal Classification a Clearance did not give before, to whoever holds it', () => {
    const sales = { holders: [{ group: 'sales' }], lines: COMPANY.lines };
    expect(personalOpening(sales, sales, PERSONAL, classificationOf)).toBeNull();
    expect(personalOpening(sales, { ...sales, lines: [...COMPANY.lines, grant({ only: [{ classification: 'contact' }] })] }, PERSONAL, classificationOf)).toEqual({
      classifications: ['contact'],
      reach: 'holders',
      applications: [],
    });
    // A new Clearance gave nothing before.
    expect(personalOpening(null, { holders: [], lines: [grant({ only: [{ personal: true }] })] }, PERSONAL, classificationOf)).toEqual({
      classifications: [PERSONAL_DATA, 'contact'],
      reach: 'holders',
      applications: [],
    });
  });

  it('opens every personal Classification it gives once All Users or an application comes to hold it, and nothing more after', () => {
    const contact = { holders: [{ group: 'sales' }], lines: [grant({ only: [{ classification: 'contact' }] })] };
    const wide = { ...contact, holders: [{ group: 'sales' }, { allUsers: true as const }] };
    expect(personalOpening(contact, wide, PERSONAL, classificationOf)).toEqual({ classifications: ['contact'], reach: 'allUsers', applications: [] });
    expect(personalOpening(wide, wide, PERSONAL, classificationOf)).toBeNull();
    const app = { holders: [{ application: 'crm' }], lines: contact.lines };
    expect(personalOpening({ holders: [], lines: contact.lines }, app, PERSONAL, classificationOf)).toEqual({ classifications: ['contact'], reach: 'applications', applications: ['crm'] });
    // Common to the whole company opens nothing personal.
    expect(personalOpening(null, COMPANY, PERSONAL, classificationOf)).toBeNull();
  });
});
