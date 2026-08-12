# Next Page Compile Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce slow Next.js dev page compile times by shrinking always-loaded route graphs and lazily loading heavyweight page-specific modules.

**Architecture:** First add a repeatable compile benchmark so every change has evidence. Then split large client graphs at route boundaries: global layout, authenticated navigation/guided tours, auth shell, and meeting room. Keep App Router pages thin and move business logic into `features/`, `core/`, and `services/`.

**Tech Stack:** Next.js 16 App Router, React 19, Turbopack dev server, TypeScript, pnpm, TanStack Query, Better Auth, LiveKit, nextstepjs, Hugeicons, Tailwind/shadcn.

## Global Constraints

- Use `pnpm`, never npm or yarn.
- Do not create barrel files in `apps/`.
- Co-locate types with code in `apps/`; do not create `*.types.ts` files.
- Keep `app/` routing-only; feature logic belongs in `features/`, `core/`, or `services/`.
- Use `@/` imports inside `apps/web`.
- Keep behavior equivalent unless a task explicitly changes loading timing.
- Every task must record before/after page compile timing from the benchmark.
- Do not optimize by removing required user-facing functionality.

---

## Current Evidence

Measured with `pnpm --filter @repo/web exec next dev --turbopack -p 3011`:

- Cold `/`: `200` in `21.0s`, compile `19.3s`.
- Cold `/login`: `200` in `19.6s`, compile `17.6s`.
- Cold `/dashboard`: `307` in `20.0s`, compile `18.4s`.
- Cold `/admin`: `307` in `20.4s`, compile `18.8s`.
- Warm `/`: `200` in `165ms`, compile `9ms`.
- Warm-ish `/register`: `200` in `4.0s`, compile `3.9s`.
- Warm-ish `/contract-copilot`: `307` in `3.8s`, compile `3.7s`.
- Warm-ish `/appointments/x/meeting`: `200` in `8.8s`, compile `8.3s`.

Known heavy graph sources:

- `apps/web/app/layout.tsx` imports global providers, env validation, Toaster, global CSS, and `@/services/orpc/orpc-server`.
- `apps/web/features/navigation/components/site-nav.tsx` statically imports guided-tour launchers, realtime client, message hooks, sidebars, Motion, dialogs, and dropdowns.
- `apps/web/features/guided-tours/` is about 6,904 lines and uses `nextstepjs`.
- `apps/web/features/appointments/components/appointment-meeting-content.tsx` statically imports LiveKit, LiveKit CSS, websocket client, many hooks, and all meeting panels/dialogs.
- `apps/web/features/appointments/components/meeting/` is about 6,575 lines.
- `@hugeicons/core-free-icons` is about 54 MB in `node_modules` and is imported in about 161 web files.

---

### Task 1: Add Repeatable Next Dev Compile Benchmark

**Files:**
- Create: `apps/web/scripts/benchmark-page-compiles.mjs`
- Modify: `apps/web/package.json`

**Interfaces:**
- Produces: `pnpm --filter @repo/web benchmark:page-compiles`
- Produces: JSON summary lines with route, status, request seconds, compile seconds when available.

- [ ] **Step 1: Create the benchmark script**

Create `apps/web/scripts/benchmark-page-compiles.mjs`:

```js
import { spawn } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"

const port = Number(process.env.BENCH_PORT ?? 3011)
const baseUrl = `http://127.0.0.1:${port}`
const routes = [
	"/",
	"/login",
	"/register",
	"/dashboard",
	"/admin",
	"/appointments/x/meeting",
]

const logs = []

function startServer() {
	const child = spawn("pnpm", ["--filter", "@repo/web", "exec", "next", "dev", "--turbopack", "-p", String(port)], {
		cwd: new URL("../../..", import.meta.url),
		env: process.env,
		stdio: ["ignore", "pipe", "pipe"],
	})

	child.stdout.on("data", (chunk) => {
		const text = chunk.toString()
		process.stdout.write(text)
		logs.push(...text.split("\n").filter(Boolean))
	})
	child.stderr.on("data", (chunk) => {
		const text = chunk.toString()
		process.stderr.write(text)
		logs.push(...text.split("\n").filter(Boolean))
	})

	return child
}

async function waitForReady() {
	for (let i = 0; i < 80; i += 1) {
		try {
			const response = await fetch(baseUrl, { redirect: "manual" })
			if (response.status > 0) return
		} catch {
			await delay(250)
		}
	}
	throw new Error(`Next dev server did not become ready at ${baseUrl}`)
}

