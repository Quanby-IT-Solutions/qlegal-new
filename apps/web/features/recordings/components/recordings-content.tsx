"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	Calendar03Icon,
	Clock01Icon,
	Download04Icon,
	MoreHorizontalCircle01Icon,
	PlayIcon,
	Search01Icon,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import {
	RECORDING_DEFAULT_ACCESS_DAYS,
	RECORDING_EXPIRING_WITHIN_DAYS,
	RECORDING_EXTENSION_PRICE_PHP,
	type Appointment,
	type MeetingRecording,
	type RecordingAccessExtension,
	type UserProfile,
} from "@repo/contracts"

import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { QuanbyBankAccountsList } from "@/features/profile/components/quanby-bank-accounts-list"
import {
	useAllMeetingRecordingsQuery,
	useDeleteMeetingRecordingGlobalMutation,
	useMyRecordingAccessExtensionsQuery,
} from "@/features/recordings/api/recordings.hooks"
import { ExtendRecordingAccessDialog } from "@/features/recordings/components/extend-recording-access-dialog"
import { RecordingPreviewDialog } from "@/features/recordings/components/recording-preview-dialog"
import { RecordingRunSection } from "@/features/recordings/components/recording-run-section"
import {
	groupRecordingsByAppointment,
	groupRecordingsByRun,
	pluralParts,
	recordingContextLabel,
	recordingMeetingContext,
	recordingPartLabel,
	type AppointmentRecordingGroup,
	type RecordingRunGroup,
} from "@/features/recordings/lib/group-recordings"
import { env } from "@/env"

const EXPIRING_WITHIN_DAYS = RECORDING_EXPIRING_WITHIN_DAYS
const EXTENSION_PRICE_PHP = RECORDING_EXTENSION_PRICE_PHP

type RecordingAccess = "available" | "expiring" | "expired"
type LibraryTab = "recordings" | "extensions"
type StatusFilter = "all" | RecordingAccess

interface RecordingRow {
	recording: MeetingRecording
	documentName: string
	enpName: string
	durationLabel: string
	recordedAt: Date
	accessUntil: Date
	daysLeft: number
	access: RecordingAccess
}

function addDays(date: Date, days: number): Date {
	const next = new Date(date)
	next.setDate(next.getDate() + days)
	return next
}

function attyLabel(name: string | null | undefined): string {
	const trimmed = name?.trim()
	if (!trimmed) return "Notary not assigned"
	if (/^atty\.?\s/i.test(trimmed)) return trimmed
	return `Atty. ${trimmed}`
}

function accessFor(
	recording: MeetingRecording,
	now: Date
): Pick<RecordingRow, "recordedAt" | "accessUntil" | "daysLeft" | "access"> {
	const recordedAt = new Date(recording.linkedAt)
	const accessUntil = recording.accessUntil
		? new Date(recording.accessUntil)
		: addDays(recordedAt, RECORDING_DEFAULT_ACCESS_DAYS)
	const daysLeft = differenceInCalendarDays(accessUntil, now)
	const access: RecordingAccess =
		daysLeft < 0 ? "expired" : daysLeft <= EXPIRING_WITHIN_DAYS ? "expiring" : "available"
	return { recordedAt, accessUntil, daysLeft, access }
}

function buildRows(
	recordings: MeetingRecording[],
	appointments: Appointment[],
	now: Date
): RecordingRow[] {
	const byId = new Map(appointments.map(appointment => [appointment.id, appointment]))
	return recordings.map(recording => {
		const appointment = byId.get(recording.appointmentId)
		const access = accessFor(recording, now)
		const minutes = appointment?.durationMinutes
		return {
			recording,
			documentName: recording.appointmentTitle || recording.fileName,
			enpName: attyLabel(appointment?.enpName),
			durationLabel: minutes ? `${minutes} mins` : "—",
			...access,
		}
	})
}

const ACCESS_PILL: Record<RecordingAccess, { label: string; className: string }> = {
	available: {
		label: "Available",
		className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
	},
	expiring: {
		label: "Expiring Soon",
		className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
	},
	expired: {
		label: "Expired",
		className: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
	},
}

