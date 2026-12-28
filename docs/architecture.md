# LIMITBREAK | Architecture

See [progression and existing saves](progression.md) for the current ledger fields, character curve, curve 4 thresholds for three weekly sessions, award calculations and accepted penalty ceilings.

### Recovery and file verification

The existing vault store holds a bounded recovery index, two recent snapshots and at most one snapshot for each of the previous three active dates. Each snapshot follows the primary commit, compares the revision marker, and uses its own transaction so quota failure cannot roll back the primary save. The UI flags checkpoint failures. Before a replacement, the same transaction archives the current state in a separate rollback slot. Confirmed deletion clears that slot and local history. Passphrase protection encrypts retained snapshots during the transition. A missing profile or inconsistent record counts trigger the recovery screen. A damaged encrypted primary can be recovered when an encrypted snapshot still authenticates under the same passphrase.

Version 5 file exports add a timestamp, marker and SHA-256 checksum for accidental damage detection. Encrypted exports wrap the file using the existing passphrase vault. Earlier formats still import. The verifier compares a selected file with the current portable state and marker, then records the check locally. Starting a download never counts as a verification. The app cannot read files without selection, confirm iCloud file sync or recover an unavailable key. The [optional cloud service](cloud.md) is separate from file exports.

### Welcome and tutorials

Both storage paths check for a profile changing from uncreated to created during the character save. The committed transaction reports the change to the initiating tab. Restoring a save, editing a character and synchronizing other tabs do not trigger the welcome. Tutorial state stays in memory. All guide text, artwork and links ship in the offline app. Reading a guide does not produce a ledger transaction.

### Character progression and hygiene

Curve 5 tracks the daily base for character awards and the daily base for attribute and skill awards independently. The ledger retains older curves for replay. A Hygiene check-in is keyed by local date and task. A required task uses a linked daily habit with zero bonus, so the existing penalty, rest, pause, undo and backup logic applies. The weekly strip derives counts from active entries.

### Family profiles

Hearth stores an optional array of unique profile IDs on a memory, plan or bucket-list record. Older entries without the array remain valid. The write transaction validates each reference against the same character’s profile records. Nicknames and participation links stay in the local save and its backups. The participant picker can stage new profiles and commit them with the entry. Each profile derives its memories from the IDs, including memories in other sections. Removing a profile detaches only its links. Only the activity record can request family credit, using the existing once-per-day ledger source.

### Live Rivals

The site remains static. No Sites database, paid API, billing account, central player registry or always-on PC is needed. The public game uses static Cloudflare Pages hosting. The old site remains available for save exports. After explicit consent each player signs a replaceable Nostr kind 30078 event with a new per-guild key using nostr-tools. Browser Web Crypto encrypts the scorecard using AES-256-GCM with a fresh nonce. Authenticated metadata binds the sender, timestamp and channel. The room descriptor includes a random 256-bit shared key supplied via the invite URL fragment. Treat the complete link as a password. Anyone with it can join or read updates. Changing membership securely after a link leaks requires starting a new guild. There is no moderator or verified identity.

Public relay.primal.net and nos.lol WebSocket connections start only after opt-in. They see network metadata, ephemeral public identities, opaque channel, time, length and ciphertext. Relay acceptance, retention and availability vary. Events request expiration after 30 days. Signed snapshots are also cached as ciphertext locally. A withdrawal replaces a member's score with an encrypted tombstone when reachable. Neither expiration nor withdrawal guarantees deletion from peers. Membership lives in the local save, protected by the vault if enabled, and is excluded from exports and imported backups. Leave before erasing or restoring to withdraw the current score. One guild per installation, intended for small trusted groups. Clients limit retained senders to 64, including departures.

