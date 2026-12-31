# Web 2.5.0 — 2026-12-31 (live)

Published with the owner's yes: production serves `263da78` (PR #123, merged as `2870bcb`; same files), a production build
made with `create_deployment` from the tested preview: `dpl_H6F8W9PvzTtKHrprNqcZchoC5Uyi`. The version before it is
`c0746bd`, `dpl_7RuAqQJzUXHTVefR6Zt5Srv34Fti`. That one was a preview build, so since Dec 27 the live `/api/config` gave
`workshiftsapp.firebaseapp.com` as `authDomain`; now it is the site's own address again, as set up on Dec 18. To go back, rebuild
`c0746bd` with target production rather than pointing the address at the preview. A real Google sign-in was not tried.

Three things together: the iPhone look and motion, the currency fix (below) and the storage warning (#124, already in
`release/2.4-web`). Website only; Android stays 2.4.3.
- Look: `web/kis/ios-look.css`, iPhone only (`html.ios`). Apple's system font; light takes the colour of this week's main
  workplace (`--job`, `--job-deep`, set by `look()` in app.js, kept in `kis_look_v1`), dark is black. Same order and texts.
- Motion: `web/kis/ios-motion.js`, iPhone only. What a press opens grows from the button. `browser-tests/ios-motion.cjs`
  presses every button in Chromium and WebKit (`ios-motion.yml`).
- The start button reads "התחלת משמרת עכשיו" everywhere (owner, Dec 31). Android and the computer keep their look.
- Kept copy (`sw.js`): it now holds the whole iPhone site (glass, motion), and a redirect or sign-in answer of the server goes to
  the browser; before, a preview link could keep showing an old copy with a blank chosen tab. `browser-tests/offline-shell.cjs`.
