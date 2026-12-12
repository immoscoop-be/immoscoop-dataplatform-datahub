/**
 * The Log Catalogue: every kind of Log Entry, by its fixed Log ID, with its parameters and its
 * template in Dutch and English (DEC-SR-09, FR-SR-12, NFR-LOC-10). A Log Entry keeps only its Log ID
 * and parameters; its text is built when it is read, in the language of the reader. The page
 * docs/requirements/functional/log-catalogue.md is generated from this file (`pnpm docs:build`).
 *
 * Like the Message Catalogue, this file imports nothing at run time, so that `scripts/log-catalogue.ts`
 * can import it as it is, with Node.js. The templates take the same placeholders as the texts of a
 * Message: `{name}`, and `{name, select, …}` to choose words. A name is never translated (NFR-LOC-01).
 */

import type { Language } from './messages.js';

/** What the Log of an entry belongs to. */
export type LogSubject = 'resource' | 'collection' | 'output';

export interface LogType {
  readonly about: LogSubject;
  readonly parameters: readonly string[];
  readonly text: Readonly<Record<Language, string>>;
}

/** Every Log ID, in the order of the catalogue. */
export const LOG_CATALOGUE = {
  'RES-001': {
    about: 'resource',
    parameters: ['exposure', 'key', 'run'],
    text: { en: 'Registered through exposure {exposure}', nl: 'Geregistreerd via de exposure {exposure}' },
  },
  'RES-002': {
    about: 'resource',
    parameters: ['level', 'reason'],
    text: { en: 'Maturity assessed at Level {level}', nl: 'Maturiteit beoordeeld op Level {level}' },
  },
  'RES-003': {
    about: 'resource',
    parameters: ['old', 'new', 'run'],
    text: { en: 'Renamed from {old} to {new}', nl: 'Hernoemd van {old} naar {new}' },
  },
  'RES-004': {
    about: 'resource',
    parameters: ['run'],
    text: {
      en: 'Withdrawn: no exposure with the tag datahub depends on it any more',
      nl: 'Teruggetrokken: geen exposure met de tag datahub hangt er nog van af',
    },
  },
  'RES-005': {
    about: 'resource',
    parameters: ['field', 'actor'],
    text: {
      en: '{field, select, businessDescription {Business Description} intendedUse {Intended use} pitfalls {Pitfalls} knownGaps {Known Gaps} reliableSince {Reliable since} dateField {Date Field} keyFields {Key fields} parameters {Parameters} other {{field}}} updated by {actor}',
      nl: '{field, select, businessDescription {Business Description} intendedUse {Beoogd gebruik} pitfalls {Pitfalls} knownGaps {Known Gaps} reliableSince {Betrouwbaar sinds} dateField {Datumveld} keyFields {Sleutelvelden} parameters {Parameters} other {{field}}} bijgewerkt door {actor}',
    },
  },
  'RES-006': {
    about: 'resource',
    parameters: ['exposure', 'run'],
    text: { en: 'Back through exposure {exposure}', nl: 'Terug via de exposure {exposure}' },
  },
  'RES-007': {
    about: 'resource',
    parameters: ['actor', 'reason'],
    text: { en: 'Marked deprecated by {actor}', nl: 'Als deprecated gemarkeerd door {actor}' },
  },
  'RES-008': {
    about: 'resource',
    parameters: ['actor'],
    text: { en: 'Deprecation taken away by {actor}', nl: 'Deprecated weggenomen door {actor}' },
  },
  'RES-009': {
    about: 'resource',
    parameters: ['mapped', 'fields', 'grain', 'modelType', 'release', 'actor'],
    text: {
      en: 'Grain and mappings recorded by {actor}: {mapped} of {fields} fields mapped',
      nl: 'Grain en mappings vastgelegd door {actor}: {mapped} van de {fields} velden gemapt',
    },
  },
  'RES-010': {
    about: 'resource',
    parameters: ['field', 'actor'],
    text: {
      en: 'Business Description of the field {field} updated by {actor}',
      nl: 'Business Description van het veld {field} bijgewerkt door {actor}',
    },
  },
  'RES-011': {
    about: 'resource',
    parameters: ['actor', 'gap'],
    text: {
      en: 'Known Gap added by {actor}: {gap}',
      nl: 'Known Gap toegevoegd door {actor}: {gap}',
    },
  },
  'RES-012': {
    about: 'resource',
    parameters: ['actor', 'gap'],
    text: {
      en: 'Known Gap changed by {actor}: {gap}',
      nl: 'Known Gap gewijzigd door {actor}: {gap}',
    },
  },
  'RES-013': {
    about: 'resource',
    parameters: ['actor', 'gap'],
    text: {
      en: 'Known Gap removed by {actor}: {gap}',
      nl: 'Known Gap verwijderd door {actor}: {gap}',
    },
  },
  'RES-014': {
    about: 'resource',
    parameters: ['actor', 'pitfall'],
    text: {
      en: 'Pitfall added by {actor}: {pitfall}',
      nl: 'Pitfall toegevoegd door {actor}: {pitfall}',
    },
  },
  'RES-015': {
    about: 'resource',
    parameters: ['actor', 'pitfall'],
    text: {
      en: 'Pitfall changed by {actor}: {pitfall}',
      nl: 'Pitfall gewijzigd door {actor}: {pitfall}',
    },
  },
  'RES-016': {
    about: 'resource',
    parameters: ['actor', 'pitfall'],
    text: {
      en: 'Pitfall removed by {actor}: {pitfall}',
      nl: 'Pitfall verwijderd door {actor}: {pitfall}',
    },
  },
  'RES-017': {
    about: 'resource',
    parameters: ['actor', 'gap', 'probe', 'field'],
    text: {
      en: 'Known Gap dropped, its result of the EDA read as Expected by {actor}: {gap}',
      nl: 'Known Gap weggevallen, zijn resultaat van de EDA als Verwacht gelezen door {actor}: {gap}',
    },
  },
  'RES-018': {
    about: 'resource',
    parameters: ['actor', 'pitfall', 'probe', 'field'],
    text: {
      en: 'Pitfall dropped, its result of the EDA read as Expected by {actor}: {pitfall}',
      nl: 'Pitfall weggevallen, zijn resultaat van de EDA als Verwacht gelezen door {actor}: {pitfall}',
    },
  },
  'RES-019': {
    about: 'resource',
    parameters: ['actor', 'gap', 'probe', 'field'],
    text: {
      en: 'Known Gap dropped, its field taken out of the EDA-Probe by {actor}: {gap}',
      nl: 'Known Gap weggevallen, zijn veld uit de EDA-Probe gehaald door {actor}: {gap}',
    },
  },
  'RES-020': {
    about: 'resource',
    parameters: ['actor', 'pitfall', 'probe', 'field'],
    text: {
      en: 'Pitfall dropped, its field taken out of the EDA-Probe by {actor}: {pitfall}',
      nl: 'Pitfall weggevallen, zijn veld uit de EDA-Probe gehaald door {actor}: {pitfall}',
    },
  },
  'RES-021': {
    about: 'resource',
    parameters: ['actor', 'gap', 'probe', 'field'],
    text: {
      en: 'Known Gap marked as an issue, its result of the EDA read as A problem by {actor}: {gap}',
      nl: 'Known Gap als issue gemarkeerd, zijn resultaat van de EDA als Een probleem gelezen door {actor}: {gap}',
    },
  },
  'RES-022': {
    about: 'resource',
    parameters: ['actor', 'gap', 'probe', 'field'],
    text: {
      en: 'Known Gap no longer an issue, its result of the EDA read as Known by {actor}: {gap}',
      nl: 'Known Gap niet langer een issue, zijn resultaat van de EDA als Gekend gelezen door {actor}: {gap}',
    },
  },
  'RES-023': {
    about: 'resource',
    parameters: ['actor', 'pitfall', 'probe', 'field'],
    text: {
      en: 'Pitfall marked as an issue, its result of the EDA read as A problem by {actor}: {pitfall}',
      nl: 'Pitfall als issue gemarkeerd, zijn resultaat van de EDA als Een probleem gelezen door {actor}: {pitfall}',
    },
  },
  'RES-024': {
    about: 'resource',
    parameters: ['actor', 'pitfall', 'probe', 'field'],
    text: {
      en: 'Pitfall no longer an issue, its result of the EDA read as Known by {actor}: {pitfall}',
      nl: 'Pitfall niet langer een issue, zijn resultaat van de EDA als Gekend gelezen door {actor}: {pitfall}',
    },
  },
  // Hidden Fields (TR-SR-52): `reason` is empty when a person chose, else why Data Hub did, such as a field that got a
  // role (`grain`, `dateField`, `role`, `mapped`, `keyField`); `actor` is empty when Data Hub did it.
  'RES-025': {
    about: 'resource',
    parameters: ['actor', 'fields', 'reason'],
    text: {
      en: 'Hidden for colleagues by {actor}: {fields}',
      nl: "Verborgen voor collega's door {actor}: {fields}",
    },
  },
  'RES-026': {
    about: 'resource',
    parameters: ['actor', 'fields', 'reason'],
    text: {
      en: 'Visible to colleagues again, by {actor}: {fields}',
      nl: "Weer zichtbaar voor collega's, door {actor}: {fields}",
    },
  },
  'RES-027': {
    about: 'resource',
    parameters: ['fields', 'classification', 'actor'],
    text: { en: 'Fields {fields} put in {classification} by {actor}', nl: 'Velden {fields} in {classification} gezet door {actor}' },
  },
  'RES-028': {
    about: 'resource',
    parameters: ['fields', 'actor'],
    text: { en: 'Fields {fields} made Not Offered by {actor}', nl: 'Velden {fields} niet aangeboden gemaakt door {actor}' },
  },
  'RES-029': {
    about: 'resource',
    parameters: ['actor'],
    text: { en: 'Classifications of its fields confirmed by {actor}', nl: 'Classificaties van zijn velden bevestigd door {actor}' },
  },
  // A published Resource that leaves its Collection loses its Publication (DEC-PL-44): `collection` is the one it left,
  // `actor` who took it out, or Data Hub when a migration took it back.
  'RES-030': {
    about: 'resource',
    parameters: ['collection', 'actor'],
    text: { en: 'Publication taken back: it left the Collection {collection}', nl: 'Publicatie teruggenomen: hij verliet de Collection {collection}' },
  },
  'NTE-001': {
    about: 'resource',
    parameters: ['code', 'actor', 'title', 'origin'],
    text: {
      en: '{code} added by {actor}{origin, select, claude { through Claude} eda { from the EDA} other {}}: {title}',
      nl: '{code} toegevoegd door {actor}{origin, select, claude { via Claude} eda { vanuit de EDA} other {}}: {title}',
    },
  },
  'NTE-002': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: '{code} changed by {actor}: {title}', nl: '{code} gewijzigd door {actor}: {title}' },
  },
  'NTE-003': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: '{code} marked fixed by {actor}: {title}', nl: '{code} als opgelost gemarkeerd door {actor}: {title}' },
  },
  'NTE-004': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: "{code} marked won't fix by {actor}: {title}", nl: '{code} als niet op te lossen gemarkeerd door {actor}: {title}' },
  },
  'NTE-005': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: '{code} closed by {actor}: {title}', nl: '{code} gesloten door {actor}: {title}' },
  },
  'NTE-006': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: '{code} opened again by {actor}: {title}', nl: '{code} opnieuw geopend door {actor}: {title}' },
  },
  'NTE-007': {
    about: 'resource',
    parameters: ['code', 'actor', 'title'],
    text: { en: '{code} removed by {actor}: {title}', nl: '{code} verwijderd door {actor}: {title}' },
  },
  'NTE-008': {
    about: 'resource',
    parameters: ['code', 'from', 'title'],
    text: {
      en: '{code} made from {from, select, knownGap {a Known Gap} pitfall {a pitfall} other {{from}}} with the move to Notes: {title}',
      nl: '{code} gemaakt van {from, select, knownGap {een Known Gap} pitfall {een pitfall} other {{from}}} bij de overgang naar Notes: {title}',
    },
  },
  'NTE-009': {
    about: 'resource',
    // The fields of its conditions that left the Resource, joined by a comma (DEC-UX-425).
    parameters: ['code', 'fields', 'title'],
    text: {
      en: '{code} removed by Data Hub, as {fields} left the Resource: {title}',
      nl: '{code} verwijderd door Data Hub, omdat de Resource {fields} verloor: {title}',
    },
  },
  'COL-001': {
    about: 'collection',
    parameters: ['actor', 'name', 'ownerUnit', 'visibility'],
    text: { en: 'Collection created by {actor}', nl: 'Collection aangemaakt door {actor}' },
  },
  'COL-002': {
    about: 'collection',
    parameters: ['field', 'old', 'new', 'actor'],
    text: {
      en: '{field, select, name {Name} description {Description} icon {Icon} other {{field}}} changed by {actor}',
      nl: '{field, select, name {Naam} description {Beschrijving} icon {Icoon} other {{field}}} gewijzigd door {actor}',
    },
  },
  'COL-003': {
    about: 'collection',
    parameters: ['old', 'new', 'actor'],
    text: { en: 'Owner Unit changed from {old} to {new} by {actor}', nl: 'Owner Unit gewijzigd van {old} naar {new} door {actor}' },
  },
  'COL-004': {
    about: 'collection',
    parameters: ['visibility', 'actor'],
    text: {
      en: 'Made {visibility, select, public {public} other {private}} by {actor}',
      nl: '{visibility, select, public {Publiek} other {Privé}} gemaakt door {actor}',
    },
  },
  'COL-005': {
    about: 'collection',
    parameters: ['actor'],
    text: { en: 'Collection dissolved by {actor}', nl: 'Collection opgeheven door {actor}' },
  },
  'COL-006': {
    about: 'collection',
    parameters: ['resource', 'actor'],
    text: { en: '{resource} added by {actor}', nl: '{resource} toegevoegd door {actor}' },
  },
  'COL-007': {
    about: 'collection',
    parameters: ['resource', 'actor'],
    text: { en: '{resource} removed by {actor}', nl: '{resource} verwijderd door {actor}' },
  },
  'COL-008': {
    about: 'collection',
    parameters: ['folder', 'in', 'actor'],
    text: { en: 'Folder {folder} made in {in} by {actor}', nl: 'Map {folder} gemaakt in {in} door {actor}' },
  },
  'COL-009': {
    about: 'collection',
    parameters: ['old', 'new', 'actor'],
    text: { en: 'Folder {old} renamed to {new} by {actor}', nl: 'Map {old} hernoemd naar {new} door {actor}' },
  },
  'COL-010': {
    about: 'collection',
    parameters: ['folder', 'actor'],
    text: { en: 'Folder {folder} deleted by {actor}', nl: 'Map {folder} verwijderd door {actor}' },
  },
  'COL-011': {
    about: 'collection',
    parameters: ['resource', 'to', 'actor'],
    text: { en: '{resource} moved to {to} by {actor}', nl: '{resource} verplaatst naar {to} door {actor}' },
  },
  'COL-012': {
    about: 'collection',
    parameters: ['lens', 'to', 'actor'],
    text: { en: '{lens} moved to {to} by {actor}', nl: '{lens} verplaatst naar {to} door {actor}' },
  },
  'COL-013': {
    about: 'collection',
    parameters: ['folder', 'to', 'actor'],
    text: { en: 'Folder {folder} moved to {to} by {actor}', nl: 'Map {folder} verplaatst naar {to} door {actor}' },
  },
  'COL-014': {
    about: 'collection',
    parameters: ['actor'],
    text: { en: 'Intro changed by {actor}', nl: 'Intro gewijzigd door {actor}' },
  },
  'COL-015': {
    about: 'collection',
    parameters: ['folder', 'actor'],
    text: { en: 'Description of folder {folder} changed by {actor}', nl: 'Beschrijving van map {folder} gewijzigd door {actor}' },
  },
  // A Clearance made, and a change of its lines or holders, keep what it was before and after, as JSON, and the Display
  // Name of each Resource its lines name, as it was then; only its History reads them (DEC-PL-42).
  'COL-016': {
    about: 'collection',
    parameters: ['clearance', 'actor', 'holders', 'lines', 'resources'],
    text: { en: 'Clearance {clearance} made by {actor}', nl: 'Clearance {clearance} gemaakt door {actor}' },
  },
  'COL-017': {
    about: 'collection',
    parameters: ['clearance', 'actor', 'before', 'after', 'resources'],
    text: { en: 'Lines of Clearance {clearance} changed by {actor}', nl: 'Regels van Clearance {clearance} gewijzigd door {actor}' },
  },
  'COL-018': {
    about: 'collection',
    parameters: ['clearance', 'actor', 'before', 'after'],
    text: { en: 'Holders of Clearance {clearance} changed by {actor}', nl: 'Houders van Clearance {clearance} gewijzigd door {actor}' },
  },
  'COL-019': {
    about: 'collection',
    parameters: ['clearance', 'to', 'actor'],
    text: { en: 'Clearance {clearance} renamed to {to} by {actor}', nl: 'Clearance {clearance} hernoemd tot {to} door {actor}' },
  },
  'COL-020': {
    about: 'collection',
    parameters: ['clearance', 'actor'],
    text: { en: 'Description of Clearance {clearance} changed by {actor}', nl: 'Beschrijving van Clearance {clearance} gewijzigd door {actor}' },
  },
  'COL-021': {
    about: 'collection',
    parameters: ['clearance', 'actor'],
    text: { en: 'Clearance {clearance} deleted by {actor}', nl: 'Clearance {clearance} verwijderd door {actor}' },
  },
  'COL-022': {
    about: 'collection',
    parameters: ['classification', 'actor'],
    text: { en: 'Classification {classification} made by {actor}', nl: 'Classificatie {classification} gemaakt door {actor}' },
  },
  'COL-023': {
    about: 'collection',
    parameters: ['classification', 'actor'],
    text: { en: 'Classification {classification} changed by {actor}', nl: 'Classificatie {classification} gewijzigd door {actor}' },
  },
  'COL-024': {
    about: 'collection',
    parameters: ['classification', 'to', 'actor'],
    text: { en: 'Classification {classification} renamed to {to} by {actor}', nl: 'Classificatie {classification} hernoemd tot {to} door {actor}' },
  },
  'COL-025': {
    about: 'collection',
    parameters: ['classification', 'actor'],
    text: { en: 'Classification {classification} deleted by {actor}', nl: 'Classificatie {classification} verwijderd door {actor}' },
  },
  'COL-026': {
    about: 'collection',
    parameters: ['actor'],
    text: { en: 'Clearance started: every field has its Classification, the last Resource confirmed by {actor}', nl: 'Clearance gestart: elk veld heeft zijn classificatie, de laatste Resource bevestigd door {actor}' },
  },
  'COL-030': {
    about: 'resource',
    parameters: ['collection', 'actor'],
    text: { en: 'Added to the Collection {collection} by {actor}', nl: 'Toegevoegd aan de Collection {collection} door {actor}' },
  },
  'COL-031': {
    about: 'resource',
    parameters: ['collection', 'actor'],
    text: { en: 'Removed from the Collection {collection} by {actor}', nl: 'Verwijderd uit de Collection {collection} door {actor}' },
  },
  'ART-010': {
    about: 'resource',
    parameters: ['field', 'direction', 'sourceNode', 'distance'],
    text: {
      en: 'Structural change: field {field} {direction, select, added {added} removed {removed} other {changed}}{distance, select, 0 {} other { in {sourceNode}}}',
      nl: 'Structurele wijziging: veld {field} {direction, select, added {toegevoegd} removed {verwijderd} other {gewijzigd}}{distance, select, 0 {} other { in {sourceNode}}}',
    },
  },
  'ART-011': {
    about: 'resource',
    parameters: ['sourceNode', 'distance'],
    text: { en: 'Logic change in {sourceNode}', nl: 'Wijziging van de logica in {sourceNode}' },
  },
  'ART-012': {
    about: 'resource',
    parameters: ['field', 'old', 'new', 'sourceNode', 'distance'],
    text: {
      en: 'Type of {field} changed from {old} to {new}{distance, select, 0 {} other { in {sourceNode}}}',
      nl: 'Type van {field} gewijzigd van {old} naar {new}{distance, select, 0 {} other { in {sourceNode}}}',
    },
  },
  'ART-013': {
    about: 'resource',
    parameters: ['sourceNode', 'distance'],
    text: { en: 'Description changed in {sourceNode}', nl: 'Beschrijving gewijzigd in {sourceNode}' },
  },
  'ART-014': {
    about: 'resource',
    parameters: ['sourceNode', 'distance'],
    text: { en: 'Model {sourceNode} upstream was removed', nl: 'Model {sourceNode} stroomopwaarts is verwijderd' },
  },
  'ART-015': {
    about: 'resource',
    parameters: ['sourceNode', 'distance'],
    text: { en: 'Model {sourceNode} upstream was added', nl: 'Model {sourceNode} stroomopwaarts is toegevoegd' },
  },
  'MAT-020': {
    about: 'resource',
    parameters: ['owner', 'fingerprint'],
    text: { en: 'Confirmed by {owner}', nl: 'Bevestigd door {owner}' },
  },
  'MAT-021': {
    about: 'resource',
    parameters: ['level', 'reason'],
    text: { en: 'Maturity dropped to Level {level}; the Owner was alerted', nl: 'Maturiteit gedaald naar Level {level}; de Owner is verwittigd' },
  },
  'MAT-022': {
    about: 'resource',
    parameters: ['actor', 'changes'],
    text: {
      en: 'Changes since the last Confirmation marked seen by {actor}',
      nl: 'Changes sinds de laatste Confirmation als gezien gemarkeerd door {actor}',
    },
  },
  'PUB-040': {
    about: 'resource',
    parameters: ['owner', 'level'],
    text: { en: 'Published by {owner}', nl: 'Gepubliceerd door {owner}' },
  },
  'JRN-001': {
    about: 'resource',
    parameters: ['step', 'actor'],
    text: {
      en: 'Owner Journey: {step, select, data {Know the data} fields {Fields} admin {Table type, Grain and mappings} messages {Open Questions and Signals} pitfalls {Pitfalls} gaps {Known Gaps} parameters {Parameters} other {{step}}} gone through by {actor}',
      nl: 'Owner Journey: {step, select, data {De data kennen} fields {Velden} admin {Tabeltype, Grain en mappings} messages {Open Questions en Signals} pitfalls {Pitfalls} gaps {Known Gaps} parameters {Parameters} other {{step}}} doorlopen door {actor}',
    },
  },
  'JRN-002': {
    about: 'resource',
    parameters: ['step', 'actor'],
    text: {
      en: '{step, select, data {Know the data} fields {Fields} admin {Table type, Grain and mappings} messages {Open Questions and Signals} pitfalls {Pitfalls} gaps {Known Gaps} parameters {Parameters} other {{step}}}: nothing to add, according to {actor}',
      nl: '{step, select, data {De data kennen} fields {Velden} admin {Tabeltype, Grain en mappings} messages {Open Questions en Signals} pitfalls {Pitfalls} gaps {Known Gaps} parameters {Parameters} other {{step}}}: niets toe te voegen, volgens {actor}',
    },
  },
  'CNV-050': {
    about: 'resource',
    parameters: ['actor', 'conversation'],
    text: { en: 'Signal raised by {actor}', nl: 'Signal gemeld door {actor}' },
  },
  'CNV-051': {
    about: 'resource',
    parameters: ['actor', 'conversation', 'anomaly'],
    text: { en: 'Signal turned into an Anomaly by {actor}', nl: 'Signal omgezet in een Anomaly door {actor}' },
  },
  'CNV-052': {
    about: 'resource',
    parameters: ['actor', 'writer', 'kind'],
    text: {
      en: '{kind, select, question {Question} remark {Remark} signal {Signal} request {Request} reply {Reply} other {Message}} of {writer} deleted by {actor}',
      nl: '{kind, select, question {Question} remark {Remark} signal {Signal} request {Request} reply {Antwoord} other {Message}} van {writer} verwijderd door {actor}',
    },
  },
  'BRK-001': {
    about: 'output',
    // A Hidden Field is no longer there for who does not see it (TR-SR-53): who hid it, and when.
    parameters: ['missing', 'run', 'hidden', 'hiddenBy', 'hiddenAt'],
    text: {
      en: 'Broken: {hidden, select, yes {{missing} is a Hidden Field since {hiddenAt}, hidden by {hiddenBy}} other {{missing} no longer exists}}',
      nl: 'Broken: {hidden, select, yes {{missing} is een Hidden Field sinds {hiddenAt}, verborgen door {hiddenBy}} other {{missing} bestaat niet meer}}',
    },
  },
  'BRK-002': {
    about: 'output',
    parameters: ['restored', 'run'],
    text: { en: 'Works again: {restored} exists again', nl: 'Werkt weer: {restored} bestaat weer' },
  },
  'LEN-001': {
    about: 'output',
    parameters: ['actor', 'conversation'],
    text: { en: 'Request accepted by {actor}', nl: 'Aanvraag aanvaard door {actor}' },
  },
  'LEN-002': {
    about: 'output',
    parameters: ['actor', 'conversation', 'reason'],
    text: { en: 'Request refused by {actor}', nl: 'Aanvraag geweigerd door {actor}' },
  },
  'LEN-003': {
    about: 'output',
    parameters: ['actor', 'reason'],
    text: { en: 'Deleted by {actor}', nl: 'Verwijderd door {actor}' },
  },
} as const satisfies Record<string, LogType>;

export type LogId = keyof typeof LOG_CATALOGUE;

export function isLogId(value: string): value is LogId {
  return Object.hasOwn(LOG_CATALOGUE, value);
}