Only nicknames, level, period and lifetime XP, seven attribute totals, guild participation times and duel metadata and results are shared. Relay input cannot mutate XP, coins or the activity ledger. Rankings trust the devices. Entering an existing guild brings the current period’s XP. UTC weeks start Monday. Seasons start at guild creation and repeat every 90 days. Corrections count until the relevant window closes. Weekly results span 12 periods, seasonal results up to 150 periods. Players can claim permanent, non-XP trophies in Inventory after the participants have synced. Results reflect known participants and can differ if relays lose events. Duels start on acceptance, expire if unanswered for a week and need a final sync from both sides. Keep invite links and private keys out of logs, screenshots and test artifacts.

### Public play and Weekly rivals

The public site distributes the same static app to each visitor. Each installation or browser profile keeps its own local save. Opt-in encrypted accounts support explicit restoration to another device. Verify upload or export a backup before switching browsers or phones. Keep backups private.

The optional manual score-code board reads the current week's net XP from the local ledger. A player can share a nickname, Monday date and score as a text code. Importing a code records a self-reported snapshot in the recipient's local save. It cannot write XP, coins or activity entries. An updated code under the same nickname replaces that week's row. Monday starts a new board. No public leaderboard service receives these codes.

### Separate penalty caps

A new penalty records its daily or weekly period in the ledger. Earlier entries are classified from their quick commitment or plan. Nutrition deductions always use the daily limit. The applicable period is determined by the commitment, and its budget window uses the date grace expires. A weekly workout miss has a fixed price of 150 on Balanced and 300 on Hardcore. Other quests retain their level and repeat-miss pricing.

The first reconciliation of a pre-split save upgrades the original 30/120 and 60/240 settings pairs and accepted terms to a weekly limit of 300. Other cap pairs stay as configured. The migration also converts the old workout ceiling to a fixed price and sets a profile marker. The IndexedDB transaction persists changed terms together with the profile. Encrypted saves and restored backups use the same reconciliation. Existing ledger amounts remain unchanged.

### Weekly workout goal

The weeklyTraining flag is restricted to the explicit three-day Critical preset. It cannot be attached to an arbitrary physical objective or scheduled workout. One non-archived goal is allowed. Active workout awards supply unique local dates in each inclusive seven-day window. The first three dates populate the run checks. Completion closes the run without a second award. The backup reader checks those dates against active awards. Corrections update progress, including reopening completion. Rest overlaps, week exemptions, and pauses use the existing non-penalty outcomes. The deadline queue enforces the accepted grace period and weekly limit.

### Commitment tiers and calendar months

New editor submissions include an importance tier. The absence of a tier preserves the original daily or weekly pricing for existing saves. A tiered penalty stores its original due date, tier and monthly miss number on the ledger row. Reconciliation processes grace deadlines in order. Only charged rows contribute to the next multiplier, grouped by quest ID or quick activity and by due month. Existing deadline source keys prevent replay. Calendar month summaries derive from run history without a reset job. The optional fields travel with ordinary and encrypted backups.

### Food diary

The optional realm.foods list stores food and drink entries by UUID and local calendar date and time. It shares realm revision checks, IndexedDB persistence, vault protection and backup validation. Existing saves open with an empty diary. The diary stores user-entered serving counts and optional per-serving label fields. Derived totals sum unrounded products, distinguish zero from missing values and flag partial sums. Food entries have no ledger link and no automatic classification.

### Voluntary nutrition entries

Healthy eating uses an ordinary award with the daily source `YYYY-MM-DD/healthy`. The base reward of 2 goes through each track’s usual rate and the daily taper. A same-day Nutrition habits practice award blocks this reward, and vice versa. Both the command and backup loader enforce that rule. Neither action reads the diary. Historical practice entries keep their amounts.

An off-goal nutrition ledger entry has one active source per local date, with a category, signed character and Physical XP and an optional Nutrition habits delta. No coins change. Old entries retain zero attribute and skill costs. The three balances are protected at their individual level thresholds, including at level 100. The command checks the disclosed amount again on commit. It uses the same daily limit as daily commitments and reserves all XP below the current character level. A linked undo removes the active entry. Each XP balance is refunded independently after accounting for any earlier award reversals clipped at zero. Backup validation checks the source, category, amount, reversal and absence of other rewards. Only the Nutrition habits skill is accepted on these entries. Protected activities and imported measurements never trigger this command.