- Not checked on a real iPhone. The "2.5 פנקס" draft (#122) is not part of this.

# Web currency fix — 2026-12-31 (part of 2.5.0, live)

One rule on every screen: a workplace's own currency, else the default. Fixed: the "start now" sheet had a locked ₪/$; a running
shift's currency could not be changed (Android could); changing the default left every existing place behind without saying so
(now asks: all places / only new ones, and "only new" also keeps places that merely followed the old default); completing a
missing rate and editing a recurring shift had no currency choice; a pasted table without a currency was always ₪; a place
created by an import ignored its shifts' currency; an empty Home always showed ₪0; the assistant's add_shift takes a currency.
A recurring shift's new currency starts today (`KisPlan.applyCurrencyFromToday`: the old series ends yesterday). No stored
amount or currency changes except by those explicit actions. Android is unchanged: its default-currency switch and its table
import still have the old behaviour. Checks: `web-tests/currency-sync.test.cjs`, `browser-tests/currency.cjs`.

# Web iPhone Settings cleanup — 2026-12-26 (review branch, not live)

Branch `claude/project-thread-8e5cbl` from `release/2.4-web` at `1b6ffb9`. iPhone layout: no profile card (the account shows
once, in its list); first and last name on one row; sync, AI assistants and sign-out are ordinary rows; no vibration setting
where the browser has no `navigator.vibrate`, and the hidden-switch tick is removed (Apple blocked it in iOS 26.5).
Fixed: a tap on a row away from its word was lost (press shrink); the bell's settings button did not reach the notifications
list; a long address pushed the account rows off the screen. New check: `browser-tests/iphone-settings.cjs`.

# Web iPhone work — 2026-12-18 (live)

The owner now uses only the website (iPhone and Samsung); the Android app is out of scope for this work.
Production (`salary-calculation-eta.vercel.app`) serves `release/2.4-web`:
- Phase A `29254b9`: `navigator.storage.persist()` at start (not on Firefox); a one-time bell note on an iPhone Safari tab
  with shifts saved, opening Settings → עזרה; `/__/auth/*` and `/__/firebase/*` rewritten to `workshiftsapp.firebaseapp.com`;
  Vercel Production env `FIREBASE_AUTH_DOMAIN=salary-calculation-eta.vercel.app`; on an iPhone home-screen app the Google
  sign-in uses redirect only when `authDomain === location.host`. The owner added the redirect URI
  `https://salary-calculation-eta.vercel.app/__/auth/handler` to the Google Cloud web OAuth client (Dec 18).
  Live check: popup (Chromium) and redirect (WebKit iPhone) reach Google's account picker through the site's own handler
  with no redirect_uri_mismatch. The return after a real sign-in is not yet checked on the owner's phone.
- Phase B `a66ddfa`: rate field 16px (no iOS zoom); no Android button on an iPhone's Home; no page zoom when the window is
  under 500px tall; overnight subtitle "22:00–06:30 (למחרת) · place · 8:30 ש׳"; tags and currency signs ≥ 12px;
  `browser-tests/iphone-webkit.cjs` runs in WebKit (iPhone SE, 15, landscape) in `web-v2.yml`.
- Production is built with `create_deployment` from the branch preview with target production (promote refuses previews).
  Rollback: redeploy the previous production deployment the same way; to undo the sign-in change, delete the
  `FIREBASE_AUTH_DOMAIN` env and redeploy.

# Web review fixes — 2026-11-16 (prepared for review)

Work branch: `codex/2.5-review-fixes-web`, from `release/2.4-web` at `4c56db1`.
The first two fixes are separate commits: storage errors `f58d388`, sign-in modal `10a4c17`.
Runtime fixes through `17fd537`: reported storage-write failures with export and retained editor input;
safe startup when a migration snapshot cannot fit; inert/aria-hidden sign-in background with exact restoration;
visible welcome borders; explicit rate editing for known zero pay; welcome version from `KisWhatsNew.VERSION`;
44px phone hit areas and stronger light delete-text contrast. Narrow phone clock cards wrap to preserve four
separate digit targets. No snapshots are automatically removed; their policy remains isolated in `snapshots()`.

Local validation: build, 340/340 unit tests, 9/9 unchanged shared fixtures, mobile/parity, worker updates,
storage-full (4,000 synthetic shifts and real Chromium quota), sign-in modal, zero-rate, target/contrast,
v2, account-tour, editor-keyboard, night-ruler and component checks passed. Target tests cover 320/360/390/412
in light and dark; welcome tests cover 360/390. The focus/rem accessibility suite passed; its optional axe
scan was unavailable locally. The v2 recap timing check timed out with local Playwright 1.56.1 and passed
with CI's Playwright 1.62.1. Screenshots are retained outside Git under the task's `cx/shots-web/` directory;
the new check workflow also uploads its screenshots as browser evidence. Final PR/CI results belong in
the task report. The service-worker cache prefix was bumped and the existing build digest still versions every shell.

Android source and all financial/wire formats are unchanged. No merge, deployment, publication or snapshot
cleanup was performed. Existing welcome wording/address/example names remain pending owner decision.
New proposed Hebrew sentence: `מומלץ להוריד גיבוי.` (appended to existing storage failure text).

# 2.4.0 release preparation (2026-11-11)

- **Prepared, not published:** version **2.4.0**, Android versionCode **55** (highest tag and RC artifact so far: 54). Public Android is still 2.3.1 / 54.
- 2.4 tasks 01-05 and 07 are merged into the 2.4 release branches.
- What's-new "2.4.0" has three identical lines on Web and Android: unpaid shifts over 30 days on Home per workplace; long-press the icon opens "הוספת משמרת"; the notifications card shows all / some / none.
- Web: `web/kis/whatsnew.js` VERSION and the intro label in `web/kis/account.js` are 2.4.0; nothing has been deployed.
- The manager builds the signed RC and publishes only after the owner's explicit final approval.

# 2.4 task 02 — Settings truth (2026-11-10, review branch)

Web work: `codex/2.4-02-settings-truth-web`, targeting `release/2.4-web`.
Feedback is first; the notification card uses the same effective defaults as its switches
and shows all-on / all-off / partial truthfully, including immediately after a toggle.
The browser regression covers defaults, all three states, reload, order, and 320/360/390/412 widths;
360px light/dark renders are uploaded by Web 2.0 CI. The paired Android task protects the default
category and uses the same status wording for its available notification kinds.
Local build, 324 unit tests, mobile/parity, M-31 and M-46 browser checks passed; all 9 fixtures
match the Android release base. CI logs and exact final heads are recorded in the task-02 report.
The existing build digest changes the worker shell cache when these assets change.
No production deploy or merge; manager owns the merge. Physical phone review remains required.

# Current state — 2026-11-10 (2.4 preparation)

This section supersedes historical release, branch and sequencing notes below.
This task changes CI and documentation only; it does not publish or deploy anything.

- **Public Android:** 2.3.1, versionCode **54**, release `android-v2.3.1-code54`,
  published source `3eca22899d928f8d08f6fa0935396af8b15c859e`.
  Public APK SHA-256: `b6380d60a0bffb9e94157902307c380646a66e48f9c6f0f6d3c900a1ab3404f4`.
  Verified against the GitHub Release and its `release.json` on 2026-11-10.
- **Live Web:** https://salary-calculation-eta.vercel.app/ serves
  `fe7e983b11b5be991540f66c8579f3ef5ebadca1`, verified from `/build-info.json`
  on 2026-11-10. This metadata check is not a new browser or phone acceptance test.
- **2.4 bases already created:** `release/2.4-web` from `release/2.3-web` at `cfcc738`
  (contains live `fe7e983`); `release/2.4-android` from `release/2.3-android` at `64185a7`
  (PR #85 squash, published app tree plus #88 pointer files). Do not repeat that merge.
  Work uses isolated task branches and PRs into the matching 2.4 branch, never `main`.
  The task manager merges the task-00 PRs; workers do not merge them.
- **Next Android versionCode must exceed 54** and every later delivered candidate.
  No app version is changed by this task. The signed-candidate configuration retains the
  current candidate identity and must be assigned a higher code before a future RC run.
  Its previous-public-build gate now targets the exact public 2.3.1 / 54 bytes.
- **Parity gate:** all **9** shared fixtures, including `hebrew-dates.json`, must be
  byte-identical. Run `node scripts/check-fixtures.cjs` on either platform; defaults
  compare against the corresponding `origin/release/2.4-*` peer. Missing refs/files fail.
- **Preservation:** no saved amount recalculation, storage reset, schema or app behavior
  change. Optional accounts stay optional; currencies stay separate. Synthetic tests only.
- **Release boundaries:** keep `main`, `codex/download-and-management-20261020`, Vercel
  settings, permanent signing identity and the update channel untouched. New branch
  triggers are added only to test/check workflows. Production publication requires the
  owner's explicit final approval. Before a future release: consolidated regression,
  real signed 2.3.1 → candidate retained-data update, fresh install, safe Web preview and
  owner phone review. Unit tests alone do not establish live sync or device compatibility.

## Task 04 — worker gate reliability (2026-11-10)

- Local baseline: `updates.cjs` passed 27/30 runs; three timed out at B/C.
  Diagnostic failure: old controller/active worker `activated`, replacement
  `installed`/waiting. The old helper sent `GET_BUILD_INFO` every 50ms and
  repeated update jobs while waiting for automatic activation.
- First fix: the helper observes `controllerchange`/`statechange` instead of
  polling, and requests at most one update job. That reached 29/30; the
  remaining failure had the same states.
- Root cause (instrumented runs, Chromium source): for a skipWaiting swap
  Chromium stops the outgoing worker as soon as possible. A `GET_BUILD_INFO`
  message arriving during that stop restarts the old worker and clears the
  "terminate asap" request; with DevTools attached (Playwright) the restarted
  worker is never idle-stopped, so the replacement stays waiting. The traced
  failure showed the old worker's boot id change exactly at the harness message.
- The helper now messages a controller only when it is the registration's
  active worker and nothing is installing or waiting, once per worker. The
  same 30s lifecycle deadline remains (the per-message 500ms timer was removed;
  it raced the same restart). Result: 30/30 serial, 120/120 with 8 parallel
  copies (the previous helper failed 4/150 under that load).
- No worker/app behavior, cache version, data, fixture or deployment changes.
  The legacy migration, A/B/C, no-reload, failed-install, offline and 22/8 exact
  storage assertions remain. Final loop and CI evidence are recorded in the PR
  and task-04 manager report; no production or phone acceptance is claimed.

Earlier evidence and task scopes follow as history.

# Website automatic updates and Android 2.0.5 published — 2026-10-21

Website source: 660e82ccc696bff62783d1614d8959f210cd4276.
Consolidated run 39682231966 SUCCESS: 91 units, fixture parity, native worker
migration/offline/failed-install/data-preservation gate, full v2/download/sharing
browser flows including selectable minutes, imported precision and quick presets.
Same staged build promoted as dpl_2YJqFTLj8Hm9Rpk2kjYZU8UuoGVk (no rebuild).
Origin: https://salary-calculation-eta.vercel.app/
Build ID: 660e82ccc696bff62783d1614d8959f210cd4276-ac045d488ac19009.
Rollback: dpl_6qGopS2toz4byUV3mZuEi8qWAShj.
Public alias/build verified. Final public-origin run 39683042974 SUCCESS:
actual UI, sharing/download flows, real worker, fresh/offline reload, draft/timer
and exact stored amount/extension retention. Metadata checks 39683043000 SUCCESS.

Website: fresh online navigation, complete offline fallback, no update/version UI
and no forced page reload. Duration hours/minutes select separately; no typing
instructions; untouched imported precision retained. Quick-hour chips clear the
old keypad buffer. Both normal and failure-fallback APK downloads point to 2.0.5.
Evidence: `docs/automatic-web-updates-20261021.md`.

Android 2.0.5 / code 38 source: 979e5b2b60933c02f98ab886384f8e3367589b78.
Candidate run 39676466946 SUCCESS: 144 Debug + 112 Release tests, signed
RC16 → 2.0.3 → 2.0.5 retained-data update, fresh launch and clean crash logs.
APK SHA256: c45eef0c182f42e6273082c59280076271433761da41cda5c1cc5d56b4409860.
Publication/live installer run 39678748525 SUCCESS. Red-dot pixel, visible card,
quiet startup/resume and offline verification run 39679679694 SUCCESS.
All 2.0.4 features included, no intermediate install needed. Public URL:
https://github.com/sholi2157-dev/Salary-calculation/releases/download/android-v2.0.5/Salary2.0.5.apk

Hebrew changelog: `docs/releases/2.0.5.md`.

# Combined 2.0.4 release — 2026-10-21

Owner authorized both platforms, merge and public release. All functional changes merged:
Android PR #8 → codex/android-local-distribution; Web PR #9 → codex/download-and-management-20261020.
Full Hebrew changelog: `docs/releases/2.0.4.md`. Current evidence: `docs/shift-entry-20261021.md`.

Android tested source 18ae87f9cc1285b5fc2767511a6d950859a8e00d, run 39668563320 SUCCESS:
141 Debug + 110 Release tests; real signed previous-release update, preserved data, fresh launch,
Release UI/keyboard/default-workplace/plan checks and clean crash logs. Package/certificate unchanged.
Selected APK 2.0.4 (37), SHA256 54cef6ca017da5ce09bb9a3974990cc951eaf0b38d58bb7ec89e423bf967e1ee.

Web tested source 96e3e4bb52a6a693fb728c682295934b724fa7c3, run 39669064791 SUCCESS:
92 tests, shared fixtures and complete v2/download/sharing browser suites. Production deployment
 dpl_52v5KTd2H9dEggr8oeHsWTzkCrG6 promoted to the existing stable origin; build digest 8d45814d204db702.
Public Android 2.0.4 (37) is now live at release android-v2.0.4, with the exact verified APK above.
Publication + actual online manual-check/download/Android-installer/retained-data verification:
run 39670906841 SUCCESS (attempt 2). First verify-live attempt failed before starting Android
because the runner downloaded a corrupt Emulator ZIP; only the failed verification job was retried.
Published APK bytes and signing identity were never changed or rebuilt.
Public website full v2/download/sharing verification: run 39670920652 SUCCESS.
Post-merge Web checks: run 39670920676 SUCCESS (same runtime files, 92 tests).

Permanent URLs:
- https://salary-calculation-eta.vercel.app/
- https://github.com/sholi2157-dev/Salary-calculation/releases/download/android-v2.0.4/Salary2.0.4.apk

Remaining manual limits: WhatsApp recipient/rendering on a physical Android phone and Safari/iPhone native file sharing.
Automated fixtures and OS-sharing mocks validate payloads, image generation and cancellation; no messages were sent.

Earlier history follows; it does not override this owner-approved scope or release state.

# Sharing review — 2026-10-21

Owner requested coordinated Android and Web sharing changes. Review branches: `codex/sharing-web-20261021` and `codex/sharing-android-20261021`; draft PRs #9 Web and #8 Android. Contract: `docs/v2-sharing.md`; exact source/test evidence and remaining manual gates: `docs/sharing-20261021.md`.

Technical copy is separate from recipient-ready sharing; multiple workplaces share technical blocks. Worker search is corrected. Excel/CSV use the same 14 columns and preserve unknown amounts as empty cells. Monthly/yearly images include money; Web image sharing is offered only when native file sharing works, with no download/text substitution. Full JSON backups and saved financial data are unchanged.

Verification: Web run 39609131883 SUCCESS (build, all 89 tests, 28 shared examples, actual UI handlers, PNG, layouts and data preservation); Android run 39609123653 SUCCESS (136 Debug + 106 Release tests, unsigned builds, identity gates). Screenshots and the generated PNG were visually reviewed. No merge, production promotion, signed APK or public distribution. Physical WhatsApp/Safari and a signed update/data-preservation gate remain before delivery. Existing public APK and website remain unchanged.

# Management follow-up — 2026-10-20

Public download request measurement is now live from source `fd6a7418fe08102c64bc367759d6d6c072cf495f`. The private management Site was redesigned (version 2), and its Vercel totals query was repaired. Preserve the existing Site identity, D1 binding, recorder/hash/encryption secrets and encrypted user cookie. See the top of `docs/download-and-management-20261020.md` for exact verification and limits.

# Latest delivery — 2026-10-20

Public Android download guide and the owner-private Hebrew management dashboard are recorded in `docs/download-and-management-20261020.md`. App source is `bb17078deb57d9630ac7c0227722395229318899` on `codex/download-and-management-20261020`, published to the same eta origin. Existing 2.0.3 GitHub Release is reused. Vercel traffic in the private dashboard still requires the owner to connect a token there; GitHub download counts are live. No APK rebuild or data migration.

# Current Web track — 2026-10-06

## October 14 audit fixes — production delivery complete

Vercel team access was restored and the owner-authorized website release completed. Public origin remains https://salary-calculation-eta.vercel.app. Production deployment `dpl_A7zWpmd7PTFsaorrZKEQzDZhvGWn` is READY, exact source `562a7a568558d6fba22bd6aac2fe173ed85ff971`; public build-info confirms it. Build ID `562a7a568558d6fba22bd6aac2fe173ed85ff971-bdf044743a70b60b`; CSS digest unchanged at `5dfa8e49be8f564899abd359860b166546867b9929770a98c5d32f93b1af650a`. Build/deployment logs show success; no error/fatal runtime logs found for this deployment in the initial post-release window (not a long-term monitoring claim).

Previously verified application evidence: run38117622906, 46 unit tests, build and all five browser suites passed. New actual-public-origin run38595391853/job115960660993 SUCCESS, test harness commit `18ff9f9c23ea99fa2aa9ebe746136189b2ff1bab`: RC15 defaults/category draft, currency fallback/override, active timer/reload/cancel/finish, Enter/layout plus cross-tab edit/delete conflict preservation at 360/390/768/1440. Artifact11908872883 (`web-live-browser-evidence`). Test-only changes enable the existing audit suite against PUBLIC_SITE_URL; no app source changes after the reviewed audit. Disposable synthetic contexts and blocked analytics; no user records accessed/reset.

Rollback deployment: `dpl_2P1wBDybjGLCZmi28E7h3rYnD651`, same origin. Browser storage, design and feature gates retained. Android RC16/GitHub update feed/existing Drive delivery already completed separately. Physical iOS/Safari/native-share/live-AI checks and the general simultaneous whole-snapshot localStorage-write limitation remain as recorded in the audit. Earlier scope and blocked-release notes below are historical.


## October 11 audit review branch

Audit fixes are isolated on `codex/web-audit-20261011`. Read `docs/audit-20261011.md` for findings, exact verification and remaining gates. These are review changes, not a new delivered APK or production deployment. RC15 remains the public baseline. Earlier scope sections below are historical and must be read together with the latest completion notes.


## Latest completed owner request — RC15 parity, 2026-10-09

Current public website remains https://salary-calculation-eta.vercel.app, exact tested/deployed source d4feadd0cdf053906c70d6b76e6b9651c57e455e and Vercel deployment dpl_2P1wBDybjGLCZmi28E7h3rYnD651. Development/evidence branch is codex/web-rc15-live. Read docs/rc15-feature-parity.md and docs/rc15-web-live.json before new work. Build,43 unit tests and all4 browser suites passed run37993152040. Actual public-origin UI then passed run37993523248 at360/390/768/1440 with isolated synthetic data and analytics traffic blocked. Same origin/design/storage/analytics loader retained; no protection settings or main merge changed.

Web now has RC14's default currency fallback for unconfigured categories, active currency editing without timer restart, confirmed cancellation without history, and current-timer reads after finish confirmation. Both platforms gained on-demand default category selection/add and compact currency/rate fields with centered standalone category choices. Android RC15/code23 is published and its real previous RC14 button/download/Androidinstaller/retained-data/no-self-update gate passed run37994406008. Existing Drive APK link/ACL was preserved and replaced with the verifiedRC15 binary. Do not repeat completed work or mistake a later metadata-only preview for the public deployment.


The owner explicitly resumed the Web project. Android remains unchanged at
`codex/android-local-distribution` HEAD `b9dcba6fadfa17a370fa7b3fb8aa284a13eec1be`.
Signed RC13 is the product source of truth; attached APK digest and packaged
source revision are recorded in `docs/web-rc13-parity.md`.

Active implementation branch: `codex/web-android-rc13-parity`, isolated from
existing paused PR #1/`codex/preserve-app-sync`. Pre-rebuild web HEAD
`05794abf0b01a3e3c69d83123c48824fc7b87def` is backed up remotely at
`backup/web-before-rc13-parity-20261006`. Main is unchanged.

Read `docs/web-rc13-parity.md` for the active contract, full parity matrix,
rollback, test evidence, data/AI security boundaries and deployment gate.
Local build, 36 unit tests, existing mobile browser suite, new four-width
browser parity/22-8 migration/offline suite passed. No Android build/source change.
Physical browser native share/keyboard and live account sync remain unverified.
Web AI is isolated behind a disabled flag pending a secure server adapter.
Do not claim production replaced before a verified safe preview and promotion.

Application commit `e30160a3111c2648a1d6627a994ccfd1899f02f8` is deployed READY:
https://salary-calculation-3kk40j9ez-sholi.vercel.app/
Draft review PR: https://github.com/sholi2157-dev/Salary-calculation/pull/2
Web CI run 37437505046 passed build, 36 tests and both real-browser suites.
Live preview desktop/mobile save/reload also verified. Supplied production alias
and connected project's listed production alias returned 404; no promotion or
origin change was performed. See deployment path in the parity document.

Focused follow-up: public accounts are disabled with a preserved feature switch;
controlled same-origin Web updates now preserve drafts/timers/data. Read
`docs/web-local-updates.md` for detection/lifecycle tests and exact production
alias diagnosis. Retain the verified `salary-calculation-eta.vercel.app` origin;
its old deployment artifact must be replaced only after rollout approval.
No promotion, merge, account-data deletion or Android change is authorized here.

## Screenshot design correction — 2026-10-06

Compared the supplied current Android settings/home/history screenshots with
MainActivity's settings accordion and FormSurface. Settings now opens with all
sections closed, permits one expanded section, and uses an outlined tutorial
row, navy section surfaces and a charcoal-to-navy dialog. Removed the black
footer rectangle; sticky actions blend into the dialog, retaining accessible
Save/Cancel. Category/currency/backup titles follow Android. The web equivalent
of the system section exposes the existing safe update check; Android-only
notifications, personal AI keys and Android feedback mechanics are not added.
Shift cards use translucent near-black surfaces, navy category avatars and
visible payment status text. No financial schemas, storage, Android code,
account flags or worker lifecycle changes.

Validation: build and 42 unit tests; mobile, parity and controlled-update browser
suites. Parity verifies settings closed/reopen/exclusive expansion at 360,390,
768,1440 pixels; existing 22/8 preservation, drafts/timer, offline and update
coverage retained. Browser screenshots inspected against the attached images.
Prior state remains recoverable at commit 69adb78462025093461dfb0fa5f7e0efaa6229b7.
Production and original draft PR #1 remain untouched.

## Public release follow-up — 2026-10-06

Owner approved the screenshot correction and requested a distribution-ready
permanent link, superseding the prior no-production-promotion gate after preview
verification. Removed Settings' tutorial replay control and the final tutorial
text promising that control. First-launch onboarding remains. Its cloned bottom
navigation now stays at the viewport bottom beneath the coach card instead of
being raised 265px through the screen. Added real-browser bounds assertions and
welcome screenshots at mobile/desktop widths. No storage/Android changes.

Validation: build, 42 tests, mobile/parity/update suites, exact 22/8 fixture,
drafts/timer/offline/update preservation. Preview must pass before promoting the
same artifact to the existing salary-calculation-eta.vercel.app production origin.
Prior recoverable source: 7fb35841029f0fd3a5a6af8b00e25c65f055f831.

## Android screenshot alignment — 2026-10-06

Owner confirmed the repeat-open service-worker repair works, then requested
closer category/settings/history/filter alignment with current Android images.
Category settings now use horizontal edit/remove chips, compact name/rate
inputs, and retain the category currency control/default editor. Filters use a
bottom sheet with separate date/category/payment rows and Android-style actions.
Selection uses a compact inline count/total/select-all/clear/share/close toolbar,
checkboxes beside amounts and a fixed red/amber/green action shelf above nav.
Leaving history for home clears only transient selection, including back/forward;
filters/search and all saved financial data remain unchanged.

System/feedback mirrors Android's feedback type/message/email-draft flow,
addressed to its existing feedback recipient. Only Web build and browser details
are included, never work records. A mailto draft opens only on the user's click;
there is no automatic sending. Android update/notification/personal-key mechanics
remain platform exceptions. Account/AI flags, removed tutorial replay, financial
schemas and the working redirect-safe service worker/repair page are unchanged.

Validation: build, 42 unit tests; mobile, parity and controlled-update browser
suites; 360/390/768/1440 RTL layouts, new selection navigation/feedback tests,
horizontal eight-category chips and exact existing 22/8 preservation, drafts,
timer, backup/import, offline/repeat-open repair. No application JS errors.
Production release uses the previously authorized verified-artifact alias path
at the same permanent eta origin; no merge or production branch mutation.
Recoverable prior source: 682aaeceb83a81b48137eac07ad3c7f33d5aade5.

## Traffic measurement preparation — 2026-10-06

Owner requested visitor statistics for the published eta origin. Added the
standard Vercel Web Analytics loader, scoped to salary-calculation-eta.vercel.app.
No work-record events, custom financial payloads or application storage changes.
The existing build hashes HTML into the worker version, preserving safe updates.

Validation: build, all 42 unit tests and mobile/parity/update browser suites pass,
including exact 22/8 records, drafts/timer, offline, repeat-open recovery.
This branch is prepared only: Web Analytics must first be enabled in the Vercel
dashboard, then the updated artifact deployed to the same eta origin.
Current production remains 67f4e1a. No claim of collected traffic or live metrics.
The connected tools have no analytics-enable operation; browser fallback requires
owner approval under the current browser capability instructions.

# Web 2.4.4 — 2026-12-27 (website only; Android stays 2.4.3)
- iPhone Settings cleanup (above) plus: explanation lines removed from Settings rows, the payment-details note, the weekly-repeat and multi-day notes in the editor, the pass-through note and the download-count line (owner, Dec 27). Edit mode keeps one line: "כל יום נוסף יהיה משמרת חדשה".
- iPhone vibration: the tap is borrowed (a label with a hidden switch under the finger), because iOS 26.5 ticks only on a real finger flip. "רטט במגע" shows where `navigator.vibrate` exists or Safari has the switch checkbox. Not verified on a real iPhone.
- iPhone home-screen app: after the keyboard, the editor or a sheet closes, a short/shifted viewport is re-laid out so the tab bar stays at the bottom (not verified on a real iPhone).
- Editor quick days: 6 days (3 before, today, 2 after), fitting the width. Android still shows 7: next app version.
- Multi-day choice in edit (6b45636) merged in.
