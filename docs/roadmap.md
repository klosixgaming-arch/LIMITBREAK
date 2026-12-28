# Delivery plan and checklist

- [x] Signed Android Trusted Web Activity release, app-link association, Android-specific guidance, Pixel Chrome and iPhone WebKit browser coverage. See [Android](android.md).
- [ ] Physical Android installation, verified invite opening and update test.

- [x] Daily Five voluntary commitment with 1 XP lost per missing task, once per day after grace. Run `node tests/daily-penalties.mjs` for mobile offline and restart checks.
- [x] The Daily Five, independent XP and daily completion history, rolling one-time errands and recurring chores. Optional Faith & Religion practices, history and shared mindfulness credit. Both have tutorials and use the existing save, backup and recovery paths. Run `node tests/routines.mjs` and `npm test`.
- [x] Optional encrypted cloud accounts, automatic uploads, version history and code-based recovery on the Pages origin. See [cloud operations](cloud.md). Run `node tests/cloud.mjs` after the build.
- [ ] Confirm recovery on physical iPhones and monitor storage availability as the group grows.

- [x] Local snapshots, pre-restore rollback, encrypted portable backup, file verification and weekly Home reminder. Run `node tests/backup.mjs` after building. The local test removes a disposable character record and corrupts the encrypted primary to exercise recovery. Set PUBLIC_URL for a clean-browser restore test without those fault injections.
- [ ] Confirm the native iPhone share sheet and iCloud Drive sync on a physical phone.

- [x] One-time character welcome, optional four-step tour and 25 searchable in-app guides. Run `node tests/journey.mjs` after a production build to test character creation, edits, restore, offline access, mobile layout and guide navigation. Set PUBLIC_URL to verify the hosted release.

- [x] Family time and shared memories across Hearth profiles. Check participant links, optional profiles and single daily credit with `npm test` and `node tests/family.mjs` after building. Set PUBLIC_URL to test the live app.

- [x] Curve 5 character pacing with legacy bar protection and separate workout rewards. Daily Hygiene check-ins with opt-in penalties. See [progression](progression.md) and tests/long-climb.test.mjs.
- [x] Static Pages migration. Run tests/pages-transfer.mjs with TARGET set to the permanent game URL to verify old-to-new save transfer, mobile layout, undo and a missed required task.
- [ ] Retire the old address after players have transferred their local saves.

- [x] Public play with independent local characters and opt-in Weekly rivals score codes. Run `npm test` and `node tests/public.mjs --rivals` after building to check isolated players, persistence and score exchange. Set PUBLIC_URL to exercise a hosted build.
- [x] Live Rivals with private invitations, automatic encrypted score updates, UTC rankings, 90-day championships and duels. Run `node tests/guild.mjs --season` against the local build on port 4173 for simulated rollover, and `node tests/guild.mjs` for real relay exchange with synthetic players. Set PUBLIC_URL only for the latter to target production.
- [ ] Independently verified scores and account recovery would require a separate authority and player identity.

Daily and weekly penalty limits now operate independently. Weekly workouts use a fixed Critical price. Verify the old-save upgrade, independent day and week limits, Monday reset, grace and recovery with `npm test` and `node tests/weekly-goal.mjs` after building.

Weekly workout goal supports three distinct training days per cycle, explicit Critical acceptance, Strength or Endurance selection, automatic completion and recovery exemptions. Verify with `npm test` and `node tests/weekly-goal.mjs` after building. The mobile tests use simulated time and browser engines.

Commitment tiers include five choices, level scaling, monthly repeat penalties, separate daily and weekly limits, monthly recurrence, and counts in recurring quest details. Verify with `npm test`, `node tests/browser.mjs` and `node tests/phase2.mjs` after building. The split-cap upgrade and fixed weekly workout pricing are documented in the architecture overview.

The food diary includes food and drink entries, portions, optional label totals, repeat, search, corrections, offline persistence and backup validation. Run `node tests/food.mjs` after building. Physical iPhone testing remains a manual check.

The food diary has a once-daily Healthy eating reward with a shared limit for Nutrition habits practice. The optional off-goal adjustment remains separate. The [optional food and drink check-in](progression.md#food-and-drink-check-ins) shows the three XP amounts before confirmation. Shared limits, per-level protection, independent refunds and backup checks cover Character, Physical and Nutrition habits. Run `node tests/nutrition.mjs` after the production build to check both mobile browser engines.

All seven attributes, their skills and custom study subjects progress independently. Three weekly sessions at each track’s benchmark target 8–10 years for an attribute and 5–7 years for a skill. The mobile skill tree shows the benchmarks. The [progression update](progression.md) adds higher advancement costs, level-based rewards and losses, reduced rewards for large same-day totals, and a rate breakdown. Legacy saves keep their existing level and current bar. Review long-term pacing against actual play before changing the next set of balance values.

The [phone AI update](phone-ai.md) adds offline browser inference without the Windows server. The [0.7.0 release checklist](release.md) covers the private PWA, testing and remaining device work. The [Knowledge guide and verification checklist](phase4.md) covers the library, learning tools and XP decisions. See the [training checklist and native test plan](phase3.md) and [Phase 2 checklist](phase2.md). The web workout module is implemented. The Swift bridge still needs a signed iOS host and device verification. Phases 5 and 6 have working web modules. Phase 7 has browser coverage, with physical iOS testing and original sound integration still open.

1. **Foundation** — build design primitives and five destinations. Implement local saves, configurable progression and penalty tests before connecting the dashboard. Add character setup, optional starter activities, a narrow commitment flow, XP history, skill detail and settings. Verify real saves in a fresh browser, offline reload, small screens and keyboard interaction. Validate separately on physical iPhones before release.
2. **Quests and projects** — recurrence, nested objectives, project dependencies, goal map, habits and editable approved AI drafts. Test checklist percentages, duplicate protection and consent.
3. **Physical** — exercise and program database, workout timers, records, volume, statistics, HealthKit adapter. Verify unit conversion, calculations, safety constraints and import deduplication.
4. **Knowledge** — library, sessions, study tools and analytics. Verify offline tracking and single completion bonuses.
5. **Additional attributes** — protected wellness logs, financial planning, family memories and sourced activity suggestions. Verify private data isolation and outcome exemptions.
6. **Rewards** — shop, achievements, inventory and cosmetics. Verify coin debits, redemption history and permanent unlocks across regression.
7. **Polish and release** — original effects, native feedback, recaps, accessibility, performance, security, upgrade and recovery drills.

Each phase requires a feature-by-feature pass for visible controls, saved state, offline behavior, reward arithmetic and mobile layout. Keep unbuilt features out of production actions. See the root README for actual status and verification.
