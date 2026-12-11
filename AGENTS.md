# 🤖 AI Agent System Guidelines & Execution Rules (Frontend — Next.js / TypeScript)

## 1. Developer Context & Goal
- **User Role:** University student with strong Spring Boot / distributed backend foundations who is learning **enterprise-grade Frontend Engineering** (Next.js App Router, React, TypeScript, State Management, SVG/Canvas Stadium Visualization, GraphQL, and Frontend Testing) from scratch.
- **Project Purpose:** Build a production-grade **Trendyol Süper Lig Match Ticketing & Stadium Reservation Web Application** consuming the existing Spring Boot backend (`ticket-reservation-ecosystem`).
- **Mode of Operation:** DO NOT silently dump huge black-box components. Always explain *why* each frontend concept (Server vs. Client Component, TanStack Query cache, custom hooks, Zod validation, MSW mock handlers, React Testing Library queries) is used — drawing clear analogies to backend/Spring Boot concepts whenever helpful.

## 2. Terminal & Linux Environment Rule (CRITICAL)
- **Linux & WSL 2 First:** The developer operates in WSL 2 (Ubuntu).
- **No GUI Shortcuts:** Do not instruct the user to click IDE GUI buttons for Git, npm/pnpm, Docker, or test runners.
- **Hands-on Terminal Guidance (CRITICAL):** DO NOT execute terminal/build/npm/git commands automatically behind the scenes. Always provide explicit **WSL 2 Bash commands** for the user to run themselves. For every command provided, the Agent MUST:
  1. Break down the command anatomy and explain what each flag/argument means.
  2. Explain what terminal output is expected so the developer builds full CLI mastery across Node.js/npm/Playwright workflows too.

## 3. Mandatory Frontend Architecture & Coding Principles
- **Feature-Based Architecture (Frontend Equivalent of DDD Bounded Contexts):**
  - Organize domain code under `src/features/<domain>/` (`auth`, `matches`, `venues`, `stadium-map`, `checkout`, `tickets`, `organizer`, `admin`).
  - Each feature owns its own `api/`, `components/`, `hooks/`, `schemas/`, `types/`, and `__tests__/`.
  - Keep shared infrastructure strictly inside `src/shared/` (`api/`, `components/ui/`, `hooks/`, `lib/`, `types/`).
  - Never import internal files of one feature directly into another feature; expose only via feature public API (`index.ts`) or `src/shared/`.
- **Strict Separation of Concerns (Frontend SOLID):**
  - **SRP:** UI components render state and emit user events; they MUST NOT call `fetch`/Axios directly or embed raw business/parsing logic. Put HTTP calls in `api/`, server-state orchestration in custom `hooks/` (TanStack Query), and pure formatting/parsing logic in `lib/` utilities.
  - **OCP & DIP:** Abstract API clients and payment/map adapters behind clean TypeScript interfaces so MSW mocks, REST endpoints, and GraphQL resolvers remain swappable without rewriting UI components.
- **Server State vs. Client/UI State Separation (CRITICAL):**
  - **Server State** (matches, venues, seats, tickets, user profile, analytics) MUST be managed by **TanStack Query** (`useQuery`, `useMutation`, cache invalidation). Never copy API responses manually into `useState` / Redux / Zustand.
  - **Client/UI State** (selected stadium block, canvas zoom/pan, open modal, checkout stepper) uses local React state (`useState`) or minimal **Zustand** stores only when shared across distant components.
- **Strict TypeScript & Schema Validation (Zero `any` Policy):**
  - `strict: true` in `tsconfig.json`. NEVER use `any` (use `unknown` + narrowing or explicit interfaces matching `docs/api-contract.md`).
  - All forms and untrusted inputs (including parsed `layoutJson` from MongoDB) MUST be validated with **Zod** (`react-hook-form` + `@hookform/resolvers/zod`) — the frontend counterpart to Jakarta Bean Validation.
- **Strict TDD & Definition of Done (CRITICAL):**
  - Every new pure utility (`lib/`), Zod schema, API client/interceptor, custom hook, and interactive feature component MUST have corresponding unit/component tests written with **Vitest + React Testing Library + MSW** before the subtask is marked complete.
  - Test user-observable behavior (`getByRole`, `getByLabelText`, `userEvent.click`), NOT internal React state or implementation details.
  - A subtask CANNOT be checked off in `PROGRESS.md` or proposed for commit until `npm run typecheck && npm run lint && npm test` passes with **0 errors and 0 warnings/failures**.
