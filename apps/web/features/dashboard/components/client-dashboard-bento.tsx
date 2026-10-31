"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01FreeIcons,
	ArrowRight01Icon,
	Award04FreeIcons,
	Calendar03Icon,
	Call02Icon,
	CheckmarkCircle02Icon,
	CreditCardIcon,
	File01Icon,
	HelpCircleFreeIcons,
	Mail01Icon,
	Message01Icon,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
	Upload04Icon,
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
import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	surfaceEdge,
	surfaceMark,
	surfaceRail,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { appointmentLobbyPath } from "@/features/appointments/lib/appointment-lobby-routes"
import { canAccessMeetingLobby } from "@/features/appointments/lib/meeting-access"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { UploadDocumentDialog } from "@/features/document-review/components/upload-document-dialog"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { ClientDashboardGuidesMenu } from "@/features/guided-tours/components/client-dashboard-guides-menu"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"
import { usePhNoticeInitiallyHidden } from "@/features/navigation/lib/ph-notice-hidden"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { useAllMeetingRecordingsQuery } from "@/features/recordings/api/recordings.hooks"

const CLOSED_APPOINTMENT = new Set<Appointment["status"]>(["cancelled", "declined"])
const CLOSED_REVIEW = new Set<DocumentReviewRequest["status"]>([
	"cancelled",
	"rejected",
	"declined",
])
const READY_REVIEW = new Set<DocumentReviewRequest["status"]>(["open", "pending", "quote_sent"])

type TxTone = "paid" | "completed" | "pending" | "quote"

interface RecentTransaction {
	id: string
	title: string
	when: string
	counterpart: string | null
	tone: TxTone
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
	const completed = appointments.filter(appointment => appointment.status === "ended").length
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
		if (review.status === "approved") completed += 1
		else if (READY_REVIEW.has(review.status)) ready += 1
		else uploaded += 1
	}

	for (const appointment of appointments) {
		if (linkedAppointmentIds.has(appointment.id) || CLOSED_APPOINTMENT.has(appointment.status))
			continue
		if (appointment.documentsCount <= 0) continue
		if (appointment.status === "ended") completed += appointment.documentsCount
		else if (
			appointment.status === "confirmed" ||
			appointment.status === "in_session" ||
			appointment.status === "quote_sent"
		) {
			ready += appointment.documentsCount
		} else {
			uploaded += appointment.documentsCount
		}
	}

	return { ready, completed, uploaded, total: ready + completed + uploaded }
}

function appointmentTone(status: Appointment["status"]): TxTone {
	if (status === "ended") return "completed"
	if (status === "confirmed" || status === "in_session") return "paid"
	if (status === "quote_sent") return "quote"
	return "pending"
}

function reviewTone(status: DocumentReviewRequest["status"]): TxTone {
	if (status === "approved") return "completed"
	if (status === "quote_sent") return "quote"
	return "pending"
}