## Personal routines

Optional fields on the v5 save support prior characters. Profile.faith defaults off. Realm.devotions records local date, practice, optional note and any associated mindfulness award. Practice entries share the existing reflect source and Mental XP curve with Sanctuary. No separate competition bonus, missed-day objective or public practice label is created. Removing the last credited entry for a day reverses its linked reward. Turning the feature off retains the history.

Realm.board holds editable tasks and dated completion records. The Daily Five derives XP from local dates with five or more distinct completed tasks. Each new qualifying date contributes 5 XP. Boards without legacyDays keep 10 XP for dates already completed. The first edit records those dates. Undoing below five retires that day’s old rate. Undo below five removes that date’s contribution. The independent bar uses the standard skill curve through level 100. The optional Daily Five commitment starts with explicit acceptance and uses a separate balance. Each day short of five costs one point per missing task after the accepted grace period. A dated settlement and cursor advance together in the local save. The deduction cannot exceed the balance earned before the missed day. Rest on the due date or grace expiration and manual excuses exempt a day. Casual mode cancels the commitment. It has no effect on character coins, levels, guild scores or other penalties. Revision checks reject stale edits and date checks prevent an old screen crediting yesterday. Older one-time tasks are retired after completion and their history keeps the name used when checked. All changes use the same protected or plain local transaction and cloud archive as other realm data.

## Environment and recommendation

The starting folder is empty on Windows with Node 26, npm 11, Chrome and Edge. No Xcode, Swift or iOS simulator is installed. Build an iPhone-first installable web application with React, TypeScript, Vite, local fonts and IndexedDB. This gives the same tested game logic to touch and desktop browsers. The first release is a single-player local save per browser origin. Serve the production build over HTTPS for an iPhone install. Device testing is a release gate.

Use a Capacitor iOS shell on macOS for a future App Store build. Move storage behind the same transaction boundary to native SQLite if needed. Add explicit imports from the web save. Gate HealthKit types independently, use platform haptics and biometric authentication, and store tokens in Keychain. No claim of native integration in Phase 1.

## Boundaries

- Presentation renders the dashboard, skill branches, commitment editor, character setup and history from a snapshot. No component writes balances.
- A pure TypeScript engine accepts actions plus a clock. Curves, catalog, reward limits and defaults live outside the views. Reconcile outstanding deadlines on launch, focus, periodically and before writes. No background execution assumption.
- A repository serializes mutations through IndexedDB read/write transactions, including the read that decides whether to award. Refresh other open tabs after commit. Export a versioned JSON snapshot. Validate a replacement before atomically restoring it. Backups contain private information. They are plaintext unless passphrase protection is enabled.
- Training matches manual and imported workouts by UUID, interval and quick award. Later modules should supply their own canonical identities. A linked quest references the base event. Explicit bonuses require separate unique keys.
- Future sync should authenticate individual accounts, enforce per-owner access, merge immutable external event identities, reconcile conflicting edits and recompute projections on the server. Keep a durable outbox and tombstones. Do not merge balances. Offer local-only play.
- Optional AI runs through a loopback-only server with a per-process request limit and consent for each planning session. Return untrusted typed drafts to an editable review screen. Only approved actions cross into ordinary app commands. AI cannot create ledger entries. Private content and location are excluded by default. A study quiz uses only the passage explicitly supplied in its editor.

## Database v5