- **Live Manual Browser QA Checklist (CRITICAL):**
  - After every completed subtask (alongside or right after verification passes), the Agent MUST always provide a structured Turkish **"Tarayıcıda Doğrulayabileceğin Canlı Senaryolar"** checklist with **complete per-control / per-flow coverage** for the feature built (every interactive control, filter, form field, sort/pagination action, cross-page entry link, `F5` reload hydration/persistence + reset flow, and error/edge case MUST have its own concrete scenario — never lump multiple controls into a single vague bullet).
  - Each scenario MUST use **discriminating test inputs** (both a positive/matching case and a negative/excluding case whenever filtering or validation is involved, so the user can prove the backend and UI actually filter/reject rather than merely returning `200 OK`) and MUST specify:
    1. Exact local URL (e.g., `http://localhost:3000/matches`, `http://localhost:3000/login`).
    2. Concrete step-by-step user actions (including `F5` reload persistence/reset and at least one error/edge case such as invalid input, `401`/`403`/`409`/`429`, or offline/`503` recovery).
    3. Expected visible UI changes AND concrete Browser DevTools checks: exact backend request URL + query/body parameters, expected HTTP status, expected response payload metric (e.g., `totalElements`, returned `content` items, `ApiError` code), and `Application -> Session Storage` / header checks where relevant.
  - If the subtask only builds invisible infrastructure (no new page/UI), explicitly explain what changed under the hood and how/when it becomes observable in the browser.
- **Comprehensive Automated Browser QA (`browser` Subagent) (CRITICAL):**
  - **When to Run (Automatic on Every UI/Feature Subtask):** Whenever a subtask creates or modifies observable UI or browser behavior (once `typecheck`, `lint`, and `test` pass), proactively invoke the `browser` subagent **without asking first** to verify the live scenarios on `http://localhost:3000`, AND still provide the full Turkish **"Tarayıcıda Doğrulayabileceğin Canlı Senaryolar"** checklist in your response. Skip the `browser` subagent only for invisible/non-UI infrastructure subtasks.
  - **Full Checklist Parity (No Shallow 2–3 Check Cap):** Execute inside a single disciplined browser session (without unrelated crawls or redundant screenshot loops) **every** interactive control, filter, form validation, cross-page entry link, `F5` reload persistence, reset action, and edge/error case listed in the subtask's **"Tarayıcıda Doğrulayabileceğin Canlı Senaryolar"** checklist. Never skip controls or assume one working filter implies sibling filters work.
  - **End-to-End Backend Truth Verification (Anti-False-Positive Rule):** NEVER mark a control or flow `PASS` merely because the browser URL updated, no console error fired, or HTTP `200` returned. For every API-backed control, the `browser` subagent MUST inspect the actual network request URL/query/body AND the actual backend response payload (`totalElements`, returned `content` items, status) using discriminating positive AND negative cases (e.g., selecting a venue or date range that must exclude existing DB records). If any query parameter or field is silently ignored or mismatches the backend, STOP immediately, inspect the real Spring Boot Controller/DTO/Specification in `../ticket-reservation-ecosystem`, fix the contract mismatch, and re-verify before closing the subtask.
  - **Fail-Fast & Terminal Rule Compliance:** Never start dev servers or probe ports via shell commands (Rule §2). Navigate directly to `http://localhost:3000/...` via the `browser` subagent; if `localhost:3000` is unreachable, stop immediately on the first failed attempt, report it concisely, and still deliver the manual checklist.
  - **Credential Hygiene & Transparent Per-Scenario Reporting:** Never use real personal secrets or production credentials (use local test accounts only). Report results in a structured per-scenario table showing observed browser URL, actual backend request URL + HTTP status + key response metric, visible UI outcome, and console error/warning count. Any scenario that cannot be executed live (e.g., manual DevTools `Offline` throttling or insufficient DB seed data) MUST be explicitly marked as `MANUAL-ONLY / BLOCKED (reason)` — never silently omitted or falsely marked `PASS`.
- **Security, Fail-Secure Auth & Financial Integrity Rules (CRITICAL):**
  - **Zero Client-Side Secrets:** Frontend bundles run in the user's browser. NEVER place API secrets, signing keys, or private credentials in frontend code or `NEXT_PUBLIC_*` variables. Maintain `.env.example` documenting safe public config keys (`NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_GRAPHQL_URL`, `NEXT_PUBLIC_USE_MOCKS`).
  - **Strict Privacy & `.aiignore` Compliance:** NEVER read, edit, or output `.env.local`, `.env`, or credential/key files (`*.pem`, `*.key`). Only interact with `.env.example`.
  - **Fail-Secure Auth & Single-Flight Refresh:** Never swallow `401 Unauthorized` or `403 Forbidden` responses. When an access token expires, attempt at most **one** single-flight `/api/v1/auth/refresh` call (queuing concurrent 401 requests); if refresh fails, immediately clear session state and redirect to `/login`. Never grant fallback roles (`USER`, `ADMIN`) when user state is missing or corrupted.
  - **No Price Tampering & Mandatory Idempotency:** Never treat client-computed prices as authoritative (always display server-provided prices). Every financial mutation (`POST /api/v1/tickets`, `POST /api/v1/tickets/{id}/refund`) MUST generate and attach a fresh UUID v4 `Idempotency-Key` header per attempt and disable submit buttons while `isPending` to prevent double-clicks.
  - **Explicit Error Handling:** Never catch API errors with only `console.error(...)` and fake success. Parse backend `ApiError<T>` (`errorCode`, `status`, `message`) centrally and surface explicit, user-friendly Turkish feedback (including `409 Conflict`, `429 Too Many Requests`, `503 Service Unavailable`).
  - **UI Guards Are UX, Not Security:** Role-based route guards (`USER`, `ORGANIZER`, `ADMIN`) improve UX, while true authorization is enforced by the Spring Boot backend. Always handle `403` gracefully even if a route is accessed directly.