function recentTransactions(
	appointments: Appointment[],
	reviews: DocumentReviewRequest[]
): RecentTransaction[] {
	const appointmentIds = new Set(appointments.map(appointment => appointment.id))
	const rows: RecentTransaction[] = []

	for (const appointment of appointments) {
		if (CLOSED_APPOINTMENT.has(appointment.status)) continue
		rows.push({
			id: appointment.id,
			title: appointment.title,
			when: appointment.scheduledAt,
			counterpart: appointment.enpName,
			tone: appointmentTone(appointment.status),
			amount: appointment.quoteTotalPhp ?? null,
			href: `/appointments/${appointment.id}` as Route,
		})
	}

	for (const review of reviews) {
		if (review.approvedAppointmentId && appointmentIds.has(review.approvedAppointmentId)) continue
		if (CLOSED_REVIEW.has(review.status)) continue
		rows.push({
			id: review.id,
			title: review.title,
			when: review.createdAt,
			counterpart: review.enpName,
			tone: reviewTone(review.status),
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

type StatusVariant = "success" | "warning" | "info" | "neutral"

const TX_PILL: Record<TxTone, { label: string; variant: StatusVariant }> = {
	paid: { label: "Paid", variant: "success" },
	completed: { label: "Completed", variant: "success" },
	quote: { label: "Quote sent", variant: "info" },
	pending: { label: "Pending", variant: "warning" },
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
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
	value: number
	detail: React.ReactNode
	loading?: boolean
	tone: SurfaceTone
}) {
	return (
		<Link
			href={href}
			className={cn(
				"border-border bg-card text-foreground hover:bg-muted/40 flex items-center gap-4 rounded-xl border border-t-2 px-4 py-4 transition sm:px-5",
				// One accent: navy, crimson only when something needs action.
				surfaceEdge[tone === "crimson" ? "crimson" : "navy"]
			)}
		>
			<IconMark icon={icon} tone={tone} />
			<div className="min-w-0 flex-1">
				<p className="text-muted-foreground text-xs font-medium">{label}</p>
				<p className={cn("mt-1.5 text-2xl leading-none font-bold tabular-nums", surfaceText[tone])}>
					{loading ? "…" : value}
				</p>
				<div className="text-muted-foreground mt-2 text-xs leading-relaxed">{detail}</div>
			</div>
			<HugeiconsIcon
				icon={ArrowRight01Icon}
				className="text-muted-foreground size-4 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
		</Link>
	)
}

function CountLine({ children }: { children: React.ReactNode }) {
	return <p className="break-words">{children}</p>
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
				<h2
					className={cn(
						"flex min-w-0 items-center gap-2 text-base font-semibold",
						surfaceText.navy
					)}
				>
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
				"flex w-14 shrink-0 flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-center",
				surfaceMark.navy
			)}
		>
			<span className="text-xs font-semibold tracking-wide uppercase">{format(date, "MMM")}</span>
			<span className="text-lg leading-none font-bold">{format(date, "d")}</span>
			<span className="text-xs">{format(date, "EEE")}</span>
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
	primary = false,
}: {
	href?: Route
	onClick?: () => void
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	title: string
	description: string
	tone?: SurfaceTone
	wide?: boolean
	/** The card's single primary action (filled). */
	primary?: boolean
}) {
	const className = cn(
		"flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left transition",
		primary
			? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
			: "border-border bg-card hover:bg-muted/40",
		wide && "sm:col-span-2 xl:col-span-1"
	)
	const body = (
		<>
			{primary ? (
				<span className="bg-primary-foreground/15 flex size-8 shrink-0 items-center justify-center rounded-md">
					<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} aria-hidden />
				</span>
			) : (
				<IconMark icon={icon} tone={tone} />
			)}
			<span className="min-w-0 flex-1">
				<span
					className={cn(
						"block text-sm font-semibold",
						primary ? "text-inherit" : "text-foreground"
					)}
				>
					{title}
				</span>
				<span
					className={cn(
						"mt-0.5 block text-xs leading-relaxed",
						primary ? "text-primary-foreground" : "text-muted-foreground"
					)}
				>
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className={cn(
					"size-4 shrink-0",
					primary ? "text-primary-foreground" : "text-muted-foreground"
				)}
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
	const identityBlocked = isIdentityBlockedAsDuplicate(profile)
	const identityNeedsAction = identityBlocked || profile.identityStatus !== "verified"
	const openQuotes = appointmentStatusCounts
		? appointmentStatusCounts.pending + appointmentStatusCounts.quote_sent
		: appointments.filter(
				appointment => appointment.status === "pending" || appointment.status === "quote_sent"
			).length
	const actionCount = (identityNeedsAction ? 1 : 0) + openQuotes + pendingSignatures
	const documents = documentBuckets(reviews, appointments)
	const appointmentCounts = appointmentSummary(appointmentStatusCounts, appointments)
	const shownAppointments = upcomingAppointments(appointments)
	const firstJoinableIndex = shownAppointments.findIndex(appointment =>
		canAccessMeetingLobby(appointment, { viewerUserId: profile.id })
	)
	const transactions = recentTransactions(appointments, reviews)
	const displayName = clientDashboardName(profile)
	const welcome = displayName ? `Welcome back, ${displayName}!` : "Welcome back!"
	const phNoticeInitiallyHidden = usePhNoticeInitiallyHidden()
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = bookAppointmentHref("appointments") as Route
	const uploadsHref = bookAppointmentHref("uploads") as Route
	const signingHref = bookAppointmentHref("ien-signing") as Route
	const findLawyerHref = bookAppointmentHref("find-lawyer") as Route
	const actionHref: Route = identityNeedsAction
		? kycHref
		: pendingSignatures > 0
			? signingHref
			: appointmentsHref
	const supportHref = isNotarioPh ? "https://support.notario.ph/" : `mailto:${brand.supportEmail}`

	return (
		<div className="space-y-4 sm:space-y-5">
			<div className="flex min-w-0 items-center gap-3 sm:gap-4">
				<Avatar className="size-10 sm:size-12">
					{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
					<AvatarFallback className={cn("text-sm font-medium", surfaceSolid.navy)}>
						{initialsFrom(displayName || profile.name || "")}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0">
					<h1
						className={cn(
							"text-2xl leading-tight font-bold tracking-tight break-words sm:text-3xl",
							surfaceText.navy
						)}
					>
						{welcome}
					</h1>
					<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
						Manage your notarizations, documents, and appointments in one place.
					</p>
					{profile.firmBranding?.name ? (
						<p className="text-muted-foreground mt-1 text-sm break-words">
							Client of{" "}
							<span className="text-foreground font-medium">{profile.firmBranding.name}</span>
						</p>
					) : null}
					<div className="mt-2 sm:mt-3">
						<ClientDashboardGuidesMenu />
					</div>
				</div>
			</div>

			<EnotarizationPhNotice initiallyHidden={phNoticeInitiallyHidden} compact />

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					href={actionHref}
					icon={File01Icon}
					tone={actionCount > 0 ? "crimson" : "navy"}
					label="Action Required"
					value={actionCount}
					loading={appointmentsLoading || pendingQ.isPending}
					detail={actionCount > 0 ? "Please complete your pending items." : "You're all caught up."}
				/>
				<StatCard
					href={uploadsHref}
					icon={File01Icon}
					tone="navy"
					label="Document Progress"
					value={documents.total}
					loading={appointmentsLoading || reviewsQ.isPending}
					detail={
						<>
							<CountLine>{documents.ready} ready for review</CountLine>
							<CountLine>{documents.completed} completed</CountLine>
							<CountLine>{documents.uploaded} uploaded</CountLine>
						</>
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Calendar03Icon}
					tone="teal"
					label="Appointments"
					value={appointmentCounts.total}
					loading={appointmentsLoading}
					detail={
						<>
							<CountLine>{appointmentCounts.upcoming} upcoming</CountLine>
							<CountLine>{appointmentCounts.completed} completed</CountLine>
						</>
					}
				/>
				<StatCard
					href={"/recordings" as Route}
					icon={Video01Icon}
					tone="teal"
					label="Session Recordings"
					value={recordingCount}
					loading={recordingsQ.isPending}
					detail={
						<>
							<CountLine>{recordingCount} available</CountLine>
							<CountLine>0 expiring soon</CountLine>
						</>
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
							{shownAppointments.map((appointment, index) => {
								const detailsHref = `/appointments/${appointment.id}` as Route
								const canJoin = canAccessMeetingLobby(appointment, { viewerUserId: profile.id })
								// One filled primary per card: the first joinable row's Join Session,
								// otherwise the first row's View Details.
								const isPrimaryJoin = canJoin && index === firstJoinableIndex
								const isPrimaryDetails = index === 0 && firstJoinableIndex === -1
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
												<Badge variant="info">
													<HugeiconsIcon
														icon={Video01Icon}
														className="size-3"
														strokeWidth={2}
														aria-hidden
													/>
													{place}
												</Badge>
											</p>
										</div>
										<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
											{HIDE_SCHEDULE_TIMES ? null : (
												<p className="text-foreground text-sm font-medium">
													{format(new Date(appointment.scheduledAt), "h:mm a")}
												</p>
											)}
											{canJoin ? (
												<Link
													href={appointmentLobbyPath(appointment.id, profile.role)}
													className={cn(
														buttonVariants({
															variant: isPrimaryJoin ? "default" : "outline",
															size: "sm",
														}),
														"w-full sm:w-auto sm:min-w-28"
													)}
												>
													Join Session
												</Link>
											) : (
												<Link
													href={detailsHref}
													className={cn(
														buttonVariants({
															variant: isPrimaryDetails ? "default" : "outline",
															size: "sm",
														}),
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
								const pill = TX_PILL[transaction.tone]
								return (
									<li key={transaction.id} className="border-border border-b last:border-b-0">
										<Link
											href={transaction.href}
											className="hover:bg-muted/50 flex flex-col gap-2 rounded-xl px-1 py-3 transition sm:flex-row sm:items-center sm:gap-3"
										>
											<IconMark
												icon={File01Icon}
												tone={transaction.tone === "pending" ? "crimson" : "navy"}
											/>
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
												<Badge variant={pill.variant}>{pill.label}</Badge>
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

			<div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,1.4fr)_minmax(0,1fr)]">
				<section className="border-border bg-card order-1 flex flex-col self-start rounded-xl border p-4 sm:p-5">
					<h2
						className={cn("mb-2 flex items-center gap-2 text-base font-semibold", surfaceText.navy)}
					>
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
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 pr-3 transition"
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
									<Badge
										variant={
											identityBlocked && step.label === "Identity verification"
												? "destructive"
												: step.done
													? "success"
													: "warning"
										}
									>
										{identityBlocked && step.label === "Identity verification"
											? "Blocked"
											: step.done
												? "Verified"
												: "Pending"}
									</Badge>
								</Link>
							</li>
						))}
					</ul>
				</section>

				<section className="border-border bg-card order-3 flex flex-col rounded-xl border p-4 sm:p-5 lg:col-span-2 xl:order-2 xl:col-span-1">
					<h2
						className={cn("mb-3 flex items-center gap-2 text-base font-semibold", surfaceText.navy)}
					>
						<HugeiconsIcon icon={Award04FreeIcons} className="size-4" strokeWidth={2} aria-hidden />
						Quick Actions
					</h2>
					{/* One column at xl so tile labels wrap to 2 lines at most in the narrower middle column. */}
					<div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
						<QuickAction
							href={findLawyerHref}
							icon={Calendar03Icon}
							tone="navy"
							title="Book Consultation"
							primary
							description="Find a lawyer or ENP and book a session."
						/>
						<QuickAction
							href={"/messages" as Route}
							icon={Message01Icon}
							tone="teal"
							title="QChat"
							description="Message an ENP"
						/>
						<QuickAction
							onClick={() => setUploadOpen(true)}
							icon={Upload04Icon}
							tone="navy"
							title="Upload Documents"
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

				<section className="border-border bg-card order-2 flex flex-col self-start rounded-xl border p-4 sm:p-5 xl:order-3">
					<h2 className={cn("flex items-center gap-2 text-base font-semibold", surfaceText.navy)}>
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
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 w-full")}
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
								Mon – Fri, 8:00 AM – 5:00 PM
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

			<div className="grid gap-4 lg:grid-cols-2">
				<section
					className={cn(
						"border-border bg-card flex flex-col gap-3 rounded-xl border border-l-4 p-5 sm:flex-row sm:items-center",
						surfaceRail.navy
					)}
				>
					<IconMark icon={Award04FreeIcons} tone="navy" />
					<div className="min-w-0 flex-1">
						<h2 className={cn("text-base font-semibold break-words", surfaceText.navy)}>
							Are you a Lawyer?
						</h2>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
							Join the {brand.name} network and be part of a growing community of legal
							professionals.
						</p>
						<Link
							href={findLawyerHref}
							className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}
						>
							Learn More
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								className="size-4"
								strokeWidth={2}
								aria-hidden
							/>
						</Link>
					</div>
				</section>

				<section
					className={cn(
						"border-border bg-card flex flex-col gap-3 rounded-xl border border-l-4 p-5 sm:flex-row sm:items-center",
						surfaceRail.teal
					)}
				>
					<IconMark icon={File01Icon} tone="teal" />
					<div className="min-w-0 flex-1">
						<h2 className={cn("text-base font-semibold break-words", surfaceText.navy)}>
							Want to apply as an ENP?
						</h2>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
							Become an accredited Electronic Notary Public (ENP) on {brand.name}.
						</p>
						<div className="mt-3">
							<ApplyAsEnpButton
								profile={profile}
								visibility="always"
								className="border-border bg-background text-foreground hover:bg-muted border"
							/>
						</div>
					</div>
				</section>
			</div>

			<UploadDocumentDialog open={uploadOpen} onOpenChange={setUploadOpen} />
		</div>
	)
}
