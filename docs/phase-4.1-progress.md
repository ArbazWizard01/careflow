# CareFlow Phase 4.1 progress

## Root causes and findings

- Suggested appointment phrases are handled by local tools. Ordinary typed questions take the Gemini path; provider timeout, configuration, and response failures are intentionally returned to patients as a generic HTTP 503.
- Live probes using the configured server-side environment completed a structured function call through the fallback. The primary timed out under a 20-second probe; a bounded full-deadline call attempted the primary and then succeeded through fallback. This supports provider latency/failover exhaustion as the cause of the typed-message 503, not appointment routing or client message formatting.
- Configuration names match between `AssistConfig` and `apps/api/.env.example`: `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_FALLBACK_ENABLED`, `GEMINI_FALLBACK_API_KEY` (falls back to the primary key when blank), and `GEMINI_FALLBACK_MODEL`. The configured models are Gemini 3.x and receive `thinkingLevel: LOW`. The SDK request uses declared function tools, disables automatic tool execution, and accepts only a completed `STOP` response with function calls.
- The browser at port 3000 was connected to a pre-existing API listener on port 4000. A typed identity request there returned 503 and the old runtime reduced the displayed allowance. The updated API started separately on port 4100 returned a successful deterministic response and restored the two-message transcript. The old listener was not stopped or modified; restart the API on port 4000 before repeating the combined browser/API flow.

## Completed changes

- Preserve the provider fallback's bounded per-model retries and overall deadline. Configuration and malformed structured replies can move to the fallback; quota, credentials, and safety failures do not.
- Add deterministic local identity replies, including while Gemini is disabled. Existing greeting, emergency, prompt-injection, and clinical-safety handling remains local and takes precedence over provider calls.
- Keep personal and global message usage charged only for a saved exchange. Release an unsuccessful request's clinic-wide message reservation; minute attempts and provider calls remain separately accounted. Clear the active lease atomically with a successful exchange save.
- Redesign `AssistPage` as the shared conversation surface for the dedicated route and floating dashboard widget. The widget is opened by both patient quick actions, includes new/history/expand/minimize/close controls, and remains responsive. The selected conversation ID is stored locally; server queries continue to enforce patient ownership.
- Replace the permanent conversation sidebar with a history drawer that supports switching, creating, and deleting conversations. Restore the selected thread, retain failed input, prevent duplicate submissions, render a safe Markdown subset without HTML injection, and keep messages in a viewport-constrained, independently scrollable region with a scroll-to-latest control.
- Update architecture and database notes to distinguish committed messages from attempts/provider-call accounting.

## Relevant files changed in this continuation

- `apps/api/src/modules/care-assist/assist-service.ts`
- `apps/api/src/modules/care-assist/assist-policy.ts`
- `apps/api/src/modules/care-assist/conversation-service.ts`
- `apps/api/src/modules/care-assist/usage-service.ts`
- `apps/api/test/care-assist.spec.ts`
- `apps/api/test/care-assist.integration.spec.ts`
- `apps/web/src/features/care-assist/assist-page.tsx`
- `apps/web/src/features/care-assist/message-markdown.tsx`
- `apps/web/src/features/care-assist/widget-context.ts`
- `apps/web/src/components/layouts/dashboard-shell.tsx`
- `apps/web/src/features/dashboard/overview.tsx`
- `docs/architecture.md`
- `docs/database.md`
- `docs/phase-4.1-progress.md`

The existing uncommitted Codex implementation also contains `gemini-provider.ts`, `assist-config.ts`, `tool-registry.ts`, the CareAssist modules/contracts/migrations, and the broader phase work. Those changes were retained.

## Verification completed

- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm test` — passed: 20 tests passed; the 22 database integration tests are skipped by the default command.
- `pnpm build` — passed for the API, web, and shared workspace.
- `CAREFLOW_DB_TESTS=1 pnpm --filter @careflow/api test:integration` — passed: 3 suites, 22 tests, using isolated fixtures on local MySQL. Coverage includes patient isolation, disabled-AI operation, appointment confirmation, and quota/attempt accounting.
- Live provider request — fallback returned a structured function call. The primary probe timed out at 20 seconds; the full configured generator completed by falling back after two provider calls. No key, raw provider error, or response body was printed.
- Updated API smoke test — typed “Who are you?” returned HTTP 201, the deterministic identity reply, a restorable two-message history, and one additional successful message charge. The browser test account was removed afterward.
- Browser UI — opened the patient quick action and floating widget; measured the desktop panel at 400×600 px at 1366×900 and the mobile panel at 380×844 with no horizontal overflow. The dedicated route rendered with a viewport-bounded message region. The existing port-4000 API was stale/unavailable for the browser session, so actual AI-backed typing, browser provider failover, appointment-card interactions, and hardware touchpad scrolling were not fully verified in-browser.
- `git diff --check` — passed.

## Decisions and assumptions

- Retain the existing Gemini SDK, models, API contracts, and appointment-confirmation flow; add no package.
- Render only a small Markdown subset as React elements. Raw HTML is text, and links are limited to HTTP(S).
- Persist only the selected conversation ID in browser storage. Conversation content and authorization remain server-controlled.
- Provider attempts and calls count against abuse/cost limits even when a provider fails; only completed message exchanges consume the daily message allowance.
- The floating widget close/minimize actions hide the panel without changing routes. Expand navigates to `/patient/care-assist`.

## Remaining work / handoff for Codex

1. Restart the API listener serving port 4000 from the current worktree, preserving its environment. Confirm fallback settings are enabled in the intended deployment without printing credentials.
2. With a fresh fictional patient, repeat manual typed healthcare and identity messages through the browser; verify the user/assistant pair appears after a refresh and failed provider requests leave the daily message count unchanged.
3. Use a browser with authenticated fixtures to exercise history switching/deletion, mobile keyboard/touchpad scrolling, expand/close behavior, light/dark themes, and structured appointment cards. Physical touchpad behavior was not available in this run.
4. If the primary continues to exceed its request budget, tune deployment timeout/model configuration only after another bounded probe. Do not retry quota/credential/safety failures or expose raw provider diagnostics.
5. Before handoff, rerun the root checks and run MySQL integration tests only with `CAREFLOW_DB_TESTS=1` against local MySQL and their isolated fixtures.

Do not commit, push, add the landing page, expose provider secrets, or replace the existing appointment locks, owner checks, idempotency, or explicit confirmation route.
