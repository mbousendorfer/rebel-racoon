# UI polish, 2026-10-29 → 30

A snapshot, dated like every file in `audits/`. Read the date before you trust a detail.

Over three iterations we audited 13 surfaces of the prototype on 78 reproducible captures, shipped 61 fix batches to `main`, and re-audited after each iteration with reviewers who had not written the fixes. The global score (the mean of the 13 surface scores, /10) went from **7.08 to 8.37**. The loop stopped on the mission's third rule: two iterations in a row gained less than 0.3 (+0.24, then +0.02). The issues still open at severity 3 all needed a product decision; they shipped the next day, listed in [Decided](#decided).

Open [`compare.html`](compare.html) for a slider on each changed screen, with a filter per surface.

## Scores

| Surface                      | Before   | After    |
| ---------------------------- | -------- | -------- |
| Chat                         | 7.0      | 7.9      |
| New chat                     | 7.5      | 7.5      |
| App shell (sidebar + topbar) | 6.0      | 8.0      |
| Side panel                   | 7.0      | 8.5      |
| Draft card                   | 7.0      | 8.0      |
| Schedule modal               | 8.0      | 8.6      |
| Playbooks catalogue          | 7.0      | 8.3      |
| Playbook page                | 7.5      | 8.7      |
| Image Studio (style creator) | 8.0      | 8.5      |
| Topic Feed                   | 7.0      | 8.8      |
| Topic Feed settings          | 7.0      | 8.2      |
| First-time onboarding        | 6.5      | 8.6      |
| Dialogs (10 overlays)        | 6.5      | 9.2      |
| **Global**                   | **7.08** | **8.37** |

Accessibility (pass H) pulled the score down on 9 of the 13 surfaces at the start, and it moved the most: focus now survives every repaint we found (Topic Feed, onboarding reviews, schedule modal), the ten dialogs take focus, contain Tab and close on Esc and on a click outside, every DS select and every tab strip works from the keyboard, and the sidebar shows a visible focus ring. Hierarchy (pass B) and DS conformance (pass E) come second.

New chat stayed at 7.5: its two open issues were product calls.

## What went wrong

The independent re-audits caught five regressions in our own fixes. We fixed all five in the next iteration; the three below are behavioural.

| Introduced by                         | Regression                                                                                                                                                        | Fixed by         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| b-01, `inert` around open dialogs     | A click outside no longer closed shortcuts, feedback, bug, chat picker, add source, schedule and four more: their backdrop went inert with the page (severity 3). | c-01 `7933cfbc6` |
| b-04, focus restore in the Topic Feed | Ticking a filter checkbox sent focus to the first box of its group.                                                                                               | c-03 `c8299450a` |
| b-21, website error line              | Screen readers read « Add your website… » before any error.                                                                                                       | c-04 `caa316ea1` |

Our own score estimates ran high: we put iteration 1 at 8.31 and the re-auditors at 8.11, so every score in this report is the re-auditors' number.

