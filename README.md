# Insuraa Lite — Frontend Application

Modern, lightweight, and responsive frontend for **Insuraa Lite** (Insurance Management System), built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, and **React Hook Form + Zod**.

---

## 🛠 Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript (strict mode)
- **Styling**: Tailwind CSS + PostCSS + Autoprefixer
- **UI Components & Icons**: Modular UI primitives + Lucide React
- **State & Auth**: React Context API (`AuthContext`), persistent sessions via JWT token storage & HTTP-only cookies
- **API Client**: Axios instance with automatic token interceptors and 401 redirect handling
- **Form Management**: React Hook Form
- **Form Validation**: Zod with `@hookform/resolvers/zod`

---

## 📁 Project Structure

```
Insuraa-lite-frontend/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx        # Agent & Admin sign-in page
│   │   │   └── register/page.tsx     # Agent onboarding page
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx            # Protected dashboard layout with responsive shell
│   │   │   ├── dashboard/page.tsx    # Analytics, KPIs, policy categories, recent items
│   │   │   ├── policies/
│   │   │   │   ├── page.tsx          # Policies table with search, filter, and delete
│   │   │   │   └── new/page.tsx      # Create Policy form with live customer selection
│   │   │   ├── customers/
│   │   │   │   ├── page.tsx          # Customers/Leads directory table & search
│   │   │   │   └── new/page.tsx      # Create Customer form
│   │   │   └── settings/page.tsx     # User profile and password management
│   │   ├── globals.css               # Tailwind CSS directives & global resets
│   │   ├── layout.tsx                # Root layout with AuthProvider
│   │   └── page.tsx                  # Public landing / welcome page
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Header.tsx            # Sticky header with notifications, search, user pill
│   │   │   └── Sidebar.tsx           # Collapsible responsive drawer & navigation links
│   │   └── ui/
│   │       ├── Badge.tsx             # StatusBadge for policies and customers
│   │       ├── Button.tsx            # Reusable button with variants and loading state
│   │       ├── Card.tsx              # Card, CardHeader, CardTitle, CardContent
│   │       ├── Input.tsx             # Form text/date/number input with validation errors
│   │       ├── Select.tsx            # Select dropdown with validation errors
│   │       └── StatCard.tsx          # KPI metric cards with trends
│   ├── context/
│   │   └── AuthContext.tsx           # Authentication state, login, logout, user profile
│   ├── lib/
│   │   ├── api.ts                    # Axios client with request & response interceptors
│   │   ├── utils.ts                  # cn, formatCurrency, formatDate
│   │   └── validation.ts             # Zod validation schemas
│   └── types/
│       └── index.ts                  # Shared TypeScript interfaces & types
├── .env.local.example
├── .gitignore
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tailwind.config.ts
├── tsconfig.json
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js >= 18.x
- Backend API running on `http://localhost:5000`

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables
Create `.env.local`:
```bash
cp .env.local.example .env.local
```

Default configuration:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_APP_NAME=Insuraa Lite
```

### 4. Run Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Build for Production
```bash
npm run build
npm start
```

---

## 📱 Responsive Design
- **Desktop**: Persistent navigation sidebar with full data tables and metric grid.
- **Tablet**: Collapsible drawer and adaptive 2-column KPI grid.
- **Mobile**: Touch-friendly hamburger drawer, horizontally scrollable data tables, and card layouts.

---

## 🔐 Authentication & Session Flow
1. User logs in at `/login` or registers at `/register`.
2. Access and Refresh tokens are stored in `localStorage` and sent as Bearer tokens via Axios interceptor.
3. Protected routes automatically verify the user session inside `(dashboard)/layout.tsx` and redirect to `/login` if unauthenticated.

## Configuration files

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and scripts (`npm run dev` serves on port 3003) |
| `package-lock.json` | Exact dependency versions (managed by npm) |
| `tsconfig.json` | TypeScript settings, including the `@/*` path alias |
| `.env.local.example` | `NEXT_PUBLIC_API_URL`: the backend base URL including `/api` (default `http://localhost:5000/api`). Anything prefixed `NEXT_PUBLIC_` is visible in the browser, so never put secrets here |
