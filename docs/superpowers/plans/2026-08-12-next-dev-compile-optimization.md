# Next Dev Compile Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce cold `next dev` route compile time for `/` and `/recordings` without changing the visible product quality or removing user-facing features.

**Architecture:** Keep first-viewport content server-rendered and visually identical, then move non-critical interactive/heavy modules behind route-local dynamic imports or user-triggered imports. Add repeatable measurement so each optimization is accepted only when it improves compile time or bundle pressure without visual/runtime regressions.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Vitest, pnpm, Turbopack, `next/dynamic`, TanStack Query, shadcn/ui, Tailwind CSS v4.

## Global Constraints

- Use `pnpm`, never `npm` or `yarn`.
- Do not create barrel files in `apps/`.
- Do not create separate type-only files in `apps/`; co-locate types with implementation.
- Keep `app/` route files as thin routing wrappers; feature logic belongs in `features/`, `core/`, or `services/`.
- Preserve landing-page first-viewport quality: hero, nav, CTA, accreditation/seal imagery, and logged-in account state must remain visible without a post-hydration pop-in.
- Defer only non-critical or below-the-fold modules: chatbot, demo video player, GSAP card stack, and recording playback/download URL resolution.
- Do not remove animations or features; defer their code until the section is visible or the user asks for it.
- Do not introduce new dependencies for this work.

---

## File Structure

- Modify: `apps/web/scripts/benchmark-page-compiles.mjs`
  - Add `/recordings` to the benchmark route list and make the script easier to run while an existing dev server is active.
- Create: `apps/web/features/home/chatbot/components/chatbot-widget-loader.tsx`
  - Client wrapper that dynamically loads `ChatbotWidget` after hydration/idle time.
- Modify: `apps/web/app/(public)/page.tsx`
  - Replace the direct chatbot import with the loader.
- Create: `apps/web/features/home/components/deferred-demo-video.tsx`
  - Client wrapper that only imports `DemoVideo` when the section is near the viewport.
- Modify: `apps/web/app/(public)/page.tsx`
  - Replace the direct `DemoVideo` import with `DeferredDemoVideo`.
- Create: `apps/web/features/home/components/hero-card-stack.tsx`
  - Move the GSAP/CardSwap visual subtree out of `hero.tsx`.
- Modify: `apps/web/features/home/hero.tsx`
  - Keep hero text/CTA/seals unchanged; dynamically load `HeroCardStack` only on desktop after hydration.
- Create: `apps/web/features/recordings/components/recording-preview-dialog.tsx`
  - Move playback URL resolution, preview dialog, and download preparation into a child loaded only when needed.
- Modify: `apps/web/features/appointments/components/meeting/session-recordings-panel.tsx`
  - Keep list rendering inline; dynamically import preview/download behavior.
- Modify: `apps/web/services/ws/ws-client.test.ts`
  - Keep existing test unchanged unless a type error requires mock shape expansion.
- Create or modify tests near each changed component:
  - `apps/web/features/home/chatbot/components/chatbot-widget-loader.test.tsx`
  - `apps/web/features/home/components/deferred-demo-video.test.tsx`
  - `apps/web/features/home/hero.test.tsx`
  - `apps/web/features/appointments/components/meeting/session-recordings-panel.test.tsx`

---

### Task 1: Make Compile Benchmark Actionable

**Files:**
- Modify: `apps/web/scripts/benchmark-page-compiles.mjs`

**Interfaces:**
- Consumes: existing `benchmark:page-compiles` script from `apps/web/package.json`.
- Produces: benchmark output that includes `/recordings` and can be used as the acceptance gate for later tasks.

- [ ] **Step 1: Update benchmark routes**

Change the `routes` array in `apps/web/scripts/benchmark-page-compiles.mjs` to:

```js
const routes = [
	"/",
	"/recordings",
	"/login",
	"/register",
	"/dashboard",
	"/admin",
	"/appointments/x/meeting",
]
```

- [ ] **Step 2: Make lock failure message explicit**

In `waitForReady(child)`, keep behavior the same, but add a clearer note in the thrown error path by updating `onExit`:

```js
function onExit(code, signal) {
	if (ready) return
	cleanup()
	reject(
		new Error(
			`Next dev server exited before ready: code=${code} signal=${signal}. Stop any running apps/web dev server before benchmarking because Next uses a single .next/dev lock.`
		)
	)
}
```

