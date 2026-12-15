"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Alert02FreeIcons,
	ArrowRight01FreeIcons,
	ArrowRight01Icon,
	Award04FreeIcons,
	Calendar03Icon,
	Call02Icon,
	Certificate01Icon,
	CheckmarkCircle02Icon,
	CreditCardIcon,
	File01Icon,
	HelpCircleFreeIcons,
	Mail01Icon,
	Message01Icon,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
	StampFreeIcons,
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

import { brand, isNotarioPh } from "@/core/brand/brand"
import { EnotarizationPhNotice } from "@/core/components/enotarization-ph-notice"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	surfaceMark,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { useGuestInviteSigningStates } from "@/features/appointments/components/ien-guest-session-status-card"
import { bookingClientIsRequesterOnly } from "@/features/appointments/lib/appointment-requester-only"
import { viewerSessionEntry } from "@/features/appointments/lib/viewer-session-entry"
import { firmDashboardWelcome } from "@/features/dashboard/lib/firm-dashboard-welcome"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { GatedUploadDocumentDialog } from "@/features/document-review/components/gated-upload-document-dialog"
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

import {
	flatAccentButtonClass,
	FlatAccentChip,
	FlatAccentChips,
	FlatAccentCta,
	FlatAccentNote,
	FlatAccentStat,
	type ClientStatTone,
} from "./dashboard-flat-accent"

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

function IconMark({
	icon,
	tone = "navy",
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	tone?: SurfaceTone
}) {
	return (
		<span
			className={cn(
				"flex size-8 shrink-0 items-center justify-center rounded-md",
				surfaceMark[tone]
			)}
		>
			<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} aria-hidden />
		</span>
	)
}

function StatCard({
	href,
	icon,
	label,
	value,
	detail,
	loading,
	tone,
	valueColor,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
	value: number
	detail: React.ReactNode
	loading?: boolean
	tone: ClientStatTone
	valueColor?: "ink" | "red" | "tone"
}) {
	return (
		<FlatAccentStat
			href={href}
			icon={icon}
			tone={tone}
			label={label}
			value={loading ? "…" : value}
			valueColor={valueColor}
		>
			{detail}
		</FlatAccentStat>
	)
}

function SectionCard({
	title,
	icon,
	viewAllHref,
	children,
}: {
	title: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	viewAllHref: Route
	children: React.ReactNode
}) {
	return (
		<section className="border-border bg-card flex min-w-0 flex-col rounded-xl border p-4 sm:p-5">
			<div className="mb-2 flex items-center justify-between gap-3">
				<h2 className={cn("flex min-w-0 items-center gap-2 text-sm font-medium", surfaceText.navy)}>
					<HugeiconsIcon icon={icon} className="size-4 shrink-0" strokeWidth={2} aria-hidden />
					<span className="break-words">{title}</span>
				</h2>
				<Link
					href={viewAllHref}
					className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0")}
				>
					View All
				</Link>
			</div>
			{children}
		</section>
	)
}

function DateBlock({ iso }: { iso: string }) {
	const date = new Date(iso)
	return (
		<div
			className={cn(
				"flex w-12 shrink-0 flex-col items-center rounded-md px-1 py-1.5 text-center",
				surfaceMark.navy
			)}
		>
			<span className="text-[10px] font-medium tracking-wide uppercase opacity-80">
				{format(date, "MMM")}
			</span>
			<span className="text-sm leading-none font-semibold">{format(date, "d")}</span>
			<span className="text-[10px] opacity-80">{format(date, "EEE")}</span>
		</div>
	)
}

