"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"
import { createPortal } from "react-dom"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import {
	getIenLiveDemoSnapshot,
	getRenSessionDemoStep,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import {
	REN_LIVE_ENP_SESSION_TOUR,
	REN_SESSION_ASSIGN_ROLES_STEP,
	REN_SESSION_DOWNLOAD_STEP,
	REN_SESSION_END_SESSION_STEP,
	REN_SESSION_ENP_SIGN_STEP,
	REN_SESSION_MEETING_FIRST_STEP,
	REN_SESSION_PLOT_CONFIRM_STEP,
	REN_SESSION_PLOT_FIELDS_STEP,
	REN_SESSION_SELECT_SIGNERS_STEP,
	REN_SESSION_SIGNERS_DIALOG_FIRST_STEP,
	REN_SESSION_SIGNERS_DIALOG_LAST_STEP,
	REN_SESSION_SIGNING_ORDER_STEP,
	tourAnchors,
} from "@/features/guided-tours/lib/tour-ids"

const REN = {
	clientName: ienLiveDemo.upload.clientName,
	enpName: ienLiveDemo.upload.enpName,
	title: ienLiveDemo.upload.title,
	fileName: ienLiveDemo.upload.fileName,
	fileSizeLabel: ienLiveDemo.upload.fileSizeLabel,
	scheduledLabel: "2026-07-13 at 10:00",
	location: "1452 Taft Ave, Manila, 1000 Metro Manila, Philippines",
	feePhp: 100,
	principalEmail: ienLiveDemo.session.principalEmail,
	enpEmail: "mavismontesor@gmail.com",
} as const

function useRenSessionDemo() {
	return React.useSyncExternalStore(
		subscribeIenLiveDemo,
		getIenLiveDemoSnapshot,
		() => "" as string
	)
}

/* --------------------------------- screens -------------------------------- */

function AppointmentsScreen() {
	return (
		<div className="mx-auto w-full max-w-3xl space-y-4">
			<div className="space-y-1">
				<h1 className="text-xl font-semibold tracking-tight">Appointments</h1>
				<p className="text-muted-foreground text-sm">
					Your confirmed remote (REN) session is ready to start at its scheduled time.
				</p>
			</div>
			<Card id={tourAnchors.renApptCard} size="sm" className="w-full">
				<CardContent className="flex flex-col gap-2.5">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<div className="min-w-0 flex-1 space-y-0.5">
							<div className="flex flex-wrap items-center gap-2">
								<span className="truncate text-sm font-medium">{REN.clientName}</span>
								<Badge className="text-[10px]">Confirmed</Badge>
							</div>
							<p className="text-muted-foreground text-xs">
								{REN.title} · Remote (Online) · {REN.scheduledLabel}
							</p>
							<p className="text-muted-foreground line-clamp-1 text-xs">{REN.title}</p>
						</div>
						<div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
							<Button size="sm" variant="destructive" tabIndex={-1}>
								Cancel
							</Button>
							<Button id={tourAnchors.renStartMeetingBtn} size="sm" tabIndex={-1}>
								Start meeting
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

function LobbyReadinessStep({ label, done }: { label: string; done: boolean }) {
	return (
		<div
			className={cn(
				"flex items-center gap-2.5 rounded-lg border px-3 py-2.5",
				done ? "border-emerald-500/30 bg-emerald-500/5" : "bg-background/70"
			)}
		>
			<span
				className={cn(
					"size-2 shrink-0 rounded-full",
					done ? "bg-emerald-500" : "bg-muted-foreground/35"
				)}
				aria-hidden
			/>
			<span className="text-xs font-medium">{label}</span>
		</div>
	)
}

function LobbyScreen() {
	return (
		<div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
			<header className="space-y-1">
				<h1 className="text-xl font-semibold tracking-tight">Session lobby</h1>
				<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
					Confirm each step below before opening the encrypted meeting room.
				</p>
			</header>

			<div id={tourAnchors.renLobbyChecks} className="grid gap-4 md:grid-cols-2">
				<Card className="h-full">
					<CardContent className="space-y-2.5 py-4">
						<p className="text-base font-semibold">Identity liveness</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							Complete a quick selfie liveness check so we can confirm you are the signed-in account
							holder before the encrypted meeting opens.
						</p>
						<div className="flex items-center gap-2">
							<span className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
								Liveness
							</span>
							<Badge variant="outline" className="text-[10px]">
								Complete
							</Badge>
						</div>
						<Button size="sm" tabIndex={-1}>
							Re-run liveness check
						</Button>
						<p className="text-xs leading-relaxed text-emerald-600 dark:text-emerald-500">
							Liveness check complete for this booking. Confirm your location below to continue.
						</p>
					</CardContent>
				</Card>

				<Card className="h-full">
					<CardContent className="space-y-2.5 py-4">
						<p className="text-base font-semibold">Confirm your location</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							After identity liveness is complete, we check for VPN or proxy first. Only when your
							network is clear do we request GPS and verify you are in the Philippines.
						</p>
						<div className="flex items-start gap-2">
							<span className="mt-0.5 text-emerald-500" aria-hidden>
								✓
							</span>
							<div className="min-w-0">
								<p className="text-xs font-medium">Verified: {REN.location}</p>
								<p className="text-muted-foreground text-[11px]">{REN.location}</p>
							</div>
						</div>
					</CardContent>
				</Card>
			</div>

			<Card className="bg-muted/20">
				<CardContent className="space-y-4 py-4">
					<div className="grid gap-2 sm:grid-cols-3">
						<LobbyReadinessStep label="Identity liveness" done />
						<LobbyReadinessStep label="Location verified" done />
						<LobbyReadinessStep label="Session open" done />
					</div>
					<Button
						id={tourAnchors.renStartEncryptedBtn}
						size="lg"
						className="min-w-[12rem]"
						tabIndex={-1}
					>
						Start encrypted meeting
					</Button>
				</CardContent>
			</Card>
		</div>
	)
}

function DemoDocSigner({
	name,
	order,
	role,
	status,
}: {
	name: string
	order: number
	role: string
	status: "signed" | "current" | "waiting"
}) {
	return (
		<div className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-2">
			<div className="min-w-0">
				<p className="truncate text-xs font-medium">{name}</p>
				<p className="text-muted-foreground truncate text-[10px]">
					#{order} · {role}
				</p>
			</div>
			{status === "signed" ? (
				<Badge className="border-transparent bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
					Signed
				</Badge>
			) : status === "current" ? (
				<Badge className="border-transparent bg-primary text-[10px] text-primary-foreground hover:bg-primary/90">
					Current
				</Badge>
			) : (
				<span className="text-muted-foreground text-[10px]">Waiting</span>
			)}
		</div>
	)
}

function MeetingDocsPanel({ step }: { step: number }) {
	const showInitiate = step === REN_SESSION_MEETING_FIRST_STEP
	const showAddSigners = step >= 5 && step <= REN_SESSION_SIGNERS_DIALOG_LAST_STEP
	const showPlot = step === REN_SESSION_PLOT_FIELDS_STEP || step === REN_SESSION_PLOT_CONFIRM_STEP
	const showEnpSign = step === REN_SESSION_ENP_SIGN_STEP
	const showDownload = step >= REN_SESSION_DOWNLOAD_STEP
	const showSigners = showPlot || showEnpSign || showDownload

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			<div className="flex items-center gap-4 border-b pb-2 text-xs font-medium">
				<span className="text-muted-foreground">Participants</span>
				<span className="text-muted-foreground">Chat</span>
				<span className="text-foreground border-primary border-b-2 pb-2">Docs</span>
				<span className="text-muted-foreground">Recordings</span>
			</div>

			<Card data-size="sm" className="flex flex-col gap-3 py-3 shadow-sm">
				<CardContent className="flex flex-col gap-3 px-3 py-0">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="text-sm leading-snug font-semibold break-words">{REN.fileName}</p>
							<p className="text-muted-foreground text-xs">
								{REN.title} · {REN.fileSizeLabel} · PDF
							</p>
						</div>
						{showDownload ? null : <span className="text-destructive text-xs">Delete</span>}
					</div>

					{showDownload ? (
						<p className="text-xs">Fee: ₱{REN.feePhp}</p>
					) : (
						<div className="space-y-2 rounded-md border border-dashed p-2.5">
							<Label className="text-xs">Notarization fee (PHP)</Label>
							<div className="flex flex-wrap items-center gap-2">
								<Input
									readOnly
									value={REN.feePhp}
									className="h-8 max-w-[7.5rem] text-xs"
									tabIndex={-1}
								/>
								<Button size="sm" variant="secondary" className="h-8 text-xs" tabIndex={-1}>
									Save
								</Button>
							</div>
							<p className="text-muted-foreground text-[11px]">Saved: ₱{REN.feePhp}</p>
						</div>
					)}

					{showInitiate ? (
						<div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
							<p className="text-xs leading-relaxed">
								Create the signing project and assign signers.
							</p>
							<Button
								id={tourAnchors.renInitiateSigning}
								size="sm"
								className="w-full sm:w-auto"
								tabIndex={-1}
							>
								Initiate Signing Process
							</Button>
						</div>
					) : (
						<div
							id={showDownload ? tourAnchors.renDownloadDoc : undefined}
							className="flex flex-wrap items-center gap-2"
						>
							<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
								View
							</Button>
							<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
								Download
							</Button>
						</div>
					)}

					{showAddSigners ? (
						<Button
							id={tourAnchors.renAddSigners}
							variant="outline"
							size="sm"
							className="h-9 w-full text-xs"
							tabIndex={-1}
						>
							Add Signers
						</Button>
					) : null}

					{showSigners ? (
						<div className="space-y-2.5">
							<div className="space-y-1.5">
								<p className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
									Signers
								</p>
								<DemoDocSigner
									name={REN.clientName}
									order={1}
									role="Principal"
									status={showPlot ? "current" : "signed"}
								/>
								<DemoDocSigner
									name={REN.enpName}
									order={2}
									role="Notary"
									status={showDownload ? "signed" : showEnpSign ? "current" : "waiting"}
								/>
							</div>

							{showPlot ? (
								<>
									<p className="text-xs leading-relaxed font-medium text-amber-600 dark:text-amber-500">
										Plot signature fields before signers can sign.
									</p>
									<Button
										id={tourAnchors.renPlotFields}
										size="sm"
										className="h-9 w-full text-xs"
										tabIndex={-1}
									>
										Plot Signature Fields
									</Button>
								</>
							) : null}

							{showEnpSign ? (
								<>
									<p className="text-primary text-xs font-medium">Your turn to sign.</p>
									<Button
										id={tourAnchors.renEnpSignBtn}
										size="sm"
										className="h-9 w-full text-xs"
										tabIndex={-1}
									>
										Sign Document
									</Button>
								</>
							) : null}

							{showDownload ? (
								<p className="text-xs font-medium text-emerald-600 dark:text-emerald-500">
									Notarization complete — all signatures applied.
								</p>
							) : null}
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}

function EnpVideoTile({ name }: { name: string }) {
	return (
		<div className="relative flex min-h-[13rem] items-end justify-center overflow-hidden rounded-md bg-neutral-800">
			<div className="mb-[-2.5rem] flex flex-col items-center">
				<div className="size-20 rounded-full bg-neutral-600/90" />
				<div className="mt-3 h-28 w-44 rounded-t-[999px] bg-neutral-600/90" />
			</div>
			<span className="absolute bottom-2 left-2 flex items-center gap-1 text-xs text-white/90">
				<span aria-hidden>🎤</span>
				{name}
			</span>
		</div>
	)
}

function MeetingScreen({ step }: { step: number }) {
	return (
		<div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-3">
			<div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2">
				<div className="flex items-center gap-3">
					<span className="text-muted-foreground text-xs">← Appointments</span>
					<div className="leading-tight">
						<p className="text-sm font-semibold">Live session</p>
						<p className="text-muted-foreground text-[11px]">{REN.title}</p>
					</div>
					<Badge className="text-[10px]">ENP</Badge>
					<span className="text-muted-foreground text-xs">{REN.enpName}</span>
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					<Button size="sm" variant="secondary" className="h-8 text-xs" tabIndex={-1}>
						Invite guest
					</Button>
					<Button size="sm" variant="secondary" className="h-8 text-xs" tabIndex={-1}>
						Complete notarization
					</Button>
					<Button
						id={tourAnchors.renEndSession}
						size="sm"
						variant="outline"
						className="border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive h-8 text-xs"
						disabled={step < REN_SESSION_END_SESSION_STEP}
						tabIndex={-1}
					>
						End session
					</Button>
					<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
						Leave meeting
					</Button>
					<Button size="sm" className="h-8 text-xs" tabIndex={-1}>
						Record meeting
					</Button>
				</div>
			</div>

			<div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
				<div className="relative min-h-[16rem] rounded-lg bg-black p-3">
					<span className="absolute top-3 left-3 z-10 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/70">
						Conference view
					</span>
					<span className="absolute top-3 right-3 z-10 rounded-full bg-red-500/90 px-2 py-0.5 text-[11px] font-medium text-white">
						Time left 24:33
					</span>
					<div className="grid h-full grid-cols-2 gap-3 pt-8">
						<EnpVideoTile name={REN.enpName} />
						<EnpVideoTile name={REN.clientName} />
					</div>
				</div>
				<div className="bg-card flex min-h-0 flex-col rounded-lg border p-3">
					<MeetingDocsPanel step={step} />
				</div>
			</div>
		</div>
	)
}

/* --------------------------------- dialogs -------------------------------- */

function WizardHeader({ title, subtitle }: { title: string; subtitle: string }) {
	return (
		<div className="flex items-start justify-between gap-3">
			<div className="space-y-1">
				<h2 className="flex items-center gap-2 text-base font-semibold">
					<span aria-hidden>👥</span>
					{title}
				</h2>
				<p className="text-muted-foreground text-sm leading-relaxed">{subtitle}</p>
			</div>
			<span className="text-muted-foreground text-lg leading-none" aria-hidden>
				×
			</span>
		</div>
	)
}

function OrderChevrons() {
	return (
		<div className="text-muted-foreground flex flex-col leading-none" aria-hidden>
			<span className="text-xs">˄</span>
			<span className="text-xs">˅</span>
		</div>
	)
}

/** Add-signer wizard: Select Signers → Assign Roles → Set Signing Order. */
function DemoSignersWizardDialog({ step }: { step: number }) {
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])
	if (!mounted) return null

	const anchorId =
		step === REN_SESSION_ASSIGN_ROLES_STEP
			? tourAnchors.renAssignRoles
			: step === REN_SESSION_SIGNING_ORDER_STEP
				? tourAnchors.renSigningOrder
				: tourAnchors.renSelectSigners

	return createPortal(
		<>
			<div
				className="pointer-events-none fixed inset-0 z-[1200] bg-black/50 supports-backdrop-filter:backdrop-blur-xs"
				aria-hidden
			/>
			<div
				id={anchorId}
				role="dialog"
				aria-modal
				aria-label="Add signers"
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 text-sm ring-1 sm:max-w-xl"
			>
				{step === REN_SESSION_SELECT_SIGNERS_STEP ? (
					<>
						<WizardHeader title="Select Signers" subtitle="Choose who must sign this instrument." />
						<div className="mt-4 space-y-1 rounded-lg border p-2">
							<label className="flex items-center gap-3 rounded-md px-3 py-3">
								<Checkbox tabIndex={-1} />
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium">{REN.enpName}</p>
									<p className="text-muted-foreground truncate text-xs">{REN.enpEmail}</p>
								</div>
								<span className="text-muted-foreground text-xs">ENP</span>
							</label>
							<label className="bg-muted/60 flex items-center gap-3 rounded-md px-3 py-3">
								<Checkbox checked tabIndex={-1} />
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium">{REN.clientName}</p>
									<p className="text-muted-foreground truncate text-xs">{REN.principalEmail}</p>
								</div>
							</label>
						</div>
						<div className="mt-5 flex items-center justify-between gap-3">
							<Button type="button" variant="outline" tabIndex={-1}>
								Cancel
							</Button>
							<Button type="button" tabIndex={-1}>
								Next →
							</Button>
						</div>
					</>
				) : null}

				{step === REN_SESSION_ASSIGN_ROLES_STEP ? (
					<>
						<WizardHeader
							title="Assign Roles"
							subtitle="The ENP signs as notary and is excluded from this list. Assign Principal or Witness for everyone else."
						/>
						<div className="mt-4 rounded-lg border p-3">
							<div className="flex items-center justify-between gap-3 px-1 py-2">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">{REN.clientName}</p>
									<p className="text-muted-foreground truncate text-xs">{REN.principalEmail}</p>
								</div>
								<div className="bg-background flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs">
									principal
									<span className="text-muted-foreground" aria-hidden>
										⇅
									</span>
								</div>
							</div>
						</div>
						<div className="mt-5 flex items-center justify-between gap-3">
							<Button type="button" variant="outline" tabIndex={-1}>
								← Back
							</Button>
							<Button type="button" tabIndex={-1}>
								Next →
							</Button>
						</div>
					</>
				) : null}

				{step === REN_SESSION_SIGNING_ORDER_STEP ? (
					<>
						<WizardHeader
							title="Set Signing Order"
							subtitle="Order determines signing sequence. The notary always signs last."
						/>
						<div className="mt-4 space-y-3">
							<div className="flex items-center justify-between gap-3 rounded-lg border p-3">
								<div className="flex min-w-0 items-center gap-3">
									<span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
										1
									</span>
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{REN.clientName}</p>
										<p className="text-muted-foreground truncate text-xs">
											{REN.principalEmail} · principal
										</p>
									</div>
								</div>
								<OrderChevrons />
							</div>
							<div className="flex items-center justify-between gap-3 rounded-lg border p-3">
								<div className="flex min-w-0 items-center gap-3">
									<span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
										2
									</span>
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{REN.enpName}</p>
										<p className="text-muted-foreground truncate text-xs">
											{REN.enpEmail} · notary
										</p>
									</div>
								</div>
								<OrderChevrons />
							</div>
						</div>
						<div className="mt-5 flex items-center justify-between gap-2">
							<Button type="button" variant="outline" tabIndex={-1}>
								← Back
							</Button>
							<div className="flex items-center gap-2">
								<Button type="button" variant="outline" tabIndex={-1}>
									Cancel
								</Button>
								<Button type="button" tabIndex={-1}>
									Save
								</Button>
							</div>
						</div>
					</>
				) : null}
			</div>
		</>,
		document.body
	)
}

function DemoPlotConfirmDialog() {
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])
	if (!mounted) return null

	return createPortal(
		<>
			<div
				className="pointer-events-none fixed inset-0 z-[1200] bg-black/50 supports-backdrop-filter:backdrop-blur-xs"
				aria-hidden
			/>
			<div
				role="dialog"
				aria-modal
				aria-labelledby="ren-demo-plot-confirm-title"
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 text-sm ring-1"
			>
				<h2 id="ren-demo-plot-confirm-title" className="text-sm font-medium">
					Confirm signature plotting
				</h2>
				<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
					Did you finish plotting signatures for <strong>{REN.fileName}</strong>?
					<br />
					<br />
					Choose <strong>Yes</strong> only if signature and date fields are placed for each signer.
				</p>
				<div className="mt-6 flex justify-end gap-2">
					<Button type="button" variant="outline" size="sm" className="text-xs" tabIndex={-1}>
						No
					</Button>
					<Button
						id={tourAnchors.renPlotConfirmYes}
						type="button"
						size="sm"
						className="text-xs"
						tabIndex={-1}
					>
						Yes, I plotted
					</Button>
				</div>
			</div>
		</>,
		document.body
	)
}

/* ---------------------------------- root ---------------------------------- */

export function EnpRenSessionDemo() {
	// Subscribe to the demo bridge (pre-renders the next screen before the tour
	// advances) AND to NextStep (guarantees a re-render on every step change).
	useRenSessionDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])

	const onRenTour = isNextStepVisible && currentTour === REN_LIVE_ENP_SESSION_TOUR

	// Only render while the REN tour is actually on screen. Tying the overlay to
	// the live tour (not the bridge's active flag) ensures it never lingers on the
	// real appointments page after the tour completes, is skipped, or is dismissed.
	if (!mounted || !onRenTour) return null

	// The bridge step is set by prepareTourStep just before the tour advances, so
	// the target screen (and its anchor) exists when NextStep looks for it. Fall
	// back to the live tour step so the screen always matches the visible card.
	const bridgeStep = getRenSessionDemoStep()
	const liveStep = typeof currentStep === "number" ? currentStep : 0
	const step = Math.max(bridgeStep, liveStep)
	const isLobby = step >= 2 && step <= 3
	const isMeeting = step >= REN_SESSION_MEETING_FIRST_STEP
	const showSignersWizard =
		step >= REN_SESSION_SIGNERS_DIALOG_FIRST_STEP && step <= REN_SESSION_SIGNERS_DIALOG_LAST_STEP
	const showPlotConfirmDialog = step === REN_SESSION_PLOT_CONFIRM_STEP

	return (
		<>
			<div className="bg-background fixed inset-0 z-[1150] overflow-y-auto p-4 sm:p-6">
				<div className="mb-3 flex flex-wrap items-center gap-2">
					<Badge
						variant="outline"
						className="border-primary/40 text-[10px] tracking-wide uppercase"
					>
						Guide preview
					</Badge>
					<p className="text-muted-foreground text-xs">
						Sample REN session — nothing here is sent to the server or changes real appointments.
					</p>
				</div>
				{isMeeting ? (
					<MeetingScreen step={step} />
				) : isLobby ? (
					<LobbyScreen />
				) : (
					<AppointmentsScreen />
				)}
			</div>
			{showSignersWizard ? <DemoSignersWizardDialog step={step} /> : null}
			{showPlotConfirmDialog ? <DemoPlotConfirmDialog /> : null}
		</>
	)
}