Two first-audit fixes did not ship as proposed. One (PN-12) contradicted FEATURES §17, and a confirm before deleting a reference image (PB-16) adds a step; both went to [Decided](#decided).

## Method

- **Capture.** `scripts/ui-capture.mjs` (Playwright) takes 78 shots listed in `scripts/ui-capture.config.json`: 1440 and 1280 everywhere, 1024 for the chat and the panel. Each shot starts from cleared storage, a frozen clock, a seeded `Math.random`, animations off and `prefers-reduced-motion` on. Two runs in a row came out pixel-identical. `scripts/ui-diff.mjs` (pixelmatch) compares two capture folders.
- **Audit.** Eight passes per surface: UX and flows, hierarchy, typography, colour, DS conformance, states, copy, accessibility. Every finding cites a shot, a `file:line` and a rule. The first audit ran from zero: it did not read `2026-10-28-ux-review.md`.
- **Fixes.** One batch per commit on `main`, each with `npm run bump`, `check:ds`, `check:versions` and `check:templates`, a recapture and a pixel diff against `before/`. Behaviour changes were checked in a real browser.
- **This folder.** `before/` and `after/` hold the 38 changed shots at 1440 (and 1024 for the shell), as JPEG at 1280px wide, to keep the repo light. The full PNG set at every width lives in `.ui-review/` on the machine that ran the loop.

## By surface

Each section gives the surface's score, its changed screens (before | after) and the batches that changed it, with the problem the first audit or a re-audit found, the pass that found it (A UX and flows · B hierarchy · C type · D colour · E DS conformance · F states · G copy · H accessibility), the files and the commit.

## Chat

**7.0 → 7.9**

| Before                                    | After                                   |
| ----------------------------------------- | --------------------------------------- |
| ![chat@1024 before](before/chat@1024.jpg) | ![chat@1024 after](after/chat@1024.jpg) |
| ![chat@1440 before](before/chat@1440.jpg) | ![chat@1440 after](after/chat@1440.jpg) |

| Change                        | Problem | Rule | Files             | Commit      |
| ----------------------------- | ------- | ---- | ----------------- | ----------- |
| **Card focus** (CH-10, CH-13) |         | B, H | `styles/chat.css` | `a026740da` |

## New chat

**7.5 → 7.5**

| Before                                            | After                                           |
| ------------------------------------------------- | ----------------------------------------------- |
| ![new-chat@1440 before](before/new-chat@1440.jpg) | ![new-chat@1440 after](after/new-chat@1440.jpg) |

## App shell (sidebar + topbar)

**6.0 → 8.0**

| Before                                    | After                                   |
| ----------------------------------------- | --------------------------------------- |
| ![chat@1024 before](before/chat@1024.jpg) | ![chat@1024 after](after/chat@1024.jpg) |

| Change                                                                  | Problem                                                                                                  | Rule   | Files                                                                                                                              | Commit      |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Rail: visible focus ring, readable active chat** (CH-01, CH-02)       | `:focus-visible` sets `outline: none`: keyboard focus on the rail is effectively invisible (WCAG 2.4.7). | D/H, H | `styles/components/sidebar.css`                                                                                                    | `831981358` |
| **Chat rows: real buttons, current chat, labels** (CH-03, CH-04, CH-07) | (a) The row is `div role=button` with a `<details><summary>` "Chat actions" inside.                      | H, H/D | `src/components/sidebar.js`, `src/components/sidebar/recent-chats.js`, `src/components/topbar.js`, `styles/components/sidebar.css` | `5b684e70c` |

## Side panel

**7.0 → 8.5**

| Before                                                        | After                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------- |
| ![panel-clips@1440 before](before/panel-clips@1440.jpg)       | ![panel-clips@1440 after](after/panel-clips@1440.jpg)       |
| ![panel-drafts@1440 before](before/panel-drafts@1440.jpg)     | ![panel-drafts@1440 after](after/panel-drafts@1440.jpg)     |
| ![panel-ideas@1440 before](before/panel-ideas@1440.jpg)       | ![panel-ideas@1440 after](after/panel-ideas@1440.jpg)       |
| ![panel-overview@1440 before](before/panel-overview@1440.jpg) | ![panel-overview@1440 after](after/panel-overview@1440.jpg) |
| ![panel-sources@1024 before](before/panel-sources@1024.jpg)   | ![panel-sources@1024 after](after/panel-sources@1024.jpg)   |
| ![panel-sources@1440 before](before/panel-sources@1440.jpg)   | ![panel-sources@1440 after](after/panel-sources@1440.jpg)   |

| Change                                                                                      | Problem                                                                                                                                                                          | Rule         | Files                                                                                                                      | Commit      |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Panel menus reachable by keyboard** (PN-01, PN-02)                                        | The menu items are `<div role="menuitem">` with no tabindex and no key handler.                                                                                                  | H            | `src/components/right-panel.js`, `src/components/right-panel/drafts-view.js`, `src/components/right-panel/sources-view.js` | `0327bc5ff` |
| **Overview: one verb, right filter, quiet live region** (PN-06, PN-07, PN-08, PN-09, PN-10) | « 2 drafts need a fix » leads to **All drafts**, where the first draft shown is the valid LinkedIn one.                                                                          | A, G, G/A, H | `src/components/right-panel.js`, `src/components/right-panel/overview-view.js`                                             | `92d3a6d25` |
| **Panel tabs behave as tabs** (PN-05)                                                       | They are `role="tab"` without `aria-controls`, without a `tabpanel`, and without roving tabindex or arrow keys.                                                                  | H            | `src/components/right-panel.js`                                                                                            | `1fbe65030` |
| **Ideas card shows Drafted** (PN2-01)                                                       | The Overview marks « The three constraints… » **Drafted**.                                                                                                                       | A            | `src/components/idea-card-compact.js`                                                                                      | `e34b0fe12` |
| **Clip source chip; aria-controls when open** (PN2-06, PN2-03)                              | Every tab carries `aria-controls="rpanelBody"`, but when the panel is closed `renderPanel()` empties it, so that id doesn't exist and the reference dangles (WCAG 4.1.2, minor). | E/C, H       | `src/components/clip-card.js`, `src/components/right-panel.js`, `styles/components/clip-card.css`                          | `da21dcefc` |

## Draft card

**7.0 → 8.0**

| Before                                                        | After                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------- |
| ![draft-edit@1440 before](before/draft-edit@1440.jpg)         | ![draft-edit@1440 after](after/draft-edit@1440.jpg)         |
| ![draft-feedback@1440 before](before/draft-feedback@1440.jpg) | ![draft-feedback@1440 after](after/draft-feedback@1440.jpg) |

| Change                                                              | Problem                                                            | Rule        | Files                                                                          | Commit      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------ | ----------- |
| **Draft rail: labelled group and checkboxes** (PN-13, PN-14, PN-24) |                                                                    | B/D, C/E, H | `src/components/post-card.js`, `src/components/right-panel/drafts-view.js`     | `92824a71b` |
| **Feedback form labelled** (PN-15, PN-16)                           |                                                                    | B/E, H/E    | `src/components/feedback-control.js`, `styles/components/feedback-control.css` | `3e986a9df` |
| **Feedback panel matches its host (regression b-16)** (PN2-02)      | The `aria-label` is hardcoded to « Anything else about this draft? | H/G         | `src/components/feedback-control.js`, `styles/components/feedback-control.css` | `6438cd320` |

## Schedule modal

**8.0 → 8.6**

| Before                                                        | After                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------- |
| ![schedule-modal@1440 before](before/schedule-modal@1440.jpg) | ![schedule-modal@1440 after](after/schedule-modal@1440.jpg) |

| Change                                              | Problem                                                                                                                                                                             | Rule | Files                                                            | Commit      |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------- | ----------- |
| **One name for the object: draft** (PN-18)          | The title and button say « Schedule 1 draft », the footer says « 4 posts over 8 days » and « Posts will publish… ».                                                                 | G    | `docs/reference/FEATURES.md`, `src/components/schedule-modal.js` | `856246104` |
| **Docs synced, last post wording** (PN2-04, PN2-05) | FEATURES still quotes « 2 drafts need a fix before they can go out » → Review drafts, the status « Ready / Needs a fix », and Sources / Clips sections that « nomme ses chiffres ». | G    | `docs/reference/FEATURES.md`, `src/components/schedule-modal.js` | `63448d2cd` |
| **Schedule modal holds keyboard focus** ()          |                                                                                                                                                                                     |      | `src/components/schedule-modal.js`, `src/modal-coordinator.js`   | `dfb78975f` |

## Playbooks catalogue

**7.0 → 8.3**

| Before                                                          | After                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------- |
| ![empty-playbooks@1440 before](before/empty-playbooks@1440.jpg) | ![empty-playbooks@1440 after](after/empty-playbooks@1440.jpg) |
| ![playbooks@1440 before](before/playbooks@1440.jpg)             | ![playbooks@1440 after](after/playbooks@1440.jpg)             |

| Change                                                             | Problem                                                                                                         | Rule           | Files                                                                                                                | Commit      |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Empty states: one next step** (PB-06, PB-07, PB-08, TP-07)       |                                                                                                                 | A/B, C/E, E, G | `src/components/empty-state.js`, `src/screens/home.js`, `src/screens/home/lists.js`, `styles/components/sidebar.css` | `68d59da69` |
| **Search label, tile button, Playbook tabs** (PB-10, PB-11, PB-19) | `<input type="search">` with a placeholder only: no `<label>` and no `aria-label` (WCAG 1.3.1 / 4.1.2 / 3.3.2). | H              | `src/playbook-view.js`, `src/screens/home.js`, `src/screens/home/lists.js`, `styles/screens/contexts.css`            | `1f5ce14ff` |
| **Visible tile focus and disabled reason** (PB2-01, PB2-02)        | The name button drops its outline, leaving almost no focus cue.                                                 | H, H/A         | `src/modules/image-studio/views/style-creator.js`, `styles/screens/contexts.css`                                     | `d18b81307` |

## Playbook page

**7.5 → 8.7**

| Before                                                                    | After                                                                   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![playbook-brand@1440 before](before/playbook-brand@1440.jpg)             | ![playbook-brand@1440 after](after/playbook-brand@1440.jpg)             |
| ![playbook-competitors@1440 before](before/playbook-competitors@1440.jpg) | ![playbook-competitors@1440 after](after/playbook-competitors@1440.jpg) |
| ![playbook-goals@1440 before](before/playbook-goals@1440.jpg)             | ![playbook-goals@1440 after](after/playbook-goals@1440.jpg)             |
| ![playbook-images@1440 before](before/playbook-images@1440.jpg)           | ![playbook-images@1440 after](after/playbook-images@1440.jpg)           |
| ![playbook-influencers@1440 before](before/playbook-influencers@1440.jpg) | ![playbook-influencers@1440 after](after/playbook-influencers@1440.jpg) |
| ![playbook-voice@1440 before](before/playbook-voice@1440.jpg)             | ![playbook-voice@1440 after](after/playbook-voice@1440.jpg)             |

| Change                            | Problem                                                                                                                         | Rule | Files                       | Commit      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------- | ----------- |
| **Colour caption dedupe** (PB-17) | When two names share a hex they merge (« Primary · Text »), and `colorRoleCaption` compares the role against the merged string. | G    | `src/playbook-brand-kit.js` | `15a055ee1` |

## Image Studio (style creator)

**8.0 → 8.5**

| Before                                                    | After                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| ![image-studio@1440 before](before/image-studio@1440.jpg) | ![image-studio@1440 after](after/image-studio@1440.jpg) |

| Change                                                 | Problem                                                                           | Rule     | Files                                             | Commit      |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- | -------- | ------------------------------------------------- | ----------- |
| **Style creator asks for images first** (PB-20, PB-21) | The page asks for a name before the user has given the images that are the style. | A/B, C/H | `src/modules/image-studio/views/style-creator.js` | `49decf80c` |

## Topic Feed

**7.0 → 8.8**

| Before                                                    | After                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| ![empty-topics@1440 before](before/empty-topics@1440.jpg) | ![empty-topics@1440 after](after/empty-topics@1440.jpg) |
| ![topics@1440 before](before/topics@1440.jpg)             | ![topics@1440 after](after/topics@1440.jpg)             |

| Change                                                           | Problem                                                                                                                                                 | Rule    | Files                                                                           | Commit      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------- | ----------- |
| **Topic Feed: focus survives the repaint** (TP-01, TP-03, TP-05) | `paint()` rebuilds the whole screen with `target.innerHTML` and never restores focus.                                                                   | H       | `src/screens/topics.js`, `styles/screens/topics.css`                            | `d80261e14` |
| **DS Select options operable by keyboard** (TP-02)               | The options are `<div role="option">` with no `tabindex` and no key handler.                                                                            | H       | `src/screens/topics-settings.js`, `src/screens/topics.js`                       | `6b779fee3` |
| **Source posts scroll into view** (TP-04)                        | The bar is `position: sticky; bottom: 0`, and the tray unfolds _after_ the end of the article.                                                          | A       | `src/screens/topics.js`                                                         | `59b4a4679` |
| **Empty and no-Playbook feed** (TP-06, TP-08)                    | With zero Playbooks, the toolbar still renders "Playbook │ Choose a Playbook" over an empty listbox, plus a live Filters button over nothing to filter. | F, G    | `src/screens/topics.js`                                                         | `1cc0ff3d1` |
| **Topic copy and labels** (TP-12, TP-13, TP-14, TP-15)           | "or leave it here, my next scan may add more." is an em dash in an Archie line (brief: no em dash in UI copy).                                          | D, G, H | `src/components/topic-card.js`, `src/topic-article.js`, `src/topics-catalog.js` | `7961dbf0d` |
| **Filter checkboxes keep focus (regression b-04)** (TP2-01)      | The refocus matches only the first `data-*` attribute and its value.                                                                                    | H       | `src/screens/topics.js`                                                         | `c8299450a` |

## Topic Feed settings

**7.0 → 8.2**

| Before                                                          | After                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------- |
| ![topics-settings@1440 before](before/topics-settings@1440.jpg) | ![topics-settings@1440 after](after/topics-settings@1440.jpg) |

| Change                                                     | Problem                                                                                                       | Rule | Files                                                                                           | Commit      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------- | ----------- |
| **Same empty state on feed and settings** (TP2-02, TP2-03) | The feed's no-Playbook state now leads with the benefit ("Get Topics from your competitors and influencers"). | C, G | `src/components/empty-state.js`, `src/screens/topics-settings.js`, `styles/screens/session.css` | `9ef60ba3d` |

## First-time onboarding

**6.5 → 8.6**

| Before                                                      | After                                                     |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![welcome-intro@1440 before](before/welcome-intro@1440.jpg) | ![welcome-intro@1440 after](after/welcome-intro@1440.jpg) |
| ![welcome-ready@1440 before](before/welcome-ready@1440.jpg) | ![welcome-ready@1440 after](after/welcome-ready@1440.jpg) |
| ![welcome-recap@1440 before](before/welcome-recap@1440.jpg) | ![welcome-recap@1440 after](after/welcome-recap@1440.jpg) |
| ![welcome-voice@1440 before](before/welcome-voice@1440.jpg) | ![welcome-voice@1440 after](after/welcome-voice@1440.jpg) |

| Change                                                         | Problem                                                                                                                              | Rule | Files                                                                                                       | Commit      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---- | ----------------------------------------------------------------------------------------------------------- | ----------- |
| **Review screens: focus survives repaints** (OB-02, OB-19)     | `applyColumn()` rebuilds the nav, the confirm bar and the whole left column on every move, scroll index change or confirm.           | H    | `src/screens/welcome-alt-review.js`                                                                         | `3a4661b18` |
| **Weak read: honest copy over empty fields** (OB-01)           | On a weak read (GENERIC, FEATURES §10 « La lecture faible »), the summary is left empty on purpose.                                  | F/G  | `src/playbook-view.js`, `src/screens/welcome-alt-ready.js`                                                  | `00ca4b93b` |
| **Reveal and progress for screen readers** (OB-03, OB-04)      | The whole stage is `aria-hidden` on every step except the reviews, and that includes the card.                                       | H    | `src/screens/welcome-alt-ready.js`, `src/screens/welcome-alt-shell.js`                                      | `75e490edc` |
| **Website field shows its error** (OB-05)                      | If the field is cleared and submitted, the only response is `aria-invalid="true"`.                                                   | F/H  | `src/screens/welcome-alt-steps.js`, `styles/screens/welcome.css`                                            | `887ff1b51` |
| **Voice review copy with one voice** (OB-06, OB-07, OB-12)     | "Give a network its own voice when it needs one" promises something this screen can't do.                                            | B, G | `src/screens/welcome-alt-intro.js`, `src/screens/welcome-alt-recap.js`, `src/screens/welcome-alt-review.js` | `7b7d667c1` |
| **Error described only when shown (regression b-21)** (OB2-01) | The input always points `aria-describedby` at `#brandUrlError`.                                                                      | H    | `src/screens/welcome-alt-steps.js`                                                                          | `caa316ea1` |
| **Voice tabs: one Tab stop, arrows** (OB2-02)                  | `role="tab"` without the rest of the pattern: no roving `tabindex` (both tabs are Tab stops), no ←/→.                                | H    | `src/playbook-view.js`                                                                                      | `0fd57f493` |
| **How you sound, everywhere** (OB2-04)                         | With `voicePerNetwork` OFF, the review now says "How you sound everywhere." and "Every draft I write starts from this voice" (b-38). | G    | `src/screens/welcome-alt-ready.js`, `src/screens/welcome-alt-shell.js`                                      | `5296205d5` |
| **Voice lead punctuation** (OB3-01)                            | The two screens use the same sentence with different punctuation.                                                                    | G    | `src/screens/welcome-alt-recap.js`                                                                          | `402775674` |

## Dialogs (10 overlays)

**6.5 → 9.2**

| Before                                                                        | After                                                                       |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![modal-add-source@1440 before](before/modal-add-source@1440.jpg)             | ![modal-add-source@1440 after](after/modal-add-source@1440.jpg)             |
| ![modal-analyze-profiles@1440 before](before/modal-analyze-profiles@1440.jpg) | ![modal-analyze-profiles@1440 after](after/modal-analyze-profiles@1440.jpg) |
| ![modal-bug@1440 before](before/modal-bug@1440.jpg)                           | ![modal-bug@1440 after](after/modal-bug@1440.jpg)                           |
| ![modal-chat-picker@1440 before](before/modal-chat-picker@1440.jpg)           | ![modal-chat-picker@1440 after](after/modal-chat-picker@1440.jpg)           |
| ![modal-connect-account@1440 before](before/modal-connect-account@1440.jpg)   | ![modal-connect-account@1440 after](after/modal-connect-account@1440.jpg)   |
| ![modal-feedback@1440 before](before/modal-feedback@1440.jpg)                 | ![modal-feedback@1440 after](after/modal-feedback@1440.jpg)                 |
| ![modal-fill-document@1440 before](before/modal-fill-document@1440.jpg)       | ![modal-fill-document@1440 after](after/modal-fill-document@1440.jpg)       |
| ![modal-save-folder@1440 before](before/modal-save-folder@1440.jpg)           | ![modal-save-folder@1440 after](after/modal-save-folder@1440.jpg)           |
| ![modal-search@1440 before](before/modal-search@1440.jpg)                     | ![modal-search@1440 after](after/modal-search@1440.jpg)                     |
| ![modal-shortcuts@1440 before](before/modal-shortcuts@1440.jpg)               | ![modal-shortcuts@1440 after](after/modal-shortcuts@1440.jpg)               |

| Change                                                                            | Problem                                                                                                                                                                                                | Rule      | Files                                                                                                                                                                 | Commit      |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Dialogs own the keyboard** (OV-02, OV-03, OV-12)                                | These five `aria-modal` dialogs leave focus on the trigger behind the scrim.                                                                                                                           | H, H/A    | `src/components/analyze-profiles-modal.js`, `src/components/connect-account-modal.js`, `src/components/search-modal.js`, `src/modal-coordinator.js`                   | `1d7107f50` |
| **Dialog copy and empty states** (OV-13, OV-14, OV-15, OV-17)                     | copy-principles §323/§441 allow no em dash in product UI.                                                                                                                                              | F, G, G/B | `src/components/analyze-profiles-modal.js`, `src/components/chat-picker-modal.js`, `src/components/connect-account-modal.js`, `src/components/fill-document-modal.js` | `67999f226` |
| **Click outside closes dialogs again (regression b-01)** (OV2-01, OV2-02, OV2-05) | See Regressions.                                                                                                                                                                                       | A/H, E, H | `src/components/fill-document-modal.js`, `src/components/search-modal.js`, `src/modal-coordinator.js`                                                                 | `7933cfbc6` |
| **Connect empty state, parallel save copy** (OV2-03, OV2-04)                      | When nothing can be connected, the header still explains how connecting shapes drafts ("I write each draft for the network it publishes on…"), and the actual message is a smaller body line under it. | G, G/B    | `src/components/connect-account-modal.js`, `src/components/save-folder-modal.js`                                                                                      | `06a9944df` |

## Copy changes

| Before                                                                                            | After                                                                                       | Why                                                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| I wrote this from what I read about your business. Fix anything that's off. (over an empty field) | I couldn't tell from what I read. Say it in a few sentences, and every post starts from it. | The weak read leaves the summary empty; the hint claimed a text that wasn't there. |
| No Playbooks yet                                                                                  | Teach me your Brand once                                                                    | An empty-state title says the benefit.                                             |
| No Playbook to listen for                                                                         | Get Topics from your competitors and influencers                                            | Same rule; the old body also left influencers out.                                 |
| Review drafts, Manage, See all 5, Open                                                            | Open, or See all N                                                                          | One verb for « go to this tab ».                                                   |
| 2 drafts need a fix · Needs a fix · 2 to fix                                                      | 2 drafts need fixes · Needs fixes · 2 need fixes                                            | One wording, the tab's.                                                            |
| 4 posts over 8 days · Posts will publish to your connected accounts.                              | 4 drafts over 8 days · This draft publishes to your connected account.                      | A scheduled item is still a draft (GLOSSARY), and one draft is singular.           |
| +1 post that day                                                                                  | +1 scheduled that day                                                                       | The modal says « draft » everywhere else.                                          |
| Empty chat — start fresh                                                                          | Starts empty                                                                                | No em dash; the old caption repeated its title.                                    |
| Pick the accounts to learn from — I read their recent posts…                                      | Pick the accounts to learn from. I read their recent posts…                                 | No em dash in UI copy.                                                             |
| Drop a Brand doc or paste a link — I'll read it…                                                  | Drop a brand doc or paste a link. I'll read it…                                             | Same, and no capital mid-sentence.                                                 |
| Save as separate drafts (for one draft)                                                           | Save as a draft                                                                             | « Separate » means nothing for one item.                                           |
| Ignore Topic                                                                                      | Ignore                                                                                      | The card already said « Ignore » for the same verb.                                |
| Toggle the sidebar (collapse to icon rail or expand)                                              | Collapse or expand the sidebar                                                              | One line in the shortcut legend.                                                   |
| e.g. The calendar didn't open, the button did nothing, or the state reset unexpectedly…           | e.g. The button did nothing                                                                 | Placeholders stay short.                                                           |
| How you sound, on every network. (one voice)                                                      | How you sound, everywhere.                                                                  | With `voicePerNetwork` OFF there is one voice.                                     |
| Every draft I write starts from this voice. I save as you type.                                   | (replaces « Give a network its own voice when it needs one »)                               | The screen offered no way to do that.                                              |

## Decided

The loop left 36 items that needed a product call, contradicted a doc in `docs/reference/`, or added a step to a flow. On 2026-10-30 the user asked to apply them all, using the report's recommendations. Where one contradicted a doc, the doc changed in the same commit. Scores above predate these changes; nobody re-audited after them.

| Item                                    | What shipped                                                                          | Commit      |
| --------------------------------------- | ------------------------------------------------------------------------------------- | ----------- |
| Admin link in the new-chat hero (CH-17) | Behind an Admin flag, `chatPreviewTool`, OFF by default.                              | `1d9adee96` |
| Mock copy (CH-15)                       | Typographic quotes in the Archie line of `threads.js`.                                | `1d9adee96` |
| Draft preview account (PN-17)           | The preview shows the connected profile that publishes, like the schedule modal.      | `cd4b57562` |
| Schedule sentence (PN-19)               | « Tue, Nov 3, at LinkedIn's best time: the first best day from Fri, Oct 30. »         | `cd4b57562` |
| Clips on a video's Sources card (PN-23) | A « 5 clips › » entry that opens the Clips tab.                                       | `cd4b57562` |
| Reference image delete (PB-16)          | Undo on the toast.                                                                    | `3b4bec9e0` |
| Unsaved style (Image Studio)            | « Discard this style? » on Cancel and Back when something changed.                    | `3b4bec9e0` |
| Influencer invite (TP-16)               | Only while the Playbook follows no influencer.                                        | `8e194db9c` |
| Brand website sites (TP-11)             | Read-only until the source runs.                                                      | `8e194db9c` |
| Voice rewrite with no undo (OB-17)      | A proposal first: « New default voice from … », Keep my voice / Add to Voice profile. | `094378b65` |
| « All set » card (OB-18)                | Removed: the last confirm goes straight on.                                           | `094378b65` |
| « I read every message »                | « The team that builds me reads every message. »                                      | `9b06bace0` |

Three shots joined `ui-capture.config.json` on the way: `first-time-chat`, `chat-loading` and `sidebar-collapsed`. The loading shot showed « Thinking… » twice, in the thread and over the composer: the composer's status bar now leaves a reply's status to its pill in the thread.

## DS gaps

What the design system doesn't provide yet, with what the app does meanwhile.

- **Contrast of the DS action colours.** White on `orange-100` measures 2.91:1, white on `electric-blue-100` 3.35:1, electric-blue links on white 3.35:1. All fail AA for 14px text; only the DS can change them.
- **No compact button.** `.ap-button` has a single size.
- **No keycap.** One app rule in `ds-patches.css` § Keycap now serves the whole app.
- **No error text under a field.**
- **No keyboard behaviour in CSS-UI selects and tabs.** Each host wires `tabindex`, Enter / Space and the arrow keys by hand (Topic Feed, panel, Playbook page, panel tabs, voice tabs).
- **No dialog focus contract or backdrop primitive.** `modal-coordinator.js` handles focus in, `inert` and focus restore for every overlay.
- **No segmented control in CSS-UI** (Angular-only); mode switches use `.ap-tabs`.
- **No radius tokens above 16px.**
- **Avatar initials** on `--comp-avatar-background-color` measure 2.06:1.
