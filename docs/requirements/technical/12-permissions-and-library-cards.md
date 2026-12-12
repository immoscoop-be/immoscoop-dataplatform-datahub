# Permissions and Excel keys: technical requirements

| | |
| --- | --- |
| Realises | [Permissions and Excel keys](../functional/12-permissions-and-library-cards.md) |
| Status | Implemented; Clearance: its core, its storage, its start, its pages and what the members of a Group get through it implemented, the rest specified |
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

<a id="tr-pl-15"></a>
### TR-PL-15 · catalogue starts Clearance in every Collection at once, every field `common`

**Status:** Implemented · **Realises:** [DEC-PL-32](../functional/12-permissions-and-library-cards.md#dec-pl-32), [DEC-PL-25](../functional/12-permissions-and-library-cards.md#dec-pl-25), [DEC-PL-20](../functional/12-permissions-and-library-cards.md#dec-pl-20)

catalogue's migration `0039-clearance-everywhere` starts Clearance in every Collection that is not dissolved, in one transaction, every Collection locked until it is done. It makes what every Collection has ([TR-PL-14](#tr-pl-14)). Every field of a Resource that is not withdrawn and that nobody labelled gets `common`, and a field hidden today that the Resource does not stand on gets Not Offered, so that colleagues see what they see today. Every Resource not confirmed yet is confirmed by Data Hub, its `clearance_confirmations.confirmed_by` empty, with `RES-029` in its Log. Every Collection then starts, with `COL-026` in its Log, Data Hub as the actor. A public Collection without a Clearance of its own gets `company`, held by All Users, view on every field offered, with `COL-016` ([OP-PL-04](../functional/12-permissions-and-library-cards.md#op-pl-04)); any other is public while a Clearance of its own for people is held by All Users, private otherwise, with `COL-004` when that changes ([TR-PL-17](#tr-pl-17)). An empty Collection is started too ([OP-PL-08](../functional/12-permissions-and-library-cards.md#op-pl-08)). Undone, the migration takes back the start and the Confirmations Data Hub made; the labels, the Clearances and private and public stay, as an Owner could have chosen them.

A Collection made later, and a Resource that comes into a Collection later, are still labelled and confirmed by its Owner, as [TR-PL-14](#tr-pl-14) says. While Clearance has not started for a Collection, Who sees it says so above its tabs: it works as before, public or private, every field as it is, until the fields of every Resource are confirmed, with how many Resources still wait ([DEC-PL-35](../functional/12-permissions-and-library-cards.md#dec-pl-35)).

<a id="tr-pl-16"></a>
### TR-PL-16 · A Resource that leaves its Collection drops to 2 · Described, and its Confirmation lapses

**Status:** Implemented · **Realises:** [DEC-PL-33](../functional/12-permissions-and-library-cards.md#dec-pl-33), [FR-CO-08](../functional/03-collections.md#fr-co-08), [EC-PL-06](../functional/12-permissions-and-library-cards.md#ec-pl-06)

When a Resource is taken out of its Collection ([FR-CO-43](../functional/03-collections.md#fr-co-43)), catalogue takes its Level down to 2 · Described where it was higher, in the same transaction: `MAT-021` in its Log with the reason `collection`, and the Message of a Level that drops, cause `collection`, with the name of the Collection it left ([MSG-RES-05](../functional/message-catalogue.md#msg-res-05)). Its Confirmations lapse: migration `0040-confirmation-lapsed` gives `resource_confirmations` the column `lapsed_at`, which the removal sets, and catalogue works out the Level from the last Confirmation that did not lapse, so that the nightly run does not raise it again. Its `clearance_confirmations` row goes, so that its Classifications wait for a Confirmation again; the labels of its fields stay. A Resource at 2 or below drops nothing. Its Publication stays ([OP-PL-06](../functional/12-permissions-and-library-cards.md#op-pl-06)).

*Note of 2026-12-12: a published Resource keeps its Publication, and in its new Collection only `.owner` and `.datateam` reach it until it is confirmed there, which brings its Level back ([DEC-PL-36](../functional/12-permissions-and-library-cards.md#dec-pl-36), [TR-PL-23](#tr-pl-23)).*

<a id="tr-pl-17"></a>
### TR-PL-17 · Private and public follow the Clearances once Clearance started for a Collection

**Status:** Implemented · **Realises:** [DEC-PL-14](../functional/12-permissions-and-library-cards.md#dec-pl-14), [FR-PL-18](../functional/12-permissions-and-library-cards.md#fr-pl-18)

Once Clearance started for a Collection, catalogue keeps `collections.visibility` in step with its Clearances: public while a Clearance of its own for people, not deleted, is held by All Users, private otherwise. It works it out again when Clearance starts, and when a Clearance is made, deleted, or its holders change, and writes `COL-004` with the new visibility when it changes, in the name of whoever made the change, or Data Hub at the start. `PATCH /collections/{id}` then refuses to change the visibility, 409 `clearance_started`, saying it follows the Clearances; the same value as before passes, so that a form that sends every field still saves. `GET /collections/{id}` gives `clearanceStartedAt`, null until Clearance started.

<a id="tr-pl-18"></a>
### TR-PL-18 · The History of a Clearance or a Classification is its part of the Log of the Collection

**Status:** Implemented · **Realises:** [FR-PL-26](../functional/12-permissions-and-library-cards.md#fr-pl-26), [FR-PL-31](../functional/12-permissions-and-library-cards.md#fr-pl-31), [DEC-PL-35](../functional/12-permissions-and-library-cards.md#dec-pl-35)

`GET /collections/{id}/clearances/{clearance}/history` and `GET /collections/{id}/classifications/{name}/history`, for who holds `clearances.manage` for the Collection, give the entries of the Log of the Collection about one Clearance (`COL-016` to `COL-021`) or one Classification (`COL-022` to `COL-025`), newest first, each with its Log ID, parameters, English text and time, and the start of Clearance (`COL-026`). catalogue reads them back in time from the name the Clearance or Classification has now: a rename to that name gives the name it had before, and the entry that made it, or one that deleted an earlier one by the same name, is where its History begins. A full name is compared by its own part, so that a renamed Collection does not cut the History. One deleted, or that does not exist, is 404. The page of one Clearance and of one Classification shows it in its part History, each entry with its day and its text in the language of the User.

*Note of 2026-12-12: the History of a Clearance says what changed, one row per change, from the lines and holders its Log Entries keep before and after ([DEC-PL-42](../functional/12-permissions-and-library-cards.md#dec-pl-42), [TR-PL-24](#tr-pl-24)); the History of a Classification is unchanged.*

<a id="tr-pl-19"></a>
### TR-PL-19 · Test from one User runs with the Groups identity gives

**Status:** Implemented · **Realises:** [FR-PL-29](../functional/12-permissions-and-library-cards.md#fr-pl-29), [DEC-PL-35](../functional/12-permissions-and-library-cards.md#dec-pl-35)

identity answers `POST /internal/users/test`, `{ user }` with the fixed Google ID of one User, only to catalogue with its Google ID token for identity's address: their name, whether their account is active, the Groups of Data Hub they are in now, as their next Access Token carries them, and the Permissions their Permission group has on; none of either for an account no longer active, 404 for a User Data Hub does not know. `POST /collections/{id}/clearance/test` takes `{ runner: { user } }` without Groups: catalogue asks identity and runs as that User, with `.datateam` when their Permission group holds `resources.assign`, and answers what they see with `user` (ID, name, active); 404 `unknown_user`, 503 when identity does not answer. Every answer of Test names the Clearances the runner holds (`held`) and those of its Groups that hold a Clearance of the Collection (`through`), never their other Groups. The tab Test starts from a User found by name.

<a id="tr-pl-20"></a>
### TR-PL-20 · Movements reads the log of each Group in identity

**Status:** Implemented · **Realises:** [FR-PL-30](../functional/12-permissions-and-library-cards.md#fr-pl-30), [DEC-PL-30](../functional/12-permissions-and-library-cards.md#dec-pl-30), [DEC-PL-35](../functional/12-permissions-and-library-cards.md#dec-pl-35)

identity answers `POST /internal/groups/movements`, `{ groups, since, allUsers }`, only to catalogue with its Google ID token: who was added to or taken off each Group asked since that moment, newest first and at most 500, from `group_log`, each with the Group, when, joined or left, who by their ID and name once they signed in, else their address, and who added or took them off; and with `allUsers`, how many Users came into Data Hub per day (UTC) at their first sign-in, counted and never named. `GET /collections/{id}/clearance/movements`, for who holds `clearances.manage` for the Collection, asks it for the Groups that hold a Clearance of the Collection, `.owner` through the Owner Unit, over the last 90 days ([OP-PL-09](../functional/12-permissions-and-library-cards.md#op-pl-09)). Each movement comes with the Clearances its Group holds and whether that Group opens personal data: a field of a personal Classification its members see in some form through it that All Users do not; the new Users with the Clearances held by All Users and whether those open any. 503 when identity does not answer. The tab Movements lists them, all, joined or left, each with who did it and, per Clearance, a link and what it gives.

<a id="tr-pl-21"></a>
### TR-PL-21 · catalogue tells the Data Team when a save opens personal data through a Clearance

**Status:** Implemented · **Realises:** [DEC-PL-15](../functional/12-permissions-and-library-cards.md#dec-pl-15), [FR-PL-27](../functional/12-permissions-and-library-cards.md#fr-pl-27), [MSG-COL-02](../functional/message-catalogue.md#msg-col-02)

When a Clearance is made, or its lines or holders change, catalogue works out in the same transaction what the save opens of personal data, with `personalOpening` of `@datahub/contracts/clearance`, the rule by which the page asks first: the personal Classifications its grants give, by name, as personal, on every field but those excepted, or through a field named on a line of one Resource, and did not give before, a new Clearance giving none before; and every one they give once All Users or an application comes to hold it. A block and a line in totals open nothing. When that is any, it writes [MSG-COL-02](../functional/message-catalogue.md#msg-col-02) on the Collection, from Data Hub to the Data Team: the full name of the Clearance, the personal Classifications it opens, whether it now reaches All Users, its applications by name or its other holders, and who saved it, who is not told (`actorId`). `.owner` and `.datateam` write none: they hold the data of the Owner Unit and of the Data Team itself. A Group or a User that comes to hold a Clearance that gives personal data writes none either: that is not a new Clearance or application, and Movements shows it ([TR-PL-20](#tr-pl-20)). It is written whether or not Clearance started for the Collection, as the save decides what opens once it does ([OP-PL-11](../functional/12-permissions-and-library-cards.md#op-pl-11)).

<a id="tr-pl-22"></a>
### TR-PL-22 · catalogue gives a colleague the fields of a Resource their Clearances give them, each with its form

**Status:** Implemented · **Realises:** [FR-PL-33](../functional/12-permissions-and-library-cards.md#fr-pl-33), [DEC-PL-20](../functional/12-permissions-and-library-cards.md#dec-pl-20), [DEC-PL-22](../functional/12-permissions-and-library-cards.md#dec-pl-22), [DEC-PL-24](../functional/12-permissions-and-library-cards.md#dec-pl-24)

`GET /resources/{id}`, and every answer that gives a Resource after a change, gives a User who does not see its Hidden Fields, outside its Owner Unit and the Data Team, the Resource as before, without its Hidden Fields ([TR-SR-52](04-stacks-and-resources.md#tr-sr-52)); once Clearance started for its Collection, catalogue then works out their Sight with `sightOf` ([TR-PL-11](#tr-pl-11)) and keeps only the fields it gives them as is, masked or hashed on every row they see, with `formOnEveryRow` of `@datahub/contracts/source-cte`, as the line of a Resource on the query page tells it for a query without a Filter. Each field it keeps carries `gets`: its form (`view`, `masked` or `hashed`), whether its Classification is personal data, and for a masked field the mask pattern of its Classification, which the web app shows as an example; the Resource carries `cleared: true`, and `visibleFields` counts the fields it keeps. A field that comes in none of these forms on some row they see, or only in totals, is left out until [OP-UX-180](../../design/principles.md#op-ux-180) is decided; a field Not Offered has no rule and is never there ([DEC-PL-20](../functional/12-permissions-and-library-cards.md#dec-pl-20)).

The name of a field they do not get never leaves catalogue in that answer: its partition, cluster columns, Grain, fields of its model type, mappings and the field a mapping starts from, Date Field and Key Fields are kept only where they name a field they get; a Note in force goes when it names another field; the changes, the descriptions from dbt that changed, the reports and the Key Fields the Owner Journey still asks a description of go when they are about one. The Owner Unit and the Data Team, who see the Hidden Fields, and every User before Clearance started for the Collection, get the answer as before, without `cleared` or `gets`.

*Note of 2026-12-12: a partition on a pseudo-column of the partitioning of its table, such as `_PARTITIONTIME`, names no field and is kept ([TR-SR-74](04-stacks-and-resources.md#tr-sr-74)).*

<a id="tr-pl-23"></a>
### TR-PL-23 · A published Resource that moved reaches the other Clearances of its new Collection from its Confirmation there

**Status:** Implemented · **Realises:** [DEC-PL-36](../functional/12-permissions-and-library-cards.md#dec-pl-36), [EC-PL-06](../functional/12-permissions-and-library-cards.md#ec-pl-06), [FR-CO-08](../functional/03-collections.md#fr-co-08), [FR-PL-32](../functional/12-permissions-and-library-cards.md#fr-pl-32)

catalogue tells a Resource that came into its Collection with its Publication from what it keeps already, without a mark of its own (`awaitsConfirmation` in `confirmations.ts`): it is published, its Confirmations all lapsed when it left the Collection they were made in ([TR-PL-16](#tr-pl-16)), and its Classifications are not confirmed in its new Collection (`clearance_confirmations`). Until they are, it counts as not published for everyone outside its Owner Unit and the Data Team, as before a Publication ([DEC-PL-18](../functional/12-permissions-and-library-cards.md#dec-pl-18)). The Sight gives the other Clearances of the Collection nothing of it, as `published` of its `ResourceFacts` is false, so neither `GET /resources/{id}/source`, nor the tab Columns of a colleague ([TR-PL-22](#tr-pl-22)), nor Test gives them a field of it. Who sees a Resource follows the same gate: a colleague who sees the Collection gets 404 for its page, its Log and its Source, and does not find it among the Resources of the Collection, on its page, in the search, in related Resources or in lineage. `GET /resources/{id}`, the Resources of a Collection and `GET /collections/{id}/clearance` give it to its Owner Unit and the Data Team with `awaitingConfirmation: true`. A Resource never published waits for its Publication as before, and one published in its own Collection is not touched. A published Resource that moved since `0040-confirmation-lapsed` and is not confirmed in its new Collection yet waits from this release on.

`POST /resources/{id}/classifications/confirm` confirms it there, in the same transaction as its Classifications: a Confirmation of the Resource kept with the Fingerprint of that moment, in the name of who confirms and without a declaration ([FR-MR-08](../functional/06-maturity-and-release.md#fr-mr-08)), `MAT-020` in its Log, and its Level back as a Confirmation brings it: from 2 · Described to 3 · Confirmed, or 4 · Explored while its EDA-Setup is complete ([DEC-MR-21](../functional/06-maturity-and-release.md#dec-mr-21)), with `RES-002` and the reason `confirmed`. Below 2 · Described its maturity allows no more: its Level stays, and the Confirmation lifts it once dbt describes it again. From then on the other Clearances of the Collection reach it. Publish and the Confirmation share how a Confirmation is kept (`keepConfirmation`). Who confirms is who may confirm its Classifications, with `clearances.manage` for the Collection ([DEC-PL-27](../functional/12-permissions-and-library-cards.md#dec-pl-27)), the Data Admins among them ([OP-PL-13](../functional/12-permissions-and-library-cards.md#op-pl-13)).

On the tab Columns in the mode of its Owner, the notice of the Confirmation says, in English and Dutch, that the Resource was published in another Collection, that only the Owner Unit and the Data Team see it until it is confirmed here, and that Confirm opens it to colleagues and brings its Level back; after Confirm, the page reads the Resource again, with its Level. Nothing else marks it yet ([OP-UX-183](../../design/principles.md#op-ux-183)).

<a id="tr-pl-24"></a>
### TR-PL-24 · The Log keeps the lines and holders of a Clearance before and after each change, and its History says what changed

**Status:** Implemented · **Realises:** [DEC-PL-42](../functional/12-permissions-and-library-cards.md#dec-pl-42), [FR-PL-26](../functional/12-permissions-and-library-cards.md#fr-pl-26)

catalogue keeps in the Log Entry of a Clearance what changed, as JSON in its parameters: `COL-016` the holders and the lines it was made with (`holders`, `lines`), the Clearance `company` of the start of Clearance included; `COL-017` its lines before and after (`before`, `after`), also when a Classification removed takes lines with it; `COL-018` its holders before and after. `COL-016` and `COL-017` also keep the Display Name of every Resource their lines name, by ID (`resources`), as it was at that moment. The text of each entry stays as it was ([log-catalogue](../functional/log-catalogue.md)). Only the History of the Clearance gives them, to who holds `clearances.manage` for the Collection ([TR-PL-18](#tr-pl-18)); `GET /collections/{id}/log` and the latest change of a Collection leave them out (`shownInLog` in `log.ts`), as every User who sees the Collection reads its Log.

The page of a Clearance works out from them what each entry says (`historySentences` in `lib/clearance.ts`), one row per change, each with the day of the entry, the name of who made it in bold, and one plain sentence in the language of the User, as [collection-clearance](../../design/screens/collection-clearance.html) draws it: made, with what it gives and a row per holder; a line added or taken off, naming its Resources, or an aggregate line its Resource; a line changed, one row per part that changed, in the order of its card: its verb and form, its Resources, its row filter, its fields, and for an aggregate line its smallest group, Group by, Measures and Filter on; a holder added or taken off; renamed; its description written. Lines have no order ([DEC-UX-441](../../design/principles.md#dec-ux-441)): a line in both is no change, wherever it stands; of the others, a line on the same Resources, and else the first one left of the same kind, aggregate or not, is that line changed. A Resource is named by its Display Name now, and once it left the Collection by the one the entry kept; a holder by the name identity gives it, read with the others of Who sees. A rename and a description written read so for every entry, as their Log Entry always said enough; the making and a change of the lines or holders written before this, the deletion, and an entry about something else keep the text of the Log. What the drawing does not show was built as the simplest reading ([OP-UX-187](../../design/principles.md#op-ux-187)).

*Note of 2026-12-12: the smallest group set names its aggregate line, "set the smallest group to 5 on the aggregate line on Credit lead funnel" ([DEC-UX-460](../../design/principles.md#dec-ux-460)).*

<a id="tr-pl-25"></a>
### TR-PL-25 · catalogue works out what the members of a Group get through it, and what it changes for a colleague, from the Groups identity gives

**Status:** Implemented · **Realises:** [FR-PL-34](../functional/12-permissions-and-library-cards.md#fr-pl-34), [DEC-PL-30](../functional/12-permissions-and-library-cards.md#dec-pl-30), [DEC-PL-42](../functional/12-permissions-and-library-cards.md#dec-pl-42), [DEC-UX-456](../../design/principles.md#dec-ux-456)

identity keeps the Group, catalogue the Clearances; catalogue answers. `GET /groups/{id}/clearance` asks identity `GET /groups/{id}` with the Access Token of the User, to learn whether they are in the Group or manage it ([FR-UM-18](../functional/02-user-management.md#fr-um-18)), and answers 404 for a Group that does not exist and 403 for anyone else. It gives, per Collection where Clearance started and the Group holds a Clearance (`heldBy` in `clearances.ts`, `.owner` of the Collections it is the Owner Unit of among them), each of those Clearances: its lines as they reach published Resources only, `.owner` as it is ([DEC-PL-18](../functional/12-permissions-and-library-cards.md#dec-pl-18)), how many Resources it gives a field of, whether it is a ceiling, which gives nothing and caps what other Clearances give ([DEC-PL-22](../functional/12-permissions-and-library-cards.md#dec-pl-22)), and whether it gives a field of a personal Classification; with the Owner Unit that decides it, the Display Names of the Resources its lines name, and whether the User sees the Collection (`getsOf` in `group-effect.ts`).

`POST /groups/{id}/clearance/changes` takes `{ emails }`, 1 to 20 addresses, from who manages the Group only, and gives per colleague what being in the Group changes for them: per Collection, whether they see something of it without the Group and with it, and each field whose form changes, from and to, marked when it holds on some rows only; and whether, without the Group, another Group of theirs already gives them something there, which it never names (`changesFor`). It asks identity for their Groups now and their Permissions through the internal route `POST /internal/people/runners`, which answers only catalogue, with its Google ID token for identity's address, as `POST /internal/users/test` ([TR-PL-19](#tr-pl-19)) and `POST /internal/groups/runners` ([TR-SR-64](04-stacks-and-resources.md#tr-sr-64)) do: a colleague who has not signed in yet with the Groups their address is in and the default Permission group they get at their first sign-in, one who can no longer sign in with none, for whom nothing changes. catalogue then works out their Sight without the Group and with it by `sightOf`, the one function every query uses ([DEC-PL-24](../functional/12-permissions-and-library-cards.md#dec-pl-24)), on every row and on each Row filter of the lines alone, `.datateam` included for a Data Admin.

On Groups, the web app shows them as What members get, above the members, also to a member who does not manage the Group, read only; the words of a Clearance are those Data Hub writes from its lines ([DEC-PL-28](../functional/12-permissions-and-library-cards.md#dec-pl-28)). Whoever manages it reads, under each colleague suggested, what the Group changes for them; on the hover of the cross of a member, what they lose; after adding or taking out, in their row, what changed, with Undo until the page is left; and, before deleting it, what its members lose through its Clearances, unless another Group gives it. The history of the Group keeps who was added or taken out, as before. What the drawing does not show was built as the simplest ([OP-UX-192](../../design/principles.md#op-ux-192)). Nothing is stored: no migration.
