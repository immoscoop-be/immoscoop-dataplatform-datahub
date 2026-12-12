import type { CollectionIcon, CollectionVisibility } from '@datahub/contracts';
import type { SubjectKind } from '@datahub/contracts/messages';
import type { ProbeKey } from '@datahub/contracts/eda';
import type { NoteOriginKind, NoteStatus, NoteType } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import type { HashKind, Holder, Line, MaskPattern } from '@datahub/contracts/clearance';
import type { JourneyAnswer, JourneyStepId } from '@datahub/contracts/journey';
import type { ModelType, TypeRole } from '@datahub/contracts/model-types';
import type { ColumnType, Generated } from 'kysely';
import type { LeftOutReason } from './fields.js';

/** The model types of a Resource, a fixed list (DEC-RC-10, DEC-RC-21): one definition, in @datahub/contracts. */
export { MODEL_TYPES, type ModelType } from '@datahub/contracts/model-types';
export type PartitionUnit = 'hour' | 'day' | 'month' | 'year';
/** Who requires a filter on the partition column in every query: nobody, Data Hub, or BigQuery (DEC-SR-35). */
export type PartitionFilter = 'none' | 'dataHub' | 'bigQuery';
export type MappingKind = 'is' | 'relation' | 'performedBy';
export type MappingOrigin = 'domainModel' | 'name' | 'here';
/** Where a recorded fact came from, as the step that adds a Resource says it. */
export type Origin = 'dbt' | 'test' | 'domainModel' | 'here';
export type Origins = Partial<Record<'partition' | 'clusterBy' | 'partitionFilter' | 'grain' | 'grainSentence' | 'modelType', Origin>>;

/** A timestamp: read as a Date, written as a Date or left to the database. */
type Timestamp = ColumnType<Date, Date | undefined, Date>;

/** The five steps of a Learning Card (DEC-LR-10). */
export type LearningStep = 'why' | 'core' | 'see' | 'check' | 'can';
export const LEARNING_STEPS: readonly LearningStep[] = ['why', 'core', 'see', 'check', 'can'];

/** The tables of catalogue, in camelCase (the columns are snake_case in Postgres). */
/** A field as it was at a Confirmation. */
export interface ConfirmedField {
  name: string;
  dataType: string | null;
}

/** What happened to a field after the last Confirmation; a rename shows as removed and added. */
export type SchemaChange = 'added' | 'removed' | 'retyped';

