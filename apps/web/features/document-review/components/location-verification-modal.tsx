"use client"

import * as React from "react"
import {
	Cancel01Icon,
	CheckmarkCircle02FreeIcons,
	Clock01FreeIcons,
	CloudServerFreeIcons,
	GlobeFreeIcons,
	Location01Icon,
	MapsOffFreeIcons,
	Navigation01FreeIcons,
	ShieldFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import type { UploadLocationGateView } from "@/features/document-review/hooks/use-upload-location-gate"
import {
	consultationUploadLocationGateCopy as consultationCopy,
	uploadLocationGateCopy as copy,
	detectUploadLocationBrowser,
	UPLOAD_LOCATION_GATE_CONTINUE_LABEL,
	UPLOAD_LOCATION_GATE_RETRY_LABEL,
	uploadLocationBrowserLabels,
	uploadLocationBrowserSteps,
	type UploadLocationBrowser,
} from "@/features/document-review/lib/upload-location-gate-copy"
import { BrowserLocationEnable } from "@/features/sessions/components/browser-permission-controls"

export interface LocationVerificationModalProps {
	open: boolean
	view: UploadLocationGateView
	/** Retry in every blocked state. */
	onRetry: () => void
	/** X or Escape only. A click outside the modal never closes it. */
	onClose: () => void
	onEnableLocation: (position: GeolocationPosition) => void
	onEnableLocationDenied: () => void
	/** Consultation soft continue when outside the Philippines. */
	onContinueOutsidePh?: () => void
	/** Softens verifying hint / outside-PH copy for consultation bookings. */
	purpose?: "notarization" | "consultation"
}

const BROWSERS = Object.keys(uploadLocationBrowserLabels) as UploadLocationBrowser[]

type Tone = "primary" | "green" | "orange" | "red" | "yellow"

const toneClasses: Record<Tone, string> = {
	primary: "border-primary/25 bg-primary/10 text-primary border",
	green: "bg-green-100 text-green-600 dark:bg-green-900/20 dark:text-green-500",
	orange: "bg-orange-100 text-orange-600 dark:bg-orange-900/20 dark:text-orange-500",
	red: "bg-red-100 text-red-600 dark:bg-red-900/20 dark:text-red-500",
	yellow: "bg-yellow-100 text-yellow-600 dark:bg-yellow-900/20 dark:text-yellow-500",
}

function iconFor(view: UploadLocationGateView): { icon: typeof Location01Icon; tone: Tone } {
	switch (view.kind) {
		case "verifying":
			return { icon: Location01Icon, tone: "primary" }
		case "success":
			return { icon: CheckmarkCircle02FreeIcons, tone: "green" }
		case "outside_ph":
			return { icon: GlobeFreeIcons, tone: "orange" }
		case "vpn":
			return { icon: ShieldFreeIcons, tone: "red" }
		case "permission_denied":
			return { icon: MapsOffFreeIcons, tone: "red" }
		case "unavailable":
			return { icon: Navigation01FreeIcons, tone: "yellow" }
		case "timeout":
			return { icon: Clock01FreeIcons, tone: "yellow" }
		case "error":
			return { icon: CloudServerFreeIcons, tone: "red" }
	}
}

interface Content {
	title: string
	body: string
	hint?: string
	status?: string
	srStatusPrefix?: string
}

function contentFor(
	view: UploadLocationGateView,
	purpose: "notarization" | "consultation"
): Content {
	const isConsultation = purpose === "consultation"
	switch (view.kind) {
		case "verifying": {
			const stages = copy.verifying.stages
			const status = view.slow
				? stages.slow
				: view.stage === "network"
					? stages.network
					: view.stage === "locating"
						? stages.locating
						: stages.confirming
			return {
				title: view.reverify ? copy.verifying.reverifyTitle : copy.verifying.title,
				body: copy.verifying.body,
				hint: isConsultation ? consultationCopy.verifyingHint : copy.verifying.hint,
				status,
			}
		}
		case "success":
			if (isConsultation && view.outsidePh) {
				return {
					title: consultationCopy.successOutside.title,
					body: consultationCopy.successOutside.body,
					status: consultationCopy.successOutside.status,
					srStatusPrefix: consultationCopy.successOutside.title + ".",
				}
			}
			return {
				title: copy.success.title,
				body: copy.success.body,
				status: copy.success.status,
				srStatusPrefix: copy.success.srPrefix,
			}
		case "outside_ph":
			return isConsultation && view.softContinue
				? consultationCopy.outside_ph
				: copy.outside_ph
		case "vpn":
			return copy.vpn
		case "permission_denied":
			return {
				title: copy.permission_denied.title,
				body:
					view.step === "enable"
						? copy.permission_denied.enableBody
						: copy.permission_denied.helpBody,
			}
		case "unavailable":
			return {
				title: copy.unavailable.title,
				body: copy.unavailable.body,
				hint: view.unsupported
					? `${copy.unavailable.hint} ${copy.unavailable.unsupportedHint}`
					: copy.unavailable.hint,
			}
		case "timeout":
			return copy.timeout
		case "error":
			return copy.error
	}
}

function ProgressStrip({ view }: { view: Extract<UploadLocationGateView, { kind: "verifying" }> }) {
	const stages: Array<"network" | "locating" | "confirming"> = view.vpnLane
		? ["network", "locating", "confirming"]
		: ["locating", "confirming"]
	const current = stages.indexOf(view.stage)
	return (
		<div aria-hidden className="mx-auto flex w-40 gap-1.5">
			{stages.map((stage, index) => (
				<span
					key={stage}
					className={cn(
						"h-1 flex-1 rounded-full",
						index < current ? "bg-primary" : index === current ? "bg-primary/45" : "bg-muted"
					)}
				/>
			))}
		</div>
	)
}

/**
 * The one modal for the notarization upload location check. It changes content in place and
 * owns no timers or pipeline: `useUploadLocationGate` drives it.
 *
 * Closing is only by the X or Escape (the Dialog disables pointer dismissal), there is no Cancel
 * button, and the only action is "Retry". Nothing here links anywhere else.
 */
export function LocationVerificationModal({
	open,
	view,
	onRetry,
	onClose,
	onEnableLocation,
	onEnableLocationDenied,
	onContinueOutsidePh,
	purpose = "notarization",
}: LocationVerificationModalProps) {
	const content = contentFor(view, purpose)
	const { icon, tone } = iconFor(view)
	const blocked = view.kind !== "verifying" && view.kind !== "success"
	const showEnableControl = view.kind === "permission_denied" && view.step === "enable"
	const showSoftContinue =
		view.kind === "outside_ph" && Boolean(view.softContinue) && Boolean(onContinueOutsidePh)
	const showRetry = blocked && !showEnableControl && !showSoftContinue
	const showHelp = view.kind === "permission_denied" && view.step === "help"

	const [browser, setBrowser] = React.useState<UploadLocationBrowser>("chrome")
	React.useEffect(() => {
		// After hydration only, so server and client markup match.
		setBrowser(detectUploadLocationBrowser(window.navigator.userAgent))
	}, [])

	const rootRef = React.useRef<HTMLDivElement>(null)
	const headingRef = React.useRef<HTMLDivElement>(null)
	const focusTarget = (name: "close" | "retry" | "continue") =>
		rootRef.current?.querySelector<HTMLElement>(`[data-gate-focus="${name}"]`) ?? null

	const focusFor = (current: UploadLocationGateView): HTMLElement | null => {
		const root = rootRef.current
		if (!root) return null
		if (current.kind === "verifying") return focusTarget("close")
		if (current.kind === "success") return root
		if (current.kind === "permission_denied" && current.step === "enable") {
			return root.querySelector<HTMLElement>("geolocation button, geolocation")
		}
		if (current.kind === "permission_denied") return headingRef.current
		if (current.kind === "outside_ph" && current.softContinue) {
			return focusTarget("continue") ?? focusTarget("retry")
		}
		return focusTarget("retry")
	}
	const viewRef = React.useRef(view)
	React.useEffect(() => {
		viewRef.current = view
	}, [view])

	// Set focus explicitly on every state change: the previously focused button unmounts.
	// (On first open the Dialog's `initialFocus` below does the same.)
	const focusKey = `${view.kind}:${view.kind === "permission_denied" ? view.step : ""}`
	React.useEffect(() => {
		if (!open) return
		const frame = requestAnimationFrame(() => focusFor(viewRef.current)?.focus())
		return () => cancelAnimationFrame(frame)
		// Keyed on the state kind so a slow-hint text change does not steal focus.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, focusKey])

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (!next) onClose()
			}}
			disablePointerDismissal
		>
			<DialogContent
				initialFocus={() => focusFor(viewRef.current) ?? true}
				showCloseButton={false}
				data-gate-state={view.kind}
				className="flex max-h-[min(92vh,40rem)] w-full max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 motion-reduce:animate-none motion-reduce:duration-0 sm:max-w-md"
			>
				<div ref={rootRef} tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
					<div className="border-border/70 from-primary/[0.08] via-background to-background relative shrink-0 overflow-hidden border-b bg-linear-to-br pt-6 pb-4 sm:pt-8 sm:pb-6">
						<div className="bg-primary/15 pointer-events-none absolute -top-10 -left-10 size-32 rounded-full blur-3xl" />
						<div className="bg-primary/10 pointer-events-none absolute -right-8 -bottom-10 size-28 rounded-full blur-3xl" />
						<DialogClose
							render={
								<Button
									data-gate-focus="close"
									variant="ghost"
									className="absolute top-2 right-2 size-11 sm:size-8"
								/>
							}
						>
							<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
							<span className="sr-only">Close</span>
						</DialogClose>
						<div className="relative mx-auto flex size-24 items-center justify-center">
							{view.kind === "verifying" ? (
								<>
									<span
										aria-hidden
										className="border-primary/40 absolute inset-4 animate-ping rounded-full border-2 [animation-duration:1.8s] motion-reduce:hidden"
									/>
									<span
										aria-hidden
										className="border-primary/40 absolute inset-4 animate-ping rounded-full border-2 [animation-delay:0.9s] [animation-duration:1.8s] motion-reduce:hidden"
									/>
								</>
							) : null}
							{view.kind === "success" ? (
								// One-shot: expands and fades once between 200 and 800 ms of the 900 ms hold, then
								// stays faded (fill-mode forwards). Reduced motion shows the same ring, static.
								<span
									aria-hidden
									data-testid="location-success-ring"
									className="absolute inset-4 animate-ping rounded-full border-2 border-green-600/50 [animation-delay:200ms] [animation-duration:600ms] [animation-fill-mode:forwards] [animation-iteration-count:1] motion-reduce:animate-none"
								/>
							) : null}
							<div
								className={cn(
									"relative flex size-16 items-center justify-center rounded-full",
									toneClasses[tone],
									view.kind !== "verifying" && "animate-in fade-in motion-reduce:animate-none"
								)}
							>
								<HugeiconsIcon icon={icon} aria-hidden className="size-8" strokeWidth={2} />
							</div>
						</div>
					</div>

					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-5 text-center">
						<div
							ref={headingRef}
							tabIndex={-1}
							role={blocked ? "alert" : undefined}
							className="flex flex-col gap-2 outline-none"
						>
							<DialogTitle className="text-xl leading-snug font-semibold">
								{content.title}
							</DialogTitle>
							<DialogDescription className="text-sm">{content.body}</DialogDescription>
						</div>

						{view.kind === "verifying" ? <ProgressStrip view={view} /> : null}

						{content.status ? (
							<p role="status" aria-live="polite" aria-atomic className="text-sm font-medium">
								{content.srStatusPrefix ? (
									<span className="sr-only">{content.srStatusPrefix} </span>
								) : null}
								{content.status}
							</p>
						) : null}

						{content.hint ? (
							<p className="text-muted-foreground text-xs leading-relaxed">{content.hint}</p>
						) : null}

						{showHelp ? (
							<Tabs key={browser} defaultValue={browser} className="text-left">
								<TabsList className="h-auto w-full justify-start overflow-x-auto">
									{BROWSERS.map(value => (
										<TabsTrigger key={value} value={value} className="min-w-fit">
											{uploadLocationBrowserLabels[value]}
										</TabsTrigger>
									))}
								</TabsList>
								{BROWSERS.map(value => (
									<TabsContent key={value} value={value}>
										<ol className="text-muted-foreground list-decimal space-y-1.5 pl-5 text-xs leading-relaxed">
											{uploadLocationBrowserSteps[value].map(step => (
												<li key={step}>{step}</li>
											))}
										</ol>
									</TabsContent>
								))}
							</Tabs>
						) : null}
					</div>

					{showEnableControl ? (
						<DialogFooter className="m-0 w-full justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-center">
							<BrowserLocationEnable
								onPosition={onEnableLocation}
								onDenied={onEnableLocationDenied}
							/>
						</DialogFooter>
					) : null}
					{showSoftContinue ? (
						<DialogFooter className="m-0 w-full flex-col gap-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-col">
							<Button
								data-gate-focus="continue"
								onClick={onContinueOutsidePh}
								className="h-11 w-full sm:h-9"
							>
								{UPLOAD_LOCATION_GATE_CONTINUE_LABEL}
							</Button>
							<Button
								data-gate-focus="retry"
								variant="outline"
								onClick={onRetry}
								className="h-11 w-full sm:h-9"
							>
								{UPLOAD_LOCATION_GATE_RETRY_LABEL}
							</Button>
						</DialogFooter>
					) : null}
					{showRetry ? (
						<DialogFooter className="m-0 w-full flex-col gap-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-col">
							<Button data-gate-focus="retry" onClick={onRetry} className="h-11 w-full sm:h-9">
								{UPLOAD_LOCATION_GATE_RETRY_LABEL}
							</Button>
						</DialogFooter>
					) : null}
				</div>
			</DialogContent>
		</Dialog>
	)
}