- [ ] **Step 3: Run benchmark with current dev server stopped**

Run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Expected: Script prints `PAGE_COMPILE_BENCHMARK` JSON lines, including `/` and `/recordings`.

- [ ] **Step 4: Record baseline in the PR or task notes**

Copy the output lines for `/` and `/recordings`, for example:

```text
BASELINE
{"route":"/","status":200,"seconds":18.0,"compileSeconds":15.8}
{"route":"/recordings","status":200,"seconds":17.9,"compileSeconds":16.6}
```

- [ ] **Step 5: Commit**

```bash
git add apps/web/scripts/benchmark-page-compiles.mjs
git commit -m "chore: include recordings in compile benchmark"
```

---

### Task 2: Defer Landing Chatbot Without Visual Regression

**Files:**
- Create: `apps/web/features/home/chatbot/components/chatbot-widget-loader.tsx`
- Modify: `apps/web/app/(public)/page.tsx`
- Test: `apps/web/features/home/chatbot/components/chatbot-widget-loader.test.tsx`

**Interfaces:**
- Consumes: `ChatbotWidget` from `@/features/home/chatbot/components/chatbot-widget`.
- Produces: `ChatbotWidgetLoader(): JSX.Element | null`, used by the landing page.

- [ ] **Step 1: Write the loader test**

Create `apps/web/features/home/chatbot/components/chatbot-widget-loader.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/features/home/chatbot/components/chatbot-widget", () => ({
	ChatbotWidget: () => <div data-testid="chatbot-widget">Chatbot loaded</div>,
}))

import { ChatbotWidgetLoader } from "./chatbot-widget-loader"

describe("ChatbotWidgetLoader", () => {
	it("loads the chatbot after the initial render", async () => {
		render(<ChatbotWidgetLoader />)

		expect(screen.queryByTestId("chatbot-widget")).not.toBeInTheDocument()
		await waitFor(() => expect(screen.getByTestId("chatbot-widget")).toBeInTheDocument())
	})
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --filter @repo/web test -- features/home/chatbot/components/chatbot-widget-loader.test.tsx
```

Expected: FAIL because `chatbot-widget-loader.tsx` does not exist.

- [ ] **Step 3: Implement `ChatbotWidgetLoader`**

Create `apps/web/features/home/chatbot/components/chatbot-widget-loader.tsx`:

```tsx
"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"

const ChatbotWidget = dynamic(
	() =>
		import("@/features/home/chatbot/components/chatbot-widget").then(mod => mod.ChatbotWidget),
	{ ssr: false }
)

export function ChatbotWidgetLoader() {
	const [shouldLoad, setShouldLoad] = useState(false)

	useEffect(() => {
		const idle =
			"requestIdleCallback" in window
				? window.requestIdleCallback(() => setShouldLoad(true), { timeout: 2500 })
				: window.setTimeout(() => setShouldLoad(true), 1200)

		return () => {
			if (typeof idle === "number") {
				window.clearTimeout(idle)
			} else if ("cancelIdleCallback" in window) {
				window.cancelIdleCallback(idle)
			}
		}
	}, [])

	return shouldLoad ? <ChatbotWidget /> : null
}
```

- [ ] **Step 4: Replace direct landing import**

In `apps/web/app/(public)/page.tsx`, replace:

```tsx
import { ChatbotWidget } from "@/features/home/chatbot/components/chatbot-widget"
```

with:

```tsx
import { ChatbotWidgetLoader } from "@/features/home/chatbot/components/chatbot-widget-loader"
```

Then replace:

```tsx
<ChatbotWidget />
```

with:

```tsx
<ChatbotWidgetLoader />
```

- [ ] **Step 5: Run targeted test**

Run:

```bash
pnpm --filter @repo/web test -- features/home/chatbot/components/chatbot-widget-loader.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/home/chatbot/components/chatbot-widget-loader.tsx apps/web/features/home/chatbot/components/chatbot-widget-loader.test.tsx 'apps/web/app/(public)/page.tsx'
git commit -m "perf: defer landing chatbot compile cost"
```

---

### Task 3: Defer Landing Demo Video Until Near Viewport

**Files:**
- Create: `apps/web/features/home/components/deferred-demo-video.tsx`
- Modify: `apps/web/app/(public)/page.tsx`
- Test: `apps/web/features/home/components/deferred-demo-video.test.tsx`

