# LIMITBREAK · Training hall

Open **Home → Training hall** or **Skills → Physical → Training hall**. The mobile layout keeps the five existing destinations. The training banner shows your Physical level and weekly session and set counts. No example workouts or records are inserted into a save.

## Plan a week

1. Choose **Preferences** to select available equipment and opt into previous-performance targets. Leaving the equipment list empty shows everything. Suggestions recall a previous session without making automatic increases.
2. In **Planner**, filter the eight starter templates by goal. **Customize** copies one into an editable template. **New template** starts empty. Give it a name, choose a goal, add exercises and set optional targets, rest times and order. Save it. Editing an existing custom template affects future starts. Saved workouts retain their original sets.
3. Select **New program**, name the program, choose a goal, start date and duration of 1–36 weeks. Pick weekdays and assign a template to each. **Match days to goal** rotates compatible templates when available. A program week begins on its start date.
4. Opt into **Make this a Main quest** for weekly milestones and a separate 500 XP completion bonus. Only logged program sessions advance the checklist. Claim the bonus in Quests after every scheduled slot is complete. Skipping a workout never incurs a penalty.
5. Use the calendar to start a scheduled session, make up a past one or **Reschedule** a single unstarted workout. The latter can also change its template. Pause a program to hide its schedule or copy its base split to create a different program. Pausing preserves dates. Multiple programs can coexist.

## Log a session

- **Start workout** opens a blank session. You can also launch a scheduled workout or template, choose an exercise, or repeat a previous manual session.
- **Exercises** searches 103 descriptions and names, groups and equipment. For custom exercises, choose weight and reps, reps only, or duration. Use the combined external load for a pair of weights. Use seconds for timed sets and rest periods.
- Check each completed set. A positive rest period starts a countdown. Pausing the session freezes both timers. Minimize to navigate, then resume from Home. Wait for **Saved locally** before closing the browser. Closing a running timer leaves it running. A paused timer remains paused after reopening.
- **Use previous sets** copies targets with the completion checks cleared. **Save as template** copies the current exercise list and targets. **Finish workout** shows the checked totals for confirmation. Unchecked sets are dropped. **Discard workout** removes an unfinished session without changing XP.
- In **History**, search by name, date, notes or exercise. **Edit workout** corrects manual sets without another award. **Delete workout** reverses its award, reopens any related program slot and reverses dependent bonuses. Undoing that award in the ledger has the same effect.
- **Progress** shows exercise-specific records, a graph and an exact-value table. Select a session or switch metrics. The available periods are 7, 30, 90 and 365 days or lifetime. Equal personal records retain the first performance. Each graph point represents one session, including separate sessions on the same date.
- Volume sums external load × reps over checked sets. For example, 100 lb × 8 and 100 lb × 4 yield 1,200 lb of volume. Timed and bodyweight exercises add zero external volume. The app keeps original units, converts at 0.45359237 kg per lb and rounds displayed results. Timed records track total work and longest interval. Repetition records include the best set and total reps.
- **Recovery** saves optional weight, waist, sleep, water, recovery notes, rehabilitation activity and a photo by local date. Choose a prior date to edit or delete an entry. These entries do not change XP. The browser compresses images to JPEG and limits the long edge to 1,024 pixels.

## XP and identity

A workout normally earns 15 character XP, 60 Physical XP, 30 Strength XP, 30 Endurance XP and 3 Limit Coins. Each session has one ledger reference. The Home checkbox remains a once-daily shortcut. The first detailed workout on that day can use an unpaired shortcut award. Further distinct sessions have individual awards. Quick logs alone have no sets or exercise records. An optional program bonus is a separate transaction.

The importer checks HealthKit UUIDs, excluded IDs and session intervals. Start times within two minutes or overlap of at least half the shorter period count as a match. This is a heuristic. Closely spaced sessions may merge, and a workout logged retrospectively at a different time may need to be unchecked in the import preview. Overlapping sources in a batch favor longer recorded durations. A manual session can add sets to an already imported workout while retaining the original award date. Deleting an imported session suppresses the same UUID on later imports. Removing imported data clears these exclusions, removes imported summaries and import-only workouts, reverses their awards and retains manual workouts. Ledger history retains adjustment amounts, times and labels. Local session IDs keep HealthKit UUIDs out of transaction sources.