export interface CatalogueDatabase {
  /** One row per Collection, also once dissolved (TR-CO-01). */
  collections: {
    id: Generated<string>;
    name: string;
    description: string;
    /** The name of an icon of Phosphor, required; a Collection has no colour (DEC-CO-23, DEC-CO-25). */
    icon: CollectionIcon;
    /** The Owner Unit by its fixed Google ID, with its address and name when it was chosen (TR-CO-03). */
    ownerUnitId: string;
    /** The address of the Google group it once was; null since Groups are kept in Data Hub (DEC-UM-10). */
    ownerUnitEmail: ColumnType<string | null, string | null | undefined, string | null>;
    ownerUnitName: string;
    visibility: CollectionVisibility;
    /** The fixed Google ID of whoever created it, and their name at that moment. */
    createdBy: string;
    createdByName: string;
    createdAt: Timestamp;
    dissolvedAt: Date | null;
    /** What its Owner Unit tells about it, in Markdown (FR-CO-41). */
    intro: ColumnType<string, string | undefined, string>;
    /** When Clearance started for it, once every field of its Resources was confirmed; null while it works as today (DEC-PL-25). */
    clearanceStartedAt: ColumnType<Date | null, Date | null | undefined, Date | null>;
  };
  /** The folders of the Collections, at the top of one or in one of its folders (FR-CO-38). */
  folders: {
    id: Generated<string>;
    collectionId: string;
    parentId: string | null;
    name: string;
    /** Plain text under its name, at most 500 characters; empty when it has none (FR-CO-42). */
    description: Generated<string>;
    createdBy: string;
    createdByName: string;
    createdAt: Timestamp;
  };
  /** The folder a Resource or a Lens sits in; without a row it sits at the top of its Collection (FR-CO-38). */
  folderPlaces: {
    kind: 'resource' | 'lens';
    itemId: string;
    folderId: string;
  };
  /** The Log of the Collections: append-only, with a Log ID from the Log catalogue (TR-CO-04). */
  collectionLog: {
    /** A bigint in Postgres, which pg reads as a string. */
    id: Generated<string>;
    collectionId: string;
    logId: string;
    params: ColumnType<Record<string, string>, Record<string, string>, never>;
    /** The fixed Google ID of the person, or null for Data Hub itself (FR-SR-11). */
    actorId: string | null;
    at: Timestamp;
  };
  /** One row per Resource, also once withdrawn (TR-SR-02). */
  resources: {
    id: Generated<string>;
    key: string;
    /** The full name of its table in its own case, for BigQuery; null until a run brings it. */
    fullName: string | null;
    projectId: string;
    projectName: string | null;
    nodeId: string;
    name: string;
    resourceType: string;
    requestedName: string;
    displayName: string;
    description: string;
    exposures: string[];
    collectionId: string | null;
    /** From 0 · Beta to 5 · Monitored (FR-SR-07). */
    level: number;
    /** The EDA-Setup of its EDA is complete, as eda says: 3 · Confirmed is then 4 · Explored (TR-ED-05, DEC-MR-21). */
    explored: ColumnType<boolean, boolean | undefined, boolean>;
    registeredAt: Timestamp;
    updatedAt: Timestamp;
    withdrawnAt: Date | null;
    /** What the Data Admin recorded when adding it (FR-CO-33, FR-CO-34). */
    grain: ColumnType<string[], string[] | undefined, string[]>;
    grainSentence: ColumnType<string, string | undefined, string>;
    modelType: ModelType | null;
    partitionField: string | null;
    partitionUnit: PartitionUnit | null;
    clusterBy: ColumnType<string[], string[] | undefined, string[]>;
    partitionFilter: ColumnType<PartitionFilter, PartitionFilter | undefined, PartitionFilter>;
    origins: ColumnType<Origins, Origins | undefined, Origins>;
    domainModelRelease: string | null;
    /** What the Owner and the Data Team keep about it in Data Hub (FR-RC-15). */
    businessDescription: ColumnType<string, string | undefined, string>;
    intendedUse: ColumnType<string, string | undefined, string>;
    /** One text in Markdown (FR-RC-23, DEC-RC-43). */
    pitfalls: ColumnType<string, string | undefined, string>;
    /** Reliable Since (FR-RC-31): its day, as `YYYY-MM-DD`, from a later day; null from its first row or not set. */
    reliableSince: ColumnType<Date | null, string | null | undefined, string | null>;
    /** From its first row or a later day; null while not set, which is never either. */
    reliableSinceFrom: ColumnType<'firstRow' | 'day' | null, 'firstRow' | 'day' | null | undefined, 'firstRow' | 'day' | null>;
    /** Why not earlier, for a later day. */
    reliableSinceWhy: ColumnType<string, string | undefined, string>;
    reliableSinceByName: string | null;
    reliableSinceAt: Date | null;
    /** The Date Field its Owner Unit or the Data Team chose; null takes the one its table type gives (FR-RC-32). */
    dateField: string | null;
    keyFields: ColumnType<string[], string[] | undefined, string[]>;
    /** Published, by name; the first Publication is the first Confirmation (DEC-SR-07). */
    publishedAt: Date | null;
    publishedBy: string | null;
    /** Deprecated, by name, why, and what to use instead (DEC-UX-101). */
    deprecatedAt: Date | null;
    deprecatedBy: string | null;
    deprecationReason: string | null;
    insteadOf: string | null;
  };
  /**
   * The Notes of every Resource (DEC-RC-37, TR-SR-46): one row each, numbered from the sequence `note_numbers` across
   * Data Hub. Its number, Resource, type, origin and who wrote it never change, and a Note is never deleted: removed,
   * it stays as it was, its code taken for good.
   */
  notes: {
    number: ColumnType<string, string | undefined, never>;
    resourceId: string;
    type: NoteType;
    /** Null for an Observation; open, fixed or won't fix for an Issue; open or closed for a Gap (DEC-RC-40). */
    status: NoteStatus | null;
    title: string;
    body: ColumnType<string, string | undefined, string>;
    /** The conditions of the Row filter on the rows it holds on, as it keeps them (DEC-RC-44). */
    conditions: ColumnType<Condition[], string | undefined, string>;
    about: ColumnType<string[], string[] | undefined, string[]>;
    origin: NoteOriginKind;
    /** From the EDA: its EDA-Probe, its field or null for the table, and its run, by its ID in eda and when it ran. */
    edaProbe: ProbeKey | null;
    edaField: string | null;
    edaRunId: string | null;
    edaRunAt: Date | null;
    /** The Signal it is linked to; null once that is deleted. */
    signalId: string | null;
    /** The fixed Google ID and the name of whoever wrote it, and when; null for a Known Gap of before that kept neither. */
    addedBy: string | null;
    addedByName: string | null;
    addedAt: Date | null;
    changedBy: string | null;
    changedByName: string | null;
    changedAt: Date | null;
    /** Who removed it, by fixed ID and name, and when; `datahub` and Data Hub when Data Hub removed it (DEC-UX-425). */
    removedBy: string | null;
    removedByName: string | null;
    removedAt: Date | null;
    /** The fields of its conditions that had left the Resource when Data Hub removed it; null when a person did (DEC-UX-425). */
    goneFields: ColumnType<string[] | null, string[] | null | undefined, string[] | null>;
  };
  /** Each Confirmation, with the Fingerprint and the fields of that moment (FR-MR-08). */
  resourceConfirmations: {
    id: Generated<string>;
    resourceId: string;
    ownerId: string;
    ownerName: string;
    structure: string;
    types: string;
    descriptions: string;
    code: string | null;
    fields: ColumnType<ConfirmedField[], string, string>;
    confirmedAt: Timestamp;
    /** The declaration the Owner ticked, as it was shown; null for a Confirmation of before (DEC-MR-17). */
    declaration: string | null;
    /** When its Resource left the Collection it was confirmed in; it no longer lifts the Level (DEC-PL-33). Null while it holds. */
    lapsedAt: ColumnType<Date | null, Date | null | undefined, Date | null>;
  };
  /** What the Owner Unit said in a step of the Owner Journey, the newest of each answer (DEC-MR-16, OP-CL-12). */
  journeyRecords: {
    resourceId: string;
    step: JourneyStepId;
    answer: JourneyAnswer;
    userId: string;
    userName: string;
    at: Timestamp;
  };
  /** A field that changed after the last Confirmation: the warning, until it is seen (FR-MR-12). */
  resourceChanges: {
    id: Generated<string>;
    resourceId: string;
    field: string;
    change: SchemaChange;
    old: string | null;
    new: string | null;
    /** A bigint in Postgres, which pg reads as a string. */
    runId: ColumnType<string, string, string>;
    at: Timestamp;
    seenAt: Date | null;
    seenBy: string | null;
  };
  /** A description from dbt that changed: of the table when there is no field (FR-RC-17). */
  descriptionChanges: {
    id: Generated<string>;
    resourceId: string;
    field: string | null;
    before: string;
    after: string;
    runId: ColumnType<string, string, string>;
    at: Timestamp;
  };
  /** The Business Description of a field, by its name (FR-RC-16). */
  fieldDescriptions: {
    resourceId: string;
    field: string;
    text: string;
    updatedAt: Timestamp;
    /** The fixed Google ID of whoever wrote it last. */
    updatedBy: string;
  };
  /** The mapping of each field that has one (DEC-RC-05, DEC-RC-06, DEC-RC-14). */
  resourceMappings: {
    resourceId: string;
    field: string;
    kind: MappingKind;
    relationType: string | null;
    identity: string;
    subject: string | null;
    origin: MappingOrigin;
    inDomainModel: boolean;
    release: string | null;
  };
  /**
   * Each field that holds a role of the model type of its Resource, with where it came from (FR-CO-44): one role per
   * field. A role whose field left the Resource stays, as its warning (DEC-RC-23).
   */
  resourceTypeFields: {
    resourceId: string;
    field: string;
    role: TypeRole;
    origin: Origin;
  };
  /** The plain fields of a Resource, as dbt has them (FR-SR-06, DEC-SR-33). */
  resourceFields: {
    resourceId: string;
    name: string;
    position: number | null;
    dataType: string | null;
    description: string;
  };
  /** The columns of its table that are no field of a Resource (DEC-SR-33). */
  /**
   * The Hidden Fields of each Resource (DEC-RC-46, TR-SR-52): a field without a row is visible to colleagues. Who hid it,
   * by fixed Google ID and name, is null when Data Hub did, as for a field new to the Resource (DEC-RC-48).
   */
  /** The Classifications of a Collection by their own name, the fixed pair among them (DEC-PL-19, TR-PL-14). */
  classifications: {
    collectionId: string;
    name: string;
    description: ColumnType<string, string | undefined, string>;
    personal: boolean;
    mask: ColumnType<MaskPattern, MaskPattern | undefined, MaskPattern>;
    hash: ColumnType<HashKind, HashKind | undefined, HashKind>;
    createdBy: string | null;
    createdByName: string | null;
    createdAt: Timestamp;
  };
  /** The Classification of each field of a Resource; null for Not Offered on purpose, no row for not labelled (DEC-PL-20). */
  fieldClassifications: {
    resourceId: string;
    field: string;
    classification: string | null;
    setBy: string | null;
    setByName: string | null;
    setAt: Timestamp;
  };
  /** The Resources whose Classifications their Owner confirmed (FR-PL-32). */
  clearanceConfirmations: {
    resourceId: string;
    /** The fixed Google ID of who confirmed; null when Data Hub did, as at the start of Clearance (DEC-PL-32). */
    confirmedBy: string | null;
    confirmedByName: string;
    confirmedAt: Timestamp;
  };
  /** The Clearances of a Collection, `.owner` and `.datateam` among them; a deleted one stays, marked (TR-PL-14). */
  clearances: {
    id: Generated<string>;
    collectionId: string;
    name: string;
    automatic: 'owner' | 'datateam' | null;
    forApplications: ColumnType<boolean, boolean | undefined, boolean>;
    description: ColumnType<string, string | undefined, string>;
    holders: ColumnType<Holder[], string, string>;
    lines: ColumnType<Line[], string, string>;
    createdBy: string | null;
    createdByName: string | null;
    createdAt: Timestamp;
    updatedByName: string | null;
    updatedAt: Timestamp;
    deletedAt: Date | null;
  };
  hiddenFields: {
    resourceId: string;
    field: string;
    hiddenBy: string | null;
    hiddenByName: string | null;
    hiddenAt: Timestamp;
  };
  resourceLeftOut: {
    resourceId: string;
    name: string;
    dataType: string | null;
    reason: LeftOutReason;
  };
  /** The Fingerprints of the Resources (FR-SR-08). */
  resourceFingerprints: {
    id: Generated<string>;
    resourceId: string;
    runId: ColumnType<string, string, string>;
    structure: string;
    types: string;
    descriptions: string;
    code: string | null;
    takenAt: Timestamp;
  };
  /** The Log of the Resources: append-only, with a Log ID from the Log catalogue (TR-SR-03). */
  resourceLog: {
    id: Generated<string>;
    resourceId: string;
    logId: string;
    params: ColumnType<Record<string, string>, Record<string, string>, never>;
    actorId: string | null;
    at: Timestamp;
  };
  /** Per dbt project, the run of the last call of registry that was applied. */
  resourceSyncs: {
    projectId: string;
    /** A bigint in Postgres, which pg reads as a string. */
    runId: ColumnType<string, string, string>;
    syncedAt: Timestamp;
  };
  /** The Messages, each placed on its object (FR-CV-03). */
  messages: {
    id: Generated<string>;
    /** A Message ID of the Message Catalogue, such as `MSG-RES-01`. */
    type: string;
    subjectKind: SubjectKind;
    subjectId: string;
    /** The fixed Google ID of whoever wrote it, or null for Data Hub itself. */
    writerId: string | null;
    params: ColumnType<Record<string, string>, Record<string, string>, Record<string, string>>;
    state: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    /** The Message it answers: a reply, or the decision on a Request; null for the first of a conversation. */
    parentId: string | null;
    /** When its conversation last moved, and by whom: null for Data Hub itself. */
    lastAt: Timestamp;
    lastWriterId: string | null;
  };
  /** Until when a User read a conversation, by its first Message. */
  messageReads: {
    messageId: string;
    userId: string;
    readAt: Timestamp;
  };
  /** The marks of a User on a conversation, by its first Message: theirs alone (FR-CV-19). */
  messageMarks: {
    messageId: string;
    userId: string;
    mark: string;
    markedAt: Generated<Date>;
  };
  /** The outbox of notifications: every Message, from the moment it is written, until it went out (DEC-LN-02). */
  notifications: {
    messageId: string;
    createdAt: Timestamp;
    attempts: Generated<number>;
    nextAt: Timestamp;
    doneAt: Date | null;
    failure: string | null;
  };
  /** What went out of a notification, so that trying again never sends twice. */
  notificationDeliveries: {
    messageId: string;
    channel: 'email' | 'slack';
    /** An e-mail address, or the fixed Google ID of a User for a direct message in Slack. */
    address: string;
    sentAt: Timestamp;
  };
  /** What each User did with each Learning Card, by its number (FR-LR-32, DEC-LR-13). */
  learningProgress: {
    userId: string;
    card: string;
    seenAt: Timestamp;
    lastAt: Timestamp;
    step: LearningStep;
    understoodAt: Date | null;
  };
  /** What query tells about its Lenses, to decide who sees the Messages on one (FR-CV-05, DEC-CO-16). */
  lenses: {
    id: string;
    name: string;
    collectionId: string;
    resourceIds: string[];
    /** Deleted by its Owner Unit or the Data Team: its Messages stay, with it marked as deleted (FR-LE-18). */
    state: 'published' | 'waiting' | 'stopped' | 'refused' | 'deleted';
    authorId: string;
    authorName: string;
    updatedAt: Timestamp;
  };
  /** The address by which Data Hub finds a User in Slack, when it is not their Google address (FR-LN-07). */
  slackAddresses: {
    /** The fixed Google ID of the User. */
    userId: string;
    email: string;
    confirmedAt: Timestamp;
  };
  /** The newest code sent to a Slack account, to confirm it is the User's own; kept as a hash (OP-LN-08). */
  slackCodes: {
    userId: string;
    email: string;
    /** The name of the Slack account the code went to, to show while the User types it. */
    slackName: string;
    codeHash: string;
    expiresAt: Date;
    triesLeft: Generated<number>;
  };
}