async function requestRoute(route) {
	const started = performance.now()
	const response = await fetch(`${baseUrl}${route}`, { redirect: "manual" })
	const seconds = (performance.now() - started) / 1000
	await response.arrayBuffer()
	return { route, status: response.status, seconds: Number(seconds.toFixed(3)) }
}

function findCompileSeconds(route) {
	const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
	const exact = new RegExp(`(GET|HEAD) ${escaped.replace("/x/", "/[^/]+/")} .*\\(compile: ([0-9.]+)(ms|s)`)
	for (const line of logs.slice().reverse()) {
		const match = line.match(exact)
		if (!match) continue
		const value = Number(match[2])
		return match[3] === "ms" ? Number((value / 1000).toFixed(3)) : value
	}
	return null
}

const server = startServer()

try {
	await waitForReady()
	const results = []
	for (const route of routes) {
		const result = await requestRoute(route)
		await delay(500)
		results.push({ ...result, compileSeconds: findCompileSeconds(route) })
	}
	console.log("\nPAGE_COMPILE_BENCHMARK")
	for (const result of results) {
		console.log(JSON.stringify(result))
	}
} finally {
	server.kill("SIGINT")
}
```

- [ ] **Step 2: Add the script command**

Modify `apps/web/package.json` scripts:

```json
"benchmark:page-compiles": "node scripts/benchmark-page-compiles.mjs"
```

- [ ] **Step 3: Run the benchmark**

Run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Server starts on `3011`.
- Script requests the listed routes sequentially.
- Output includes `PAGE_COMPILE_BENCHMARK`.
- Each following line is JSON with `route`, `status`, `seconds`, and `compileSeconds`.

- [ ] **Step 4: Commit**

```bash
git add apps/web/scripts/benchmark-page-compiles.mjs apps/web/package.json
git commit -m "chore(web): add page compile benchmark"
```

---

### Task 2: Lazy Load Guided Tours From Authenticated Navigation

**Files:**
- Create: `apps/web/features/guided-tours/components/guided-tour-launchers.tsx`
- Modify: `apps/web/features/navigation/components/site-nav.tsx`

**Interfaces:**
- Produces: `GuidedTourLaunchers(props: { role: SiteRole | null }): JSX.Element | null`
- Consumes: existing launchers from `apps/web/features/guided-tours/components/*`.

- [ ] **Step 1: Create a focused guided-tour launcher component**

Create `apps/web/features/guided-tours/components/guided-tour-launchers.tsx`:

```tsx
"use client"

import { BookNotarizationTourLauncher } from "@/features/guided-tours/components/book-notarization-tour-launcher"
import { ClientDashboardTourLauncher } from "@/features/guided-tours/components/client-dashboard-tour-launcher"
import { EnpDashboardTourLauncher } from "@/features/guided-tours/components/enp-dashboard-tour-launcher"
import { GuidedToursProvider } from "@/features/guided-tours/components/guided-tours-provider"
import { IenLiveEnpTourLauncher } from "@/features/guided-tours/components/ien-live-enp-tour-launcher"
import { NotarialBookTourLauncher } from "@/features/guided-tours/components/notarial-book-tour-launcher"
import type { SiteRole } from "@/features/navigation/nav-config"

export function GuidedTourLaunchers({ role }: { role: SiteRole | null }) {
	if (!role) return null

	return (
		<GuidedToursProvider>
			<ClientDashboardTourLauncher role={role} />
			<EnpDashboardTourLauncher role={role} />
			<BookNotarizationTourLauncher role={role} />
			<NotarialBookTourLauncher role={role} />
			<IenLiveEnpTourLauncher role={role} />
		</GuidedToursProvider>
	)
}
```

- [ ] **Step 2: Replace static guided-tour imports with `next/dynamic`**

Modify `apps/web/features/navigation/components/site-nav.tsx`.

Remove these static imports:

```tsx
import { BookNotarizationTourLauncher } from "@/features/guided-tours/components/book-notarization-tour-launcher"
import { ClientDashboardTourLauncher } from "@/features/guided-tours/components/client-dashboard-tour-launcher"
import { EnpDashboardTourLauncher } from "@/features/guided-tours/components/enp-dashboard-tour-launcher"
import { GuidedToursProvider } from "@/features/guided-tours/components/guided-tours-provider"
import { IenLiveEnpTourLauncher } from "@/features/guided-tours/components/ien-live-enp-tour-launcher"
import { NotarialBookTourLauncher } from "@/features/guided-tours/components/notarial-book-tour-launcher"
```

Add:

```tsx
import dynamic from "next/dynamic"
```

Add near the top-level constants:

```tsx
const GuidedTourLaunchers = dynamic(
	() =>
		import("@/features/guided-tours/components/guided-tour-launchers").then(
			(mod) => mod.GuidedTourLaunchers
		),
	{ ssr: false }
)
```

- [ ] **Step 3: Replace inline guided-tour JSX**

Find the existing `GuidedToursProvider` block in `SiteNav` and replace it with:

```tsx
<GuidedTourLaunchers role={role} />
```

- [ ] **Step 4: Verify navigation behavior**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- `/dashboard` compile time is lower than the baseline.
- Authenticated nav still renders.
- Guided tour buttons still appear after hydration for roles that had them before.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/guided-tours/components/guided-tour-launchers.tsx apps/web/features/navigation/components/site-nav.tsx
git commit -m "perf(web): lazy load guided tours from site nav"
```

---

### Task 3: Split Meeting Route Into Heavy Dynamic Panels

**Files:**
- Create: `apps/web/features/appointments/components/meeting/meeting-dynamic-panels.tsx`
- Modify: `apps/web/features/appointments/components/appointment-meeting-content.tsx`

**Interfaces:**
- Produces: named dynamic exports for large meeting panels.
- Consumes: existing props from `SessionDocumentsPanel`, `SessionRecordingsPanel`, `MeetingPaymentPanel`, `InviteGuestDialog`, and modal components.

- [ ] **Step 1: Create the dynamic panel module**

Create `apps/web/features/appointments/components/meeting/meeting-dynamic-panels.tsx`:

```tsx
"use client"

import dynamic from "next/dynamic"

export const DynamicSessionDocumentsPanel = dynamic(
	() => import("./session-documents-panel").then((mod) => mod.SessionDocumentsPanel),
	{ ssr: false }
)

export const DynamicSessionRecordingsPanel = dynamic(
	() => import("./session-recordings-panel").then((mod) => mod.SessionRecordingsPanel),
	{ ssr: false }
)

export const DynamicMeetingPaymentPanel = dynamic(
	() => import("./meeting-payment-panel").then((mod) => mod.MeetingPaymentPanel),
	{ ssr: false }
)

export const DynamicInviteGuestDialog = dynamic(
	() => import("./invite-guest-dialog").then((mod) => mod.InviteGuestDialog),
	{ ssr: false }
)

export const DynamicEnbSigningModal = dynamic(
	() => import("./dialogs/enb-signing-modal").then((mod) => mod.EnbSigningModal),
	{ ssr: false }
)

export const DynamicNotarialAttestationDialog = dynamic(
	() =>
		import("./dialogs/notarial-attestation-dialog").then(
			(mod) => mod.NotarialAttestationDialog
		),
	{ ssr: false }
)

export const DynamicPlotConfirmDialog = dynamic(
	() => import("./dialogs/plot-confirm-dialog").then((mod) => mod.PlotConfirmDialog),
	{ ssr: false }
)

export const DynamicSignConfirmDialog = dynamic(
	() => import("./dialogs/sign-confirm-dialog").then((mod) => mod.SignConfirmDialog),
	{ ssr: false }
)
```

- [ ] **Step 2: Replace static imports in meeting content**

Modify `apps/web/features/appointments/components/appointment-meeting-content.tsx`.

Remove these imports:

```tsx
import { EnbSigningModal } from "./meeting/dialogs/enb-signing-modal"
import { NotarialAttestationDialog } from "./meeting/dialogs/notarial-attestation-dialog"
import { PlotConfirmDialog } from "./meeting/dialogs/plot-confirm-dialog"
import { SignConfirmDialog } from "./meeting/dialogs/sign-confirm-dialog"
import { InviteGuestDialog } from "./meeting/invite-guest-dialog"
import { MeetingPaymentPanel } from "./meeting/meeting-payment-panel"
import { SessionDocumentsPanel } from "./meeting/session-documents-panel"
import { SessionRecordingsPanel } from "./meeting/session-recordings-panel"
```

Add:

```tsx
import {
	DynamicEnbSigningModal,
	DynamicInviteGuestDialog,
	DynamicMeetingPaymentPanel,
	DynamicNotarialAttestationDialog,
	DynamicPlotConfirmDialog,
	DynamicSessionDocumentsPanel,
	DynamicSessionRecordingsPanel,
	DynamicSignConfirmDialog,
} from "./meeting/meeting-dynamic-panels"
```

- [ ] **Step 3: Replace JSX tags**

In `appointment-meeting-content.tsx`, replace:

```tsx
<SessionDocumentsPanel
```

with:

```tsx
<DynamicSessionDocumentsPanel
```

Replace the equivalent JSX tags for:

- `SessionRecordingsPanel`
- `MeetingPaymentPanel`
- `InviteGuestDialog`
- `EnbSigningModal`
- `NotarialAttestationDialog`
- `PlotConfirmDialog`
- `SignConfirmDialog`

- [ ] **Step 4: Verify meeting route compile and behavior**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- `/appointments/x/meeting` compile time drops from the `8.3s` baseline.
- Meeting route still renders the main shell.
- Opening documents, recordings, payment, invite, signing, plotting, and attestation UI still loads the expected UI after hydration.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/appointments/components/meeting/meeting-dynamic-panels.tsx apps/web/features/appointments/components/appointment-meeting-content.tsx
git commit -m "perf(web): lazy load heavy meeting panels"
```

---

### Task 4: Move LiveKit Stage Behind a Smaller Client Boundary

**Files:**
- Create: `apps/web/features/appointments/components/meeting/livekit-room-boundary.tsx`
- Modify: `apps/web/features/appointments/components/appointment-meeting-content.tsx`

**Interfaces:**
- Produces: `LiveKitRoomBoundary` that owns `@livekit/components-react`, `@livekit/components-styles`, `LiveKitRoom`, `RoomAudioRenderer`, and `ConnectionStateToast`.
- Consumes: the same LiveKit props currently passed directly in `AppointmentMeetingContent`.

- [ ] **Step 1: Create the LiveKit boundary**

Create `apps/web/features/appointments/components/meeting/livekit-room-boundary.tsx`:

```tsx
"use client"

import type * as React from "react"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"

import "@livekit/components-styles"

export function LiveKitRoomBoundary({
	children,
	serverUrl,
	token,
	onDisconnected,
}: {
	children: React.ReactNode
	serverUrl: string
	token: string
	onDisconnected?: () => void
}) {
	return (
		<LiveKitRoom
			serverUrl={serverUrl}
			token={token}
			connect
			audio
			video
			onDisconnected={onDisconnected}
		>
			<RoomAudioRenderer />
			<ConnectionStateToast />
			{children}
		</LiveKitRoom>
	)
}
```

- [ ] **Step 2: Dynamic import the LiveKit boundary**

Modify `appointment-meeting-content.tsx`.

Remove:

```tsx
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"

import "@livekit/components-styles"
```

Add:

```tsx
import dynamic from "next/dynamic"
```

Add top-level:

```tsx
const LiveKitRoomBoundary = dynamic(
	() => import("./meeting/livekit-room-boundary").then((mod) => mod.LiveKitRoomBoundary),
	{ ssr: false }
)
```

- [ ] **Step 3: Replace direct LiveKit JSX**

Find the `LiveKitRoom` JSX block in `appointment-meeting-content.tsx`.

Replace:

```tsx
<LiveKitRoom serverUrl={...} token={...} connect audio video onDisconnected={...}>
	<RoomAudioRenderer />
	<ConnectionStateToast />
	...
</LiveKitRoom>
```

with:

```tsx
<LiveKitRoomBoundary serverUrl={...} token={...} onDisconnected={...}>
	...
</LiveKitRoomBoundary>
```

Keep the original prop expressions exactly the same.

- [ ] **Step 4: Verify**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- `/appointments/x/meeting` compile time improves again or stays no worse.
- LiveKit room still connects in a real meeting flow.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/appointments/components/meeting/livekit-room-boundary.tsx apps/web/features/appointments/components/appointment-meeting-content.tsx
git commit -m "perf(web): isolate livekit meeting bundle"
```

---

### Task 5: Reduce Root Layout Compile Surface

**Files:**
- Create: `apps/web/core/components/root-client-providers.tsx`
- Modify: `apps/web/app/layout.tsx`
- Modify if needed: `apps/web/services/orpc/orpc-server.ts`

**Interfaces:**
- Produces: `RootClientProviders({ children }: { children: React.ReactNode })`.
- Preserves provider order: `AuthProvider` > `QueryProvider` > `NavigationLayoutProvider` > `ThemeProvider`.

- [ ] **Step 1: Create a single client provider boundary**

Create `apps/web/core/components/root-client-providers.tsx`:

```tsx
"use client"

import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { LegacyBrowserBanner } from "@/core/components/legacy-browser-banner"
import { Toaster } from "@/core/components/ui/sonner"
import { ThemeProvider } from "@/core/context/theme-provider"
import { NavigationLayoutProvider } from "@/features/navigation/context/navigation-layout-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"

export function RootClientProviders({ children }: { children: React.ReactNode }) {
	return (
		<AuthProvider>
			<QueryProvider>
				<NavigationLayoutProvider>
					<ThemeProvider attribute="class" defaultTheme="light" enableSystem>
						<BreakpointIndicator />
						<LegacyBrowserBanner />
						{children}
						<Toaster richColors closeButton />
					</ThemeProvider>
				</NavigationLayoutProvider>
			</QueryProvider>
		</AuthProvider>
	)
}
```

- [ ] **Step 2: Simplify root layout imports**

Modify `apps/web/app/layout.tsx`.

Remove direct imports for:

```tsx
import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { LegacyBrowserBanner } from "@/core/components/legacy-browser-banner"
import { Toaster } from "@/core/components/ui/sonner"
import { ThemeProvider } from "@/core/context/theme-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"
import { NavigationLayoutProvider } from "@/features/navigation/context/navigation-layout-provider"
```

Add:

```tsx
import { RootClientProviders } from "@/core/components/root-client-providers"
```

Replace provider JSX with:

```tsx
<RootClientProviders>{children}</RootClientProviders>
```

- [ ] **Step 3: Check whether `orpc-server` side effect is required globally**

Search:

```bash
rg -n "orpc-server|server client|createORPC|os\\.|router" apps/web/services apps/web/features apps/web/app
```

If `@/services/orpc/orpc-server` is only needed by server actions/loaders, move the import from `apps/web/app/layout.tsx` into the exact server modules that need it.

If it is required as a global side effect, keep the import in `layout.tsx` and record that in the task notes.

- [ ] **Step 4: Verify**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- Public route `/` and auth route `/login` compile time is no worse.
- If `orpc-server` moved out of root layout, protected server loaders still work.

- [ ] **Step 5: Commit**

```bash
git add apps/web/app/layout.tsx apps/web/core/components/root-client-providers.tsx apps/web/services/orpc/orpc-server.ts
git commit -m "perf(web): narrow root layout client graph"
```

---

### Task 6: Lazy Load Auth Development-Only UI

**Files:**
- Modify: `apps/web/features/auth/components/full-page-social-auth.tsx`

**Interfaces:**
- Preserves `AuthDevAccessCollapsible` only in development.
- Produces no production UI change.

- [ ] **Step 1: Replace static dev UI import**

Modify `apps/web/features/auth/components/full-page-social-auth.tsx`.

Remove:

```tsx
import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"
```

Add:

```tsx
import dynamic from "next/dynamic"
```

Add top-level:

```tsx
const AuthDevAccessCollapsible = dynamic(
	() =>
		import("@/features/auth/components/auth-dev-access-collapsible").then(
			(mod) => mod.AuthDevAccessCollapsible
		),
	{ ssr: false }
)
```

- [ ] **Step 2: Keep existing footer condition**

Keep this behavior:

```tsx
<AuthBrandShell footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}>
```

- [ ] **Step 3: Verify**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- `/login` and `/register` compile time improves or remains no worse.
- In development, dev access collapsible still appears after hydration.

- [ ] **Step 4: Commit**

```bash
git add apps/web/features/auth/components/full-page-social-auth.tsx
git commit -m "perf(web): lazy load auth development tools"
```

---

### Task 7: Audit Hugeicons Import Strategy

**Files:**
- Create: `apps/web/scripts/report-heavy-imports.mjs`
- Modify: targeted files found by the report, starting with navigation and meeting routes.

**Interfaces:**
- Produces: `pnpm --filter @repo/web report:heavy-imports`
- Produces route-independent report of direct heavy dependency usage.

- [ ] **Step 1: Create heavy import report script**

Create `apps/web/scripts/report-heavy-imports.mjs`:

```js
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..")
const patterns = [
	"@hugeicons/core-free-icons",
	"motion/react",
	"nextstepjs",
	"@livekit/components-react",
	"recharts",
	"pdf-lib",
	"@mux/mux-player-react",
	"gsap",
]

function walk(dir, files = []) {
	for (const entry of readdirSync(dir)) {
		const full = path.join(dir, entry)
		const stat = statSync(full)
		if (stat.isDirectory()) {
			if (entry !== "node_modules" && entry !== ".next") walk(full, files)
			continue
		}
		if (/\.(ts|tsx)$/.test(entry)) files.push(full)
	}
	return files
}

const counts = new Map(patterns.map((pattern) => [pattern, []]))

for (const file of walk(root)) {
	const text = readFileSync(file, "utf8")
	for (const pattern of patterns) {
		if (text.includes(pattern)) counts.get(pattern).push(path.relative(root, file))
	}
}

for (const [pattern, files] of counts) {
	console.log(`${pattern}: ${files.length}`)
	for (const file of files.slice(0, 40)) {
		console.log(`  ${file}`)
	}
}
```

- [ ] **Step 2: Add package script**

Modify `apps/web/package.json` scripts:

```json
"report:heavy-imports": "node scripts/report-heavy-imports.mjs"
```

- [ ] **Step 3: Run report**

Run:

```bash
pnpm --filter @repo/web report:heavy-imports
```

Expected:

- Report lists heavy dependency usage counts.
- `@hugeicons/core-free-icons` remains the largest count.

- [ ] **Step 4: Convert only hot-path Hugeicons imports first**

Start with files loaded by root, auth, site nav, and meeting route. For each file, replace `@hugeicons/core-free-icons` icons with either:

- existing inline SVGs if the file already uses local SVGs, or
- a smaller icon source already available in the project.

Do not bulk-rewrite all 161 files in one commit.

- [ ] **Step 5: Verify each small batch**

Run after each batch:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Typecheck passes.
- Compile time improves on routes that include the changed files.

- [ ] **Step 6: Commit the report script and first icon batch**

```bash
git add apps/web/scripts/report-heavy-imports.mjs apps/web/package.json apps/web/features/navigation apps/web/features/appointments apps/web/core
git commit -m "perf(web): report heavy imports and trim hot icon usage"
```

---

### Task 8: Final Verification and Regression Check

**Files:**
- Modify: none unless previous tasks reveal issues.

**Interfaces:**
- Produces: final before/after benchmark table.

- [ ] **Step 1: Run static checks**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Expected:

- Typecheck passes.
- Lint passes or only reports pre-existing issues that are unrelated to this branch.

- [ ] **Step 2: Run final benchmark**

Run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- Cold `/`, `/login`, `/dashboard`, and `/admin` compile times are lower than the `17.6-19.3s` baseline.
- `/appointments/x/meeting` compile time is lower than the `8.3s` route-specific baseline.

- [ ] **Step 3: Manually smoke test UI flows**

Run:

```bash
pnpm --filter @repo/web dev
```

Open:

- `http://localhost:3001/`
- `http://localhost:3001/login`
- `http://localhost:3001/register`
- `http://localhost:3001/dashboard`
- `http://localhost:3001/appointments/x/meeting`

Expected:

- Public home renders.
- Login/register render and mode switching works.
- Protected routes redirect when unauthenticated.
- Meeting page renders the prejoin/connection state and loads dynamic panels when opened.

- [ ] **Step 4: Commit final notes**

If the benchmark script output is not tracked elsewhere, add a short markdown note:

Create `docs/performance/next-page-compile-benchmark.md`:

```md
# Next Page Compile Benchmark

## Baseline

- `/`: 21.0s request, 19.3s compile
- `/login`: 19.6s request, 17.6s compile
- `/dashboard`: 20.0s request, 18.4s compile
- `/admin`: 20.4s request, 18.8s compile
- `/appointments/x/meeting`: 8.8s request, 8.3s compile after root graph warm

## Final

Paste final `PAGE_COMPILE_BENCHMARK` JSON lines from the last benchmark run.
```

Then run:

```bash
git add docs/performance/next-page-compile-benchmark.md
git commit -m "docs(web): record page compile benchmark results"
```

---

## Execution Order

1. Task 1: benchmark harness.
2. Task 2: guided tours out of site nav.
3. Task 3: meeting panels behind dynamic imports.
4. Task 4: LiveKit boundary.
5. Task 5: root layout client provider boundary and `orpc-server` audit.
6. Task 6: auth dev-only UI lazy load.
7. Task 7: hot-path Hugeicons/import audit.
8. Task 8: final checks and benchmark record.

## Success Criteria

- Benchmark exists and can be rerun locally.
- Root cold compile time improves materially from the measured `17.6-19.3s` compile baseline.
- Meeting route compile improves materially from the measured `8.3s` compile baseline.
- No route loses required functionality.
- Typecheck passes.
- Lint passes or unrelated pre-existing lint failures are documented.