## Privacy and Apple Health

The web app works offline after its first successful service worker installation. It cannot access HealthKit. Training, photo and recovery data stay in the local save. Neither the browser database nor JSON backups are encrypted by LIMITBREAK. Anyone with access to the browser profile or an export may read them. Protect the device and exported files. Clearing browser data can erase progress. The Quest Builder does not receive training records, photos or HealthKit data.

The [TypeScript adapter](../src/training/health.ts) and [Swift reader](../native/ios/HealthKitReader.swift) define a read-only bridge for a future iOS 16+ host. There is no signed native app in this workspace. The Windows tests use a test-only adapter. Native code has not been compiled or run here.

### iOS host setup

1. Build the web assets and embed the contents of `dist` in a trusted Capacitor host on macOS. Restrict the app web view to bundled content at `capacitor://localhost`. Keep external navigation outside that web view. Add HealthKitReader.swift to the iOS application target.
2. Enable the HealthKit capability, signing and provisioning in Xcode. Add `NSHealthShareUsageDescription` explaining the selected read types and review-before-saving behavior. A suitable draft is “Choose workouts, steps, walking and running distance or sleep to review and import into your private training history.” This reader requests no write access. See [Apple’s setup instructions](https://developer.apple.com/documentation/healthkit/setting-up-healthkit).
3. Register one [WKScriptMessageHandlerWithReply](https://developer.apple.com/documentation/webkit/wkscriptmessagehandlerwithreply) on the bundled web view before loading the application. Remove it when dismantling the host.

```swift
let controller = webView.configuration.userContentController
controller.addScriptMessageHandler(HealthKitReader(), contentWorld: .page, name: "limitbreakHealth")
// On teardown
// controller.removeScriptMessageHandler(forName: "limitbreakHealth", contentWorld: .page)
```

4. Confirm that availability, requestRead and read requests originate in the bundled main frame. The reader accepts only the selected scopes and a limited time window. Apple conceals whether a user granted read access. A successful request is not proof of permission, and an empty result is inconclusive. See [Apple’s authorization guidance](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data).
5. **Apple Health** starts with no selected types. After explicit selection, request access and preview the past 30 days. Review individual workouts and daily summaries, deselect duplicates and confirm or cancel. Imported workouts supply intervals and duration. They have no inferred sets or lifting records. Steps, walking and running distance, and sleep award no XP. The Swift code queries daily cumulative quantities and merges overlapping asleep intervals by local day. Imports are user initiated. There is no background synchronization or write-back.
6. Before distributing a native build, verify storage protection, backup exclusions, disclosure text and App Store requirements. Validate the Swift toolchain, signing and origin behavior on an actual device.

## Verification checklist

Run **npm.cmd run test:all** for production build, engine and API tests, Chrome, WebKit, Phase 2, Phase 3 and real local Quest Builder regression tests. For training only, rebuild and run **node --test tests/training.test.mjs** and **npm.cmd run test:phase3**. The latter uses isolated local origins and generated test profiles.

- [x] Catalog uniqueness, valid templates, exercise filtering, custom timed exercise, checked-set totals, unit conversion and record ties.
- [x] Session and rest timing, pause and reload, stale saves, duplicate finish, incomplete sets, history edits and discard.
- [x] Daily shortcut, distinct sessions, linked bonuses, undo, weekly splits across a daylight-saving boundary, single-session rescheduling and quest updates.
- [x] Version 2 database upgrade, offline Chrome training, photo and check-in restoration, invalid backup rejection and idempotent ledger changes.
- [x] Chrome and WebKit touch flows at 320, 390, 820 and 1,280 CSS pixels. The progress screen and calendar are checked for horizontal overflow.
- [x] Simulated read scopes, unavailable browser bridge, preview cancellation, duplicate sources, out-of-range data, midnight matching, repeat import and removal.
- [ ] Signed iPhone build and real HealthKit permission sheets, partial access, denial, revocation, Apple Watch overlaps, sleep stages across midnight and actual daily totals.
- [ ] Physical iPhone keyboard, safe areas, VoiceOver, background resume, low storage, large histories, protected native storage and backup behavior.

Phase 4 remains out of scope.