**Interfaces:**
- Consumes: `DemoVideo` from `@/features/home/demo-video`.
- Produces: `DeferredDemoVideo(): JSX.Element`, replacing direct `DemoVideo` usage.

- [ ] **Step 1: Write the deferred video test**

Create `apps/web/features/home/components/deferred-demo-video.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/features/home/demo-video", () => ({
	DemoVideo: () => <section data-testid="demo-video">Demo video loaded</section>,
}))

import { DeferredDemoVideo } from "./deferred-demo-video"

class MockIntersectionObserver {
	static instances: MockIntersectionObserver[] = []
	readonly callback: IntersectionObserverCallback

	constructor(callback: IntersectionObserverCallback) {
		this.callback = callback
		MockIntersectionObserver.instances.push(this)
	}

	observe = vi.fn()
	unobserve = vi.fn()
	disconnect = vi.fn()

	intersect() {
		this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
	}
}

describe("DeferredDemoVideo", () => {
	beforeEach(() => {
		MockIntersectionObserver.instances = []
		vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)
	})

	it("loads DemoVideo only after the placeholder nears the viewport", async () => {
		render(<DeferredDemoVideo />)

		expect(screen.queryByTestId("demo-video")).not.toBeInTheDocument()
		MockIntersectionObserver.instances[0]?.intersect()

		await waitFor(() => expect(screen.getByTestId("demo-video")).toBeInTheDocument())
	})
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --filter @repo/web test -- features/home/components/deferred-demo-video.test.tsx
```

Expected: FAIL because `deferred-demo-video.tsx` does not exist.

- [ ] **Step 3: Implement deferred video**

Create `apps/web/features/home/components/deferred-demo-video.tsx`:

```tsx
"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

const DemoVideo = dynamic(() => import("@/features/home/demo-video").then(mod => mod.DemoVideo), {
	ssr: false,
	loading: () => <div id="demo" className="min-h-[420px]" aria-busy="true" />,
})

export function DeferredDemoVideo() {
	const ref = useRef<HTMLDivElement | null>(null)
	const [shouldLoad, setShouldLoad] = useState(false)

	useEffect(() => {
		if (shouldLoad) return
		const node = ref.current
		if (!node) return

		const observer = new IntersectionObserver(
			entries => {
				if (entries.some(entry => entry.isIntersecting)) {
					setShouldLoad(true)
					observer.disconnect()
				}
			},
			{ rootMargin: "600px 0px" }
		)

		observer.observe(node)
		return () => observer.disconnect()
	}, [shouldLoad])

	return (
		<div ref={ref} id="demo">
			{shouldLoad ? <DemoVideo /> : <div className="min-h-[420px]" aria-hidden />}
		</div>
	)
}
```

- [ ] **Step 4: Replace direct landing video import**

In `apps/web/app/(public)/page.tsx`, replace:

```tsx
import { DemoVideo } from "@/features/home/demo-video"
```

with:

```tsx
import { DeferredDemoVideo } from "@/features/home/components/deferred-demo-video"
```

Then replace:

```tsx
<DemoVideo />
```

with:

```tsx
<DeferredDemoVideo />
```

- [ ] **Step 5: Run targeted test**

Run:

```bash
pnpm --filter @repo/web test -- features/home/components/deferred-demo-video.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/home/components/deferred-demo-video.tsx apps/web/features/home/components/deferred-demo-video.test.tsx 'apps/web/app/(public)/page.tsx'
git commit -m "perf: defer landing demo video module"
```

---

### Task 4: Split GSAP Card Stack Out of Hero Compile Path

**Files:**
- Create: `apps/web/features/home/components/hero-card-stack.tsx`
- Modify: `apps/web/features/home/hero.tsx`
- Test: `apps/web/features/home/hero.test.tsx`

**Interfaces:**
- Consumes: existing `CardSwap` and `Card` from `@/core/components/CardSwap`.
- Produces: `HeroCardStack(): JSX.Element`, dynamically imported from `Hero`.

- [ ] **Step 1: Identify existing card stack JSX**

Open `apps/web/features/home/hero.tsx` and find the JSX that renders:

```tsx
<CardSwap ...>
	<Card ...>
```

Move that full visual subtree, including any local arrays it depends on, into `HeroCardStack`.

