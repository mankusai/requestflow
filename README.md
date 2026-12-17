# RequestFlow

A full-stack Request Management System built with Next.js App Router, TypeScript, Tailwind CSS, Supabase (PostgreSQL + Auth + Row Level Security), Zod validation, and server-side structured LLM extraction.

---

## 1. Project Overview

RequestFlow provides a controlled enterprise workflow for submitting, reviewing, approving, rejecting, and cancelling business requests. It separates **Creator** and **Reviewer** responsibilities across the frontend UI, REST API layer, centralized workflow engine, and PostgreSQL Row Level Security policies.

## 2. Problem Statement

Teams frequently handle procurement, tooling, and operational approvals through ad-hoc emails or spreadsheets—leading to missing budget/quantity context, unclear ownership, unauthorized status changes, and zero audit history. RequestFlow replaces unstructured intake with:

- Optional AI-assisted extraction of unstructured text into editable draft fields.
- Strict state-machine transitions enforced on the backend and inside PostgreSQL transactions.
- Immutable activity and review audit trails.

## 3. Features

- **Role-Based Authentication & Authorization**: Real Supabase Auth (email/password signup, login, logout, session refresh) with server-verified roles (`creator` and `reviewer`) stored in `public.profiles`.
- **Controlled Request Workflow**:
  - `Draft → Submitted → Approved`
  - `Draft → Submitted → Rejected`
  - `Draft → Cancelled`
  - `Submitted → Cancelled`
  - Finalized (`Approved`, `Rejected`, `Cancelled`) requests cannot transition further.
- **AI-Assisted Structured Extraction**: Server-side LLM integration (`POST /api/ai/extract`) extracts `title`, `description`, `category`, `quantity`, `estimatedBudget`, `currency`, and `reason` as Zod-validated JSON without inventing absent facts or auto-submitting drafts.
- **Dedicated Role Dashboards**:
  - **Creator Dashboard**: Real-time DB counts (Total, Draft, Submitted, Approved, Rejected, Cancelled), search, status filter, sorting, and draft/request management.
  - **Reviewer Dashboard**: Real-time DB counts (Pending, Approved, Rejected, Total Reviewed), pending review queue with inline Approve/Reject confirmation dialogs, and review history log.
- **Request Detail & Audit Trail**: Editable drafts, review feedback comments, and chronological `request_activity` log.
- **Responsive Enterprise UI**: Desktop sidebar, mobile slide-over navigation, confirmation dialogs for state-changing actions, loading states, and empty states.

## 4. Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide React
- **Backend**: Next.js Route Handlers, Zod v4, Centralized TypeScript business logic & workflow engine
- **Database & Auth**: Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Row Level Security (RLS), atomic PL/pgSQL RPC (`transition_request_status`)
- **AI Integration**: Server-side REST integration supporting OpenAI (`gpt-4o-mini` with strict JSON Schema) and Google Gemini (`gemini-2.5-flash` with `responseSchema`)
- **Testing**: Vitest
- **Deployment**: Vercel

## 5. Application Architecture

```text
Browser (React / Client Components)
  │
  ├─► Next.js Proxy (src/proxy.ts) ── Refreshes Supabase SSR session cookies & protects routes
  │
  ├─► Server Components (/dashboard, /requests, /reviewer, /profile)
  │     └─► Server Auth & Request Services (direct Supabase SSR client + RLS)
  │
  └─► REST API Route Handlers (/api/requests/*, /api/ai/extract, /api/profile)
        ├─► Zod Input Validation (src/lib/validation/schemas.ts)
        ├─► Trusted Role Lookup (src/lib/services/auth-service.ts -> profiles)
        ├─► Workflow State Machine (src/lib/workflow/transitions.ts)
        ├─► LLM Extraction Service (src/lib/ai/extract-request.ts)
        └─► Supabase PostgreSQL (RLS + transition_request_status FOR UPDATE RPC)
```

## 6. Folder Structure

