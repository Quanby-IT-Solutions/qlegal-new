"use client"

import * as React from "react"
import { Suspense } from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Alert02FreeIcons,
	ArrowRight01Icon,
	Calendar03Icon,
	Cancel01Icon,
	Certificate01Icon,
	CheckmarkCircle02Icon,
	CreditCardIcon,
	File01Icon,
	Message01Icon,
	SecurityCheckFreeIcons,
	Upload04Icon,
	UserMultiple02Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import {
	sessionUsesVideoMeeting,
	type Appointment,
	type AppointmentStatusCounts,
	type DocumentReviewRequest,
	type MeetingRecording,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { EnotarizationPhNotice } from "@/core/components/enotarization-ph-notice"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { surfaceMark, surfaceSolid, surfaceText } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { useGuestInviteSigningStates } from "@/features/appointments/components/ien-guest-session-status-card"
import { viewerSessionEntry } from "@/features/appointments/lib/viewer-session-entry"
import { firmDashboardWelcome } from "@/features/dashboard/lib/firm-dashboard-welcome"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { CreateTransactionPage } from "@/features/document-review/components/create-transaction-page"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { ClientDashboardGuidesMenu } from "@/features/guided-tours/components/client-dashboard-guides-menu"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"
import { StatusPill } from "@/features/notary-directory/components/client-status-pill"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import {
	clientStatusFromAppointment,
	clientStatusFromCtcStage,
	isSyntheticClientTransactionTitle,
	type ClientTransactionStatus,
} from "@/features/notary-directory/lib/client-transaction-rows"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { useAllMeetingRecordingsQuery } from "@/features/recordings/api/recordings.hooks"

const CLOSED_APPOINTMENT = new Set<Appointment["status"]>(["cancelled", "declined"])
const CLOSED_REVIEW = new Set<DocumentReviewRequest["status"]>([
	"cancelled",
	"rejected",
	"declined",
])
const READY_REVIEW = new Set<DocumentReviewRequest["status"]>(["open", "pending", "quote_sent"])

interface RecentTransaction {
	id: string
	title: string
	when: string
	counterpart: string | null
	status: ClientTransactionStatus
	amount: number | null
	href: Route
}

export function clientDashboardName(profile: UserProfile | null | undefined): string {
	const clientName = [profile?.firstName?.trim(), profile?.lastName?.trim()]
		.filter(Boolean)
		.join(" ")
	if (clientName) return clientName
	const parts = profile?.name?.trim().split(/\s+/).filter(Boolean) ?? []
	return parts[0] ?? ""
}

/** Greeting only: first name, title case. The avatar still uses {@link clientDashboardName}. */
export function clientWelcomeName(profile: UserProfile | null | undefined): string {
	const first = profile?.firstName?.trim()
	if (first) return toTitleCaseName(first)
	const fallback = firstTokenFromDisplayName(profile?.name ?? "")
	return fallback ? toTitleCaseName(fallback) : ""
}

/** "VEGA, CLARENCE BALLERAS" stores the given name after the comma. */
function firstTokenFromDisplayName(name: string): string {
	const trimmed = name.trim()
	if (!trimmed) return ""
	if (trimmed.includes(",")) {
		const given = trimmed.split(",")[1]?.trim().split(/\s+/).filter(Boolean)[0]
		if (given) return given
	}
	return trimmed.split(/\s+/).filter(Boolean)[0] ?? ""
}

function toTitleCaseName(value: string): string {
	return value
		.toLocaleLowerCase("en-PH")
		.replace(/(^|[\s'-])(\p{L})/gu, (_, boundary: string, letter: string) => {
			return `${boundary}${letter.toLocaleUpperCase("en-PH")}`
		})
}

function initialsFrom(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "Q"
	if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
	return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase()
}

function formatPeso(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function attyLabel(name: string | null | undefined): string {
	const trimmed = name?.trim()
	if (!trimmed) return "Notary not assigned"
	if (/^atty\.?\s/i.test(trimmed)) return trimmed
	return `Atty. ${trimmed}`
}

function identitySteps(profile: UserProfile) {
	const verified = profile.identityStatus === "verified"
	const pending = profile.identityStatus === "pending"
	return [
		{ label: "Liveness check", done: verified || pending },
		{ label: "Government ID upload", done: verified || pending },
		{ label: "Identity verification", done: verified },
	]
}

function appointmentSummary(
	counts: AppointmentStatusCounts | undefined,
	appointments: Appointment[]
) {
	if (counts) {
		const upcoming = counts.pending + counts.quote_sent + counts.confirmed + counts.in_session
		return { upcoming, completed: counts.ended, total: upcoming + counts.ended }
	}
	const upcoming = appointments.filter(
		appointment => !CLOSED_APPOINTMENT.has(appointment.status) && appointment.status !== "ended"
	).length
	const completed = appointments.filter(
		appointment => clientStatusFromAppointment(appointment) === "completed"
	).length
	return { upcoming, completed, total: upcoming + completed }
}

function documentBuckets(reviews: DocumentReviewRequest[], appointments: Appointment[]) {
	let ready = 0
	let completed = 0
	let uploaded = 0
	const linkedAppointmentIds = new Set<string>()

	for (const review of reviews) {
		if (review.approvedAppointmentId) linkedAppointmentIds.add(review.approvedAppointmentId)
		if (CLOSED_REVIEW.has(review.status)) continue
		if (review.status === "approved" && review.notarizationComplete) completed += 1
		else if (review.status === "approved") ready += 1
		else if (READY_REVIEW.has(review.status)) ready += 1
		else uploaded += 1
	}

	for (const appointment of appointments) {
		if (linkedAppointmentIds.has(appointment.id) || CLOSED_APPOINTMENT.has(appointment.status))
			continue
		if (appointment.documentsCount <= 0) continue
		const clientStatus = clientStatusFromAppointment(appointment)
		if (clientStatus === "completed") completed += appointment.documentsCount
		else if (
			appointment.status === "confirmed" ||
			appointment.status === "in_session" ||
			appointment.status === "quote_sent" ||
			clientStatus === "incomplete" ||
			clientStatus === "scheduled"
		) {
			ready += appointment.documentsCount
		} else {
			uploaded += appointment.documentsCount
		}
	}

	return { ready, completed, uploaded, total: ready + completed + uploaded }
}

/**
 * Same vocabulary as the book-appointments transactions list: approved is only
 * "Completed" when notarization (or a consultation) actually finished.
 */
function reviewStatus(review: DocumentReviewRequest): ClientTransactionStatus {
	if (review.ctc) return clientStatusFromCtcStage(review.ctc.stage)
	switch (review.status) {
		case "approved":
			if (isConsultationOnlyPurpose(review.appointmentPurpose)) return "completed"
			if (review.notarizationComplete) return "completed"
			return review.approvedPath === "meeting" ? "scheduled" : "incomplete"
		case "quote_sent":
			return "quote_sent"
		case "rejected":
		case "declined":
		case "cancelled":
			return "cancelled"
		default:
			return "pending"
	}
}

function recentTransactions(
	appointments: Appointment[],
	reviews: DocumentReviewRequest[]
): RecentTransaction[] {
	const appointmentIds = new Set(appointments.map(appointment => appointment.id))
	const rows: RecentTransaction[] = []

	for (const appointment of appointments) {
		if (isSyntheticClientTransactionTitle(appointment.title)) continue
		if (CLOSED_APPOINTMENT.has(appointment.status)) continue
		rows.push({
			id: appointment.id,
			title: appointment.title,
			when: appointment.scheduledAt,
			counterpart: appointment.enpName,
			status: clientStatusFromAppointment(appointment),
			amount: appointment.quoteTotalPhp ?? null,
			href: `/appointments/${appointment.id}` as Route,
		})
	}

	for (const review of reviews) {
		if (isSyntheticClientTransactionTitle(review.title)) continue
		if (review.approvedAppointmentId && appointmentIds.has(review.approvedAppointmentId)) continue
		if (CLOSED_REVIEW.has(review.status)) continue
		rows.push({
			id: review.id,
			title: review.title,
			when: review.createdAt,
			counterpart: review.enpName,
			status: reviewStatus(review),
			amount: review.quoteTotalPhp ?? review.quoteFeePhp ?? null,
			href: `/upload-document/${review.id}` as Route,
		})
	}

	return rows
		.toSorted((left, right) => new Date(right.when).getTime() - new Date(left.when).getTime())
		.slice(0, 3)
}

function upcomingAppointments(appointments: Appointment[]): Appointment[] {
	const open = appointments
		.filter(
			appointment => !CLOSED_APPOINTMENT.has(appointment.status) && appointment.status !== "ended"
		)
		.toSorted(
			(left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
		)
	if (open.length > 0) return open.slice(0, 3)
	return appointments
		.filter(appointment => appointment.status === "ended")
		.toSorted(
			(left, right) => new Date(right.scheduledAt).getTime() - new Date(left.scheduledAt).getTime()
		)
		.slice(0, 3)
}

const PROMO_DISMISS_KEY = "notario.client-dashboard.promo-strip.dismissed"

function MetricTile({
	href,
	icon,
	label,
	value,
	sub,
	loading,
	alert = false,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
	value: number
	sub?: string | null
	loading?: boolean
	alert?: boolean
}) {
	return (
		<Link
			href={href}
			className={cn(
				"group bg-card hover:border-primary/40 focus-visible:ring-ring/50 flex min-h-[78px] min-w-0 items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors outline-none focus-visible:ring-2 sm:px-4",
				alert
					? "border-amber-300 bg-amber-50/60 dark:border-amber-700/70 dark:bg-amber-950/30"
					: "border-border"
			)}
		>
			<span
				className={cn(
					"flex size-9 shrink-0 items-center justify-center rounded-md",
					alert
						? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
						: "bg-muted text-muted-foreground"
				)}
			>
				<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="text-muted-foreground block text-[11px] font-medium tracking-wide whitespace-nowrap uppercase">
					{label}
				</span>
				<span className="mt-0.5 flex min-w-0 items-baseline gap-2">
					<span
						className={cn(
							"text-xl leading-none font-semibold tabular-nums",
							alert ? "text-amber-700 dark:text-amber-300" : surfaceText.navy
						)}
					>
						{loading ? "…" : value}
					</span>
					{sub && !loading ? (
						<span className="text-muted-foreground text-xs break-words">{sub}</span>
					) : null}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01Icon}
				className="text-muted-foreground/60 group-hover:text-foreground size-4 shrink-0 transition-colors"
				strokeWidth={2}
				aria-hidden
			/>
		</Link>
	)
}

function PanelCard({
	title,
	icon,
	action,
	children,
	className,
}: {
	title: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	action?: React.ReactNode
	children: React.ReactNode
	className?: string
}) {
	return (
		<section
			className={cn("border-border bg-card flex min-w-0 flex-col rounded-lg border", className)}
		>
			<div className="border-border flex min-h-11 items-center justify-between gap-3 border-b px-4 py-2">
				<h2
					className={cn("flex min-w-0 items-center gap-2 text-sm font-semibold", surfaceText.navy)}
				>
					<HugeiconsIcon icon={icon} className="size-4 shrink-0" strokeWidth={2} aria-hidden />
					<span className="break-words">{title}</span>
				</h2>
				{action}
			</div>
			<div className="flex min-w-0 flex-1 flex-col">{children}</div>
		</section>
	)
}

function ViewAllLink({ href }: { href: Route }) {
	return (
		<Link
			href={href}
			className="text-primary shrink-0 text-xs font-medium underline-offset-2 hover:underline"
		>
			View all
		</Link>
	)
}

function IdentityStatusPill({
	profile,
	kycHref,
	blocked,
}: {
	profile: UserProfile
	kycHref: Route
	blocked: boolean
}) {
	const verified = profile.identityStatus === "verified" && !blocked
	const steps = identitySteps(profile)

	if (!verified) {
		const pending = profile.identityStatus === "pending" && !blocked
		return (
			<Link
				href={kycHref}
				className={cn(
					"inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
					blocked
						? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
						: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
				)}
			>
				<HugeiconsIcon
					icon={blocked ? Alert02FreeIcons : SecurityCheckFreeIcons}
					className="size-3.5"
					strokeWidth={2}
					aria-hidden
				/>
				{blocked ? "Verification blocked" : pending ? "Verification pending" : "Verify Identity"}
			</Link>
		)
	}

	return (
		<Popover>
			<PopoverTrigger
				openOnHover
				delay={120}
				className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700 transition-colors outline-none hover:bg-emerald-100 focus-visible:ring-2 focus-visible:ring-emerald-400/50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
			>
				<HugeiconsIcon
					icon={CheckmarkCircle02Icon}
					className="size-3.5"
					strokeWidth={2}
					aria-hidden
				/>
				Identity Verified
			</PopoverTrigger>
			<PopoverContent align="start" className="w-64 gap-2 p-3">
				<p className={cn("text-xs font-semibold", surfaceText.navy)}>Document Verification</p>
				<ul className="flex flex-col gap-1.5">
					{steps.map(step => (
						<li key={step.label} className="flex items-center justify-between gap-3 text-xs">
							<span className="text-foreground flex min-w-0 items-center gap-2">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									className={cn(
										"size-3.5 shrink-0",
										step.done ? surfaceText.teal : "text-muted-foreground"
									)}
									strokeWidth={2}
									aria-hidden
								/>
								{step.label}
							</span>
							<span
								className={cn(
									"shrink-0 font-medium",
									step.done ? surfaceText.teal : "text-muted-foreground"
								)}
							>
								{step.done ? "Verified" : "Pending"}
							</span>
						</li>
					))}
				</ul>
				<Link
					href={kycHref}
					className="text-primary text-xs font-medium underline-offset-2 hover:underline"
				>
					View verification details
				</Link>
			</PopoverContent>
		</Popover>
	)
}

function UtilityLink({
	href,
	icon,
	label,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
}) {
	return (
		<Link
			href={href}
			className="border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted/50 inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors"
		>
			<HugeiconsIcon
				icon={icon}
				className="text-muted-foreground size-4 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
			{label}
		</Link>
	)
}

function PromoStrip({ profile }: { profile: UserProfile }) {
	const [dismissed, setDismissed] = React.useState(false)
	React.useEffect(() => {
		try {
			if (localStorage.getItem(PROMO_DISMISS_KEY) === "1") setDismissed(true)
		} catch {
			/* Storage unavailable: keep the strip visible. */
		}
	}, [])
	if (dismissed) return null
	const dismiss = () => {
		setDismissed(true)
		try {
			localStorage.setItem(PROMO_DISMISS_KEY, "1")
		} catch {
			/* Ignore storage failures. */
		}
	}
	return (
		<div
			id="client-overview-signups"
			className="border-border bg-muted/30 text-muted-foreground flex flex-col gap-2 rounded-lg border px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4"
		>
			<div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-1">
				<p className="flex flex-wrap items-center gap-x-1.5">
					<span className="text-foreground font-medium">Are you a Lawyer?</span>
					<Link
						href={"/enp-partner-network" as Route}
						className="text-primary font-medium underline-offset-2 hover:underline"
					>
						Join the {brand.name} network
					</Link>
				</p>
				<span className="bg-border hidden h-4 w-px sm:block" aria-hidden />
				<p className="flex flex-wrap items-center gap-x-1.5">
					<span className="text-foreground font-medium">Want to apply as an ENP?</span>
					<ApplyAsEnpButton
						profile={profile}
						visibility="always"
						glyph="arrow"
						className="text-primary hover:text-primary h-auto bg-transparent px-0 text-xs font-medium hover:bg-transparent hover:underline"
					/>
				</p>
			</div>
			<button
				type="button"
				onClick={dismiss}
				aria-label="Dismiss"
				className="text-muted-foreground hover:bg-muted hover:text-foreground -mr-1.5 inline-flex size-7 shrink-0 items-center justify-center self-end rounded-md transition-colors sm:self-auto"
			>
				<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" strokeWidth={2} aria-hidden />
			</button>
		</div>
	)
}

function EmbeddedNotarization() {
	return (
		<Suspense
			fallback={<div className="bg-muted/40 m-4 h-64 animate-pulse rounded-lg" aria-hidden />}
		>
			<SearchableSelectScope mobileSheet>
				<CreateTransactionPage embedded />
			</SearchableSelectScope>
		</Suspense>
	)
}

/**
 * Resolve the highest-priority destination for the dashboard "Action Required" tile:
 * identity -> guest invites -> pending IEN signatures -> direct waiting quote -> appointments.
 */
export function resolveClientActionHref(args: {
	identityNeedsAction: boolean
	kycHref: Route
	firstPendingInviteHref: Route | null
	pendingSignatures: number
	signingHref: Route
	reviews: Pick<DocumentReviewRequest, "id" | "status">[]
	appointments: Pick<Appointment, "id" | "status">[]
	appointmentsHref: Route
}): Route {
	if (args.identityNeedsAction) return args.kycHref
	if (args.firstPendingInviteHref) return args.firstPendingInviteHref
	if (args.pendingSignatures > 0) return args.signingHref
	const quotedReview = args.reviews.find(review => review.status === "quote_sent")
	if (quotedReview) return `/upload-document/${quotedReview.id}` as Route
	const quotedAppointment = args.appointments.find(apt => apt.status === "quote_sent")
	if (quotedAppointment) return `/appointments/${quotedAppointment.id}` as Route
	return args.appointmentsHref
}

export function ClientActivityBento({
	profile,
	appointments,
	appointmentStatusCounts,
	appointmentsLoading,
}: {
	profile: UserProfile
	appointments: Appointment[]
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	appointmentsLoading: boolean
}) {
	const reviewsQ = useDocumentReviewRequestsQuery()
	const recordingsQ = useAllMeetingRecordingsQuery()
	const pendingQ = usePendingPrincipalIenQuicksignQuery()

	const reviews = reviewsQ.data ?? []
	const recordingCount = ((recordingsQ.data as MeetingRecording[] | undefined) ?? []).length
	const pendingSignatures = pendingQ.data?.items.length ?? 0
	// Invited guest principal / witness rows: which still need the viewer's signature.
	const signingStates = useGuestInviteSigningStates(appointments)
	const pendingInvites = appointments
		.filter(
			appointment =>
				appointment.viewerIsGuestInvitee === true && signingStates.get(appointment.id) === "sign"
		)
		.map(appointment => viewerSessionEntry(appointment, { userId: profile.id, role: profile.role }))
		.filter((entry): entry is NonNullable<typeof entry> => entry !== null)
	const identityBlocked = isIdentityBlockedAsDuplicate(profile)
	const identityNeedsAction = identityBlocked || profile.identityStatus !== "verified"
	const openQuotes = appointmentStatusCounts
		? appointmentStatusCounts.pending + appointmentStatusCounts.quote_sent
		: appointments.filter(
				appointment => appointment.status === "pending" || appointment.status === "quote_sent"
			).length
	const actionCount =
		(identityNeedsAction ? 1 : 0) + openQuotes + pendingSignatures + pendingInvites.length
	const documents = documentBuckets(reviews, appointments)
	const appointmentCounts = appointmentSummary(appointmentStatusCounts, appointments)
	const shownAppointments = upcomingAppointments(appointments)
	const transactions = recentTransactions(appointments, reviews)
	const displayName = clientDashboardName(profile)
	const welcomeName = clientWelcomeName(profile)
	const { headline: welcome } = firmDashboardWelcome({
		welcomeName,
		dashboardHeadline: profile.firmBranding?.dashboardHeadline,
		dashboardTagline: profile.firmBranding?.dashboardTagline,
	})
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = bookAppointmentHref("appointments") as Route
	const uploadsHref = bookAppointmentHref("uploads") as Route
	const signingHref = bookAppointmentHref("ien-signing") as Route
	const findLawyerHref = bookAppointmentHref("find-lawyer") as Route
	const actionHref: Route = resolveClientActionHref({
		identityNeedsAction,
		kycHref,
		firstPendingInviteHref: pendingInvites[0]?.href ?? null,
		pendingSignatures,
		signingHref,
		reviews,
		appointments,
		appointmentsHref,
	})

	const documentSub =
		documents.total > 0 ? `${documents.ready} ready · ${documents.completed} completed` : null

	const appointmentSub =
		appointmentCounts.total > 0
			? `${appointmentCounts.upcoming} upcoming · ${appointmentCounts.completed} completed`
			: null
	const recordingSub = recordingCount > 0 ? `${recordingCount} available` : null

	return (
		<div className="space-y-4">
			{/* 1. Compact header */}
			<div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
				<div className="flex min-w-0 items-center gap-3">
					<Avatar className="size-10 shrink-0">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className={cn("text-sm font-medium", surfaceSolid.navy)}>
							{initialsFrom(displayName || profile.name || "")}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0">
						<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
							<h1 className={cn("text-lg font-semibold break-words sm:text-xl", surfaceText.navy)}>
								{welcome}
							</h1>
							<IdentityStatusPill profile={profile} kycHref={kycHref} blocked={identityBlocked} />
						</div>
						{profile.firmBranding?.name ? (
							<p className="text-muted-foreground mt-0.5 text-xs break-words">
								Client of{" "}
								<span className="text-foreground font-medium">{profile.firmBranding.name}</span>
							</p>
						) : null}
					</div>
				</div>
				<div className="flex w-full min-w-0 shrink-0 flex-wrap items-center gap-2 lg:w-auto lg:flex-nowrap lg:justify-end">
					<Link
						href={findLawyerHref}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"min-h-9 min-w-0 flex-1 lg:flex-none"
						)}
					>
						<HugeiconsIcon icon={UserMultiple02Icon} className="size-4" aria-hidden />
						Book a consultation
					</Link>
					<Link
						href={"/notarial-request" as Route}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"min-h-9 min-w-0 flex-1 lg:flex-none"
						)}
					>
						<HugeiconsIcon icon={Certificate01Icon} className="size-4" aria-hidden />
						Certified true copy
					</Link>
					<ClientDashboardGuidesMenu />
				</div>
			</div>

			{identityBlocked ? (
				<IdentityDuplicateBlockedNotice
					reference={profile.identityBlockedReference}
					showSupportLink={false}
				/>
			) : null}

			{/* 2. Slim KPI strip */}
			<div id="client-overview-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<MetricTile
					href={actionHref}
					icon={Alert02FreeIcons}
					label="Action Required"
					value={actionCount}
					loading={appointmentsLoading || pendingQ.isPending}
					alert={actionCount > 0}
					sub={actionCount > 0 ? "Needs your attention" : "All caught up"}
				/>
				<MetricTile
					href={uploadsHref}
					icon={File01Icon}
					label="Documents"
					value={documents.total}
					loading={appointmentsLoading || reviewsQ.isPending}
					sub={documentSub}
				/>
				<MetricTile
					href={appointmentsHref}
					icon={Calendar03Icon}
					label="Appointments"
					value={appointmentCounts.total}
					loading={appointmentsLoading}
					sub={appointmentSub}
				/>
				<MetricTile
					href={"/recordings" as Route}
					icon={Video01Icon}
					label="Recordings"
					value={recordingCount}
					loading={recordingsQ.isPending}
					sub={recordingSub}
				/>
			</div>

			{/* 3. Main workspace */}
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
				<PanelCard
					title="Start a Notarization"
					icon={Upload04Icon}
					className="lg:col-span-7"
					action={
						<Link
							href={"/transactions/create" as Route}
							className="text-primary shrink-0 text-xs font-medium underline-offset-2 hover:underline"
						>
							Open full page
						</Link>
					}
				>
					<EmbeddedNotarization />
				</PanelCard>

				<div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
					<PanelCard
						title="Upcoming Appointments"
						icon={Calendar03Icon}
						action={<ViewAllLink href={appointmentsHref} />}
					>
						{appointmentsLoading ? (
							<div className="bg-muted/50 m-4 h-16 animate-pulse rounded-md" aria-hidden />
						) : shownAppointments.length === 0 ? (
							<p className="text-muted-foreground px-4 py-4 text-sm">
								No appointments yet.{" "}
								<Link
									href={findLawyerHref}
									className="text-primary font-medium underline-offset-2 hover:underline"
								>
									Book a consultation
								</Link>
							</p>
						) : (
							<ul className="divide-border divide-y">
								{shownAppointments.map(appointment => {
									const detailsHref = `/appointments/${appointment.id}` as Route
									const signingState = signingStates.get(appointment.id)
									const entry = viewerSessionEntry(appointment, {
										userId: profile.id,
										role: profile.role,
										viewerSigned: signingState === "signed" || signingState === "notarized",
										viewerAwaitingAssignment: signingState === "waiting",
									})
									const place = sessionUsesVideoMeeting(appointment.sessionMode)
										? appointment.sessionMode === "hybrid"
											? "Hybrid"
											: "Online"
										: "In person"
									return (
										<li key={appointment.id} className="flex items-center gap-3 px-4 py-2.5">
											<div
												className={cn(
													"flex w-10 shrink-0 flex-col items-center rounded-md px-1 py-1 text-center",
													surfaceMark.navy
												)}
											>
												<span className="text-[10px] font-medium tracking-wide uppercase opacity-80">
													{format(new Date(appointment.scheduledAt), "MMM")}
												</span>
												<span className="text-sm leading-none font-semibold">
													{format(new Date(appointment.scheduledAt), "d")}
												</span>
											</div>
											<div className="min-w-0 flex-1">
												<Link
													href={detailsHref}
													className={cn(
														"block text-sm font-medium break-words hover:underline",
														surfaceText.navy
													)}
												>
													{appointment.title}
												</Link>
												<p className="text-muted-foreground mt-0.5 text-xs break-words">
													{attyLabel(appointment.enpName)} · {place}
													{HIDE_SCHEDULE_TIMES
														? null
														: ` · ${format(new Date(appointment.scheduledAt), "h:mm a")}`}
												</p>
											</div>
											{entry && entry.kind !== "waiting" ? (
												<Link
													href={entry.href}
													className={cn(
														buttonVariants({ size: "sm" }),
														"h-8 shrink-0 px-2.5 text-xs"
													)}
												>
													{entry.kind === "sign" ? "Sign" : "Join"}
												</Link>
											) : (
												<Link
													href={detailsHref}
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														"h-8 shrink-0 px-2.5 text-xs"
													)}
												>
													View
												</Link>
											)}
										</li>
									)
								})}
							</ul>
						)}
					</PanelCard>

					<PanelCard
						title="Recent Transactions"
						icon={File01Icon}
						action={<ViewAllLink href={appointmentsHref} />}
					>
						{appointmentsLoading || reviewsQ.isPending ? (
							<div className="bg-muted/50 m-4 h-16 animate-pulse rounded-md" aria-hidden />
						) : transactions.length === 0 ? (
							<p className="text-muted-foreground px-4 py-4 text-sm">
								No transactions yet.{" "}
								<Link
									href={uploadsHref}
									className="text-primary font-medium underline-offset-2 hover:underline"
								>
									Upload a document
								</Link>
							</p>
						) : (
							<ul className="divide-border divide-y">
								{transactions.map(transaction => (
									<li key={transaction.id}>
										<Link
											href={transaction.href}
											className="hover:bg-muted/50 flex items-center gap-3 px-4 py-2.5 transition-colors"
										>
											<span className="min-w-0 flex-1">
												<span
													className={cn("block text-sm font-medium break-words", surfaceText.navy)}
												>
													{transaction.title}
												</span>
												<span className="text-muted-foreground block text-xs break-words">
													{format(new Date(transaction.when), "MMM d, yyyy")}
													{" · "}
													{attyLabel(transaction.counterpart)}
												</span>
											</span>
											<StatusPill status={transaction.status} />
											{transaction.amount !== null ? (
												<span
													className={cn(
														"hidden text-xs font-medium tabular-nums sm:inline",
														surfaceText.navy
													)}
												>
													{formatPeso(transaction.amount)}
												</span>
											) : null}
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												className="text-muted-foreground size-4 shrink-0"
												strokeWidth={2}
												aria-hidden
											/>
										</Link>
									</li>
								))}
							</ul>
						)}
					</PanelCard>
				</div>
			</div>

			{/* 4. Slim utility row */}
			<div className="flex flex-wrap items-center gap-2">
				<UtilityLink href={"/qchat" as Route} icon={Message01Icon} label="QChat" />
				<UtilityLink
					href={"/billing-statements" as Route}
					icon={CreditCardIcon}
					label="Billing Statements"
				/>
				<UtilityLink
					href={verifyDocumentPageHref({})}
					icon={SecurityCheckFreeIcons}
					label="Document Verifier"
				/>
			</div>

			{/* 5. Compact promo strip */}
			<PromoStrip profile={profile} />

			<EnotarizationPhNotice />
		</div>
	)
}