- [ ] **Step 2: Create `HeroCardStack`**

Create `apps/web/features/home/components/hero-card-stack.tsx`:

```tsx
"use client"

import Image from "next/image"
import { CheckmarkCircle02Icon, Mail01Icon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import CardSwap, { Card } from "@/core/components/CardSwap"

const swapCards = [
	{
		step: "1",
		icon: UserAdd01Icon,
		title: "Create your account",
		image: "/home/onboarding/01-create-account.png",
	},
	{
		step: "2",
		icon: Mail01Icon,
		title: "Verify your email",
		image: "/home/onboarding/02-verify-email.png",
	},
	{
		step: "3",
		icon: UserIcon,
		title: "Get started",
		image: "/home/onboarding/03-get-started.png",
	},
]

export function HeroCardStack() {
	return (
		<CardSwap cardDistance={60} verticalDistance={70} delay={5000} pauseOnHover>
			{swapCards.map(card => (
				<Card key={card.step} className="overflow-hidden">
					<div className="flex items-center gap-3 border-b px-4 py-3">
						<div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-full">
							<HugeiconsIcon icon={card.icon} className="size-5" strokeWidth={2} />
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium">Step {card.step}</p>
							<h3 className="text-sm font-semibold">{card.title}</h3>
						</div>
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							className="text-primary ml-auto size-5"
							strokeWidth={2}
						/>
					</div>
					<div className="relative aspect-[4/3]">
						<Image src={card.image} alt="" fill sizes="420px" className="object-cover" />
					</div>
				</Card>
			))}
		</CardSwap>
	)
}
```

If the existing card JSX differs, preserve the existing markup exactly while moving it. The code above defines the expected shape and imports.

- [ ] **Step 3: Dynamically import from `Hero`**

In `apps/web/features/home/hero.tsx`, add:

```tsx
import dynamic from "next/dynamic"
```

Add near the top-level constants:

```tsx
const HeroCardStack = dynamic(
	() => import("@/features/home/components/hero-card-stack").then(mod => mod.HeroCardStack),
	{ ssr: false, loading: () => <div className="min-h-[560px]" aria-hidden /> }
)
```

Remove the direct imports that are only used by the moved card stack:

```tsx
import CardSwap, { Card } from "@/core/components/CardSwap"
```

Remove `swapCards` from `hero.tsx` after moving it.

- [ ] **Step 4: Write hero smoke test**

Create `apps/web/features/home/hero.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Hero } from "./hero"

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(screen.getByRole("heading", { name: /24\/7 electronic notarization/i })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /notarize now/i })).toHaveAttribute("href", "/register")
		expect(screen.getByText(/supreme court accredited enf/i)).toBeInTheDocument()
	})
})
```

- [ ] **Step 5: Run targeted test**

Run:

```bash
pnpm --filter @repo/web test -- features/home/hero.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/home/components/hero-card-stack.tsx apps/web/features/home/hero.tsx apps/web/features/home/hero.test.tsx
git commit -m "perf: split landing card stack from hero compile path"
```

---

### Task 5: Move Recording Preview and Download Logic Behind User Action

**Files:**
- Create: `apps/web/features/recordings/components/recording-preview-dialog.tsx`
- Modify: `apps/web/features/appointments/components/meeting/session-recordings-panel.tsx`
- Test: `apps/web/features/appointments/components/meeting/session-recordings-panel.test.tsx`

**Interfaces:**
- Consumes: `MeetingRecording` from `@repo/contracts` and `resolveRecordingPlaybackUrl(fileObjectId: string): Promise<string>`.
- Produces: a list-first `SessionRecordingsPanel` that does not import playback resolution until the user clicks `View` or `Download`.

- [ ] **Step 1: Create preview dialog component**

Create `apps/web/features/recordings/components/recording-preview-dialog.tsx`:

