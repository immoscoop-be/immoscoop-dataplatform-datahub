# Permissions and Excel keys: technical requirements

| | |
| --- | --- |
| Realises | [Permissions and Excel keys](../functional/12-permissions-and-library-cards.md) |
| Status | Implemented; Clearance: its core and its storage implemented, the rest specified |
| Source of truth | This file |

## Requirements

<a id="tr-pl-01"></a>
### TR-PL-01 · identity keeps Excel keys as hashes, each for a year

**Status:** Implemented · **Realises:** [FR-PL-01](../functional/12-permissions-and-library-cards.md#fr-pl-01), [FR-PL-02](../functional/12-permissions-and-library-cards.md#fr-pl-02), [FR-PL-03](../functional/12-permissions-and-library-cards.md#fr-pl-03), [DEC-DH-47](../../overview/data-hub.md#dec-dh-47)

identity keeps the Excel keys in the table `excel_keys` (migration `0005-excel-keys`): per key its User, its name of 1 to 80 characters, the SHA-256 hash of the key, when it was made, last used, expires, and, once revoked, when and by whom. A key is `dhx_` followed by 24 random bytes in base64url; identity answers it once, to `POST /me/excel-keys`, with `Cache-Control: no-store`, and never again. It expires 365 days after it was made.

`GET /me/excel-keys` lists the keys of the User, newest first, revoked ones included; `DELETE /me/excel-keys/{id}` revokes one of their own. For the Data Team, `GET /excel-keys` lists every key with its User, and `DELETE /excel-keys/{id}` revokes any key. A revoked key stays, so that the list can show it.

`POST /internal/excel-keys/exchange` takes a key in its body, only from query, with its Google ID token for identity's address (`DATAHUB_QUERY_SERVICE_ACCOUNT`). A key that is not known, revoked or expired, or whose User Workspace no longer knows as active, is refused with 401. Otherwise identity reads the Groups of the User from Workspace, applies the [Naming Convention](../functional/02-user-management.md#naming-convention), and answers an Access Token of the User with them, as at a sign-in ([TR-PF-07](00-platform.md#tr-pf-07)). It notes when the key was last used, at most once a minute.

*Note of 2026-12-02 ([DEC-CH-07](../functional/13-channels.md#dec-ch-07)): migration `0016-excel-keys-per-lens` adds to a key its Lens, `lens_id` and `lens_name` as it was named when the key was made, and `ref`, twelve hexadecimal characters, unique, the reference of its own address; all three or none, none for a key of before, which is for every Lens. `POST /me/excel-keys` makes a key only with `lensId` and `lensName`, its name being the workbook. `POST /me/excel-keys/stop-all` stops every key of the User that still works. The exchange takes `ref`, the reference of the address Excel asked: with it, only the key of that address; without, only a key of before; it answers `lensId` and `ref` besides the Access Token. query tells `POST /internal/excel-keys/lens-deleted` when a Lens is deleted, and its keys stop, revoked by Data Hub. The daily `POST /internal/excel-keys/expiring` acts in the first three days of a month only: it marks told the keys that end before the end of the next month, and tells catalogue one notice per User that lists them (MSG-KEY-03).*

<a id="tr-pl-02"></a>
### TR-PL-02 · The User of a key hears that it expires, or that the Data Team revoked it

**Status:** Implemented · **Realises:** [FR-PL-03](../functional/12-permissions-and-library-cards.md#fr-pl-03), [MSG-KEY-01](../functional/message-catalogue.md#msg-key-01), [MSG-KEY-02](../functional/message-catalogue.md#msg-key-02)

Cloud Scheduler calls `POST /internal/excel-keys/expiring` of identity once a day, at 07:43 in Brussels, with the Google ID token of `datahub-scheduler` for identity's address (`DATAHUB_SCHEDULER_SERVICE_ACCOUNT`). identity marks every key that is not revoked and expires within 30 days, once, and tells catalogue of each one with [MSG-KEY-01](../functional/message-catalogue.md#msg-key-01). When the Data Team revokes the key of another User, identity tells catalogue with [MSG-KEY-02](../functional/message-catalogue.md#msg-key-02), once per key; the key is revoked whether or not catalogue answers.

identity tells catalogue at `POST /internal/excel-keys/notices` (`DATAHUB_CATALOGUE_URL`), with its Google ID token for catalogue's address, which catalogue checks (`DATAHUB_IDENTITY_SERVICE_ACCOUNT`). catalogue writes the Message on the key (subject `excelKey`, migration `0016-excel-key-messages`), which only the User of the key sees, and notifies them as its author.

<a id="tr-pl-03"></a>
### TR-PL-03 · One catalogue of Permissions, in contracts

**Status:** Implemented · **Realises:** [FR-PL-05](../functional/12-permissions-and-library-cards.md#fr-pl-05), [DEC-PL-01](../functional/12-permissions-and-library-cards.md#dec-pl-01)

`@datahub/contracts` holds the Permissions as data: per Permission its key, its part of Data Hub, whether it is yes or no or always on, and its values, each with its name, its kind (`number` with its unit, `choice` and `several` with their options, `yesno`, `text`) and its widest value; and the values of the three Permission groups to start with. identity checks every Permission group it saves against it; the services, the web app and the MCP server take the keys and values from it, typed, so that a key that is not in it does not compile.

<a id="tr-pl-04"></a>
### TR-PL-04 · identity keeps the Permission groups and the group of every User

**Status:** Implemented · **Realises:** [FR-PL-04](../functional/12-permissions-and-library-cards.md#fr-pl-04), [FR-PL-05](../functional/12-permissions-and-library-cards.md#fr-pl-05), [FR-PL-08](../functional/12-permissions-and-library-cards.md#fr-pl-08), [FR-PL-10](../functional/12-permissions-and-library-cards.md#fr-pl-10)

A migration of identity adds `permission_groups`: per group its id, name, sentence, its Permissions as JSON by key, whether it is the default (a partial unique index keeps one default), whether it is locked (Admin), and when and by whom it last changed. `users` gets `permission_group_id`, never empty: a User who signs in for the first time gets the default. `permission_group_log` keeps every move of a User and every change of a group: who, when, from what to what. identity refuses to change the group of the User who asks, to change or delete a locked group, and to move the last User out of Admin.

<a id="tr-pl-05"></a>
### TR-PL-05 · The Access Token carries the Permissions of the User

**Status:** Implemented · **Realises:** [FR-PL-11](../functional/12-permissions-and-library-cards.md#fr-pl-11), [FR-PL-14](../functional/12-permissions-and-library-cards.md#fr-pl-14)

The claims of an Access Token get `permissionGroup`, its id and name, and `permissions`, the values of the Permission group by key, in the place of `roles`. identity reads them from its database at a sign-in, at every renewal of an Access Token and at the exchange of an Excel key ([TR-PL-01](#tr-pl-01)). An Access Token lasts 15 minutes, so that a change reaches every channel within 15 minutes; no service asks identity again within that time.

<a id="tr-pl-06"></a>
### TR-PL-06 · Every service checks a Permission, never a role

**Status:** Implemented · **Realises:** [FR-PL-14](../functional/12-permissions-and-library-cards.md#fr-pl-14), [DEC-PL-01](../functional/12-permissions-and-library-cards.md#dec-pl-01)

`@datahub/auth` gives every service `can(user, key)`, `reach(user, key)`, such as `theirs` or `every`, and `value(user, key, name)`, from the claims. Every check of `roles.includes('datateam')` and of the Data Team in catalogue, query, registry, identity and the MCP server becomes a check of the Permission that covers it, with the Owner Units of the User where its reach says "their Owner Units". A route that refuses answers 403 with the key of the Permission it needs. The web app reads the Permissions of the User from `GET /me` once, at the start, and shows the sections of the rail and the actions from them and from the flags the services send per object (`canEdit`, `canPublish`), never from a role.

<a id="tr-pl-07"></a>
### TR-PL-07 · identity serves Users and Permission groups to Admin

**Status:** Implemented · **Realises:** [FR-PL-06](../functional/12-permissions-and-library-cards.md#fr-pl-06), [FR-PL-07](../functional/12-permissions-and-library-cards.md#fr-pl-07), [FR-PL-09](../functional/12-permissions-and-library-cards.md#fr-pl-09), [FR-PL-10](../functional/12-permissions-and-library-cards.md#fr-pl-10), [FR-PL-12](../functional/12-permissions-and-library-cards.md#fr-pl-12)

With `admin.open` for Users: `GET /users`, every User with their Permission group, their Groups, what they used (from their sessions, by client) and their last sign-in; `PUT /users/{googleId}/permission-group`; and the history of their group. With `admin.open` for Permission groups: `GET`, `POST`, `PATCH` and `DELETE /permission-groups`, `PUT /permission-groups/{id}/default`, and the number of Users of each. When it moves a User, or deletes a group, identity tells catalogue, which writes the Message to the User ([FR-PL-12](../functional/12-permissions-and-library-cards.md#fr-pl-12)), a new type in the Message catalogue.

<a id="tr-pl-08"></a>
### TR-PL-08 · The switch from Role Groups

**Status:** Implemented · **Realises:** [FR-PL-15](../functional/12-permissions-and-library-cards.md#fr-pl-15), [DEC-PL-07](../functional/12-permissions-and-library-cards.md#dec-pl-07)

A migration of identity makes Admin (locked, every Permission at its widest), Business analyst and Lens user (the default) from the catalogue of [TR-PL-03](#tr-pl-03), and puts every known User in Admin when their last-read roles hold `datateam`, else in Business analyst. From then on the [Naming Convention](../functional/02-user-management.md#naming-convention) gives no role, and `roles` leaves the Access Token. catalogue sends the Messages for the Data Team to the Users with `messages.dataTeam`, from identity, and to the address of the Data Team (`DATAHUB_DATA_TEAM_EMAIL`), as today.

<a id="tr-pl-09"></a>
### TR-PL-09 · The MCP server follows the Permissions of the User

**Status:** Implemented · **Realises:** [FR-PL-14](../functional/12-permissions-and-library-cards.md#fr-pl-14), [DEC-PL-05](../functional/12-permissions-and-library-cards.md#dec-pl-05), [FR-CL-28](../functional/17-claude.md#fr-cl-28)

The MCP server makes its tools per request, for its User: it registers only the tools the User may use, and the how-to-use says what they may do, with the note for Claude of their Permission group. `claude.results` decides what a result answers to Claude: in Claude, the rows as today; in a card only, the head of the result without its rows, and the values of the choices of a Preview left out, while the MCP App reads the rows through a tool only it calls; not in Claude, the link to Data Hub. In a card only, the MCP App does not pass the rows on to Claude when the User approves a run.

<a id="tr-pl-10"></a>
### TR-PL-10 · identity refuses a User set inactive

**Status:** Implemented · **Realises:** [FR-PL-17](../functional/12-permissions-and-library-cards.md#fr-pl-17), [DEC-PL-11](../functional/12-permissions-and-library-cards.md#dec-pl-11)

identity keeps on each User when they were set inactive and by whom (migration `0013-deactivate-users`). `PUT /users/{googleId}/active`, with `admin.open` for Users, sets it; never for oneself (`own_user`), and never for the last User of Admin who is still active (`last_admin`), which also holds when moving a User out of Admin. Setting a User inactive ends every session they have. While they are inactive, identity refuses them at three doors: at the callback of a sign-in, with `access_denied` and an `error_description` that starts with `account_deactivated`, which the web app turns into a message of its own; at the renewal of a session, ending all of them; and at the exchange of an Excel key. An Access Token already given stays valid until it expires, 15 minutes at most, as the services check no list. The way back in ([EC-PL-03](../functional/12-permissions-and-library-cards.md#ec-pl-03)) counts a User of Admin set inactive as one who cannot sign in.

<a id="tr-pl-11"></a>
### TR-PL-11 · One function in contracts works out what someone sees of a Resource

**Status:** Implemented · **Realises:** [FR-PL-19](../functional/12-permissions-and-library-cards.md#fr-pl-19), [FR-PL-21](../functional/12-permissions-and-library-cards.md#fr-pl-21), [FR-PL-22](../functional/12-permissions-and-library-cards.md#fr-pl-22), [FR-PL-23](../functional/12-permissions-and-library-cards.md#fr-pl-23), [FR-PL-24](../functional/12-permissions-and-library-cards.md#fr-pl-24), [DEC-PL-24](../functional/12-permissions-and-library-cards.md#dec-pl-24), [EC-PL-05](../functional/12-permissions-and-library-cards.md#ec-pl-05), [EC-PL-06](../functional/12-permissions-and-library-cards.md#ec-pl-06)

`@datahub/contracts/clearance` holds the model of Clearance as types: a Classification, a Clearance with its holders and its lines, and who runs, a User with their Groups or an application. `sightOf` is a pure function: for one Resource and whoever runs, it gives per field the rules of the Clearances they hold that reach it, each with its Row filter (the `Condition[]` of `@datahub/contracts/row-filter`), its form and the Clearance it comes from, and the lines in totals that bear on the Resource, with their k. `formOn` reads the rules of a field on a row; `fixedForm` gives the one form of a field when none of its rules has a Row filter, which a query writes as it is, where otherwise it writes a condition per row; `rowSeen` says whether a row is seen at all. The web app, the services and the MCP server decide what someone sees with it and nothing else, so that a Preview, a query, a Lens, an Excel feed, Claude and the test page agree. A large table of tests on one example Collection covers every kind of holder and line.

<a id="tr-pl-12"></a>
### TR-PL-12 · A Clearance is checked before it is saved

**Status:** Implemented · **Realises:** [FR-PL-22](../functional/12-permissions-and-library-cards.md#fr-pl-22), [EC-PL-07](../functional/12-permissions-and-library-cards.md#ec-pl-07)

`problemsOf` gives every reason a Clearance cannot be saved, against the Resources and Classifications of its Collection: holders of both kinds, a Row filter or a field by its name on a line of more than one Resource, except in a block, a Resource, field or Classification the Collection does not have, and a k that is not a whole number from 1. The service that keeps Clearances saves none with a problem. `sightOf` reads a line with a problem the most closed way, so that a Clearance stored before its check never opens more than it says.

<a id="tr-pl-13"></a>
### TR-PL-13 · What someone sees is kept per runner and Resource

**Status:** Specified · **Realises:** [DEC-PL-24](../functional/12-permissions-and-library-cards.md#dec-pl-24)

The services that use `sightOf` keep its result per runner and Resource, and work it out again when what it reads changes: a Clearance or a Classification of the Collection, a field of the Resource or its Publication, or the Groups of the runner.

<a id="tr-pl-14"></a>
### TR-PL-14 · catalogue keeps the Clearances, Classifications and labels of a Collection

**Status:** Implemented · **Realises:** [FR-PL-18](../functional/12-permissions-and-library-cards.md#fr-pl-18), [FR-PL-20](../functional/12-permissions-and-library-cards.md#fr-pl-20), [FR-PL-21](../functional/12-permissions-and-library-cards.md#fr-pl-21), [DEC-PL-17](../functional/12-permissions-and-library-cards.md#dec-pl-17), [DEC-PL-19](../functional/12-permissions-and-library-cards.md#dec-pl-19), [DEC-PL-25](../functional/12-permissions-and-library-cards.md#dec-pl-25), [DEC-PL-26](../functional/12-permissions-and-library-cards.md#dec-pl-26), [DEC-PL-27](../functional/12-permissions-and-library-cards.md#dec-pl-27), [EC-PL-08](../functional/12-permissions-and-library-cards.md#ec-pl-08)

catalogue keeps Clearance next to the Collections it is about (migration `0038-clearance`): `classifications`, per Collection its own name, description, whether it is personal data, its mask and its hash; `field_classifications`, per field of a Resource its Classification, or none for Not Offered; `clearance_confirmations`, per Resource who confirmed its fields and when; `clearances`, per Collection its own name, unique among those not deleted, whether it is `.owner` or `.datateam`, whether it is for applications, its description, holders and lines as JSON, and who changed it last; and on `collections` when Clearance started for it. A deleted Clearance stays, marked, for the Log. Names are small letters and digits with a hyphen between words; a full name adds the Collection, as `credit-leads.sales-be`.

The first read of a Collection's Clearances makes what every Collection has: the fixed pair `common` and `personal-data`, and `.owner` and `.datateam`, each granting view on everything. `.owner` is held through the Owner Unit and `.datateam` by the Data Admins, the Users whose Permission group holds `resources.assign`, whatever is stored; `.datateam` never changes, and `.owner` keeps its name and only its lines change. A label that names a Classification the Collection does not have is read as Not Offered ([OP-PL-03](../functional/12-permissions-and-library-cards.md#op-pl-03)). A field the Resource stands on is never Not Offered ([DEC-RC-47](../functional/05-resource-card.md#dec-rc-47)).

The routes, each for who holds `clearances.manage` for the Collection, refused with 403 otherwise and 404 for a Collection they do not see: `GET /collections/{id}/clearance` gives its Clearances with their problems, its Classifications with how many fields are in each and which Clearances name them, and per Resource its fields with their labels, what Data Hub suggests and what locks them; `POST`, `PATCH` and `DELETE` on `/collections/{id}/clearances[/{clearance}]` and on `/collections/{id}/classifications[/{name}]` change them, a Clearance only without problems ([TR-PL-12](#tr-pl-12)); `PUT /resources/{id}/classifications` labels fields; `POST /resources/{id}/classifications/confirm` confirms them, taking what Data Hub suggests for a field nobody labelled; and `POST /collections/{id}/clearance/test` says what a User with their Groups, a Group or an application sees, with a change to one Clearance not saved yet. Renaming a Classification renames it in every label and line; one with fields in it is not deleted, and deleting an empty one takes it out of every line. Every change goes into the Log of the Collection (`COL-016` to `COL-026`) or of the Resource (`RES-027` to `RES-029`).

`@datahub/contracts/permissions` gains `clearances.manage`, Manage Clearances, in the part Collections, with the reach of `collections.manage`: every Collection in the starting group Admin, those of their Owner Units in Business analyst, off in Lens user. identity's migration `0017-clearances` gives every Permission group it as that group holds `collections.manage`, so that nothing changes for anyone; the Permission groups in Admin show it with its texts in English and Dutch, which say it takes effect once Clearance starts.

The last Resource of a Collection confirmed starts Clearance for it. A public Collection then gets `company`, held by All Users, granting view on every field offered, unless its Owner made a Clearance of their own before ([OP-PL-04](../functional/12-permissions-and-library-cards.md#op-pl-04)). Until a Collection started, `sight` gives nothing for its Resources, so that it works as today: Clearance ships dark.
