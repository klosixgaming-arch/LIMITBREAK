# Phase 2 | Quests, projects and routines

Open [LIMITBREAK on this PC](http://127.0.0.1:4173/). The original Windows launcher starts the production preview on the same port. If an old Phase 1 tab is still open, close all LIMITBREAK tabs and reopen the link so the browser can update its offline cache and database. Keep the same browser profile and origin. Export in Settings before moving to another device.

## Play guide

- **New quest** supports Daily, Weekly, Main, Side, Boss, Custom challenge and Seasonal. Choose an attribute, skill, priority, difficulty, reward and schedule. Category suggests a reward. The separate Repeat field controls actual recurrence.
- **New project** starts with Main selected. Add objectives and subtasks. Open the sliders beside a task for prerequisites, effort, dates, milestone flags and notes. A group's prerequisites apply to its children. Completing two of three leaf tasks gives 66%. Check all three and press **Complete project** to claim the reward. The **Map** tab shows milestones for projects and major quests.
- **Notes, cover & attachments** accepts a local cover and five nonempty files of up to 2 MiB each. Tap a filename on the detail screen to download it. The original project files are included in plain-text JSON exports as encoded data. Keep backups private.
- **New habit** supports morning, nighttime and anytime routines, individual days of the week and a final scheduled start date. A weekly occurrence runs seven days starting on your chosen date. Setbacks on habits you want to stop can be recorded as a check-in. The result is never scored. Each occurrence has its own checklist. Streak milestones appear at 3, 7, 14, 30, 60 and 100 completions. The permanent trophy inventory belongs to Phase 6.
- **Calendar** shows a Monday-based week, upcoming dates and task deadlines. Select a day to plan ahead. **Focus timer** uses an absolute local finish time so it survives closing the sheet. Log completed work voluntarily with the existing once-a-day focus reward.
- **History** lists plans, including archived plans, and their outcomes. Open a plan's progress history to undo a completion. Check marks stay in place after an undo so you can correct them. **Pause** and **Archive** stop future scheduling. They excuse open recurring occurrences. A single project's checklist is retained. Resume via History.

## Rewards and consequences

Use **Linked activity** to count the same action as a Home activity. Linking selects its attribute and first skill and starts the quest bonus at zero. A matching activity log can finish an eligible occurrence. If tasks remain, finish them first and claim the quest after logging. Base XP is awarded once per activity per local day. Only an explicitly configured quest bonus is added. Reversing the base also reverses its associated completion bonuses. Independent objectives use their own event identities.

Rewards range from 0 to 2,500 XP plus 0 to 500 extra coins. Standard positive XP still converts at the configured rate. Repeated taps, concurrent tabs and stale edit revisions cannot claim the same occurrence twice. Deliberately misreporting a different task is outside this local trust model.

Only select Required for work, planning and learning actions under your control. The editor also checks protected branches, linked activities, avoidance mode, deadlines and obvious protected terms. Keyword checks cannot reliably infer every meaning of arbitrary text. Keep sensitive goals optional. When uncertain use **Excuse this occurrence** before expiry. A no-show loses XP only after grace and only within the shared daily and weekly caps. Rest dates covering a start, deadline or grace expiration are exempt. Missed scheduled days break routine streaks. Rest, excuses and unscheduled dates do not.

## Quest Builder

1. Open **AI**, enter a goal and select **Plan my goal**. The app asks a topic-specific follow-up and requests your weekly availability.
2. Choose whether to let the local model read this planning session. The app sends the goal, answers, and on revision the requested change and a short list of draft titles. Other profile information, journal entries, files and existing plans are excluded.
3. Select **Generate draft**. Review the proposed objectives, dependencies, effort and priority. Dates are projections based on cumulative work and weekly availability. You can change dates and every proposed task. The suggested next action is an unblocked task.
4. To keep your work while extending it, use a request such as “Add a milestone for testing the locked door before delivery.” Broader revisions regenerate the draft. Review the result carefully. A small model may generalize, repeat work or miss constraints.
5. **Approve & activate** commits an ordinary project. The AI cannot execute commands, create transactions, choose XP or set penalties. The unsaved draft survives switching tabs within the app, but closing or reloading the page discards it. **Use manual template** works without inference.

The local API runs in the Node preview or dev process. It accepts same-origin requests from the loopback interface, requires explicit consent, limits input lengths, serializes inference and allows 20 model requests per process per hour with a 90-second generation timeout. Output uses a restricted JSON grammar and is independently mapped and validated. The model is outside the public app bundle. The local API is deliberately unavailable to remote devices, including an iPhone viewing a separately hosted static build. A remote release will need its own authenticated, encrypted endpoint.

This workspace has the [Qwen2.5 1.5B Instruct Q4_K_M model](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) and the CPU runtime. No cloud API key is needed. The installer checks the model against a pinned SHA-256 digest. The model is about 1.1 GB and is excluded from version control. For a fresh Windows checkout, install project dependencies, then run the optional installer from the project directory.

```powershell
npm.cmd ci --ignore-scripts
.\scripts\install-model.ps1
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

## Verification checklist

| Coverage | Automated checks |
| --- | --- |
| Progression and contracts | 32 unit and API tests cover caps, grace, overlapping dates, weekly schedules, duplicate rewards, eligibility, reversals, cyclic prerequisites, AI consent and limits |
| Upgrades | Chrome and WebKit open isolated Phase 1 databases with existing progress. Chrome also restores v1 and v2 backup files and verifies attachment contents |
| Project journey | Create, add a cover and file, configure a milestone and dependency, save, reload at 50%, edit, finish, check the goal map and undo |
| Habits and planning | Custom schedule, required disclosure, routine completion, linked bonuses, calendar navigation, focus timer and next-day offline recurrence |
| Review safety | Real local inference, targeted revision, preserved objectives, editable titles, switching tabs before approval, zero XP on activation, persistence after approval |
| Layout | Chrome and WebKit exercise Phase 2 at 320, 375, 390, 430, 820 and 1280 CSS pixels. The foundation suite covers nine widths |
| Remaining manual checks | Physical iPhone Safari, VoiceOver, native haptics, long-term storage pressure and release-device performance |

Use **npm.cmd run test:all** to reproduce the full suite. See the [root setup guide](../README.md) for the WebKit install step.