| IndexedDB store | Key | Stored values |
| --- | --- | --- |
| player | singleton | identity, avatar preset or compressed photo, goals, units, baseline, enabled attributes, tracking and difficulty preferences, rest dates |
| commitments | id | catalog activity, cadence, due day, grace and accepted penalty terms, required flag |
| ledger | id | unique transaction, ordered sequence, source, kind, local day, timestamp, signed XP and coins, attribute and skill allocation, references, optional plan ID and occurrence key |
| realm | local | wellness, finances and family logs, rewards, permanent trophies, equipped items, purchases and display preferences |
| vault | marker, sealed | revision marker for atomic conversion and optional encrypted snapshot |
| learning | local | book metadata and covers, subjects, study goals, timed and manual sessions, notes, yearly targets, active timer, flashcards, recall events and revision |
| training | local | custom exercise definitions, templates, programs and calendar changes, active session, recovery entries, equipment, Health summaries, exclusion IDs and revision |
| workouts | id | completed workouts with immutable original unit, checked sets, time span, notes, origin, optional imported UUID, program slot and ledger transaction |
| plans | id | shared quest, project and habit definitions, term snapshots, schedule cursor, tasks, files, runs, revision and event history |
 
Use forward-only schema steps in onupgradeneeded. Keep existing stores when upgrading. Balances, levels, streaks and home summaries are derived from ordered events. For future large saves add invalidatable projections and calendar indexes, retaining all original rows. Version backup format independently and reject unknown versions. The optional save service has no access to the game encryption key. No app telemetry, private API keys in the bundle or mock progress. Local device storage is subject to browser eviction. Export regularly.

## Rules

Count one quick activity reward per catalog type and local day. Detailed workouts use individual session identities. Home, manual log and commitment completion share the same source. Starter objectives are optional and expire daily. One-off daily and weekly commitments share a deadline queue and penalty caps with the recurring quest editor. Only a narrow set of constructive actions can be required. Health, finances, relationships and other sensitive outcomes cannot be required. Record difficulty terms on acceptance. Later settings can ease an existing obligation, never increase the accepted risk. Resolve in deadline order with caps grouped by assessment day and Monday-based week. Rest includes the deadline day, with an option to excuse a single obligation. An undo is a compensating transaction. Keep its source and historical award. Gross XP counts legitimate awards before penalties, excluding voided logs. Never award a streak or assess a person's ability from a baseline.

## Phase 2 implementation

Quest, project and habit definitions use one Plan record with stable IDs, revisions, acceptance terms and a local-date cursor. Each occurrence owns a check set and receives a single terminal result. The reducer compares the caller's revision before applying changes. Existing open occurrences retain their check sets when a compatible definition changes. Closed transactions keep their original title, allocations and reward amounts. Events record checklist changes and percentages.

The planner expands nested groups into leaf dependencies and rejects cycles. Dependencies block completion and prevent reopening a prerequisite while dependent work is checked. Completion is a deliberate action after all leaves are done. An optional linked activity can trigger it automatically. Each awarded occurrence points at the corresponding ledger transaction and optional base transaction. All writes occur inside the same IndexedDB transaction as reconciliation.

New and legacy deadlines share a chronological queue. Missed occurrences use expiry dates for daily and weekly caps even on return after an offline interval. Version 2 adds the plans store without replacing Phase 1 data. Version 1 backups import with an empty plan list. Version 2 validates references, schedules, attachments, task graphs, outcomes and ledger structure. A focus countdown uses a separate local timestamp and is cleared on save replacement.

The development and preview middleware hosts an optional local inference endpoint. Server files and weights are excluded from the static bundle. No request to this endpoint is served from the service worker cache. See the [Phase 2 guide](phase2.md) for privacy controls, model provenance and operational limits.

## Phase 3 implementation

The training domain lives in [src/training](../src/training). A session starts from a template snapshot. Its ID and version protect against simultaneous saves in different tabs. Starting, pausing, resuming and editing the active session persist in IndexedDB. Timers derive from timestamps. Finishing commits checked sets, a ledger reference and any linked quest changes in the same transaction. Workout corrections replace the checked sets and bump the session version. Records, previous sets, volume and graphs derive from history, so correcting a number never awards XP again.

