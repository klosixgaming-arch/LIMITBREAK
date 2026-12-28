# LIMITBREAK 0.7.0 | iPhone setup and release checklist

## Install the public PWA

1. Open [LIMITBREAK](https://limitbreak-ascent.pages.dev/) in Safari on your iPhone, or scan the code below with Camera. The PC can be turned off.
2. Tap **Share → Add to Home Screen**. If Safari hides Share, open the **More** menu first. Enable **Open as Web App** and tap **Add**. See [Apple’s iPhone guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios).
3. Launch the icon online. Open **Settings → Install on iPhone & offline access**. Give the offline worker time to install and reopen online if it is still inactive. Check an offline launch before depending on offline access.
4. Start a new character or bring your existing save over. The original PC preview at 127.0.0.1 works only on the PC. The Home Screen app keeps its own database.

![Scan in Camera to open LIMITBREAK](../public/iphone.png)

## Moving from the original site

1. Open the original installed app on the device with your character. The [previous browser address](https://limitbreak-ascent-7j42.ornatelemur512.chatgpt.site/) can have a different local save from the Home Screen icon. Check your character name and XP.
2. Keep a private guild invitation from Live Rivals before leaving. Export your save and keep it private.
3. Install the [Pages version](https://limitbreak-ascent.pages.dev/) in Safari. Restore the backup from inside its new Home Screen icon. Check the character, XP, coins and history and reopen the new app before changing anything on the old one.
4. To avoid appearing twice in a guild, leave on the original installation while connected, then paste the saved invite into Live Rivals → Join guild on the new installation. Invites include the guild key. Membership, pending duels and the local AI download do not transfer in the backup. Finish active duels and claim trophies before switching.
5. Keep the old installation until the new one has been verified. Switch everyone to the permanent Pages URL. Each deployment preview has a separate save.

## Optional faith tracking and daily errands

1. On Home choose **The Daily Five**. Add your own tasks or tap a suggestion to edit and save it. Mark repeatable chores **Repeat daily**. Open tasks can be edited or removed. Uncheck a completed task to change it.
2. Earn 5 separate XP after five distinct completions today. Six or more still earn 5. Undoing below five removes only today’s credit. Daily history shows the tasks that counted. From zero, Level 2 takes 20 qualifying days, which can be nonconsecutive. In Balanced or Hardcore, choose **Require The Daily Five** to start today. Each day below five costs 1 Daily Five XP per missing task after your accepted grace period. No losses apply beyond five or below zero. Excuse a day during grace or schedule rest in Settings. Choosing **Make optional** or switching to Casual cancels unsettled penalties.
3. In the game’s **Settings**, turn on **Faith & Religion** and tap **Save settings**. On Home log prayer, church attendance, a worship gathering, sacred reading, gratitude, service or another practice. Add an optional note. With Mental enabled, the first practice today shares the existing mindfulness credit. Prior dates are history only. Missed days have no penalty.
4. Hiding the section keeps past entries. Notes go into backups. Use the local passphrase for shared devices and keep files and codes private. Search Tutorials for “chores” or “prayer”.

## Automatic saves

From the installed game use **Home → Cloud saves → Create free account** and keep the private code outside the phone. Enable automatic saves. On a new installation choose **Recover account** instead. Confirm the displayed XP and wait for **Saved to cloud**. Read the [cloud guide](cloud.md) for storage limits, recovery, disconnection and deletion.

## Make and verify a private backup

1. Launch the installation that has your character. In **Profile → Backup & recovery**, leave file encryption on and enter a long, unique passphrase twice. For protected saves, the existing passphrase also protects the file. Keep it separately. There is no passphrase reset.
2. Choose **Prepare backup**. Tap **Save to Files** and choose iCloud Drive. Where file sharing is unavailable, use **Download backup** and move it from Downloads to iCloud Drive. Confirm the copy finishes syncing. A file kept only on the phone cannot protect against losing that phone.
3. Choose **Check backup file** and pick the saved file. Enter the file passphrase. “Verified against your current save” means the app successfully reopened and compared the contents. This does not confirm an iCloud upload. Older files can still be previewed and restored.
4. With cloud saves off, Home reminds you after seven days if progress changed. Prepare a new file after important sessions. Keep at least two dated copies.
5. For a mistake, preview **Previous local save** or an earlier date. **Before last restore** lets you undo one replacement. Recovery points share the app's storage. Deleting local data clears these too. A manual restore reconciles deadlines and does not merge saves.

## Move and protect a save

In the browser profile that holds the character, choose **Settings → Export save**. Keep the file private. Transfer it using your own secure file storage. On the destination, open the **Home Screen icon** before importing. Export any existing destination progress first. A restore replaces that device’s save and cannot merge characters.

For protection, choose **Settings → Protect save with passphrase**. Use a unique passphrase of at least 10 characters, store it safely, and select **Encrypt and lock**. Unlock to continue. There is no password recovery. Enable protection separately on the source before exporting and on the destination before restoring if you want encryption throughout. Earlier files remain as they were. The app does not automatically lock when you switch apps. Use **Lock now** and close other unlocked tabs.

Choose **Settings → Restore from backup**, select the file, enter the backup passphrase if asked, and confirm **Restore save**. An encrypted backup can be restored into an unprotected device save. Verify the name, coins, XP and recent history. Keep the old copy until you test reopening. Export regularly, especially before clearing browser data or removing the app. Deleting one save leaves backups and other devices unchanged.

## Phase 5 | New destinations

- **Sanctuary** includes mood, energy and stress check-ins, journal, reflection, timed breathing, meditation, wellness goals and trends. A check-in earns the same participation XP at every mood. A daily reflection, check-in or mindfulness session shares one daily credit. Journal credit is separate.
- **Treasury** tracks monthly budget categories, spending, savings, debt, assets and liabilities, business, education and milestones. Choose **New snapshot** to preserve earlier balances. Use consistent titles for the same savings or debt series. Only constructive budget reviews and education qualify for the daily credit. Changing a currency label never performs a conversion. There are no bank connections.
- **Hearth** separates Marriage, Fatherhood and Family. Keep plans, dates, bucket lists, optional nickname profiles and photo memories. Memories are local to this character. No other family member receives a copy. Save an idea as a calendar plan, bucket-list entry or editable quest. Turning a plan into a memory can earn the same daily credit as Home. Scores track participation only.
- **Log family time** in Hearth, or use **Log activity → Spend time with family** on Home. Pick people from any section or add nicknames. Saving without profiles also works. One outing creates one memory and can earn the daily Family time award once, regardless of group size. In **Hearth → Records → Family members**, tap a nickname for shared memories. Edit an existing memory to change its tags. Deleting a profile removes its tags and preserves the memories, other participants and XP.
- The planner includes offline ideas and optional online venue search. Location permission sends coordinates rounded to 0.01° to [OpenStreetMap contributors via Overpass](https://www.openstreetmap.org/copyright) and [Open-Meteo](https://open-meteo.com/). Results depend on availability and map coverage. Check the source for prices, hours and suitability. There is no live event ticket feed. Browser tests use controlled responses and do not establish real venue accuracy.
- The private site has manual quest templates, study tools and offline family ideas. The private PWA can run [on-device AI](phone-ai.md) after an optional model download. The Windows loopback preview retains its own larger model. It can draft editable projects, quizzes, learning plans, family suggestions, review summaries and prompts. Training review uses limited session statistics and stops when restrictions are reported. Suggestions require human review. The model cannot issue rewards. It may be inaccurate.

## Phase 6 | Rewards and inventory

Create and edit rewards with a category, image, budget, availability and coin price. Confirm each redemption. This records a decision and never makes a real purchase. A removed reward stays in redemption history. Limit Coins and XP have separate ledger changes. Only spend on optional extras.

Inventory has 12 automatic trophies, a hidden discovery, custom dated trophies and unlockable frames, emblems, titles, outfits and interface themes. Automatic trophies are permanent. You can configure a future bonus of 0–100 coins in Settings. Custom trophies and financial milestone trophies never mint coins. The Creator recognizes the first completed project. Use a custom trophy for a specific game release or other personal milestone.

## Phase 7 | History, feedback and verification

**Chronicle** has week, month, rolling 90-day, calendar year and lifetime reviews, a searchable timeline, level changes, attribute and skill deltas, and activity and coin totals. Seasons keep all progress. The recap uses real records. Editing or undoing an activity can change earlier statistics.

Use reduced motion and optional vibration where supported. In Settings you can toggle in-app achievement alerts and supply a short WAV, M4A or MP3 up to 500 KB for achievement and level cues. Browser playback policies apply. Generated original effects could not be downloaded for bundling. There is no push notification service.

| Verification | Scope |
| --- | --- |
| Domain and API | 72 tests covering progression, penalties, migrations, planning, training, learning, rewards, credit matching, corrections, permanent unlocks and protected data |
| Browser tests | Chromium and WebKit with iPhone emulation, narrow and wide layouts, touch, important flows, photo handling, reload, incorrect passphrase, private records, gear and history |
| Chrome recovery | Offline restart, duplicate prevention, plaintext and encrypted export and restore, deletion and offline unlock |
| Static client | Both browser engines run the production files in a simulated HTTPS environment. AI and family navigation trigger no model requests or external calls. The hosting service reports owner-only deployment success. Post-login iPhone behavior remains unverified. |
| Local inference | Live CPU model tests of project generation and revision, quiz and roadmap approval, family draft editing and saving without automatic credit |
| Performance | Run `node --experimental-strip-types tests/performance.mjs` for a 3,650-award synthetic ledger. One Windows run averaged about 2 ms for totals and trophy checks, and 26 ms for a 708 KB encryption round trip excluding key derivation. This excludes UI, storage, photos and iPhone performance. |

### Still requires validation or a separate build

- iPhone Safari sign-in, actual Home Screen installation, offline reopen under private hosting, VoiceOver, keyboard and safe-area behavior, audio, storage pressure, backgrounding, and large photo libraries.
- Signed native iOS host for HealthKit permissions and imports, native haptics and Face ID. See [the native test plan](phase3.md).
- Simultaneous multi-device merging, shared family access, independently audited security and bundled original sound cues are outside this release. Cloud recovery or backup files can move characters.
