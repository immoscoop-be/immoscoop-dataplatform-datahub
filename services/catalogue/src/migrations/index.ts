import type { Migration } from 'kysely/migration';
import * as collections from './0001-collections.js';
import * as resources from './0002-resources.js';
import * as collectionIcon from './0003-collection-icon.js';
import * as resourcesAfresh from './0004-resources-afresh.js';
import * as collectionsAfresh from './0005-collections-afresh.js';
import * as grainAndMappings from './0006-grain-and-mappings.js';
import * as resourceCard from './0007-resource-card.js';
import * as publication from './0008-publication.js';
import * as requests from './0009-requests.js';
import * as searchWords from './0010-search-words.js';
import * as conversations from './0011-conversations.js';
import * as fullName from './0012-full-name.js';
import * as notifications from './0013-notifications.js';
import * as learningProgress from './0014-learning-progress.js';
import * as folders from './0015-folders.js';
import * as excelKeyMessages from './0016-excel-key-messages.js';
import * as folderDescriptions from './0017-folder-descriptions.js';
import * as knownGaps from './0018-known-gaps.js';
import * as knownGapScope from './0019-known-gap-scope.js';
import * as gapPeriodWithoutField from './0020-gap-period-without-field.js';
import * as lensDeleted from './0021-lens-deleted.js';
import * as userMessages from './0022-user-messages.js';
import * as ownerUnitsInDataHub from './0023-owner-units-in-data-hub.js';
import * as slackAddresses from './0024-slack-addresses.js';
import * as ownerJourney from './0025-owner-journey.js';
import * as typeFields from './0026-type-fields.js';
import * as reliableSince from './0027-reliable-since.js';
import * as parametersIntoKeyFields from './0028-parameters-into-key-fields.js';
import * as explored from './0029-explored.js';
import * as descriptionReports from './0030-description-reports.js';
import * as messageMarks from './0031-message-marks.js';
import * as pitfallsAsItems from './0032-pitfalls-as-items.js';
import * as listRequests from './0033-list-requests.js';
import * as notes from './0034-notes.js';
import * as notesGoneFields from './0035-notes-gone-fields.js';
import * as edaStartOver from './0036-eda-start-over.js';
import * as hiddenFields from './0037-hidden-fields.js';
import * as clearance from './0038-clearance.js';
import * as clearanceEverywhere from './0039-clearance-everywhere.js';
import * as confirmationLapsed from './0040-confirmation-lapsed.js';
import * as publicationTakenBack from './0041-publication-taken-back.js';

/** The migrations of catalogue, by name; they run in the order of their names (TR-PF-09). */
export const migrations: Record<string, Migration> = {
  '0001-collections': collections,
  '0002-resources': resources,
  '0003-collection-icon': collectionIcon,
  '0004-resources-afresh': resourcesAfresh,
  '0005-collections-afresh': collectionsAfresh,
  '0006-grain-and-mappings': grainAndMappings,
  '0007-resource-card': resourceCard,
  '0008-publication': publication,
  '0009-requests': requests,
  '0010-search-words': searchWords,
  '0011-conversations': conversations,
  '0012-full-name': fullName,
  '0013-notifications': notifications,
  '0014-learning-progress': learningProgress,
  '0015-folders': folders,
  '0016-excel-key-messages': excelKeyMessages,
  '0017-folder-descriptions': folderDescriptions,
  '0018-known-gaps': knownGaps,
  '0019-known-gap-scope': knownGapScope,
  '0020-gap-period-without-field': gapPeriodWithoutField,
  '0021-lens-deleted': lensDeleted,
  '0022-user-messages': userMessages,
  '0023-owner-units-in-data-hub': ownerUnitsInDataHub,
  '0024-slack-addresses': slackAddresses,
  '0025-owner-journey': ownerJourney,
  '0026-type-fields': typeFields,
  '0027-reliable-since': reliableSince,
  '0028-parameters-into-key-fields': parametersIntoKeyFields,
  '0029-explored': explored,
  '0030-description-reports': descriptionReports,
  '0031-message-marks': messageMarks,
  '0032-pitfalls-as-items': pitfallsAsItems,
  '0033-list-requests': listRequests,
  '0034-notes': notes,
  '0035-notes-gone-fields': notesGoneFields,
  '0036-eda-start-over': edaStartOver,
  '0037-hidden-fields': hiddenFields,
  '0038-clearance': clearance,
  '0039-clearance-everywhere': clearanceEverywhere,
  '0040-confirmation-lapsed': confirmationLapsed,
  '0041-publication-taken-back': publicationTakenBack,
};