```text
.
├── scripts/
│   └── assign-role.mjs                  # Admin CLI to assign Creator/Reviewer roles
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql      # Tables, constraints, triggers, RLS, transition RPC
├── src/
│   ├── proxy.ts                         # Next.js 16 session refresh & route protection
│   ├── app/
│   │   ├── api/
│   │   │   ├── ai/extract/route.ts      # POST /api/ai/extract
│   │   │   ├── profile/route.ts         # GET, PATCH /api/profile
│   │   │   └── requests/
│   │   │       ├── route.ts             # GET, POST /api/requests
│   │   │       └── [id]/
│   │   │           ├── route.ts         # GET, PATCH /api/requests/[id]
│   │   │           ├── submit/route.ts  # PATCH /api/requests/[id]/submit
│   │   │           ├── approve/route.ts # PATCH /api/requests/[id]/approve
│   │   │           ├── reject/route.ts  # PATCH /api/requests/[id]/reject
│   │   │           ├── cancel/route.ts  # PATCH /api/requests/[id]/cancel
│   │   │           └── review/route.ts  # POST /api/requests/[id]/review
│   │   ├── auth/callback/route.ts       # Supabase auth code exchange callback
│   │   ├── dashboard/page.tsx           # Role-aware Creator / Reviewer dashboard
│   │   ├── login/page.tsx               # Login page
│   │   ├── signup/page.tsx              # Signup page
│   │   ├── profile/page.tsx             # Profile & role policy page
│   │   ├── requests/
│   │   │   ├── page.tsx                 # Requests directory
│   │   │   ├── new/page.tsx             # Create request + AI extraction
│   │   │   └── [id]/page.tsx            # Request details, actions & audit trail
│   │   └── reviewer/page.tsx            # Reviewer queue & history
│   ├── components/
│   │   ├── dashboard/                   # CreatorDashboard, ReviewerDashboard, StatCard
│   │   ├── forms/                       # AuthForm, RequestForm, AiExtractPanel
│   │   ├── layout/                      # AppShell (responsive sidebar & header)
│   │   ├── profile/                     # ProfileClient
│   │   ├── requests/                    # RequestsTable, RequestDetailView, NewRequestClient
│   │   └── ui/                          # Button, StatusBadge, ConfirmDialog, EmptyState, Breadcrumbs
│   ├── lib/
│   │   ├── ai/extract-request.ts        # Server-only LLM integration & Zod output parser
│   │   ├── api/                         # Response envelopes, AppError, request helpers
│   │   ├── services/                    # auth-service.ts, request-service.ts, page-auth.ts
│   │   ├── supabase/                    # client.ts, server.ts, env.ts
│   │   ├── utils/format.ts              # Formatting utilities
│   │   ├── validation/schemas.ts        # Zod schemas for all endpoints
│   │   └── workflow/transitions.ts      # Centralized validateStatusTransition()
│   └── types/request.ts                 # Shared domain TypeScript interfaces
└── tests/                               # Vitest test suites
```

## 7. Database Schema

Defined in [0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql):

- **`profiles`**: `id` (UUID PK -> `auth.users.id`), `full_name` (TEXT), `role` (`'creator' | 'reviewer'`, default `'creator'`), `created_at`.
- **`requests`**: `id` (UUID PK), `title`, `description`, `category`, `quantity`, `estimated_budget`, `currency`, `reason`, `ai_extracted`, `status` (`Draft | Submitted | Approved | Rejected | Cancelled`), `created_by` (FK -> `profiles.id`), `created_at`, `updated_at`.
- **`request_reviews`**: `id` (UUID PK), `request_id` (FK -> `requests.id`), `reviewer_id` (FK -> `profiles.id`), `decision` (`Approved | Rejected | Comment`), `comment`, `created_at`.
- **`request_activity`**: `id` (UUID PK), `request_id` (FK -> `requests.id`), `actor_id` (FK -> `profiles.id`), `action`, `previous_status`, `new_status`, `created_at`.

Database safeguards:
- `handle_new_user()` trigger provisions `profiles` on signup and always assigns `'creator'` regardless of client metadata.
- `prevent_role_self_escalation()` trigger blocks non-admin / non-`service_role` modifications to `profiles.role`.
- `transition_request_status()` PL/pgSQL RPC locks the target row with `SELECT ... FOR UPDATE`, validates role + state machine rules, updates `requests.status`, inserts `request_reviews`, and inserts `request_activity` atomically inside one transaction.

