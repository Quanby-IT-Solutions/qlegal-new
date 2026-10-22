"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { createPortal } from "react-dom"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import {
	getIenLiveDemoSnapshot,
	getSessionDemoPhase,
	isSessionDemoActive,
	isSessionDemoOnQuicksign,
	subscribeIenLiveDemo,
	type SessionDemoPhase,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { IEN_LIVE_ENP_SESSION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { IenDemoPreviewBadge } from "./ien-demo-preview-badge"

const PHASE_ORDER: SessionDemoPhase[] = [
	"approved",
	"initiate",
	"plot_panel",
	"witnesses",
	"plot_signature",
	"plot_confirm",
	"send_links",
	"signing_links",
	"enp_sign",
	"presence",
	"notarized",
	"enb",
]

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

function phaseAtLeast(current: SessionDemoPhase, min: SessionDemoPhase) {
	return PHASE_ORDER.indexOf(current) >= PHASE_ORDER.indexOf(min)
}

function DemoPlotConfirmDialog({ open }: { open: boolean }) {
	const [mounted, setMounted] = React.useState(false)

	React.useEffect(() => {
		setMounted(true)
	}, [])

	if (!mounted || !open) return null

	return createPortal(
		<>
			<div
				className="pointer-events-none fixed inset-0 z-[1200] bg-black/50 supports-backdrop-filter:backdrop-blur-xs"
				aria-hidden
			/>
			<div
				role="dialog"
				aria-modal
				aria-labelledby="ien-demo-plot-confirm-title"
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 text-sm ring-1"
			>
				<h2 id="ien-demo-plot-confirm-title" className="text-sm font-medium">
					Confirm signature plotting
				</h2>
				<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
					Did you finish plotting signatures for{" "}
					<strong>{ienLiveDemo.files[0]?.fileName ?? ienLiveDemo.upload.fileName}</strong>?
					<br />
					<br />
					Choose <strong>Yes</strong> only if signature and date fields are placed for each signer.
				</p>
				<div className="mt-6 flex justify-end gap-2">
					<Button type="button" variant="outline" size="sm" className="text-xs" tabIndex={-1}>
						No
					</Button>
					<Button
						type="button"
						id={tourAnchors.ienPlotConfirmYes}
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

function DemoPresenceGate() {
	return (
		<Card id={tourAnchors.ienPresenceGate} className="mx-auto w-full max-w-2xl">
			<CardHeader>
				<CardTitle className="text-base">Verify before signing</CardTitle>
				<CardDescription className="text-xs">
					Complete identity liveness and location verification before signing as notary (ENP).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div id={tourAnchors.ienLivenessCheck} className="space-y-2 rounded-lg border p-4">
					<div className="flex items-center justify-between gap-2">
						<p className="text-sm font-medium">Identity liveness</p>
						<Badge variant="outline" className="text-[0.625rem]">
							Liveness
						</Badge>
					</div>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Quick face scan to confirm you are present before signing.
					</p>
					<Button type="button" size="sm" tabIndex={-1}>
						Run liveness check
					</Button>
				</div>

				<div id={tourAnchors.ienLocationCheck} className="space-y-2 rounded-lg border p-4">
					<p className="text-sm font-medium">Confirm your location</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Allow location access so we can verify you are at the notarization session.
					</p>
					<Button type="button" size="sm" variant="outline" tabIndex={-1}>
						Share location
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}

function DemoEnbSection() {
	const { session } = ienLiveDemo

	return (
		<Card id={tourAnchors.ienEnbSection} className="mx-auto w-full max-w-2xl">
			<CardHeader className="space-y-2">
				<div className="flex items-center gap-2">
					<HugeiconsIcon
						icon={Loading03Icon}
						className="text-primary size-4 animate-spin"
						strokeWidth={2}
					/>
					<CardTitle className="text-base">Notarial book (ENB)</CardTitle>
				</div>
				<CardDescription className="text-xs leading-relaxed">
					ENB signing in progress (0/1 principals signed). Principals can sign the electronic
					notarial book as they finish the document.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<Button type="button" size="sm" className="w-full sm:w-auto" tabIndex={-1}>
					ENB signing (0/1)
				</Button>

				<div className="space-y-3 rounded-lg border p-3">
					<p className="text-xs font-medium">Principal: {session.principalName}</p>
					<EnbPrincipalHandoffPanel
						signUrl={session.enbSigningLink}
						principalLabel={session.principalName}
						qrLabel={`QR code for ${session.principalName} to sign the notarial book`}
						compact
					/>
					<p className="text-muted-foreground text-[0.6875rem]">
						Principal signs the notarial book first.
					</p>
				</div>

				<div className="flex items-center justify-between gap-2 border-t pt-4">
					<Button type="button" variant="outline" size="sm" tabIndex={-1}>
						Exit
					</Button>
					<Button type="button" size="sm" tabIndex={-1}>
						Done
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}

interface DemoDocumentCardProps {
	documentIndex: number
	fileName: string
	phase: SessionDemoPhase
	isPrimary: boolean
}

function DemoDocumentCard({ documentIndex, fileName, phase, isPrimary }: DemoDocumentCardProps) {
	const { session } = ienLiveDemo
	const principalLabel = session.principalName

	const showWitnessSlot = isPrimary && phaseAtLeast(phase, "plot_signature")
	const plotDone = isPrimary && phaseAtLeast(phase, "plot_confirm")
	const linksSent = isPrimary && phaseAtLeast(phase, "signing_links")
	const showEnpSign = isPrimary && phaseAtLeast(phase, "enp_sign")
	const showNotarized = isPrimary && phaseAtLeast(phase, "notarized")

	return (
		<div
			className={cn(
				"space-y-3 rounded-lg border p-3",
				linksSent && "border-emerald-500/30 bg-emerald-500/5"
			)}
		>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0 space-y-1">
					<p className="text-sm leading-snug font-medium">
						Document {documentIndex}
						<span className="text-muted-foreground font-normal"> · </span>
						{fileName}
					</p>
					<p className="text-muted-foreground text-[0.6875rem] leading-snug">
						Principal: {principalLabel} ({session.principalEmail})
					</p>
				</div>
				<div className="flex flex-wrap gap-1.5">
					{plotDone ? (
						<Badge variant="secondary" className="text-[0.625rem] font-normal">
							Plotted
						</Badge>
					) : null}
					{linksSent ? (
						<Badge className="gap-1 text-[0.625rem] font-normal">
							<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
							Links sent
						</Badge>
					) : null}
				</div>
			</div>

			<div
				id={isPrimary ? tourAnchors.ienAddWitnesses : undefined}
				className="space-y-2 rounded-md border border-dashed p-2.5"
			>
				<p className="text-xs font-medium">Signers for this document</p>
				<div className="space-y-2">
					<p className="text-muted-foreground text-[0.6875rem] leading-snug">
						4 signers from your quote — 1 ENP, 2 clients, 1 witness.
					</p>
					<div className="bg-muted/20 space-y-1 rounded-md border border-dashed p-2.5">
						<p className="text-[0.6875rem] font-medium">ENP (you)</p>
						<p className="text-muted-foreground text-[0.625rem]">
							From your session — not editable here.
						</p>
					</div>
					<div className="bg-muted/20 space-y-1 rounded-md border border-dashed p-2.5">
						<p className="text-[0.6875rem] font-medium">Client 1 (review principal)</p>
						<p className="text-muted-foreground text-[0.625rem]">
							From the review request — not editable here.
						</p>
					</div>
					{showWitnessSlot ? (
						<div className="bg-muted/30 space-y-2 rounded-md border p-2.5">
							<p className="text-[0.6875rem] font-medium">Additional client 1</p>
							<div className="grid gap-2 sm:grid-cols-2">
								<div className="space-y-1">
									<Label className="text-[0.6875rem]">Email</Label>
									<Input
										readOnly
										tabIndex={-1}
										value="client2@example.com"
										className="h-8 text-xs"
									/>
								</div>
								<div className="space-y-1">
									<Label className="text-[0.6875rem]">First name</Label>
									<Input readOnly tabIndex={-1} value="Juan" className="h-8 text-xs" />
								</div>
							</div>
						</div>
					) : null}
					{showWitnessSlot ? (
						<div className="bg-muted/30 space-y-2 rounded-md border p-2.5">
							<p className="text-[0.6875rem] font-medium">Witness 1</p>
							<div className="grid gap-2 sm:grid-cols-2">
								<div className="space-y-1">
									<Label className="text-[0.6875rem]">Email</Label>
									<Input
										readOnly
										tabIndex={-1}
										value="witness@example.com"
										className="h-8 text-xs"
									/>
								</div>
								<div className="space-y-1">
									<Label className="text-[0.6875rem]">First name</Label>
									<Input readOnly tabIndex={-1} value="Maria" className="h-8 text-xs" />
								</div>
							</div>
						</div>
					) : null}
					<Button type="button" size="sm" variant="outline" tabIndex={-1}>
						Save signers
					</Button>
				</div>
			</div>

			{!plotDone || !linksSent ? (
				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
					{!plotDone ? (
						<Button
							type="button"
							id={isPrimary ? tourAnchors.ienPlotSignature : undefined}
							size="sm"
							variant="default"
							className="sm:flex-1"
							tabIndex={-1}
						>
							Plot signature
						</Button>
					) : null}
					{!linksSent ? (
						<Button
							type="button"
							id={isPrimary ? tourAnchors.ienSendSignLinks : undefined}
							size="sm"
							variant="default"
							className="sm:flex-1"
							disabled={isPrimary ? !plotDone : true}
							tabIndex={-1}
						>
							Send sign links
						</Button>
					) : null}
				</div>
			) : null}

			{linksSent ? (
				<div className="space-y-2.5 border-t pt-3">
					<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
						Signing links for this document
					</p>
					<div className="space-y-1.5">
						<p className="text-xs font-medium">Principal: {principalLabel}</p>
						<div id={isPrimary ? tourAnchors.ienPrincipalSigningQr : undefined}>
							<EnbPrincipalHandoffPanel
								signUrl={session.signingLink}
								principalLabel={principalLabel}
								qrLabel={`QR code for ${principalLabel} to sign the document`}
								compact
							/>
						</div>
					</div>
					{showEnpSign ? (
						<div id={tourAnchors.ienEnpSign} className="space-y-1.5 border-t pt-3">
							<p className="text-xs font-medium">ENP (notary)</p>
							<div className="flex flex-col gap-2 sm:flex-row">
								<Button type="button" size="sm" className="sm:flex-1" tabIndex={-1}>
									Sign as notary (ENP)
								</Button>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="sm:w-auto"
									tabIndex={-1}
								>
									Copy link
								</Button>
							</div>
							<p className="text-muted-foreground text-[0.6875rem] leading-snug">
								Principal and witnesses have finished. You can now sign as ENP to apply the seal and
								certificate.
							</p>
						</div>
					) : (
						<p className="text-muted-foreground text-[0.6875rem] leading-snug">
							Principal signs first, then witnesses (if any), then you as ENP. Each signer also
							receives their link by email.
						</p>
					)}
				</div>
			) : null}

			{showNotarized ? (
				<div
					id={tourAnchors.ienNotarizedActions}
					className="space-y-2 border-t border-green-500/20 pt-3"
				>
					<p className="text-xs font-medium text-green-700 dark:text-green-400">
						Sealed notarized PDF is ready — use View or Download.
					</p>
					<div className="flex flex-wrap gap-2">
						<Button type="button" size="sm" tabIndex={-1}>
							View
						</Button>
						<Button type="button" size="sm" variant="outline" tabIndex={-1}>
							Download
						</Button>
						<span className={buttonVariants({ size: "sm", variant: "outline" })}>
							Open notarial book
						</span>
					</div>
				</div>
			) : null}
		</div>
	)
}

export function IenSessionQuicksignDemo() {
	useIenLiveDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const phase = getSessionDemoPhase()
	const { session, upload, files } = ienLiveDemo

	if (!isSessionDemoActive() || !isSessionDemoOnQuicksign()) return null

	const showInitiate = phase === "initiate"
	const showDocumentsPanel = phaseAtLeast(phase, "plot_panel")
	const sessionComplete = phaseAtLeast(phase, "notarized")
	const sessionTitle = sessionComplete
		? "Congratulations!"
		: phaseAtLeast(phase, "enp_sign")
			? "Sign as ENP"
			: phaseAtLeast(phase, "send_links")
				? "Client Signing"
				: "Plot signature"
	const showEnb = phaseAtLeast(phase, "enb")
	const showPresence = phaseAtLeast(phase, "presence") && !showEnb
	const hidePlotPanel = showEnb
	const showPlotConfirm =
		phase === "plot_confirm" ||
		(isNextStepVisible && currentTour === IEN_LIVE_ENP_SESSION_TOUR && currentStep === 5)
	const linksSent = phaseAtLeast(phase, "signing_links")

	return (
		<div className="flex w-full flex-col items-center justify-start gap-6">
			<div className="w-full max-w-3xl">
				<IenDemoPreviewBadge />
			</div>

			{!hidePlotPanel ? (
				<nav
					id={tourAnchors.ienWizardProgress}
					aria-label="Wizard progress"
					className="mx-auto flex w-full max-w-3xl items-center justify-center gap-2"
				>
					<div className="flex items-center gap-1.5">
						<span className="bg-primary/10 text-primary ring-primary flex size-6 items-center justify-center rounded-full text-xs font-medium ring-1">
							1
						</span>
						<span className="hidden text-xs font-medium sm:inline">Plot signatures</span>
					</div>
					<div className="bg-border h-px flex-1" />
					<div className="flex items-center gap-1.5">
						<span className="bg-muted text-muted-foreground flex size-6 items-center justify-center rounded-full text-xs font-medium">
							2
						</span>
						<span className="text-muted-foreground hidden text-xs sm:inline">Send for signing</span>
					</div>
				</nav>
			) : null}

			{!hidePlotPanel ? (
				<Card
					id={tourAnchors.ienPlotPanel}
					className={cn("mx-auto w-full", showDocumentsPanel ? "max-w-2xl" : "max-w-lg")}
				>
					<CardHeader>
						<CardTitle>{sessionTitle}</CardTitle>
						{showDocumentsPanel && session.documentCount > 1 ? (
							<Badge variant="outline" className="mt-2 w-fit text-xs font-normal">
								{session.documentCount} documents
							</Badge>
						) : null}
						<CardDescription className="text-xs leading-relaxed">
							{sessionComplete ? (
								<>
									Your document is notarized. An email copy is sent to{" "}
									<strong>{session.principalEmail}</strong>.
								</>
							) : showDocumentsPanel ? (
								<>
									Signers match your quote — ENP and client are locked. Complete any witness slots,
									then plot fields and send signing links. Principal:{" "}
									<strong>{session.principalEmail}</strong>.
								</>
							) : (
								<>
									Place signature and date fields on <strong>{upload.fileName}</strong> for{" "}
									<strong>{session.principalEmail}</strong>, then continue to send signing links.
								</>
							)}
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{showInitiate ? (
							<div
								id={tourAnchors.ienInitiateSigning}
								className="flex flex-col gap-2 rounded-md border border-dashed p-3"
							>
								<p className="text-xs leading-relaxed">
									{session.documentCount > 1
										? "Creates and initiates every document in this review at once. After that, you can plot and send links for each document in any order."
										: "Create the signing project for this document before plotting signature fields."}
								</p>
								<Button type="button" size="sm" className="w-full sm:w-auto" tabIndex={-1}>
									Initiate Signing Process
								</Button>
							</div>
						) : null}

						{showDocumentsPanel ? (
							<div className="space-y-3">
								<p className="text-muted-foreground text-xs leading-relaxed">
									{session.documentCount > 1
										? `All ${session.documentCount} documents are ready. Review signers from your quote on each document, then plot fields and send links — work on them in any order.`
										: "Signers were set when you sent the quote. Complete any witness slots below, then plot and send signing links."}
								</p>
								<div className="max-h-[70vh] overflow-auto pr-1">
									<div className="mx-auto grid max-w-4xl grid-cols-1 gap-4">
										{files.map((file, index) => (
											<DemoDocumentCard
												key={file.fileName}
												documentIndex={index + 1}
												fileName={file.fileName}
												phase={phase}
												isPrimary={index === 0}
											/>
										))}
									</div>
								</div>
							</div>
						) : null}

						<div className="flex items-center justify-between gap-2 border-t pt-4">
							<Button type="button" variant="outline" size="sm" tabIndex={-1}>
								Exit
							</Button>
							{showDocumentsPanel ? (
								<Button type="button" size="sm" disabled={!linksSent} tabIndex={-1}>
									Done
								</Button>
							) : (
								<Button type="button" size="sm" disabled tabIndex={-1}>
									Continue to send links
								</Button>
							)}
						</div>
					</CardContent>
				</Card>
			) : null}

			{showPresence ? <DemoPresenceGate /> : null}
			{showEnb ? <DemoEnbSection /> : null}

			<DemoPlotConfirmDialog open={showPlotConfirm} />
		</div>
	)
}
