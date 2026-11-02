# Insuraa Lite — Client App

The app each client company uses: its owner, admins and staff manage customers, policies and claims.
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
| `/policies/[id]/edit` | Edit a saved policy (and the customer's contact details), e.g. to complete one saved automatically from a PDF |
| `/customers`, `/policies`, `/claims` (+ `/new`, `/[id]`) | Daily work, stored in the company's own database |
| `/staff`, `/team` | Staff profiles; invite members and set roles |
| `/billing` | Plan and payment history (read-only; online payment comes later) |
| `/settings`, `/change-password` | Profile, password, signed-in devices |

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
    (dashboard)/     dashboard, customers, policies (+ upload), claims, staff, team, billing, settings, change-password
    layout.tsx       root layout with AuthProvider
    page.tsx         landing page
  components/
    layout/          Header (breadcrumbs, workspace switcher, policy search, theme, Upload; trial banner),
                     Sidebar (Quick actions · Menu · Workspace · user and theme switch), ThemeSwitch
    policies/        PolicyForm (the FRD 8.2 form: Add policy and Upload Policy), upload/ExtractionProgress
    settings/        settings sections, incl. InsurersCard (insurance companies & plans)
    ui/              Button, Card, Input, Select, Badge, StatCard, ...
  context/AuthContext.tsx   session, login, registration, workspace switching
  lib/api.ts         Axios client, token storage, refresh and error handling
  lib/extractions.ts AI policy extraction API (upload with progress, polling, cancel)
  lib/policyForm.ts  policy form values, checks and request (tested: tests/policyForm.test.ts)
  lib/insurers.ts    insurance companies / plans API, opening attached PDFs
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
