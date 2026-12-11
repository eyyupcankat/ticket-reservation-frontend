# Ticket Reservation Frontend (Süper Lig Ticketing & Stadium Map)

> **Repository Role:** This repository is the **Frontend** (`Next.js 16` / `TypeScript`) of a two-repository distributed ticketing system.  
> **Counterpart Backend Repository:** [`ticket-reservation-ecosystem`](https://github.com/<your-username>/ticket-reservation-ecosystem) (`Spring Boot`, `PostgreSQL`, `MongoDB`, `Redis`, `Kafka`, `GraphQL`).

---

## 1. Project Overview

**Ticket Reservation Frontend** is a production-oriented web application for high-concurrency **Trendyol Süper Lig** match ticketing, dynamic match discovery, role-based access workflows, and two-tier interactive stadium visualization.

### Core Problems Solved
- **High-Density Stadium Rendering:** Rendering 50,000+ DOM nodes crashes or stalls mobile and desktop browsers. The frontend implements a two-tier drill-down architecture (lightweight interactive SVG tribune/block map at Zoom 1, paired with a block-level Canvas strategy for Zoom 2) backed by a swappable REST/GraphQL data-source adapter.
- **Refresh Token Rotation Race Conditions:** Parallel API requests failing simultaneously with `401 Unauthorized` can trigger duplicate `/api/v1/auth/refresh` calls and invalidate rotating refresh tokens. A shared single-flight refresh queue serializes token renewal across both REST and GraphQL clients and fails securely on rejection.
- **Strict Contract Alignment Across Polyglot Persistence:** Stadium layouts stored as `layoutJson` in MongoDB are validated at runtime with Zod v4 and mapped deterministically via `{sectionCode}-{rowLabel}-{seatNo}` codes to PostgreSQL seat inventory.
- **Zero-Trust Client Architecture:** No server-derived DTOs are duplicated into client stores, financial mutations require per-attempt UUID v4 `Idempotency-Key` headers, and zero secrets are exposed in `NEXT_PUBLIC_*` configuration.

### Implementation Status
- **Completed (Stages 1 – 4.3):** Project foundation, HTTP/GraphQL networking & single-flight refresh, centralized `ApiError` mapping, Tailwind v4 "Matchday Editorial" design system, Auth/RBAC + 2FA OTP password flows, Profile management, Süper Lig Match discovery & community fraud reporting, Venues catalog, Zod stadium layout & geometry engine, and Zoom 1 interactive SVG stadium/block selector (**10 App Router pages**, **54 Vitest/RTL/MSW test files** with **275 test cases**).
- **Planned Roadmap (Stages 4.4 – 7):** Zoom 2 `react-konva` block seat picker (`konva` & `react-konva` installed), Organizer Stadium Builder UI, 10-minute seat hold countdown & idempotent checkout (`/checkout/[seatId]`), My Tickets & PDF/QR/async refund (`/tickets`), Organizer KYC & turnstile QR scanner (`/organizer`), Admin moderation/analytics (`/admin`), Playwright E2E suite, and Docker/CI pipeline. See [`PROGRESS.md`](./PROGRESS.md) for the full roadmap.

---

## 2. System Architecture

```mermaid
flowchart LR
  subgraph FE["Frontend — ticket-reservation-frontend (Next.js 16 App Router)"]
    UI["App Router Pages & Feature UI\n(src/app, src/features)"]
    State["State Separation\nTanStack Query (Server) | Zustand (UI Flags)"]
    Net["Networking & Adapters\nhttpClient | graphqlClient | RefreshCoordinator\nStadiumMapDataSource (DIP)"]
    UI --> State --> Net
  end

  subgraph BE["Counterpart Backend — ticket-reservation-ecosystem (Separate Repo)"]
    API["Spring Boot REST (/api/v1/*)\n& GraphQL (/graphql)"]
    PG[("PostgreSQL\nUsers, Events, Seats, Tickets")]
    RD[("Redis\nCaches, Rate Limits, 10m Seat Holds")]
    MG[("MongoDB\nVenue Seat Map layoutJson")]
    KF["Apache Kafka\nAsync Refunds & Domain Events"]
    API --> PG
    API --> RD
    API --> MG
    API --> KF
  end

  Net -- "HTTPS JSON / Blob + Bearer JWT + Idempotency-Key" --> API
```

---

## 3. Key Engineering Decisions

1. **Feature-Based Architecture (Frontend DDD) & Strict State Separation**
   - Domain logic is isolated inside `src/features/` (`auth`, `matches`, `venues`, `stadium-map`, plus scaffolded stubs for `checkout`, `tickets`, `organizer`, `admin`), while cross-cutting infrastructure lives in `src/shared/` (`api`, `components`, `hooks`, `lib`, `mocks`, `types`).
   - **Server state vs. client state:** Server DTOs (`UserResponseDto`, matches, venues, seat inventory) stay strictly in **TanStack Query** (`staleTime`, background refetch, cache invalidation). **Zustand** (`authStore.ts`, `useStadiumMapStore`) stores only lightweight client/UI state (`isHydrated`, `hasSessionToken`, selected tribune/block) to avoid stale duplicated server data.

2. **Shared Single-Flight JWT Refresh Queue (`src/shared/api/refreshCoordinator.ts`)**
   - Both `httpClient` (REST) and `graphqlClient` (GraphQL) share a single `RefreshCoordinator` instance with an `inFlightRefresh` promise lock.
   - When concurrent requests receive `401 Unauthorized` (or a GraphQL `UNAUTHORIZED` extension), only one `POST /api/v1/auth/refresh` request executes; queued callers await the same promise and retry with the renewed access token.
   - If refresh fails, `TokenStorage` (`sessionStorage` with SSR-safe in-memory fallback) is cleared immediately and `onAuthFailure` triggers a fail-secure redirect to `/login`.

3. **Centralized Response Unwrapping, Error Mapping & Idempotency Infrastructure**
   - `httpClient.ts` unwraps Spring Boot's `ControllerResponse<T>` envelope, handles `204 No Content`, provides `getBlob()` for raw binary responses (`application/pdf`), and attaches per-attempt UUID v4 `Idempotency-Key` headers (`src/shared/lib/idempotency.ts`, ready for Stage 5 ticket purchase/refund mutations).
   - `apiError.ts` (`ApiClientError` & `mapApiErrorToUserMessage`) translates 40+ backend numeric/symbolic `errorCode`s and Jakarta Bean Validation field error maps (`Record<string, string | string[]>`) into clear user-facing Turkish feedback (`409 Conflict`, `429 Too Many Requests`, `503 Service Unavailable`, etc.).

4. **DIP Stadium Map Adapter & Deterministic `seatCode` Alignment**
   - `StadiumMapDataSource` (`src/features/stadium-map/api/stadiumMapDataSource.ts`) applies the Dependency Inversion Principle so TanStack Query hooks remain transport-agnostic.
   - Controlled by `NEXT_PUBLIC_ENABLE_GRAPHQL`, the adapter swaps cleanly between paginated REST fallback (`GET /api/v1/venues/{id}/seat-map` + `GET /api/v1/seats`) and GraphQL (`venueSeatMap` & paginated `eventSeats`) with zero UI rewrites.
   - `stadiumLayoutSchemas.ts` validates MongoDB `layoutJson` (and converts legacy layouts) with Zod v4 at runtime, while `seatCodeParser.ts` and `layoutGeometry.ts` enforce the `{sectionCode}-{rowLabel}-{seatNo}` convention matching PostgreSQL bulk seat generation.

5. **Two-Tier Stadium Visualization & Accessibility**
   - **Zoom 1 (`StadiumOverviewSvg.tsx`):** Interactive, keyboard-accessible SVG stadium/tribune overview showing block availability and pricing ranges, with a built-in Süper Lig template fallback when a venue has no persisted seat map (`404 / 6001`).
   - **Accessibility & Design System (`docs/design-system.md`):** Semantic Tailwind v4 `@theme inline` tokens, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-data` for jitter-free prices/countdowns/seat codes), and WCAG-compliant color + icon/label differentiation for seat statuses (`AVAILABLE`, `SELECTED`, `LOCKED`, `SOLD`, `BLOCKED`).

6. **Contract-Driven Testing & Strict Type Safety**
   - Enforces TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, and ESLint `@typescript-eslint/no-explicit-any: "error"`.
   - Backed by **54 Vitest + React Testing Library + MSW v3 test suites (275 test cases)** verifying single-flight token refresh, GraphQL error sanitization, open-redirect protection (`sanitizeNextPath` in `RoleGuard`), URL-synced match/venue filtering, and SVG block interactions without a live backend.

---

## 4. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework & Language** | Next.js `16.5.1` (App Router, Turbopack, `cacheComponents`), React `19.3.1`, TypeScript `5` (`strict: true`) |
| **Server & Client State** | TanStack Query `5`, Zustand `5`, Fetch REST & GraphQL Clients |
| **Forms & Validation** | `react-hook-form`, `@hookform/resolvers`, Zod `4` |
| **Styling & Icons** | Tailwind CSS `4` (`@tailwindcss/turbopack`), `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` |
| **Stadium Visualization** | Interactive SVG (Zoom 1 implemented); `konva` & `react-konva` (installed for Stage 4.4 Zoom 2 Canvas) |
| **Testing & Tooling** | Vitest `5`, React Testing Library, `@testing-library/user-event`, `@testing-library/jest-dom`, MSW `3`, jsdom, ESLint `10` |
| **Counterpart Backend** *(separate repo)* | Spring Boot, PostgreSQL, MongoDB, Redis, Apache Kafka, GraphQL |

---

## 5. Getting Started (Local Setup)

### Prerequisites
- **Node.js 20+ (LTS)** and **npm**
- **Counterpart Backend Running Locally:** Clone [`ticket-reservation-ecosystem`](https://github.com/<your-username>/ticket-reservation-ecosystem), start its infrastructure services (`docker-compose up -d` for PostgreSQL, Redis, MongoDB, Kafka) and run the Spring Boot application on `http://localhost:8080`. *(Note: `docker-compose.yml` and backend configuration reside in the backend repository.)*

### Frontend Setup
```bash
# 1. Clone the frontend repository
git clone https://github.com/<your-username>/ticket-reservation-frontend.git
cd ticket-reservation-frontend

# 2. Create local public environment config from the safe template
cp .env.example .env.local

# 3. Install dependencies
npm install

# 4. Start the Next.js development server (http://localhost:3000)
npm run dev
```

### Environment Variables (`.env.example`)
All frontend environment variables are public (`NEXT_PUBLIC_*`) and **must never** contain secrets or private keys:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8080` | Base URL of the Spring Boot REST API |
| `NEXT_PUBLIC_GRAPHQL_URL` | `http://localhost:8080/graphql` | GraphQL endpoint URL |
| `NEXT_PUBLIC_ENABLE_GRAPHQL` | `false` | `false` = live REST fallback for stadium maps; `true` = GraphQL queries (`Backend 6.9`) |
| `NEXT_PUBLIC_USE_MOCKS` | `false` | Reserved toggle for browser MSW mocking (Vitest always uses MSW in Node) |

### Verification Commands
```bash
npm run typecheck   # Next.js typegen + tsc --noEmit
npm run lint        # ESLint (zero-any & Next.js core-web-vitals)
npm test            # Vitest + React Testing Library + MSW test suite
npm run build       # Production Next.js build verification
```

---

## 6. API Overview & Frontend Routes

### Implemented App Router Pages
| Route | Description | Access |
| :--- | :--- | :--- |
| `/` | Süper Lig matchday showcase, featured matches & stadium highlights | Public |
| `/login`, `/register` | Zod-validated login & `USER`/`ORGANIZER` registration | Public |
| `/forgot-password`, `/reset-password` | 2FA 6-digit OTP password reset flow with 60s resend cooldown | Public |
| `/profile` | Profile editing, Organizer KYC summary, 2FA password change, logout & logout-all | Authenticated |
| `/matches` | URL-synced match search, venue/date-range/verified filtering & pagination | Public |
| `/matches/[id]` | Match schedule, stadium metadata, available seat count & fraud reporting modal | Public (`Report`: Auth) |
| `/matches/[id]/seats` | Zoom 1 interactive SVG tribune/block seat map (`Zoom 2` Canvas queued in Stage 4.4) | Public |
| `/venues` | City/search/sort/paginated Süper Lig stadium catalog | Public |

### Consumed Backend Endpoints (`docs/api-contract.md`)
| Module | Endpoint | Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/register` | User / Organizer registration (`AuthResponseDto`) | Live |
| **Auth** | `POST /api/v1/auth/login` | JWT login (`accessToken` + `refreshToken`) | Live |
| **Auth** | `POST /api/v1/auth/refresh` | Single-flight access token renewal | Live |
| **Auth** | `GET /api/v1/auth/me` | Hydrate current `UserResponseDto` | Live |
| **Auth** | `POST /api/v1/auth/logout`, `/logout-all` | Single-device & global session revocation | Live |
| **Auth (2FA)** | `POST .../change-password/otp`, `PATCH .../change-password`, `POST .../forgot-password`, `POST .../reset-password` | 6-digit OTP password change & reset | MSW-tested (`Backend 6.10` planned) |
| **Users** | `PUT /api/v1/users/{id}` | Update user profile details | Live |
| **Venues & Maps** | `GET /api/v1/venues`, `GET /api/v1/venues/{id}` | Paginated venue search & cached venue details | Live |
| **Venues & Maps** | `GET /api/v1/venues/{id}/seat-map` | Fetch MongoDB `layoutJson` stadium geometry | Live |
| **Matches** | `GET /api/v1/events`, `GET /api/v1/events/{id}` | Dynamic fixture filtering & match details | Live |
| **Matches** | `POST /api/v1/events/{id}/reports` | Submit community fraud/mismatch report | Live |
| **Seats & GraphQL** | `GET /api/v1/seats`, `GET /api/v1/seats/available-count` | Paginated event seat inventory & availability count | Live |
| **Seats & GraphQL** | `POST /graphql` (`venueSeatMap`, `eventSeats`) | Block-scoped seat map & seat status queries | MSW-tested (`Backend 6.9` planned) |

> **Upcoming Stage 5–6 Endpoints (Contracted in [`docs/api-contract.md`](./docs/api-contract.md), UI in progress):** `POST /api/v1/seats/{id}/lock`, `POST /api/v1/seats/{id}/unlock`, `POST /api/v1/tickets` (`Idempotency-Key`), `GET /api/v1/tickets/{id}/pdf`, `POST /api/v1/tickets/{id}/refund` (`Idempotency-Key`), `POST /api/v1/tickets/validate-qr`, `POST /api/v1/users/sub-merchant`, and `/api/v1/analytics/*`.

---

## 7. Screenshots

> Drop rendered UI captures into `docs/screenshots/` before pushing to GitHub.

![Home Matchday Showcase](docs/screenshots/home.png)
![Match Discovery & Filtering](docs/screenshots/matches.png)
![Interactive Stadium SVG Seatmap](docs/screenshots/seatmap.png)
![Süper Lig Stadiums Catalog](docs/screenshots/venues.png)

### Stadium Photography Attributions
Real stadium photographs stored locally in `public/images/stadiums/` are sourced from Wikimedia Commons under open Creative Commons licenses (full table in [`docs/design-system.md`](./docs/design-system.md)):
- `rams-park.jpg` — Thorn Lightning ([CC BY 2.0 AT](https://commons.wikimedia.org/wiki/File:T%C3%BCrk_Telekom_Arena_in_Istanbul.jpg))
- `ulker-stadyumu.jpg` — Anl55400 ([CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:Sukrusaracoglu.jpg))
- `tupras-stadyumu.jpg` — Matt Growcoot ([CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:Vodafone_Park.jpg))
- `papara-park.jpg` — Myrat ([CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:%C5%9Eenol_G%C3%BCne%C5%9F_Stadium.jpg))