## 8. Workflow Explanation

All transitions pass through `validateStatusTransition(currentStatus, newStatus, userRole)` in `src/lib/workflow/transitions.ts` **and** are re-enforced inside PostgreSQL `transition_request_status`:

| Current Status | Target Status | Allowed Role | Result |
| --- | --- | --- | --- |
| `Draft` | `Submitted` | `creator` (owner) | Enters reviewer queue |
| `Draft` | `Cancelled` | `creator` (owner) | Finalized as Cancelled |
| `Submitted` | `Approved` | `reviewer` | Finalized as Approved + review record |
| `Submitted` | `Rejected` | `reviewer` | Finalized as Rejected + review record |
| `Submitted` | `Cancelled` | `creator` (owner) | Finalized as Cancelled |

Any other combination returns `403 FORBIDDEN_ROLE` (role mismatch) or `409 INVALID_TRANSITION` (terminal or invalid state jump).

## 9. API Documentation

All endpoints return a consistent JSON envelope:

- Success: `{ "success": true, "data": ..., "message": "..." }`
- Error: `{ "success": false, "error": { "code": "...", "message": "..." } }`

| Method & Path | Role | Description | Status Codes |
| --- | --- | --- | --- |
| `GET /api/requests` | Creator / Reviewer | List role-scoped requests (`status`, `search`, `sortBy`, `sortOrder`) + DB stats | `200`, `401`, `422`, `500` |
| `POST /api/requests` | Creator | Create a new `Draft` request | `201`, `400`, `401`, `403`, `422`, `500` |
| `GET /api/requests/[id]` | Owner / Reviewer (non-draft) | Retrieve request details, reviews, and activity log | `200`, `400`, `401`, `403`, `404`, `500` |
| `PATCH /api/requests/[id]` | Creator (owner, Draft) | Update editable fields on a `Draft` request | `200`, `400`, `401`, `403`, `404`, `409`, `422` |
| `PATCH /api/requests/[id]/submit` | Creator (owner) | Transition `Draft → Submitted` | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH /api/requests/[id]/approve` | Reviewer | Transition `Submitted → Approved` with optional `{ comment }` | `200`, `400`, `401`, `403`, `404`, `409`, `422` |
| `PATCH /api/requests/[id]/reject` | Reviewer | Transition `Submitted → Rejected` with optional `{ comment }` | `200`, `400`, `401`, `403`, `404`, `409`, `422` |
| `PATCH /api/requests/[id]/cancel` | Creator (owner) | Transition `Draft` or `Submitted → Cancelled` | `200`, `400`, `401`, `403`, `404`, `409` |
| `POST /api/requests/[id]/review` | Reviewer | Add review feedback comment (`{ comment }`) | `201`, `400`, `401`, `403`, `404`, `409`, `422` |
| `POST /api/ai/extract` | Authenticated | Extract structured JSON fields from unstructured `{ text }` | `200`, `400`, `401`, `422`, `502`, `503`, `504` |
| `GET /api/profile` | Authenticated | Get authenticated user profile & trusted role | `200`, `401`, `403`, `500` |
| `PATCH /api/profile` | Authenticated | Update user's `fullName` (`role` cannot be changed) | `200`, `400`, `401`, `422`, `500` |

## 10. Authentication and Authorization

- Sessions are managed via Supabase Auth HTTP-only cookies using `@supabase/ssr`.
- `src/proxy.ts` refreshes auth cookies and redirects unauthenticated requests on `/dashboard`, `/requests/*`, `/reviewer`, and `/profile` to `/login`.
- Every API route calls `requireAuthenticatedContext()`, which verifies the JWT via `supabase.auth.getUser()` and fetches the user's `role` from `public.profiles`. Client-supplied roles are never accepted.
- **Assigning Reviewer Roles**:
  - Option A (CLI script using server-side `SUPABASE_SERVICE_ROLE_KEY`):
    ```bash
    node scripts/assign-role.mjs reviewer@company.com reviewer
    ```
  - Option B (Supabase Dashboard -> SQL Editor):
    ```sql
    UPDATE public.profiles p
    SET role = 'reviewer'
    FROM auth.users u
    WHERE p.id = u.id AND u.email = 'reviewer@company.com';
    ```

## 11. LLM Extraction Explanation

`POST /api/ai/extract` runs exclusively on the server (`src/lib/ai/extract-request.ts`):

1. Validates incoming text length with `aiExtractInputSchema` (`10–8000` chars).
2. Reads `LLM_API_KEY` from server environment variables (never exposed to browser bundles).
3. Calls OpenAI (`gpt-4o-mini` with `json_schema` strict mode) or Google Gemini (`gemini-2.5-flash` with `responseSchema`), auto-detected from key prefix or `LLM_PROVIDER`, with a 20-second `AbortController` timeout.
4. Parses and validates the JSON response with `aiExtractedOutputSchema` (Zod), normalizing omitted optional fields to `null` and rejecting invalid JSON or malformed types (`502`).
5. On `/requests/new`, extracted values are tagged visually as **AI-suggested** inside editable form fields—the user must review, edit if needed, and explicitly click **Save as Draft** or **Save & Submit**.

## 12. Environment Variables

Copy `.env.example` to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
LLM_API_KEY=your-llm-api-key
# Optional overrides:
# LLM_PROVIDER=openai # or "gemini"
# LLM_MODEL=gpt-4o-mini
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## 13. Local Setup Instructions

```bash
npm install
cp .env.example .env.local
# Populate .env.local with your Supabase and LLM credentials
npm run dev
```

Open `http://localhost:3000`.

## 14. Supabase Configuration

1. Create a new Supabase project.
2. In **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:3000` (or your Vercel URL in production).
   - Add Redirect URLs: `http://localhost:3000/auth/callback` and `https://<your-vercel-domain>/auth/callback`.
3. Copy **Project URL**, **anon public key**, and **service_role secret key** into `.env.local`.

## 15. Database Migration Instructions

Run `supabase/migrations/0001_initial_schema.sql` using either:

- **Supabase SQL Editor**: Paste the contents of `supabase/migrations/0001_initial_schema.sql` and execute.
- **Supabase CLI**:
  ```bash
  supabase db push
  ```

## 16. Testing Instructions

```bash
npm run test       # Run Vitest unit & API handler tests
npm run typecheck  # Run strict TypeScript check (tsc --noEmit)
npm run lint       # Run ESLint
npm run build      # Verify production Next.js build
```

## 17. Deployment Instructions (Vercel)

1. Push this repository to a public GitHub repository (ensure `.env.local` is never committed; `.gitignore` ignores `.env*`).
2. Import the repository in **Vercel → Add New Project**.
3. Configure the Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `LLM_API_KEY`
   - `NEXT_PUBLIC_APP_URL` (your production `https://...vercel.app` URL)
4. Deploy and update Supabase **Authentication → URL Configuration** with your production `/auth/callback` URL.

## 18. Design Decisions & Assumptions

- **Next.js 16 `proxy.ts`**: Uses Next.js 16's `proxy.ts` convention instead of deprecated `middleware.ts` for session refresh and route guarding.
- **Database-Enforced Concurrency & Integrity**: Direct `UPDATE` RLS on `requests` only permits editing fields while `status = 'Draft'`. All status changes execute through `transition_request_status()` with `SELECT ... FOR UPDATE`, preventing concurrent race conditions and guaranteeing `request_activity` + `request_reviews` records are always written atomically.
- **Optional Structured Fields**: Core Request fields (`id`, `title`, `description`, `status`, `createdBy`, `createdAt`, `updatedAt`) are required, while AI-extractable business fields (`category`, `quantity`, `estimatedBudget`, `currency`, `reason`) are stored as nullable columns so users can persist and inspect structured metadata without forcing them on simple requests.
- **Multi-Provider LLM Support**: Server-side extraction supports both OpenAI and Google Gemini using a single `LLM_API_KEY` variable so evaluators can test with either provider without code changes.