function formatBytes(bytes: number): string {
	if (!bytes || bytes <= 0) return "0 B"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function fileHref(fileObjectId: string): string {
	return `${env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")}/v1/files/${encodeURIComponent(fileObjectId)}`
}

export function RecordingsContent() {
	const profileQ = useAuthProfileMeQuery()
	const isEnp = (profileQ.data as UserProfile | undefined)?.role === "enp"
	const recordingsQ = useAllMeetingRecordingsQuery()
	const appointmentsQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const appointments = selectAppointmentList(appointmentsQ.data)?.items ?? []
	const deleteMutation = useDeleteMeetingRecordingGlobalMutation()
	const [tab, setTab] = React.useState<LibraryTab>("recordings")
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<StatusFilter>("all")
	const [learnMore, setLearnMore] = React.useState(false)
	/** What the player plays: one recording, or a meeting's parts in order (Play all). */
	const [preview, setPreview] = React.useState<{
		queue: MeetingRecording[]
		partLabels?: string[]
	} | null>(null)
	const [extendTarget, setExtendTarget] = React.useState<MeetingRecording | null>(null)
	const [pendingDelete, setPendingDelete] = React.useState<{
		row: RecordingRow
		partLabel?: string
	} | null>(null)
	const [now] = React.useState(() => new Date())
	const extensionsQ = useMyRecordingAccessExtensionsQuery(tab === "extensions")
	const extensionItems = (extensionsQ.data?.items as RecordingAccessExtension[] | undefined) ?? []

	const rows = React.useMemo(
		() => buildRows(recordings, appointments, now),
		[appointments, now, recordings]
	)
	const filtered = rows.filter(row => {
		if (status !== "all" && row.access !== status) return false
		const haystack =
			`${row.documentName} ${row.enpName} ${format(row.recordedAt, "MMM d, yyyy")}`.toLowerCase()
		return haystack.includes(query.trim().toLowerCase())
	})

	const rowsByFile = new Map(filtered.map(row => [row.recording.fileObjectId, row] as const))
	const appointmentGroups = groupRecordingsByAppointment(filtered.map(row => row.recording))
	// Part numbers come from the whole appointment, not from what the filters leave visible.
	const allRecordingsByAppointment = new Map(
		groupRecordingsByAppointment(recordings).map(group => [group.appointmentId, group.recordings])
	)

	function handleDelete(recording: MeetingRecording) {
		void deleteMutation
			.mutateAsync({ appointmentId: recording.appointmentId, fileObjectId: recording.fileObjectId })
			.then(
				() => toast.success("Recording deleted."),
				error => toast.error(getOrpcMutationErrorMessage(error, "Could not delete recording."))
			)
	}

	return (
		<div className="mx-auto w-full space-y-5">
			<header className="space-y-2">
				<div className="flex w-full items-start justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-foreground flex items-center gap-2 text-2xl font-bold sm:text-3xl">
							<HugeiconsIcon
								icon={Video01Icon}
								className="text-primary size-7"
								strokeWidth={2}
								aria-hidden
							/>
							Session Recordings
						</h1>
					</div>
					<PageNoticeButton />
				</div>
				<div className="text-muted-foreground max-w-4xl space-y-2 text-sm leading-relaxed">
					<p>
						Each REN appointment may include video and screen-sharing recordings (one or more
						parts), which are saved automatically as the session goes.
					</p>
					<p>
						{isEnp
							? "At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
							: "At the start of the session, the Client/Principal chooses to record the session and informs the ENP that recording and screen sharing will take place."}
					</p>
				</div>
				{isEnp ? (
					<>
						<button
							type="button"
							className="text-primary text-sm font-medium"
							aria-expanded={learnMore}
							onClick={() => setLearnMore(open => !open)}
						>
							Learn more{" "}
							<HugeiconsIcon
								icon={learnMore ? ArrowUp01Icon : ArrowDown01Icon}
								className="inline size-4 align-text-bottom"
								strokeWidth={2}
								aria-hidden
							/>
						</button>
						{learnMore ? (
							<section
								aria-labelledby="recording-qredit-charges"
								className="text-muted-foreground space-y-1.5 text-sm"
							>
								<h2 id="recording-qredit-charges" className="text-foreground text-sm font-semibold">
									Qredit Charges
								</h2>
								<ul className="list-disc space-y-1 pl-5">
									<li>+1 Qredit if the client opts in to recording</li>
									<li>+1 Qredit if the ENP opts in to recording</li>
								</ul>
								<p>Recording fees are fixed and do not depend on the duration of the recording.</p>
							</section>
						) : null}
					</>
				) : null}
			</header>

			<section className="grid gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 sm:grid-cols-3 dark:border-sky-900 dark:bg-sky-950/40">
				<Reminder
					icon={Clock01Icon}
					title="Online Access: 90 days"
					body="Counted from the session date."
				/>
				<Reminder
					icon={Calendar03Icon}
					title="Need more time?"
					body="Extend an appointment's recordings to 1 year. One payment covers all of its recordings."
				/>
				<Reminder
					icon={Shield01FreeIcons}
					title="Secure and Private"
					body="Recordings are stored securely and are accessible only through your account."
				/>
			</section>

			<div
				id="recordings-library"
				className="flex flex-col gap-3 border-b lg:flex-row lg:items-center lg:justify-between"
			>
				<div className="flex gap-6">
					<TabButton selected={tab === "recordings"} onClick={() => setTab("recordings")}>
						Recordings
					</TabButton>
					<TabButton selected={tab === "extensions"} onClick={() => setTab("extensions")}>
						Extension Requests
					</TabButton>
				</div>
				{tab === "recordings" ? (
					<div className="flex flex-col gap-2 pb-3 sm:flex-row lg:pb-2">
						<label className="relative min-w-0 flex-1">
							<span className="sr-only">Search recordings</span>
							<HugeiconsIcon
								icon={Search01Icon}
								className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
								strokeWidth={2}
								aria-hidden
							/>
							<Input
								value={query}
								onChange={event => setQuery(event.target.value)}
								placeholder="Search by document name, ENP or date..."
								className="bg-card pl-9"
							/>
						</label>
						<label className="sr-only" htmlFor="recording-status-filter">
							Status
						</label>
						<select
							id="recording-status-filter"
							value={status}
							onChange={event => setStatus(event.target.value as StatusFilter)}
							className="border-input bg-card text-foreground h-9 rounded-lg border px-3 text-sm"
						>
							<option value="all">All Status</option>
							<option value="available">Available</option>
							<option value="expiring">Expiring Soon</option>
							<option value="expired">Expired</option>
						</select>
					</div>
				) : null}
			</div>

			{tab === "extensions" ? (
				extensionsQ.isLoading ? (
					<RecordingsSkeleton />
				) : extensionsQ.isError ? (
					<Card className="shadow-sm">
						<CardContent className="text-destructive px-4 py-6 text-sm leading-relaxed">
							Could not load extension requests.{" "}
							{extensionsQ.error instanceof Error ? extensionsQ.error.message : "Please try again."}
						</CardContent>
					</Card>
				) : extensionItems.length === 0 ? (
					<Card className="shadow-sm">
						<CardContent className="text-muted-foreground px-4 py-10 text-center text-sm leading-relaxed">
							No extension requests yet. Pay ₱{EXTENSION_PRICE_PHP} by bank transfer for an
							appointment, which extends all of its recordings, then Quanby confirms it within 1
							business day.
						</CardContent>
					</Card>
				) : (
					<ul className="space-y-3">
						{extensionItems.map(item => (
							<li key={item.paymentIntentId}>
								<ExtensionRequestCard item={item} />
							</li>
						))}
					</ul>
				)
			) : recordingsQ.isLoading ? (
				<RecordingsSkeleton />
			) : recordingsQ.isError ? (
				<Card className="shadow-sm">
					<CardContent className="text-destructive px-4 py-6 text-sm leading-relaxed">
						Could not load recordings.{" "}
						{recordingsQ.error instanceof Error ? recordingsQ.error.message : "Please try again."}
					</CardContent>
				</Card>
			) : filtered.length === 0 ? (
				<Card className="shadow-sm">
					<CardContent className="text-muted-foreground px-4 py-10 text-center text-sm leading-relaxed">
						{rows.length === 0
							? "No recordings yet. Recordings appear here as they're saved."
							: "No recordings match this search."}
					</CardContent>
				</Card>
			) : (
				<ul className="space-y-4">
					{appointmentGroups.map(group => (
						<li key={group.appointmentId}>
							<AppointmentRecordingCard
								group={group}
								allRecordings={
									allRecordingsByAppointment.get(group.appointmentId) ?? group.recordings
								}
								rowsByFile={rowsByFile}
								deletingId={
									deleteMutation.isPending ? deleteMutation.variables?.fileObjectId : undefined
								}
								onPlay={(queue, partLabels) => setPreview({ queue, partLabels })}
								onDelete={(row, partLabel) => setPendingDelete({ row, partLabel })}
								onExtend={recording => setExtendTarget(recording)}
							/>
						</li>
					))}
				</ul>
			)}

			<section
				id="extend-recording-access"
				className="grid gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 lg:grid-cols-[minmax(0,1fr)_16rem] dark:border-sky-900 dark:bg-sky-950/40"
			>
				<div>
					<h2 className="text-foreground flex items-center gap-2 text-base font-semibold">
						<HugeiconsIcon
							icon={Calendar03Icon}
							className="text-primary size-5"
							strokeWidth={2}
							aria-hidden
						/>
						Extend Recording Access (1 Year)
					</h2>
					<p className="text-muted-foreground mt-1 text-sm">
						Keep an appointment&apos;s recordings accessible for 365 days for 1 Qredit (₱
						{EXTENSION_PRICE_PHP}) per appointment. One payment covers all of its recordings,
						including every part and any rescheduled meeting. Qredit prices are exclusive of VAT,
						which is added on top.
					</p>
					<ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
						<ExtensionStep
							n={1}
							title="Choose an appointment"
							body="Select any recording of the appointment. Extending it covers all of that appointment's recordings."
						/>
						<ExtensionStep
							n={2}
							title="Pay via bank transfer"
							body={`Send ₱${EXTENSION_PRICE_PHP} (1 Qredit, plus VAT) to Quanby Solutions, Inc. (Landbank Rotonda Branch).`}
						/>
						<ExtensionStep
							n={3}
							title="Upload Payment Proof"
							body="Upload the bank transfer screenshot and enter the reference number."
						/>
						<ExtensionStep
							n={4}
							title="Wait for Confirmation"
							body="Quanby will confirm your payment and extend access within 1 business day."
						/>
					</ol>
				</div>
				<div className="flex flex-col justify-between gap-3 border-t border-sky-200 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4 dark:border-sky-900">
					<div className="space-y-2">
						<p className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
							<HugeiconsIcon
								icon={SecurityCheckFreeIcons}
								className="size-4 text-sky-600"
								strokeWidth={2}
								aria-hidden
							/>
							Bank payment details
						</p>
						<QuanbyBankAccountsList amountDuePhp={EXTENSION_PRICE_PHP} />
					</div>
					<button
						type="button"
						className={cn(buttonVariants({ size: "sm" }), "rounded-lg")}
						onClick={() => {
							setTab("recordings")
							setStatus("all")
							setQuery("")
							document
								.getElementById("recordings-library")
								?.scrollIntoView({ behavior: "smooth", block: "start" })
						}}
					>
						Choose a recording
					</button>
				</div>
			</section>

			<RecordingPreviewDialog
				recording={preview?.queue[0] ?? null}
				queue={preview && preview.queue.length > 1 ? preview.queue : undefined}
				partLabels={preview?.partLabels}
				open={preview !== null}
				onOpenChange={open => {
					if (!open) setPreview(null)
				}}
			/>
			<AlertDialog
				open={pendingDelete !== null}
				onOpenChange={open => {
					if (!open) setPendingDelete(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{pendingDelete?.partLabel
								? `Delete ${pendingDelete.partLabel}?`
								: "Delete this recording?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{pendingDelete
								? `This removes “${pendingDelete.row.documentName}” ` +
									`(${format(pendingDelete.row.recordedAt, "MMM d, yyyy")}) for everyone. ` +
									`Your other ${pendingDelete.partLabel ? "parts" : "recordings"} stay. ` +
									"This can't be undone."
								: "This removes this recording for everyone. This can't be undone."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive hover:bg-destructive/90 focus-visible:border-ring focus-visible:ring-ring/50 text-white"
							onClick={() => {
								if (pendingDelete) handleDelete(pendingDelete.row.recording)
								setPendingDelete(null)
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			<ExtendRecordingAccessDialog
				recording={extendTarget}
				open={extendTarget !== null}
				onOpenChange={open => {
					if (!open) setExtendTarget(null)
				}}
			/>
		</div>
	)
}

function ExtensionRequestCard({ item }: { item: RecordingAccessExtension }) {
	const status = item.externalPayment.proofStatus
	const label =
		status === "confirmed"
			? "Confirmed"
			: status === "submitted"
				? "Submitted"
				: status === "rejected"
					? "Rejected"
					: "Awaiting proof"
	const variant =
		status === "confirmed" ? "default" : status === "rejected" ? "destructive" : "secondary"
	return (
		<Card className="shadow-sm">
			<CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0">
					<p className="text-foreground font-semibold">{item.appointmentTitle || item.fileName}</p>
					<p className="text-muted-foreground text-xs">
						₱{item.amountPhp.toLocaleString("en-PH")} ·{" "}
						{format(new Date(item.createdAt), "MMM d, yyyy")}
						{item.externalPayment.referenceNo ? ` · Ref ${item.externalPayment.referenceNo}` : ""}
					</p>
					{status === "rejected" && item.externalPayment.rejectionReason ? (
						<p className="text-destructive mt-1 text-xs">{item.externalPayment.rejectionReason}</p>
					) : null}
				</div>
				<Badge variant={variant}>{label}</Badge>
			</CardContent>
		</Card>
	)
}

function Reminder({
	icon,
	title,
	body,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	title: string
	body: string
}) {
	return (
		<div className="flex gap-3">
			<HugeiconsIcon
				icon={icon}
				className="mt-0.5 size-5 shrink-0 text-sky-600"
				strokeWidth={2}
				aria-hidden
			/>
			<div>
				<p className="text-foreground text-sm font-semibold">{title}</p>
				<p className="text-muted-foreground mt-1 text-xs leading-relaxed">{body}</p>
			</div>
		</div>
	)
}

function TabButton({
	selected,
	onClick,
	children,
}: {
	selected: boolean
	onClick: () => void
	children: React.ReactNode
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"border-b-2 px-1 pb-3 text-sm font-medium",
				selected
					? "border-primary text-primary"
					: "text-muted-foreground hover:text-foreground border-transparent"
			)}
		>
			{children}
		</button>
	)
}

function ExtensionStep({ n, title, body }: { n: number; title: string; body: string }) {
	return (
		<li className="flex gap-2 text-sm">
			<span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
				{n}
			</span>
			<span>
				<span className="text-foreground block font-semibold">{title}</span>
				<span className="text-muted-foreground block text-xs leading-relaxed">{body}</span>
			</span>
		</li>
	)
}

function RecordingThumb() {
	return (
		<span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-800 text-white">
			<HugeiconsIcon icon={Video01Icon} className="size-5" strokeWidth={2} aria-hidden />
		</span>
	)
}

function AccessUntil({ row }: { row: RecordingRow }) {
	const dateClass =
		row.access === "expired"
			? "text-rose-600 dark:text-rose-300"
			: row.access === "expiring"
				? "text-amber-700 dark:text-amber-200"
				: "text-foreground"
	const daysClass =
		row.access === "expiring"
			? "text-amber-800 dark:text-amber-300"
			: "text-emerald-700 dark:text-emerald-300"
	return (
		<div>
			<p className={cn("font-medium", dateClass)}>{format(row.accessUntil, "MMM d, yyyy")}</p>
			{row.access === "expired" ? null : (
				<p className={cn("text-xs font-medium", daysClass)}>
					{row.daysLeft} {row.daysLeft === 1 ? "day" : "days"} left
				</p>
			)}
		</div>
	)
}

function RecordingActions({
	row,
	deleting,
	contextLabel,
	onView,
	onDelete,
	onExtend,
}: {
	row: RecordingRow
	deleting: boolean
	/** Names this recording for assistive tech, e.g. "Part 2 of 3, Meeting 2". Empty for a lone one. */
	contextLabel?: string
	onView: () => void
	onDelete: () => void
	/** Only the appointment-level actions (a single recording) offer the extension. */
	onExtend?: () => void
}) {
	const expired = row.access === "expired"
	const pendingExtension =
		row.recording.extensionProofStatus === "submitted" ||
		row.recording.extensionProofStatus === "awaiting_proof"
	const target = contextLabel ?? row.documentName
	return (
		<div className="flex flex-wrap items-center justify-end gap-2">
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="size-11 shrink-0 rounded-lg p-0"
							aria-label={`More actions for ${row.documentName}${contextLabel ? `, ${contextLabel}` : ""}`}
						/>
					}
				>
					<HugeiconsIcon
						icon={MoreHorizontalCircle01Icon}
						className="size-4"
						strokeWidth={2}
						aria-hidden
					/>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-52">
					{expired ? (
						<DropdownMenuItem disabled>
							<HugeiconsIcon icon={Download04Icon} className="size-4" />
							Download
						</DropdownMenuItem>
					) : (
						<DropdownMenuItem
							render={
								<a
									href={fileHref(row.recording.fileObjectId)}
									download={row.recording.fileName}
									aria-label={`Download ${target}`}
								/>
							}
						>
							<HugeiconsIcon icon={Download04Icon} className="size-4" />
							Download
						</DropdownMenuItem>
					)}
					{onExtend ? (
						<DropdownMenuItem onClick={onExtend}>
							<HugeiconsIcon icon={Clock01Icon} className="size-4" />
							{pendingExtension ? "Continue extension" : "Extend Access"}
						</DropdownMenuItem>
					) : null}
					<DropdownMenuItem disabled={expired} onClick={onView}>
						View
					</DropdownMenuItem>
					<DropdownMenuItem disabled={deleting} onClick={onDelete}>
						{deleting ? "Deleting…" : "Delete"}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	)
}

function earliestAccessRow(rows: RecordingRow[]): RecordingRow {
	return rows.reduce((earliest, row) => (row.accessUntil < earliest.accessUntil ? row : earliest))
}

/**
 * One appointment in the library: its recordings grouped by meeting (a reschedule starts a new
 * one; latest first, empty meetings never appear) and, inside a meeting, listed as Part N of M
 * with a Play all per meeting. An appointment with a single recording looks like a single row.
 */
function AppointmentRecordingCard({
	group,
	allRecordings,
	rowsByFile,
	deletingId,
	onPlay,
	onDelete,
	onExtend,
}: {
	/** The shown recordings (after search and status filters). */
	group: AppointmentRecordingGroup
	/** Every recording of the appointment, filtered or not: parts are numbered against these. */
	allRecordings: MeetingRecording[]
	rowsByFile: Map<string, RecordingRow>
	deletingId: string | undefined
	/** `partLabels` are the list's own names for the queued parts ("Part 2 of 3"). */
	onPlay: (queue: MeetingRecording[], partLabels?: string[]) => void
	onDelete: (row: RecordingRow, partLabel?: string) => void
	onExtend: (recording: MeetingRecording) => void
}) {
	const [bodyOpen, setBodyOpen] = React.useState(true)
	const bodyId = React.useId()
	const rows = group.recordings
		.map(recording => rowsByFile.get(recording.fileObjectId))
		.filter((row): row is RecordingRow => Boolean(row))
	// Meetings and parts come from the unfiltered recordings, so "Part 2 of 3" stays true when a
	// filter hides the other parts.
	const runGroups = groupRecordingsByRun(allRecordings)
	const hasMultipleRuns = runGroups.length > 1
	const totalParts = allRecordings.length
	const first = rows[0]
	const accessRow = rows.length > 0 ? earliestAccessRow(rows) : null
	if (!first || !accessRow) return null
	const pill = ACCESS_PILL[accessRow.access]
	/** The run's parts that are in the list and can still be played, with the list's part labels. */
	const playQueue = (run: RecordingRunGroup) => {
		const queue: MeetingRecording[] = []
		const partLabels: string[] = []
		run.recordings.forEach((recording, index) => {
			const row = rowsByFile.get(recording.fileObjectId)
			if (!row || row.access === "expired") return
			queue.push(recording)
			partLabels.push(recordingPartLabel(index, run.recordings.length) ?? recording.fileName)
		})
		return { queue, partLabels }
	}
	const single = totalParts === 1
	const pendingExtension = rows.some(
		row =>
			row.recording.extensionProofStatus === "submitted" ||
			row.recording.extensionProofStatus === "awaiting_proof"
	)

	function renderParts(run: RecordingRunGroup, isLatest: boolean) {
		const meetingTitle = recordingMeetingContext(run, isLatest, hasMultipleRuns)
		const count = run.recordings.length
		return (
			<ol aria-label="Recording parts, in order" className="space-y-2">
				{run.recordings.map((recording, index) => {
					const row = rowsByFile.get(recording.fileObjectId)
					if (!row) return null
					const partLabel = recordingPartLabel(index, count)
					const contextLabel = recordingContextLabel({
						partLabel,
						meetingTitle,
						fallback: recording.fileName,
					})
					return (
						<li
							key={recording.fileObjectId}
							className="bg-card ring-foreground/10 flex items-start justify-between gap-3 rounded-lg px-3 py-2 ring-1"
						>
							<div className="min-w-0">
								<p className="text-foreground text-sm font-medium">{partLabel ?? "Recording"}</p>
								<p className="text-muted-foreground text-xs">
									Saved {format(row.recordedAt, "MMM d, yyyy h:mm a")}
									{recording.sizeBytes ? ` · ${formatBytes(recording.sizeBytes)}` : ""}
								</p>
							</div>
							<RecordingActions
								row={row}
								deleting={deletingId === recording.fileObjectId}
								contextLabel={contextLabel}
								onView={() => onPlay([recording])}
								onDelete={() => onDelete(row, partLabel)}
							/>
						</li>
					)
				})}
			</ol>
		)
	}

	return (
		<Card className="shadow-sm">
			<CardContent className="relative space-y-4 p-4">
				{!single && (
					<div className="absolute top-4 right-4">
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-11"
										aria-label={`More actions for ${first.documentName}`}
									/>
								}
							>
								<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-4" />
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onClick={() => onExtend(first.recording)}>
									<HugeiconsIcon icon={Clock01Icon} className="size-4" />
									{pendingExtension ? "Continue extension" : "Extend Access"}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				)}
				{single && (
					<div className="absolute top-4 right-4">
						<RecordingActions
							row={first}
							deleting={deletingId === first.recording.fileObjectId}
							onView={() => onPlay([first.recording])}
							onDelete={() => onDelete(first)}
							onExtend={() => onExtend(first.recording)}
						/>
					</div>
				)}
				<div className="flex items-start gap-3 pr-14">
					<RecordingThumb />
					<div className="min-w-0 flex-1">
						<h3 className="text-foreground text-sm font-semibold break-words sm:text-base">
							{first.documentName}
						</h3>
						<p className="text-muted-foreground text-xs">
							{format(first.recordedAt, "MMM d, yyyy h:mm a")} · {first.enpName}
						</p>
						<p className="text-muted-foreground text-xs">{first.durationLabel}</p>
						{!single ? (
							<Badge variant="secondary" className="mt-1">
								{hasMultipleRuns ? `${runGroups.length} meetings · ` : ""}
								{pluralParts(totalParts)}
							</Badge>
						) : null}
					</div>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
					<span
						className={cn(
							"rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
							pill.className
						)}
					>
						{pill.label}
					</span>
					<AccessUntil row={accessRow} />
				</div>
				{single ? null : (
					<>
						<div className="flex flex-wrap items-center justify-end gap-2">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								aria-expanded={bodyOpen}
								aria-controls={bodyId}
								aria-label={`${bodyOpen ? "Hide" : "Show"} parts of ${first.documentName}`}
								onClick={() => setBodyOpen(open => !open)}
							>
								<HugeiconsIcon
									icon={bodyOpen ? ArrowUp01Icon : ArrowDown01Icon}
									className="size-4"
									strokeWidth={2}
									aria-hidden
								/>
								{bodyOpen ? "Hide parts" : "Show parts"}
							</Button>
							{!hasMultipleRuns && playQueue(runGroups[0]!).queue.length > 1 ? (
								<Button
									type="button"
									size="sm"
									className="rounded-lg"
									aria-label={`Play all parts of ${first.documentName}`}
									onClick={() => {
										const { queue, partLabels } = playQueue(runGroups[0]!)
										onPlay(queue, partLabels)
									}}
								>
									<HugeiconsIcon icon={PlayIcon} className="size-4" strokeWidth={2} aria-hidden />
									Play all
								</Button>
							) : null}
						</div>
						<div id={bodyId} hidden={!bodyOpen} className="space-y-3">
							{runGroups.map((run, runIndex) => {
								// A meeting none of whose parts pass the filters has nothing to show.
								if (!run.recordings.some(recording => rowsByFile.has(recording.fileObjectId))) {
									return null
								}
								if (!hasMultipleRuns) return <div key={run.run}>{renderParts(run, true)}</div>
								const { queue, partLabels } = playQueue(run)
								return (
									<RecordingRunSection
										key={run.run}
										group={run}
										isLatest={runIndex === 0}
										onPlayAll={queue.length > 1 ? () => onPlay(queue, partLabels) : undefined}
									>
										{renderParts(run, runIndex === 0)}
									</RecordingRunSection>
								)
							})}
						</div>
					</>
				)}
			</CardContent>
		</Card>
	)
}

function RecordingsSkeleton() {
	return (
		<div className="space-y-3" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading recordings…</span>
			{Array.from({ length: 4 }, (_, index) => (
				<Skeleton key={index} className="h-16 w-full rounded-xl" />
			))}
		</div>
	)
}