```tsx
"use client"

import * as React from "react"

import type { MeetingRecording } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"

export function RecordingPreviewDialog({
	recording,
	open,
	onOpenChange,
}: {
	recording: MeetingRecording | null
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [playbackUrl, setPlaybackUrl] = React.useState<string | null>(null)
	const [playbackError, setPlaybackError] = React.useState<string | null>(null)
	const [playbackLoading, setPlaybackLoading] = React.useState(false)

	React.useEffect(() => {
		if (!open || !recording) {
			setPlaybackUrl(null)
			setPlaybackError(null)
			setPlaybackLoading(false)
			return
		}

		let cancelled = false
		setPlaybackLoading(true)
		setPlaybackError(null)
		setPlaybackUrl(null)

		void resolveRecordingPlaybackUrl(recording.fileObjectId)
			.then(url => {
				if (!cancelled) setPlaybackUrl(url)
			})
			.catch(e => {
				if (!cancelled) {
					setPlaybackError(e instanceof Error ? e.message : "Could not load recording.")
				}
			})
			.finally(() => {
				if (!cancelled) setPlaybackLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [open, recording])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{recording?.fileName ?? "Recording"}</DialogTitle>
					<DialogDescription>Playback opens only after the recording URL is prepared.</DialogDescription>
				</DialogHeader>
				{playbackLoading ? (
					<p className="text-muted-foreground text-sm">Preparing playback…</p>
				) : playbackError ? (
					<p className="text-destructive text-sm">{playbackError}</p>
				) : playbackUrl ? (
					<video src={playbackUrl} controls className="bg-muted aspect-video w-full rounded-md" />
				) : null}
				{playbackUrl ? (
					<Button asChild variant="outline">
						<a href={playbackUrl} download={recording?.fileName}>
							Download
						</a>
					</Button>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
```

- [ ] **Step 2: Simplify `SessionRecordingsPanel` state**

In `apps/web/features/appointments/components/meeting/session-recordings-panel.tsx`:

Remove direct imports for:

```tsx
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"
```

Add:

```tsx
import dynamic from "next/dynamic"
```

Add module-level dynamic import:

```tsx
const RecordingPreviewDialog = dynamic(
	() =>
		import("@/features/recordings/components/recording-preview-dialog").then(
			mod => mod.RecordingPreviewDialog
		),
	{ ssr: false }
)
```

Keep:

```tsx
const [preview, setPreview] = React.useState<MeetingRecording | null>(null)
```

Remove state and effects related to `playbackUrl`, `playbackError`, `playbackLoading`, `downloadUrls`, `preparingDownloadId`, and blob URL tracking.

Change `RecordingCard` props so it only needs:

```tsx
onView: () => void
downloadHref?: string
onDeleteRecording?: (fileObjectId: string) => void
isDeleting?: boolean
```

Render the dialog at the end of `SessionRecordingsPanel`:

```tsx
<RecordingPreviewDialog
	recording={preview}
	open={Boolean(preview)}
	onOpenChange={open => {
		if (!open) setPreview(null)
	}}
/>
```

For direct download links, use `getRecordingHref(recording.fileObjectId)` as the stable fallback in the list. Keep the richer signed/blob playback inside `RecordingPreviewDialog`.

- [ ] **Step 3: Write list-first test**

Create `apps/web/features/appointments/components/meeting/session-recordings-panel.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SessionRecordingsPanel } from "./session-recordings-panel"

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: ({ open }: { open: boolean }) =>
		open ? <div data-testid="recording-preview-dialog">Preview loaded</div> : null,
}))

const recording = {
	id: "rec-1",
	appointmentId: "apt-1",
	appointmentTitle: "Appointment recording",
	fileObjectId: "file-1",
	fileName: "session.mp4",
	linkedAt: "2026-08-12T07:00:00.000Z",
	sizeBytes: 1024,
} as never

describe("SessionRecordingsPanel", () => {
	it("renders the recording list before opening preview behavior", async () => {
		render(
			<SessionRecordingsPanel
				variant="library"
				showHeader={false}
				recordings={[recording]}
				getRecordingHref={fileObjectId => `/api/v1/files/${fileObjectId}`}
			/>
		)

		expect(screen.getByText("Appointment recording")).toBeInTheDocument()
		expect(screen.queryByTestId("recording-preview-dialog")).not.toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /view/i }))

		expect(screen.getByTestId("recording-preview-dialog")).toBeInTheDocument()
	})
})
```

- [ ] **Step 4: Run targeted test**

Run:

```bash
pnpm --filter @repo/web test -- features/appointments/components/meeting/session-recordings-panel.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/recordings/components/recording-preview-dialog.tsx apps/web/features/appointments/components/meeting/session-recordings-panel.tsx apps/web/features/appointments/components/meeting/session-recordings-panel.test.tsx
git commit -m "perf: defer recording preview playback code"
```

