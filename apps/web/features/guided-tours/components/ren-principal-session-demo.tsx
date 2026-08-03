"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"
import { createPortal } from "react-dom"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"
import {
	getIenLiveDemoSnapshot,
	getRenPrincipalSessionDemoStep,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import {
	REN_LIVE_PRINCIPAL_SESSION_TOUR,
	REN_PRINCIPAL_JOIN_STEP,
	REN_PRINCIPAL_LOBBY_FIRST_STEP,
	REN_PRINCIPAL_MEETING_FIRST_STEP,
	REN_PRINCIPAL_SIGN_BOOK_DIALOG_STEP,
	REN_PRINCIPAL_SIGN_CONFIRM_STEP,
	tourAnchors,
} from "@/features/guided-tours/lib/tour-ids"

const REN = {
	clientName: ienLiveDemo.upload.clientName,
	enpName: ienLiveDemo.upload.enpName,
	title: ienLiveDemo.upload.title,
	fileName: ienLiveDemo.upload.fileName,
	fileSizeLabel: ienLiveDemo.upload.fileSizeLabel,
	scheduledLabel: "Jul 13, 2026 · 10:00 AM",
	location: "1452 Taft Ave, Manila, 1000 Metro Manila, Philippines",
	feePhp: 100,
	principalEmail: ienLiveDemo.session.principalEmail,
	enpEmail: "mavismontesor@gmail.com",
} as const

function usePrincipalRenDemo() {
	return React.useSyncExternalStore(
		subscribeIenLiveDemo,
		getIenLiveDemoSnapshot,
		() => "" as string
	)
}

/* --------------------------------- screens -------------------------------- */

function BookNotarizationScreen() {
	return (
		<div className="mx-auto w-full max-w-3xl space-y-4">
			<div className="space-y-1">
				<h1 className="text-xl font-semibold tracking-tight">Book Appointment</h1>
				<p className="text-muted-foreground text-sm">
					Your uploaded documents and their notarization status appear here.
				</p>
			</div>

			<Card>
				<CardContent className="space-y-3 py-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div className="min-w-0 space-y-1">
							<div className="flex items-center gap-2">
								<p className="text-base font-semibold">{REN.title}</p>
								<Badge className="bg-primary text-primary-foreground hover:bg-primary/90 border-transparent">
									Scheduled
								</Badge>
							</div>
							<p className="text-muted-foreground text-xs">
								To {REN.enpName} · Jul 11, 2026, 12:28 PM · Remote (Online) · ₱{REN.feePhp} accepted
							</p>
						</div>
						<Button id={tourAnchors.renPrincipalGoToAppts} tabIndex={-1}>
							Go to Appointments
						</Button>
					</div>

					<div className="bg-muted/40 rounded-lg border p-3">
						<p className="text-sm font-medium">Your REN meeting is scheduled</p>
						<p className="text-muted-foreground text-xs">Check Appointments for the session time</p>
					</div>

					<div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
						<div className="min-w-0">
							<p className="truncate text-sm font-medium">{REN.fileName}</p>
							<p className="text-muted-foreground text-xs">
								{REN.fileSizeLabel} · Acknowledgment · ₱{REN.feePhp}
							</p>
						</div>
						<div className="text-muted-foreground flex items-center gap-3 text-xs" aria-hidden>
							<span>👁</span>
							<span>⬇</span>
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

function AppointmentsScreen() {
	return (
		<div className="mx-auto w-full max-w-3xl space-y-4">
			<div className="space-y-1">
				<h1 className="text-xl font-semibold tracking-tight">Appointments</h1>
				<p className="text-muted-foreground text-sm">
					The notary has opened your remote (REN) session — join the encrypted meeting to begin.
				</p>
			</div>

			<Card id={tourAnchors.renPrincipalApptCard}>
				<CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
					<div className="min-w-0 space-y-1">
						<p className="text-base font-semibold">{REN.enpName}</p>
						<p className="text-muted-foreground text-sm">{REN.title} · Remote</p>
						<p className="text-muted-foreground text-xs">{REN.scheduledLabel}</p>
					</div>
					<div className="flex items-center gap-2">
						<Badge className="bg-primary text-primary-foreground hover:bg-primary/90 border-transparent">
							In Session
						</Badge>
						<Button id={tourAnchors.renPrincipalJoinBtn} tabIndex={-1}>
							Join meeting
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

function LobbyReadinessStep({ label, done }: { label: string; done?: boolean }) {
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
			<div className="text-muted-foreground text-xs">← Appointments</div>
			<header className="space-y-1">
				<h1 className="text-xl font-semibold tracking-tight">Session lobby</h1>
				<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
					Confirm each step below before opening the encrypted meeting room.
				</p>
			</header>

			<div className="grid gap-4 md:grid-cols-2">
				<Card className="h-full">
					<CardContent className="space-y-1.5 py-4">
						<p className="text-sm font-semibold">Title</p>
						<p className="text-muted-foreground text-xs">Subject of this booking.</p>
						<p className="pt-1 text-base font-semibold">{REN.title}</p>
					</CardContent>
				</Card>

				<Card className="h-full">
					<CardContent className="space-y-3 py-4">
						<div>
							<p className="text-sm font-semibold">Participants</p>
							<p className="text-muted-foreground text-xs">Parties joining this booking.</p>
						</div>
						<div className="grid gap-2 sm:grid-cols-2">
							<div className="bg-muted/40 rounded-md px-3 py-2">
								<p className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
									Client
								</p>
								<p className="truncate text-sm font-medium">{REN.clientName}</p>
							</div>
							<div className="bg-muted/40 rounded-md px-3 py-2">
								<p className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
									Electronic Notary Public
								</p>
								<p className="truncate text-sm font-medium">{REN.enpName}</p>
							</div>
						</div>
					</CardContent>
				</Card>
			</div>

			<div id={tourAnchors.renPrincipalLobbyChecks} className="grid gap-4 md:grid-cols-2">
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
					<div>
						<p className="text-sm font-semibold">Ready to join</p>
						<p className="text-muted-foreground text-xs">
							Complete verification, then enter the encrypted meeting room.
						</p>
					</div>
					<div className="grid gap-2 sm:grid-cols-3">
						<LobbyReadinessStep label="Identity liveness" done />
						<LobbyReadinessStep label="Location verified" done />
						<LobbyReadinessStep label="Session open" done />
					</div>
					<Button
						id={tourAnchors.renPrincipalEnterBtn}
						size="lg"
						className="min-w-[12rem]"
						tabIndex={-1}
					>
						Enter encrypted meeting
					</Button>
				</CardContent>
			</Card>
		</div>
	)
}

function VideoTile({ name }: { name: string }) {
	return (
		<div className="relative flex min-h-[15rem] items-end justify-center overflow-hidden rounded-md bg-neutral-800">
			<div className="mb-[-2.5rem] flex flex-col items-center">
				<div className="size-24 rounded-full bg-neutral-600/90" />
				<div className="mt-3 h-32 w-52 rounded-t-[999px] bg-neutral-600/90" />
			</div>
			<span className="absolute bottom-2 left-2 flex items-center gap-1 text-xs text-white/90">
				<span aria-hidden>🎤</span>
				{name}
			</span>
		</div>
	)
}

function MediaControls() {
	return (
		<div className="flex items-center justify-center gap-2">
			<div className="flex items-center overflow-hidden rounded-full bg-neutral-900 text-white">
				<span className="flex size-9 items-center justify-center text-sm" aria-hidden>
					🎤
				</span>
				<span className="border-l border-white/15 px-1.5 text-[10px] text-white/70" aria-hidden>
					▾
				</span>
			</div>
			<div className="flex items-center overflow-hidden rounded-full bg-neutral-900 text-white">
				<span className="flex size-9 items-center justify-center text-sm" aria-hidden>
					🎥
				</span>
				<span className="border-l border-white/15 px-1.5 text-[10px] text-white/70" aria-hidden>
					▾
				</span>
			</div>
			<span
				className="flex size-9 items-center justify-center rounded-full bg-neutral-900 text-sm text-white"
				aria-hidden
			>
				🖥
			</span>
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
				<Badge className="bg-primary text-primary-foreground hover:bg-primary/90 border-transparent text-[10px]">
					Current
				</Badge>
			) : (
				<span className="text-muted-foreground text-[10px]">Waiting</span>
			)}
		</div>
	)
}

function MeetingDocsPanel({ step }: { step: number }) {
	const signed = step >= REN_PRINCIPAL_SIGN_CONFIRM_STEP

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex items-center gap-4 border-b pb-2 text-xs font-medium">
				<span className="text-muted-foreground">Participants</span>
				<span className="text-muted-foreground">Chat</span>
				<span className="text-foreground border-primary border-b-2 pb-2">Docs</span>
				<span className="text-muted-foreground">Recordings</span>
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pt-3">
				<div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-400">
					Payment received — uploads are locked for this session.
				</div>

				<div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-medium">
					Signing flow (3 steps)
					<span className="text-muted-foreground" aria-hidden>
						▾
					</span>
				</div>

				<div className="space-y-3 rounded-md border p-3">
					<div className="min-w-0">
						<p className="text-sm leading-snug font-semibold break-words">{REN.fileName}</p>
						<p className="text-muted-foreground text-xs">
							{REN.title} · {REN.fileSizeLabel} · PDF
						</p>
					</div>

					<p className="text-xs">Fee: ₱{REN.feePhp}</p>

					<div className="flex flex-wrap items-center gap-2">
						<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
							View
						</Button>
						<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
							Download
						</Button>
					</div>

					<div className="space-y-2 rounded-md border p-2.5">
						<p className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
							Signers
						</p>
						<DemoDocSigner
							name={REN.clientName}
							order={1}
							role="Principal"
							status={signed ? "signed" : "current"}
						/>
						<DemoDocSigner
							name={REN.enpName}
							order={2}
							role="Notary"
							status={signed ? "current" : "waiting"}
						/>
					</div>

					{signed ? (
						<p className="text-xs font-medium text-blue-600 dark:text-blue-400">
							You signed — waiting on others.
						</p>
					) : (
						<>
							<p className="text-primary text-xs font-medium">Your turn to sign.</p>
							<Button
								id={tourAnchors.renPrincipalSignBtn}
								size="sm"
								className="h-9 w-full text-xs"
								tabIndex={-1}
							>
								Sign Document
							</Button>
						</>
					)}
				</div>
			</div>

			<div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
				<div className="text-[11px]">
					<span className="text-muted-foreground font-semibold tracking-wide uppercase">
						Session charges
					</span>{" "}
					<span className="font-medium">₱121 · Paid</span>
				</div>
				<div className="flex items-center gap-1.5">
					<Button size="sm" variant="outline" className="h-7 text-[11px]" tabIndex={-1}>
						CSV
					</Button>
					<Button size="sm" variant="outline" className="h-7 text-[11px]" tabIndex={-1}>
						PDF
					</Button>
				</div>
			</div>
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
					<Badge className="bg-primary text-primary-foreground hover:bg-primary/90 border-transparent text-[10px]">
						Principal
					</Badge>
					<span className="text-muted-foreground text-xs">{REN.clientName}</span>
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					<Button
						id={tourAnchors.renPrincipalSignBookBtn}
						size="sm"
						className="h-8 text-xs"
						tabIndex={-1}
					>
						Sign notarial book
					</Button>
					<Button size="sm" variant="outline" className="h-8 text-xs" tabIndex={-1}>
						Leave meeting
					</Button>
				</div>
			</div>

			<div className="bg-muted/30 text-muted-foreground rounded-md border px-3 py-1.5 text-[11px]">
				Note: A stable internet speed of at least 2 Mbps and HD (1280×720) video is recommended for
				a smooth session and video recording.
			</div>

			<div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
				<div className="flex min-h-0 flex-col gap-2">
					<div className="relative min-h-0 flex-1 rounded-lg bg-black p-3">
						<span className="absolute top-3 left-3 z-10 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/70">
							Conference view
						</span>
						<span className="absolute top-3 right-3 z-10 rounded-full bg-red-500/90 px-2 py-0.5 text-[11px] font-medium text-white">
							Time left 00:00
						</span>
						<div className="grid h-full grid-cols-2 gap-3 pt-8">
							<VideoTile name={REN.clientName} />
							<VideoTile name={REN.enpName} />
						</div>
					</div>
					<div className="flex items-center justify-between">
						<span className="text-muted-foreground text-[11px]">x1</span>
						<MediaControls />
						<span className="w-6" aria-hidden />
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

function DemoSignConfirmDialog() {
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
				aria-labelledby="ren-principal-sign-confirm-title"
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 text-sm ring-1"
			>
				<h2 id="ren-principal-sign-confirm-title" className="text-sm font-medium">
					Confirm document signing
				</h2>
				<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
					Did you finish signing <strong>{REN.fileName}</strong> in DocOnChain?
					<br />
					<br />
					Choose <strong>Yes</strong> only if you completed your signature on the document.
				</p>
				<div className="mt-6 flex justify-end gap-2">
					<Button type="button" variant="outline" size="sm" className="text-xs" tabIndex={-1}>
						No
					</Button>
					<Button
						id={tourAnchors.renPrincipalSignConfirmYes}
						type="button"
						size="sm"
						className="text-xs"
						tabIndex={-1}
					>
						Yes, I signed
					</Button>
				</div>
			</div>
		</>,
		document.body
	)
}

function SignBookEntryMeta({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0 space-y-0.5">
			<p className="text-muted-foreground text-[11px]">{label}</p>
			<p className="truncate text-sm font-medium">{value}</p>
		</div>
	)
}

/** Electronic Notarial Book (ENB) entry — acknowledge + draw signature. */
function DemoSignBookDialog() {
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
				id={tourAnchors.renPrincipalSignBookEntry}
				role="dialog"
				aria-modal
				aria-label="Sign notarial book entry"
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-4 left-1/2 z-[1200] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl p-5 text-sm ring-1 sm:max-w-3xl"
			>
				<div className="space-y-1">
					<h2 className="text-base font-semibold">Sign notarial book entry</h2>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Rule §4 requires each principal to electronically sign the ENB entry before the session
						ends. Read the acknowledgment, then draw your signature.
					</p>
				</div>

				<div className="bg-muted/40 mt-4 grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
					<SignBookEntryMeta label="Entry no." value="307-225-07-2026" />
					<SignBookEntryMeta label="Document" value={REN.title} />
					<SignBookEntryMeta label="Signer (Principal)" value={REN.clientName} />
				</div>

				<div className="mt-4 grid gap-4 md:grid-cols-2">
					<div className="space-y-2 rounded-lg border p-3">
						<div>
							<p className="text-sm font-medium">Notarial acknowledgment (Principal)</p>
							<p className="text-muted-foreground text-xs">
								Document: <span className="font-medium">{REN.title}</span>
							</p>
						</div>
						<p className="text-muted-foreground text-[11px] leading-relaxed">
							Before proceeding, read the statement below and confirm your acknowledgment.
						</p>
						<div className="text-muted-foreground max-h-24 overflow-y-auto rounded-md border p-2.5 text-[11px] leading-relaxed">
							By proceeding, I certify that I have reviewed the electronic document, that the
							electronic signature affixed by me was voluntarily applied through the Electronic
							Notarization Facility (ENF), and that it was affixed for the purposes stated in the
							document. I further confirm that the electronic document presented for notarization is
							the same document that I executed, acknowledged, or witnessed, as applicable, and that
							all statements made herein are true and correct. I likewise confirm that, at the time
							of the electronic notarial act, I was physically located within the Philippines or,
							where authorized by applicable rules, within a Philippine Embassy, Consular Office, or
							the Office of a Philippine Honorary Consul abroad.
						</div>
						<label className="border-primary/40 bg-primary/5 flex items-center gap-2.5 rounded-md border px-3 py-2.5">
							<Checkbox checked tabIndex={-1} />
							<span className="text-xs font-medium">
								I have read and acknowledge the foregoing statement.
							</span>
						</label>
					</div>

					<div className="space-y-2">
						<p className="text-muted-foreground text-xs">Draw your signature below</p>
						<div className="flex h-32 items-center justify-center overflow-hidden rounded-lg bg-black">
							<svg viewBox="0 0 320 140" className="h-full w-full" aria-hidden>
								<path
									d="M70 96 C84 40 92 44 96 92 C100 128 104 118 118 74 C126 50 134 74 150 82 C176 96 210 84 250 78"
									fill="none"
									stroke="white"
									strokeWidth="3"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
						</div>
						<div className="flex justify-end">
							<span className="text-muted-foreground text-xs">Clear signature</span>
						</div>
					</div>
				</div>

				<div className="mt-5 flex items-center justify-end gap-2">
					<Button type="button" variant="outline" size="sm" className="text-xs" tabIndex={-1}>
						Later
					</Button>
					<Button
						id={tourAnchors.renPrincipalSignEntryBtn}
						type="button"
						size="sm"
						className="text-xs"
						tabIndex={-1}
					>
						Sign entry
					</Button>
				</div>
			</div>
		</>,
		document.body
	)
}

/* ---------------------------------- root ---------------------------------- */

export function RenPrincipalSessionDemo() {
	// Subscribe to the demo bridge (pre-renders the next screen before the tour
	// advances) AND to NextStep (guarantees a re-render on every step change).
	usePrincipalRenDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])

	const onTour = isNextStepVisible && currentTour === REN_LIVE_PRINCIPAL_SESSION_TOUR

	// Only render while the tour is on screen so the overlay never lingers on the
	// real appointments page after the tour completes, is skipped, or is dismissed.
	if (!mounted || !onTour) return null

	const bridgeStep = getRenPrincipalSessionDemoStep()
	const liveStep = typeof currentStep === "number" ? currentStep : 0
	const step = Math.max(bridgeStep, liveStep)
	const isAppointments = step === REN_PRINCIPAL_JOIN_STEP
	const isLobby = step >= REN_PRINCIPAL_LOBBY_FIRST_STEP && step < REN_PRINCIPAL_MEETING_FIRST_STEP
	const isMeeting = step >= REN_PRINCIPAL_MEETING_FIRST_STEP
	const showSignConfirm = step === REN_PRINCIPAL_SIGN_CONFIRM_STEP
	const showSignBook = step >= REN_PRINCIPAL_SIGN_BOOK_DIALOG_STEP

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
						Sample REN session (Principal) — nothing here is sent to the server or changes real
						appointments.
					</p>
				</div>
				{isMeeting ? (
					<MeetingScreen step={step} />
				) : isLobby ? (
					<LobbyScreen />
				) : isAppointments ? (
					<AppointmentsScreen />
				) : (
					<BookNotarizationScreen />
				)}
			</div>
			{showSignConfirm ? <DemoSignConfirmDialog /> : null}
			{showSignBook ? <DemoSignBookDialog /> : null}
		</>
	)
}