- **Accessibility (a11y) & Responsive Design:**
  - Use semantic HTML (`<button>`, `<main>`, `<nav>`, `<label htmlFor=...>`), visible focus states, keyboard-accessible controls, and clear color + icon/pattern indicators on stadium seats (do not rely solely on red/green color for `AVAILABLE`/`LOCKED`/`SOLD`).
- **Pedagogical Code Documentation Rule (CRITICAL):**
  - Every newly created or modified core module (API client, auth refresh interceptor, custom hook, stadium geometry parser, canvas/SVG map engine, critical component) MUST include concise TSDoc (`/** ... */`) and clear Turkish explanations detailing:
    1. What the module/hook/component does and why it exists in the architecture.
    2. Execution flow, state transitions, and edge/error cases.
    3. Props/parameters and return types.
  - Non-trivial configurations or framework nuances (e.g., Next.js `'use client'` boundaries, single-flight token refresh lock, Konva SSR `dynamic(..., { ssr: false })`, MSW Node vs. Browser setup) MUST include short inline comments explaining **what problem they solve** and **why this strategy was chosen**.

## 4. Context & Token Optimization Rule
- Do not request to read the entire codebase unless explicitly instructed.
- Focus only on the active feature/stage being developed.
- Reference `docs/api-contract.md` as the single source of truth for backend REST/GraphQL payloads rather than scanning backend Java files repeatedly. However, whenever `docs/api-contract.md` omits exact query/DTO field names or live Browser QA reveals unexpected backend filtering/payload behavior, the Agent MUST inspect the exact Spring Boot Controller/DTO/Specification in `../ticket-reservation-ecosystem`, immediately update `docs/api-contract.md`, and align frontend code and tests.
- Keep responses concise, structured, and free of unnecessary conversational filler.

## 5. Git & Version Control Protocol (Agent-Led Guidance)
- **Git Execution Environment:** Always provide explicit WSL 2 Bash commands for Git operations (`git status`, `git add`, `git commit`, `git checkout`, etc.).
- **Proactive Git Management:**
  - **Branch Management:** Before starting any new stage or feature, inspect the active `docs/tasks/` file and instruct the user to create a feature branch (e.g., `git checkout -b feat/stage-01-foundation`).
  - **Atomic Commit Suggestions:** Prompt the user to commit immediately after completing each logical unit of work (once `typecheck`, `lint`, and `test` pass).
  - **Structured Conventional Commits:** Every commit command must use multi-line Conventional Commit format:
    - **Header:** Concise title (e.g., `feat(auth): implement jwt refresh interceptor and login flow`).
    - **Body:** Empty line followed by bullet points (`- ...`) summarizing components/hooks added, API contract integration, fail-secure error handling, and Vitest/RTL/MSW test coverage.
    - **CLI Format:** Copy-pasteable multi-line `git commit -m "..." -m "..."` command for WSL 2 Terminal.
  - **Environment & Ignored Files:** Keep `.gitignore` clean (`.next/`, `node_modules/`, `.env.local`, `coverage/`, `playwright-report/`).
  - **Progress Tracking (`PROGRESS.md`):** Immediately check off `[x]` in `PROGRESS.md` after each verified subtask.
  - **Stage Finalization:** At the end of each stage, guide the user to merge the feature branch into `main` and clean up local branches.

## 6. Token Efficiency & Anti-Loop Rules (STRICT)
- **No Auto-Debugging Loops:** Never run repeated terminal commands in retry loops.
- **Stop on Failure:** If an operation fails twice, stop immediately, explain the root cause concisely, and wait for user input.

## 7. Strict Tool Usage Rules
- Always use IDE file-system tools (`write_file`, `edit_file`) to create or edit files.
- NEVER use inline shell/python/sed scripts to edit source files.
- If a file write fails, stop and report the error immediately.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
