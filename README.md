# Insuraa Lite — Client App

The app each client company uses: its owner, admins and staff manage customers, policies, agents, follow-ups and family groups.
Built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **React Hook Form + Zod** and **Axios**.

It talks only to the backend API (`Insuraa-lite-backend`); the browser never connects to a database.
The backend decides everything about access: which company a person may enter, whether the company's
trial is running, and what each role may do. This app only shows the result.

## Getting started

Prerequisites: Node.js 18+, the backend running on `http://localhost:5000`.

```bash
npm install
cp .env.local.example .env.local
npm run dev          # http://localhost:3003
```

`.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_APP_NAME=Insuraa Lite
```

Anything prefixed `NEXT_PUBLIC_` is visible in the browser, so never put secrets there.

Production build: `npm run build && npm start` (port 3003).

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landing page |
| `/register` | Start a free trial: company details (address with pincode lookup, optional GST) → confirm the email link + SMS code → the company is created and its workspace prepared |
| `/register/verify-email` | Opened from the confirmation email |
| `/login` | Sign in; people in several companies pick one |
| `/invite` | Accept an invitation to a company |
| `/forgot-password`, `/reset-password` | Password reset by email |
| `/account-paused` | Shown when the company is blocked (trial ended, suspended or closed), with the backend's message |
| `/dashboard` | Overview after sign-in (real data only, from `GET /v1/app/policies/summary`): KPI tiles (active policies, premium in force, renewals due in 30 days, customers), policies added per month (count or premium), policy mix by type, renewals due, latest policies, plan allowances and shortcuts |
| `/policies/upload` | Upload one or more policy PDFs; the AI reads the first 12 pages of each and prefills the policy form, shown beside the PDF; review, complete and save → a real policy with the PDF attached (a new insurance company / plan from the PDF is added to your list). One AI credit per PDF |
| `/policies/new` | The same policy form (FRD 8.2), filled in by hand |
| `/policies/[id]/edit` | Edit a saved policy (and the customer's contact details), e.g. to complete one saved automatically from a PDF. Vehicle information (Motor), any number of insured persons (relationship list, age from date of birth), nominee, IMD, the company's agent; warns before leaving with unsaved changes |
| `/policies` | All policies the member may see (agents: only those assigned to them). Search and filters (product, sub-product, status, agent, insurance company, IMD, financial year, issue / start / end dates), page size, Export to Excel, and the row menu: View, Edit, Assign agent, Assign family group, Follow-up, Commission, Delete (drafts) |
| `/customers`, `/customers/[id]` | Customer Book: figures (premium under management, at risk, unreachable, overdue), top customers, status, new customers by month, book mix by insurer / group / insurance type; directory (grid / table, search incl. policy number, filters, sort); add / edit with duplicate warnings; profile with policies, insured persons, families, renewals, follow-ups, duplicates (merge) and the customer portal link |
| `/insurers` | Insurance companies: each linked to its legal insurer and group from the platform catalogue; add from the catalogue, link, aliases, activate / deactivate, merge duplicates, plans |
| `/portal/[token]` | Public customer portal: PIN, then the customer's own policies and PDFs |
| `/agents`, `/agents/[userId]` | Agent Master: create sub-agents (name, email, mobile, pincode, agent code, parent agent), grid / table, search, filters, edit, activate / deactivate, delete unused records, send a login invitation, sub-agents, business and commission figures, assigned policies |
| `/follow-ups` | Today (later today) / Pending (tomorrow on) / Overdue / All open / Completed / Cancelled lists that never overlap, type and priority filters, search, and a month calendar with clickable follow-ups |
| `/family-groups`, `/family-groups/[id]` | Households: figures, suggested families (shared mobile / email, family policies), Create family wizard (name → members with suggestions → review), grid / table, export; a family's members (primary contact, notes), every policy with policyholder, insured persons, insurer and agent, and suggested people / policies to add |
| `/commissions` | Commission records with totals by status, filters, approve / pay / cancel, agent-wise report, Export to Excel |
| `/staff`, `/team` | Staff profiles; invite members (including agents) and set roles |
| `/billing` | Plan and payment history (read-only; online payment comes later) |
| `/settings`, `/change-password` | Profile, password, signed-in devices |

## Customer website (`/customer/*`)

The agency's customers sign in here with the same account as the Insuraa Customer mobile app
(customer API `/api/v1/customer`). It does what the app does:

| Route | What it is |
| --- | --- |
| `/customer/login` | Customer sign in (email or mobile + password); linked from `/`, and from the staff `/login` |
| `/customer/forgot-password` | Email code → new password |
| `/app-invite/[token]`, `/customer/invite` | Join an agency from the emailed invitation link, or by typing the invitation code. New account: code + name + password. Existing account: sign in, then add the agency |
| `/customer` | Home: active policies, total cover, renewals due, family, recent claims, the agency and agents |
| `/customer/policies`, `/customer/policies/[id]` | Policies (status / type filters) and one policy with its PDFs |
| `/customer/renewals` | Overdue / 30 / 60 / 90 days |
| `/customer/claims`, `/customer/claims/[id]` | Claim help requests and the agency's claims (read-only) |
| `/customer/claims/assistance/new`, `/[id]` | Ask for claim help (with vault documents); conversation, reply, cancel |
| `/customer/family`, `/customer/family/members/[id]` | Family groups and members, the policies that cover them |
| `/customer/documents`, `/[id]`, `/requests/[id]` | Private vault: upload (PDF / JPG / PNG), versions, edit, delete, share with someone at the agency and stop sharing, activity; answer the agency's document requests |
| `/customer/requests` | Profile and family change requests (applied only when the agency approves) |
| `/customer/notifications` | Notifications with unread count |
| `/customer/profile` | Agency record, account, agencies, language, password, notification settings, signed-in devices |

Session: kept apart from the staff session (`src/lib/customerApi.ts`, `src/context/CustomerAuthContext.tsx`).
Access token, refresh token and the chosen agency are in `localStorage` (the customer API takes the
refresh token in the request body, as the mobile app does). Several agencies: a picker, then a switcher
in the top bar.

## Agents

- Agents and sub-agents are kept in the Agent Master. "Create sub-agent" makes the record; policies
  can be assigned to it at once (also from a PDF review). A login is optional: "Send login
  invitation" emails them, they choose their own password, and then see the policies already
  assigned to them. Someone can also be invited straight from Agents → Invite by email, or Team. The
  same person can be an agent of several companies: after signing in they are asked "Which company
  would you like to continue with?".
- A sub-agent reports to a main agent. An agent sees only the policies assigned to them (and a main
  agent also their sub-agents'), their follow-ups, their own commission records and their own
  dashboard. They can't upload policies. This is enforced by the backend for every request; the app
  only hides what they can't use (upload, customers, team, family groups, billing, ...).
- The PDF review shows the printed agent, the possible matching agents (with reasons; only a clear
  match by agent code or mobile is pre-selected) and "Create sub-agent" with the printed details,
  plus suggested families for the policy (optional; Skip is the default).

## Trial and access

- The 7-day trial starts when the company's workspace is ready. The header shows the days left and
  the allowances (50 policies, 50 AI credits) while it runs.
- When the trial ends, every user of that company is blocked, and the app shows `/account-paused`.
  People who also work for another company stay signed in on the device and can open that company
  ("Open another company or sign in").

## Sessions

- The 15-minute access token and the company this tab shows are kept in `sessionStorage` (per tab).
  Two tabs can show two different companies; every request sends `X-Tenant-Id`, which the backend
  checks against the token.
- The refresh token is an httpOnly cookie set by the backend (not readable by JavaScript). The Axios
  interceptor in `src/lib/api.ts` refreshes an expired token once and handles the backend's
  error codes (sign-in again, account paused, tab showing another company).

## Project structure

```
src/
  app/
    (auth)/          login, register (+ verify-email), invite, forgot/reset password, account-paused
    (dashboard)/     dashboard, customers, policies (+ upload), staff, team, billing, settings, change-password
    layout.tsx       root layout with AuthProvider
    page.tsx         landing page
  components/
    layout/          Header (breadcrumbs, workspace switcher, policy search, theme, Upload; trial banner),
                     Sidebar (Menu · Workspace · user and theme switch), ThemeSwitch
    policies/        PolicyForm (the FRD 8.2 form: Add policy and Upload Policy), upload/ExtractionProgress,
                     PolicyActionsMenu (row menu), actions/ (Assign agent, Assign family group, Follow-up, Commission dialogs)
    commissions/     CommissionStatusActions (approve / mark paid / send back / cancel)
    familyGroups/    family group and member forms
    settings/        settings sections, incl. InsurersCard (insurance companies & plans)
    ui/              Button, Card, Input, Select, Badge, StatCard, Modal, ConfirmDialog, Toast, ...
  context/AuthContext.tsx   session, login, registration, workspace switching
  lib/api.ts         Axios client, token storage, refresh and error handling
  lib/extractions.ts AI policy extraction API (upload with progress, polling, cancel)
  lib/policyForm.ts  policy form values, checks and request (tested: tests/policyForm.test.ts)
  lib/insurers.ts    insurance companies / plans API, opening attached PDFs
  lib/workflow.ts    money (paise), CSV export download, commission preview, India-time dates, financial years
  app/globals.css    design tokens: every colour name (slate, white, primary, status tints, tile-1..4) is a
                     CSS variable with a light set and a dark set ([data-theme="dark"]); .ins-card, .ins-pill
  lib/theme.ts       light / dark / system theme (saved in this browser; applied before first paint)
  lib/validation.ts  Zod schemas
  types/index.ts     shared types
```

## Configuration files

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and scripts (`npm run dev` serves on port 3003) |
| `package-lock.json` | Exact dependency versions (managed by npm) |
| `tsconfig.json` | TypeScript settings, including the `@/*` path alias |
| `.env.local.example` | `NEXT_PUBLIC_API_URL`: the backend base URL including `/api` |
