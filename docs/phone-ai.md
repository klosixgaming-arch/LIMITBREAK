# On-device AI for LIMITBREAK

## Setup

Launch [the private app](https://limitbreak-ascent-7j42.ornatelemur512.chatgpt.site) from its iPhone Home Screen icon while online. In **AI**, select **Download AI · 353 MB**. Use Wi-Fi and keep the app open until **On-device AI ready** appears. If you still see the previous Windows-only message, close all copies after the first online launch and reopen. Avoid deleting app data to refresh the app.

The hosted app runs a small language model on your device. No API key, paid inference service or running Windows machine is required. It can make mistakes, miss constraints and produce generic results. Review dates, steps, quiz answers and other suggestions. Some requests can take a minute or longer. Keep the app in the foreground. If memory is tight, close other apps and retry a shorter request.

The download comes from Hugging Face. Use **Model details & file import** to open a direct download in Safari and import that same GGUF from Files if needed. Setup checks the exact size and checksum before enabling generation. Once installed, prompts stay in the browser. The service worker caches the application and runtime separately. Login, first installation, updates, nearby places, weather and ISBN lookup still require connectivity. Reopening the private site may need sign-in.

## Use

- **AI → Quest Builder** takes your goal, scope, availability and optional revisions. Review and edit the suggested project, then approve it. The mobile editor starts with three sequential milestones and two tasks per milestone. It assigns dependency links, priorities and dates from the sequence, time estimates and weekly availability. AI cannot award XP or issue penalties.
- **Royal library → study subject → Study assistant** uses the passage or learning goal you provide. Review the flashcards or roadmap before saving.
- **Hearth → Planner** can use the setting, group, your request and the displayed weather. It excludes photos and stored family profiles. Nearby lookup is a separate opt-in network action.
- The Sanctuary, Training and Chronicle screens expose local prompts or review options once the model is installed. Check the displayed input before allowing generation. Training review waits for a goal, availability and a response about limitations. It does not generate an injury plan.
- Use **AI → Manage on-device AI → Remove AI model** to release model storage. This does not change the character or approved quests. Backups exclude the model and transferring a save requires separate AI setup on the destination.

## Implementation and verification

The browser uses [wllama](https://github.com/ngxson/wllama) with single-threaded WebAssembly and a [quantized Qwen2.5 0.5B Instruct model](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/tree/41ba88dbac95fed2528c92514c131d73eb5a174b). The file URL, size and SHA-256 digest are pinned in [source.ts](../src/phone/source.ts). The downloader streams verified data into two-megabyte blocks in a separate IndexedDB database. The readiness marker is written after the final checksum succeeds. The runtime unloads after a minute of inactivity. There is one active generation per page. Only the Windows loopback preview uses the existing model server.

Run **npm.cmd test** and **npm.cmd run test:release** after the production build. Use **node --experimental-strip-types tests/phone-download.mjs webkit** to exercise the live download into a fresh test profile. With the pinned model saved as **test-results/phone.gguf**, **npm.cmd run test:phone** tests local file setup, persistence, request consent, real generation, explicit approval, no automatic XP, family suggestions and model removal. Chromium also reloads with network access disabled before generation. The test profile does not contain player data.

Both browser engines passed the phone flows. The direct download was tested with WebKit. This is browser emulation. Installation, memory pressure and offline behavior on a physical iPhone and post-login host policies remain unverified.