function QuickAction({
	href,
	onClick,
	icon,
	title,
	description,
	tone = "navy",
	wide = false,
}: {
	href?: Route
	onClick?: () => void
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	title: string
	description: string
	tone?: SurfaceTone
	wide?: boolean
}) {
	const className = cn(
		"hover:bg-muted/50 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 text-left transition",
		wide && "sm:col-span-2"
	)
	const body = (
		<>
			<IconMark icon={icon} tone={tone} />
			<span className="min-w-0 flex-1">
				<span className="text-foreground block text-sm font-medium">{title}</span>
				<span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className="text-muted-foreground size-4 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
		</>
	)
	if (href) {
		return (
			<Link href={href} className={className}>
				{body}
			</Link>
		)
	}
	return (
		<button type="button" onClick={onClick} className={className}>
			{body}
		</button>
	)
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
	const [uploadOpen, setUploadOpen] = React.useState(false)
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
	const { headline: welcome, tagline: welcomeDetail } = firmDashboardWelcome({
		welcomeName,
		dashboardHeadline: profile.firmBranding?.dashboardHeadline,
		dashboardTagline: profile.firmBranding?.dashboardTagline,
	})
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = bookAppointmentHref("appointments") as Route
	const uploadsHref = bookAppointmentHref("uploads") as Route
	const signingHref = bookAppointmentHref("ien-signing") as Route
	const findLawyerHref = bookAppointmentHref("find-lawyer") as Route
	const bookNotarizationHref = "/transactions/create" as Route
	const actionHref: Route = identityNeedsAction
		? kycHref
		: pendingInvites[0]
			? pendingInvites[0].href
			: pendingSignatures > 0
				? signingHref
				: appointmentsHref
	const supportHref = isNotarioPh ? "https://support.notario.ph/" : `mailto:${brand.supportEmail}`

	return (
		<div className="space-y-4 sm:space-y-5">
			<div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
				<div className="flex min-w-0 flex-1 items-center gap-4">
					<Avatar className="size-12 shrink-0">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className={cn("text-sm font-medium", surfaceSolid.navy)}>
							{initialsFrom(displayName || profile.name || "")}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0 flex-1">
						<h1 className={cn("text-xl font-semibold break-words", surfaceText.navy)}>{welcome}</h1>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
							{welcomeDetail}
						</p>
						{profile.firmBranding?.name ? (
							<p className="text-muted-foreground mt-1 text-sm break-words">
								Client of{" "}
								<span className="text-foreground font-medium">{profile.firmBranding.name}</span>
							</p>
						) : null}
						<div className="mt-3">
							<ClientDashboardGuidesMenu />
						</div>
					</div>
				</div>
				<div className="flex w-full min-w-0 shrink-0 flex-wrap items-center justify-end gap-2 lg:w-auto lg:flex-nowrap">
					<Link
						href={bookNotarizationHref}
						className={cn(buttonVariants(), "min-h-11 min-w-0 flex-1 lg:flex-none")}
					>
						<HugeiconsIcon icon={StampFreeIcons} className="size-4" aria-hidden />
						Notarize a Document
					</Link>
					<Link
						href={findLawyerHref}
						className={cn(
							buttonVariants({ variant: "outline" }),
							"min-h-11 min-w-0 flex-1 lg:flex-none"
						)}
					>
						<HugeiconsIcon icon={UserMultiple02Icon} className="size-4" aria-hidden />
						Book a Consultation
					</Link>
					<Link
						href={"/notarial-request" as Route}
						className={cn(
							buttonVariants({ variant: "outline" }),
							"min-h-11 min-w-0 flex-1 lg:flex-none"
						)}
					>
						<HugeiconsIcon icon={Certificate01Icon} className="size-4" aria-hidden />
						Notarial Request
					</Link>
				</div>
			</div>

			<div id="client-overview-stats" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					href={actionHref}
					icon={Alert02FreeIcons}
					tone="action"
					valueColor={actionCount > 0 ? "red" : "ink"}
					label="Action Required"
					value={actionCount}
					loading={appointmentsLoading || pendingQ.isPending}
					detail={
						actionCount > 0 ? (
							<FlatAccentNote>Please complete your pending items.</FlatAccentNote>
						) : (
							<FlatAccentNote dot="ok">You&apos;re all caught up.</FlatAccentNote>
						)
					}
				/>
				<StatCard
					href={uploadsHref}
					icon={File01Icon}
					tone="documents"
					label="Document Progress"
					value={documents.total}
					loading={appointmentsLoading || reviewsQ.isPending}
					detail={
						<FlatAccentChips>
							<FlatAccentChip count={documents.ready}>ready for review</FlatAccentChip>
							<FlatAccentChip count={documents.completed} dot="ok">
								completed
							</FlatAccentChip>
							<FlatAccentChip count={documents.uploaded} dot="dim">
								uploaded
							</FlatAccentChip>
						</FlatAccentChips>
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Calendar03Icon}
					tone="appointments"
					label="Appointments"
					value={appointmentCounts.total}
					loading={appointmentsLoading}
					detail={
						<FlatAccentChips>
							<FlatAccentChip count={appointmentCounts.upcoming}>upcoming</FlatAccentChip>
							<FlatAccentChip count={appointmentCounts.completed} dot="ok">
								completed
							</FlatAccentChip>
						</FlatAccentChips>
					}
				/>
				<StatCard
					href={"/recordings" as Route}
					icon={Video01Icon}
					tone="recordings"
					label="Session Recordings"
					value={recordingCount}
					loading={recordingsQ.isPending}
					detail={
						<FlatAccentChips>
							<FlatAccentChip count={recordingCount}>available</FlatAccentChip>
							<FlatAccentChip count={0} dot="dim">
								expiring soon
							</FlatAccentChip>
						</FlatAccentChips>
					}
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				<SectionCard title="Your Appointments" icon={Calendar03Icon} viewAllHref={appointmentsHref}>
					{appointmentsLoading ? (
						<div className="bg-muted/50 mt-3 h-28 animate-pulse rounded-xl" aria-hidden />
					) : shownAppointments.length === 0 ? (
						<p className="text-muted-foreground px-1 py-8 text-center text-sm">
							No appointments yet.{" "}
							<Link
								href={findLawyerHref}
								className="text-primary font-medium underline-offset-2 hover:underline"
							>
								Book a consultation
							</Link>
						</p>
					) : (
						<ul>
							{shownAppointments.map(appointment => {
								const detailsHref = `/appointments/${appointment.id}` as Route
								const signingState = signingStates.get(appointment.id)
								const entry = viewerSessionEntry(appointment, {
									userId: profile.id,
									role: profile.role,
									viewerSigned: signingState === "signed" || signingState === "notarized",
									viewerAwaitingAssignment: signingState === "waiting",
								})
								// A booking client who ticked "I'm not a signer" on every document has no session to join.
								const requesterOnlyClient = bookingClientIsRequesterOnly(
									reviews,
									appointment,
									profile.id
								)
								const place = sessionUsesVideoMeeting(appointment.sessionMode)
									? appointment.sessionMode === "hybrid"
										? "Hybrid"
										: "Online"
									: "In person"
								return (
									<li
										key={appointment.id}
										className="border-border flex flex-col gap-3 border-b py-4 last:border-b-0 sm:flex-row sm:items-center"
									>
										<DateBlock iso={appointment.scheduledAt} />
										<div className="min-w-0 flex-1">
											<Link
												href={detailsHref}
												className={cn(
													"font-semibold break-words hover:underline",
													surfaceText.navy
												)}
											>
												{appointment.title}
											</Link>
											<p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
												<span className="break-words">{attyLabel(appointment.enpName)}</span>
												<span
													className={cn(
														"inline-flex items-center gap-1 rounded-md px-1.5 py-0.5",
														surfaceMark.teal
													)}
												>
													<HugeiconsIcon
														icon={Video01Icon}
														className="size-3"
														strokeWidth={2}
														aria-hidden
													/>
													{place}
												</span>
											</p>
										</div>
										<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
											{HIDE_SCHEDULE_TIMES ? null : (
												<p className="text-foreground text-sm font-medium">
													{format(new Date(appointment.scheduledAt), "h:mm a")}
												</p>
											)}
											{entry && entry.kind !== "waiting" && !requesterOnlyClient ? (
												<Link
													href={entry.href}
													className={cn(
														buttonVariants({ size: "sm" }),
														"w-full sm:w-auto sm:min-w-28"
													)}
												>
													{entry.kind === "sign" ? "Sign document" : "Join Session"}
												</Link>
											) : (
												<Link
													href={detailsHref}
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														"w-full sm:w-auto sm:min-w-28"
													)}
												>
													View Details
												</Link>
											)}
										</div>
									</li>
								)
							})}
						</ul>
					)}
				</SectionCard>

				<SectionCard title="Recent Transactions" icon={File01Icon} viewAllHref={appointmentsHref}>
					{appointmentsLoading || reviewsQ.isPending ? (
						<div className="bg-muted/50 mt-3 h-28 animate-pulse rounded-xl" aria-hidden />
					) : transactions.length === 0 ? (
						<p className="text-muted-foreground px-1 py-8 text-center text-sm">
							No transactions yet.{" "}
							<Link
								href={uploadsHref}
								className="text-primary font-medium underline-offset-2 hover:underline"
							>
								Upload a document
							</Link>
						</p>
					) : (
						<ul>
							{transactions.map(transaction => {
								return (
									<li key={transaction.id} className="border-border border-b last:border-b-0">
										<Link
											href={transaction.href}
											className="hover:bg-muted/50 flex flex-col gap-2 rounded-xl px-1 py-3 transition sm:flex-row sm:items-center sm:gap-3"
										>
											<IconMark icon={File01Icon} tone="navy" />
											<span className="min-w-0 flex-1">
												<span className={cn("block font-semibold break-words", surfaceText.navy)}>
													{transaction.title}
												</span>
												<span className="text-muted-foreground block text-xs break-words">
													{format(new Date(transaction.when), "MMM d, yyyy")}
													{" · "}
													{attyLabel(transaction.counterpart)}
												</span>
											</span>
											<span className="flex items-center justify-between gap-3 sm:justify-end">
												<StatusPill status={transaction.status} />
												{transaction.amount !== null ? (
													<span
														className={cn("text-sm font-medium tabular-nums", surfaceText.navy)}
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
											</span>
										</Link>
									</li>
								)
							})}
						</ul>
					)}
				</SectionCard>
			</div>

			<div className="grid items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,0.95fr)_minmax(22rem,1.5fr)_minmax(0,0.95fr)]">
				<section className="border-border bg-card order-1 flex h-full flex-col rounded-xl border p-5">
					<h2 className={cn("mb-3 flex items-center gap-2 text-sm font-medium", surfaceText.navy)}>
						<HugeiconsIcon
							icon={Shield01FreeIcons}
							className="size-4"
							strokeWidth={2}
							aria-hidden
						/>
						Document Verification
					</h2>
					{identityBlocked ? (
						<div className="mb-3">
							<IdentityDuplicateBlockedNotice
								reference={profile.identityBlockedReference}
								showSupportLink={false}
							/>
						</div>
					) : null}
					<ul className="mt-1 flex flex-col gap-1">
						{identitySteps(profile).map(step => (
							<li key={step.label}>
								<Link
									href={kycHref}
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition"
								>
									<span className="text-foreground flex min-w-0 items-center gap-3 text-sm">
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											className={cn(
												"size-4 shrink-0",
												step.done && !(identityBlocked && step.label === "Identity verification")
													? surfaceText.teal
													: surfaceText.crimson
											)}
											strokeWidth={2}
											aria-hidden
										/>
										{step.label}
									</span>
									<span
										className={cn(
											"shrink-0 text-xs font-medium",
											identityBlocked && step.label === "Identity verification"
												? surfaceText.crimson
												: step.done
													? surfaceText.teal
													: surfaceText.crimson
										)}
									>
										{identityBlocked && step.label === "Identity verification"
											? "Blocked"
											: step.done
												? "Verified"
												: "Pending"}
									</span>
								</Link>
							</li>
						))}
					</ul>
				</section>

				<section className="border-border bg-card order-3 flex h-full flex-col rounded-xl border p-5 lg:col-span-2 xl:order-2 xl:col-span-1">
					<h2 className={cn("mb-4 flex items-center gap-2 text-sm font-medium", surfaceText.navy)}>
						<HugeiconsIcon icon={Award04FreeIcons} className="size-4" strokeWidth={2} aria-hidden />
						Quick Actions
					</h2>
					<div className="grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-2">
						<QuickAction
							href={findLawyerHref}
							icon={Calendar03Icon}
							tone="navy"
							title="Book Consultation"
							description="Find a lawyer or ENP and book a session."
						/>
						<QuickAction
							href={"/qchat" as Route}
							icon={Message01Icon}
							tone="teal"
							title="QChat"
							description="Message an ENP"
						/>
						<QuickAction
							onClick={() => setUploadOpen(true)}
							icon={Upload04Icon}
							tone="navy"
							title="Upload a document"
							description="Send a document for notarization."
						/>
						<QuickAction
							href={"/billing-statements" as Route}
							icon={CreditCardIcon}
							tone="teal"
							title="View Billing Statements"
							description="Quotes, payments, and receipts."
						/>
						<QuickAction
							href={verifyDocumentPageHref({})}
							icon={SecurityCheckFreeIcons}
							tone="crimson"
							title="Document verifier"
							description="Confirm a notarized PDF is authentic."
							wide
						/>
					</div>
				</section>

				<section className="border-border bg-card order-2 flex h-full flex-col rounded-xl border p-5 xl:order-3">
					<h2 className={cn("flex items-center gap-2 text-sm font-medium", surfaceText.navy)}>
						<HugeiconsIcon
							icon={HelpCircleFreeIcons}
							className={cn("size-4", surfaceText.teal)}
							strokeWidth={2}
							aria-hidden
						/>
						Need Help?
					</h2>
					<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
						We&apos;re here to assist you with your notarizations and account.
					</p>
					<a
						href={supportHref}
						{...(isNotarioPh ? { target: "_blank", rel: "noreferrer" } : {})}
						className={cn(buttonVariants({ size: "sm" }), "mt-4 w-full")}
					>
						Contact Support
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" strokeWidth={2} aria-hidden />
					</a>
					<div className="text-muted-foreground mt-4 space-y-2 text-sm">
						<p className="flex items-start gap-2">
							<HugeiconsIcon
								icon={Call02Icon}
								className={cn("mt-0.5 size-4 shrink-0", surfaceText.teal)}
								strokeWidth={2}
								aria-hidden
							/>
							<span>
								<span className="text-foreground font-medium">Call or Message</span>
								<br />
								{brand.supportHours}
							</span>
						</p>
						<p className="flex items-start gap-2">
							<HugeiconsIcon
								icon={Mail01Icon}
								className={cn("mt-0.5 size-4 shrink-0", surfaceText.teal)}
								strokeWidth={2}
								aria-hidden
							/>
							<span>
								<span className="text-foreground font-medium">Email</span>
								<br />
								<a href={`mailto:${brand.supportEmail}`} className="text-primary hover:underline">
									{brand.supportEmail}
								</a>
							</span>
						</p>
					</div>
				</section>
			</div>

			<div id="client-overview-signups" className="grid gap-5 lg:grid-cols-2">
				<FlatAccentCta
					tone="navy"
					icon={Award04FreeIcons}
					title="Are you a Lawyer?"
					description={`Join the ${brand.name} network and be part of a growing community of legal professionals.`}
					action={
						<Link
							href={"/enp-partner-network" as Route}
							className={flatAccentButtonClass("primary", "w-full sm:w-auto")}
						>
							Learn More
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								className="size-4"
								strokeWidth={2}
								aria-hidden
							/>
						</Link>
					}
				/>
				<FlatAccentCta
					tone="teal"
					icon={Award04FreeIcons}
					title="Want to apply as an ENP?"
					description={`Become a Supreme Court-commissioned Electronic Notary Public (ENP) on ${brand.name}.`}
					action={
						<ApplyAsEnpButton
							profile={profile}
							visibility="always"
							glyph="arrow"
							className={flatAccentButtonClass("primary", "w-full sm:w-auto")}
						/>
					}
				/>
			</div>

			<EnotarizationPhNotice />

			<GatedUploadDocumentDialog open={uploadOpen} onOpenChange={setUploadOpen} />
		</div>
	)
}