---

### Task 6: Measure and Tune Turbopack Dev Cache

**Files:**
- Modify: `apps/web/next.config.ts`

**Interfaces:**
- Consumes: benchmark script from Task 1.
- Produces: final `next.config.ts` setting for `experimental.turbopackFileSystemCacheForDev`.

- [ ] **Step 1: Benchmark with current cache setting**

Stop any running `next dev`, then run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Record `/` and `/recordings`.

- [ ] **Step 2: Test cache enabled**

In `apps/web/next.config.ts`, change:

```ts
turbopackFileSystemCacheForDev: false,
```

to:

```ts
turbopackFileSystemCacheForDev: true,
```

- [ ] **Step 3: Benchmark twice**

Run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
pnpm --filter @repo/web benchmark:page-compiles
```

Expected: second run should show improved warm compile/start behavior without the previous long compaction pauses.

- [ ] **Step 4: Choose setting by evidence**

Keep `true` only if both are true:

```text
1. Warm run for "/" and "/recordings" improves materially.
2. Logs do not show request-path filesystem cache compaction stalls during normal page loads.
```

Otherwise restore:

```ts
turbopackFileSystemCacheForDev: false,
```

- [ ] **Step 5: Commit only if setting changes**

If the final setting changes from the starting state, run:

```bash
git add apps/web/next.config.ts
git commit -m "perf: tune turbopack dev cache setting"
```

---

### Task 7: Final Verification

**Files:**
- No required source edits.

**Interfaces:**
- Consumes: all previous tasks.
- Produces: pass/fail evidence for compile time, tests, typecheck, and rendered quality.

- [ ] **Step 1: Run targeted tests**

Run:

```bash
pnpm --filter @repo/web test -- features/home/chatbot/components/chatbot-widget-loader.test.tsx features/home/components/deferred-demo-video.test.tsx features/home/hero.test.tsx features/appointments/components/meeting/session-recordings-panel.test.tsx
```

Expected: PASS.

- [ ] **Step 2: Run typecheck**

Run:

```bash
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 3: Run compile benchmark**

Stop any running web dev server, then run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Expected: `/` and `/recordings` compile times are lower than baseline.

- [ ] **Step 4: Run visual smoke check**

Start the web app:

```bash
pnpm --filter @repo/web dev
```

Open:

```text
http://localhost:3001/
http://localhost:3001/recordings
```

Verify:

```text
Landing:
- Hero headline, accreditation badge, primary CTA, nav, and first viewport appear immediately.
- Chatbot appears after idle time.
- Demo video section loads when scrolled near it.
- Desktop card stack appears after hydration without layout overlap.

Recordings:
- Recording list or empty state appears before playback code is needed.
- View opens preview dialog.
- Download link still resolves to the API fallback.
```

- [ ] **Step 5: Run heavy import report**

Run:

```bash
pnpm --filter @repo/web report:heavy-imports
```

Expected:

```text
gsap should no longer be directly pulled by the initial landing hero file.
@mux/mux-player-react should remain isolated to the deferred demo video path.
recordings list path should not directly import resolve-recording-playback-url.
```

- [ ] **Step 6: Final commit if any verification-only config changed**

Run:

```bash
git status --short
```

If files changed intentionally:

```bash
git add <changed-files>
git commit -m "test: verify dev compile optimizations"
```

---

## Acceptance Criteria

- `/` cold compile time is materially lower than the recorded baseline.
- `/recordings` cold compile time is materially lower than the recorded baseline.
- Landing first viewport remains visually complete before deferred modules load.
- Chatbot, demo video, hero card stack, recording preview, and recording downloads still work.
- `pnpm --filter @repo/web typecheck` passes.
- Targeted Vitest tests pass.
- No new dependency is added.
- No barrel file or app-level type-only file is introduced.

## Self-Review

- Spec coverage: The plan covers measurement, landing chatbot deferral, demo video deferral, GSAP/card-stack isolation, recording preview isolation, cache tuning, and final QA.
- Placeholder scan: No `TBD`, `TODO`, or unspecified test steps remain.
- Type consistency: `ChatbotWidgetLoader`, `DeferredDemoVideo`, `HeroCardStack`, and `RecordingPreviewDialog` are named consistently across producing and consuming tasks.