Version 3 adds two stores. Versions 1 and 2 keep their original profile and ledger and initialize empty training state. Validation rejects broken training references, invalid set types, repeated award or schedule links, and mismatches between quest checks and workouts. Browser storage can be cleared or evicted. Unprotected backups include personal data in plaintext. The current single-player implementation reads the history and training state on writes. Profile large histories and separate photo blobs before a broad mobile release.

A program session uses its original program ID and calendar date as a stable key. Individual changes override the displayed date and template. The corresponding quest objective keeps its identity. A completed workout links to just one slot. Program XP uses a separate optional Main quest award. Removing a linked session reopens the slot and voids an already claimed completion bonus. See [Phase 3](phase3.md) for identity rules, HealthKit and test scope.

## Phase 4 implementation

The [Knowledge domain](../src/knowledge) uses a versioned learning snapshot. Version 4 adds the learning store to the existing transaction. A version 1–3 save gets an empty library and keeps its prior data. Every learning write checks the latest revision and commits with any XP, coin, quest or commitment changes. Book covers are compressed JPEG data in the local snapshot. A larger library will need independent binary storage and indexed queries.

Reading and study use separate daily totals in seconds. The first threshold goes through the same log command as Home. Additional thresholds have a unique key containing activity, local day and threshold number. The ledger records the subject for tracked study awards. From curve 3 onward, each subject uses its own local XP and the selected Knowledge skill uses its own level. There is only one character and coin award. Book completions use stable book IDs and retain a reference to the original award across edits and rereads. The restore path checks book identity, counts, references, cover format, time, reviews, calendar dates and award links.

The Study assistant shares the existing CPU model and loopback middleware. A quiz request has its own JSON schema for question and answer pairs. A roadmap becomes a draft in the same project editor used by Quest Builder. The service worker bypasses both API routes. [Phase 4](phase4.md) describes the optional ISBN connection, local inference and testing limits.

## Phases 5–7

The domain code in [realm](../src/realm) adds a versioned collection of personal entries and inventory state. A single save transaction updates the collection, related activity, explicitly linked objective and trophy checks. Matching local day and activity identifiers share Home credit. An entry that initiated a credit owns a reference to the award. Removing the entry triggers the normal undo path. Changes to text or reported mood leave XP unchanged. No outcome creates a penalty.

Purchases are separate negative coin entries with zero XP. A purchase retains its original reward name, cost, day, transaction ID and reward ID after a shop edit. A reversal after spending may leave the signed coin sum negative. Only the nonnegative spendable balance is shown, with further earnings first offsetting the adjustment. Trophy grants store the date and a unique trophy ID and can add a separate one-time coin credit. Financial milestones and manual trophies have no credit.

### Persistence and privacy

Opening an older database adds the realm and vault stores. The importer accepts formats 1–5, supplies missing stores for earlier versions and validates the replacement before committing. Private mode is opt-in. Enabling it reads the current snapshot, derives a nonexportable AES-256-GCM key via Web Crypto PBKDF2-HMAC-SHA256 with 600,000 iterations and a random 16-byte salt, and encrypts with a fresh 12-byte IV. A transaction checks for competing edits before clearing the existing stores and writing the sealed record. Locked writes compare the current record ID before committing. Save encryption and key derivation use [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey). The work factor follows [OWASP’s PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

The key stays in the active page while unlocked. Lock or reload to require the passphrase again. This does not secure a compromised device, provide secure erasure of past files or lock other already open windows. Protection covers the game snapshot and new exports. Browser metadata and public application caches are outside the vault. Back up regularly. A larger media library needs incremental blob storage and hardware testing.

### Delivery

The owner-only site packages just the generated dist directory and hosting metadata. No local saves, personal attachments, credentials or model weights are in the deployment. The [browser inference runtime](phone-ai.md) is part of the app shell. A production service worker versions the app shell by content and ignores external requests and API routes. Settings shows the current offline controller state. Loopback addresses use the Windows model server. All other hosts run opt-in inference directly on the device and never post prompts to the hosting service. Optional ISBN and place searches use external services only on demand. See the [release guide](release.md) for limitations, transfer and verification.
