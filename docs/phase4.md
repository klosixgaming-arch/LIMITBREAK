# LIMITBREAK · Royal library

Open **Home → Royal library** or **Skills → Knowledge → Royal library**. If you disabled Knowledge, enable it in your character settings. Home shows the most recently logged open title or the active timer. The module starts empty.

## Books and audio

1. Choose **Add a book**. Enter a title, author, format, shelf and optional cover, genre, publication details and ISBN. For print and e-books enter the total pages. Audiobooks use minutes. A blank total allows progress before you know the length.
2. **Look up** is optional. It sends the ISBN to [Open Library’s Books API](https://openlibrary.org/dev/docs/api/books) and may request an image from [Open Library Covers](https://openlibrary.org/dev/docs/api/covers). Check the returned title, author, publication date, page count and any available cover before saving. Catalog gaps, network access and cover permissions affect results. You can upload your own cover and enter everything offline.
3. Select **Want to Read**, **Currently Reading** or **Abandoned**. To add a book you finished previously, select **Completed** during creation and choose the date. This counts toward that year’s total without retroactive XP.
4. Use the timer or **Log session** to enter time, ending position, chapter and notes. Only one reading or study timer can run at once. It survives navigation and reload. Pausing freezes the clock. **End session** pauses for review. Closing that dialog keeps the paused timer. Use **Discard** to remove an erroneous timer.
5. After logging at least one session, **Finish book** asks you to confirm completion. **Rate & reflect** records up to five stars and your thoughts. Change the shelf to reopen a book for a reread. Reopening preserves the first completion and its date. Use the coin ledger to undo an incorrect first completion.
6. **Add entry** saves a note, highlight or favorite quote with a location. Select an entry to edit or delete it. **Notebook** searches across titles and text. Filter by entry type.
7. **Archive book** removes the title from active shelves and preserves history. Find it again with the **Archive** filter. A volume without tracked sessions or a completion award can be deleted with its entries. The app blocks duplicate title and author combinations and matching ISBNs, including equivalent ISBN-10 and ISBN-13. Use one entry for a given work. The format locks after tracking begins so pages and minutes remain distinct.

## Study goals and recall

**Study → New subject** creates a custom subject. Choose a Knowledge skill, a minute goal, a learning objective and an optional target date. Minutes accumulate over the subject’s lifetime. The goal is optional and carries no missed-date penalty. **Edit goal** updates the target. The subject level uses the skill curve and the study awards attributed to that subject.

Use **Add card** for a question and answer. **Review due cards** asks you to recall the answer before revealing it. Mark **Again today** for another pass or **Got it** to advance through 1, 3, 7, 14 and 30 day review intervals. Each pass records the responses. Repeated taps have no XP value. Start a study timer to track review time.

### Optional local AI

The local Windows preview can run the existing model from [Phase 2](phase2.md). No API keys are needed. Only the selected text goes to the local server with the explicit processing checkbox enabled. Editing, review, tracking and manual entry work without the model.

- **Study assistant → Quiz** accepts a source passage of 40–2,400 characters. Inspect the generated questions and answers against the original. Remove or revise unsuitable cards before **Approve flashcards**. The approved cards become due for a recall trial. Closing the draft leaves the deck unchanged.
- **Study assistant → Roadmap** uses the subject name, goal, current ability and hours per week. Include the material, chapters or deadlines you want covered. Review the proposed milestones, tasks, dependencies, dates and reward in the existing quest editor. Only **Approve & activate** creates the project. The model cannot award XP.
- The loopback middleware limits quiz and project drafts to one at a time and a combined 20 requests an hour per server process. AI answers can be incorrect. Drafts are temporary. A hosted static copy of the app has no local inference service.

## Progress and corrections

| Activity | Default award | Rule |
| --- | --- | --- |
| Reading or listening | 25 XP and 5 coins | Each 20 minutes accumulated on one local day |
| Studying | 20 XP and 4 coins | Each 10 minutes accumulated on one local day |
| First confirmed finish | 150 XP and 30 coins | Once per book after logging time |
| Past completions, card ratings, notes and goal settings | None | No award for importing data or repeated taps |

Sessions use the local date on which you save them. Short sessions add up during the day. Unfinished time blocks reset at midnight. An existing Home quick log shares that day’s first block of its type. When a subject crosses a study threshold, its selected skill receives the block. XP reaches the character and Knowledge once. Additional subject levels are derived from the same award. Distinct linked quest bonuses use the original quest rules.

**History** searches detailed sessions by title, date, chapter or notes. Correct a session by removing the latest entry for that title or subject and logging the corrected details. Removal restores an open book’s previous position and reverses any unsupported time blocks and their linked bonuses. It preserves independently recorded quick logs. Undoing a time award directly in the XP ledger leaves the time record intact. Undo a completion bonus before removing its only supporting session.

**Stats** covers the current calendar week, month, year or lifetime. Page totals use positive changes in print or e-book positions. Audio counts toward time only. The last-seven-days comparison and yearly challenge are independent of the period selector. Quick logs contribute no estimated pages or minutes.

## Storage and verification

Database and JSON format 4 support upgrades from releases 1, 2 and 3. Older backups initialize an empty library. Keep a backup before changing browsers or clearing data. Books, covers, reflections, notes, study history and cards are stored locally and included in exports. The Phase 4 format is unencrypted. Protect those files. Offline use requires a successful initial load and service worker installation.

Run **npm.cmd run test:all** for the build, domain and API checks, Chrome and WebKit flows, previous-phase regressions and the live local model tests. Run **node tests/isbn-live.mjs** separately for a live Open Library lookup from Chrome. The standard suite uses a controlled ISBN response.

- [x] Verify ISBN checks, duplicate detection, shelf changes, archival, deletion protection and persisted covers.
- [x] Check reading and listening time, page counts, personal ratings, quotes, completion history and challenge dates.
- [x] Exercise partial and multiple time awards, quick log matching, linked quests, undo, repeat finishes and stale saves.
- [x] Check subjects, goal progress, skill XP, spaced review, edited drafts and canceled AI previews.
- [x] Verify Chrome offline reload, version 3 database migration, malformed backup rejection, version 4 export and restore.
- [x] Check Chrome and WebKit layouts at 320, 390, 820 and 1,280 CSS pixels. WebKit uses an emulated iPhone profile with service workers blocked for the controlled API responses.
- [x] Verify live ISBN metadata through Chrome, simultaneous-tab conflict handling, progress updates on Home and Skills navigation.
- [x] Run the local model to generate a quiz from a supplied passage, edit and approve its cards, then generate and activate a learning roadmap with no automatic XP.
- [ ] Test physical iPhone Safari and Home Screen installs, VoiceOver, background suspension, storage pressure, large collections and encrypted native backups.

For subsequent work including optional backup encryption, see the [0.7.0 release guide](release.md).
