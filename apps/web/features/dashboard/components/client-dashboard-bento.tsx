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
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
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
import { identityReverificationBadgeLabel } from "@/features/kyc/lib/identity-reverification-copy"
import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"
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

function identityHeadline(profile: UserProfile, blocked: boolean): string {
	if (blocked) return "Identity already registered"
	switch (profile.identityStatus) {
		case "verified":
			return "Your Identity is Verified"
		case "pending":
			return "Your identity is under review"
		case "rejected":
			return "Identity verification needs another try"
		case "expired":
			return "Your identity verification expired"
		default:
			return "Verify your identity"
	}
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

const TX_PILL: Record<TxTone, { label: string; className: string }> = {
	paid: {
		label: "Paid",
		className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
	},
	completed: {
		label: "Completed",
		className: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
	},
	quote: {
		label: "Quote sent",
		className: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
	},
	pending: {
		label: "Pending",
		className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
	},
}

function IconBubble({
	icon,
	className,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	className: string
}) {
	return (
		<span
			className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", className)}
		>
			<HugeiconsIcon icon={icon} className="size-6" strokeWidth={2} aria-hidden />
		</span>
	)
}

function StatCard({
	href,
	icon,
	iconClassName,
	label,
	value,
	detail,
	loading,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	iconClassName: string
	label: string
	value: number
	detail: React.ReactNode
	loading?: boolean
}) {
	return (
		<Link
			href={href}
			className="border-border bg-card text-foreground hover:border-primary/30 flex items-center gap-3 rounded-2xl border p-4 shadow-sm transition hover:shadow-md"
		>
			<IconBubble icon={icon} className={iconClassName} />
			<div className="min-w-0 flex-1">
				<p className="text-muted-foreground text-sm">{label}</p>
				<p className="text-foreground text-3xl leading-none font-bold tabular-nums">
					{loading ? "…" : value}
				</p>
				<div className="text-muted-foreground mt-1.5 text-xs leading-relaxed">{detail}</div>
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

function CountLine({ color, children }: { color: string; children: React.ReactNode }) {
	return (
		<p className="flex items-center gap-1.5">
			<span className={cn("size-1.5 shrink-0 rounded-full", color)} aria-hidden />
			<span className="break-words">{children}</span>
		</p>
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
		<section className="border-border bg-card flex min-w-0 flex-col rounded-2xl border p-4 shadow-sm sm:p-5">
			<div className="mb-2 flex items-center justify-between gap-3">
				<h2 className="text-foreground flex min-w-0 items-center gap-2 text-base font-semibold sm:text-lg">
					<HugeiconsIcon
						icon={icon}
						className="text-primary size-5 shrink-0"
						strokeWidth={2}
						aria-hidden
					/>
					<span className="break-words">{title}</span>
				</h2>
				<Link
					href={viewAllHref}
					className={cn(
						buttonVariants({ variant: "outline", size: "sm" }),
						"shrink-0 rounded-full"
					)}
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
		<div className="bg-muted text-foreground flex w-14 shrink-0 flex-col items-center rounded-xl px-1 py-1.5 text-center">
			<span className="text-[10px] font-semibold tracking-wide uppercase">
				{format(date, "MMM")}
			</span>
			<span className="text-lg leading-none font-bold">{format(date, "d")}</span>
			<span className="text-muted-foreground text-[10px]">{format(date, "EEE")}</span>
		</div>
	)
}

function QuickAction({
	href,
	onClick,
	icon,
	iconClassName,
	tileClassName,
	title,
	description,
	wide = false,
}: {
	href?: Route
	onClick?: () => void
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	iconClassName: string
	tileClassName: string
	title: string
	description: string
	wide?: boolean
}) {
	const className = cn(
		"relative flex min-w-0 rounded-2xl p-4 text-left transition hover:shadow-sm",
		wide ? "flex-row items-center gap-3 sm:col-span-2" : "min-h-40 flex-col items-start gap-3",
		tileClassName
	)
	const body = (
		<>
			<span
				className={cn(
					"flex size-11 shrink-0 items-center justify-center rounded-xl",
					iconClassName
				)}
			>
				<HugeiconsIcon icon={icon} className="size-5" strokeWidth={2} aria-hidden />
			</span>
			<span className="min-w-0">
				<span className="text-foreground block text-sm leading-snug font-semibold">{title}</span>
				<span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className={cn(
					"text-muted-foreground size-4 shrink-0",
					wide ? "ml-auto" : "absolute top-4 right-4"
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
	const transactions = recentTransactions(appointments, reviews)
	const displayName = clientDashboardName(profile)
	const welcome = displayName ? `Welcome back, ${displayName}!` : "Welcome back!"
	const reverificationLabel =
		profile.identityStatus === "verified" ? identityReverificationBadgeLabel(profile) : null
	const profileHref = profilePath(profile.role)
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = bookAppointmentHref("appointments") as Route
	const uploadsHref = bookAppointmentHref("uploads") as Route
	const signingHref = bookAppointmentHref("ien-signing") as Route
	const findNotaryHref = bookAppointmentHref("find-notary") as Route
	const actionHref: Route = identityNeedsAction
		? kycHref
		: pendingSignatures > 0
			? signingHref
			: appointmentsHref
	const supportHref = isNotarioPh ? "https://support.notario.ph/" : `mailto:${brand.supportEmail}`

	return (
		<div className="space-y-4 sm:space-y-5">
			<div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
				<div className="flex min-w-0 items-center gap-4">
					<Avatar className="size-16 sm:size-20">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
							{initialsFrom(displayName || profile.name || "")}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0">
						<h1 className="text-foreground text-2xl font-bold break-words sm:text-3xl">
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
						<div className="mt-3">
							<ClientDashboardGuidesMenu />
						</div>
					</div>
				</div>

				<section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sky-950 sm:flex-row sm:items-center sm:p-5 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<div className="relative flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/70 dark:text-sky-100">
						<HugeiconsIcon
							icon={Shield01FreeIcons}
							className="size-8"
							strokeWidth={2}
							aria-hidden
						/>
						{profile.identityStatus === "verified" && !identityBlocked ? (
							<span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									className="size-4"
									strokeWidth={2}
									aria-hidden
								/>
							</span>
						) : null}
					</div>
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-base font-semibold break-words">
								{identityHeadline(profile, identityBlocked)}
							</h2>
							{reverificationLabel ? <Badge variant="outline">{reverificationLabel}</Badge> : null}
						</div>
						<p className="mt-1 text-sm leading-relaxed break-words opacity-80">
							{identityBlocked
								? "This identity is already registered to another account. Booking stays locked until support reviews it."
								: profile.identityStatus === "verified"
									? `You can now book accredited Electronic Notaries Public (ENPs) and access all services on ${brand.shortName}.`
									: "Complete liveness check and upload a valid government ID to book sessions and message your notary."}
						</p>
					</div>
					<Link
						href={identityNeedsAction ? kycHref : profileHref}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"bg-card shrink-0 rounded-full"
						)}
					>
						{identityNeedsAction ? "Continue verification" : "View Profile"}
					</Link>
				</section>
			</div>

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					href={actionHref}
					icon={File01Icon}
					iconClassName="bg-blue-600 text-white"
					label="Action Required"
					value={actionCount}
					loading={appointmentsLoading || pendingQ.isPending}
					detail={actionCount > 0 ? "Please complete your pending items." : "You're all caught up."}
				/>
				<StatCard
					href={uploadsHref}
					icon={File01Icon}
					iconClassName="bg-emerald-500 text-white"
					label="Document Progress"
					value={documents.total}
					loading={appointmentsLoading || reviewsQ.isPending}
					detail={
						<>
							<CountLine color="bg-emerald-500">{documents.ready} Ready for review</CountLine>
							<CountLine color="bg-sky-500">{documents.completed} Completed</CountLine>
							<CountLine color="bg-amber-500">{documents.uploaded} Uploaded</CountLine>
						</>
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Calendar03Icon}
					iconClassName="bg-violet-600 text-white"
					label="Appointments"
					value={appointmentCounts.total}
					loading={appointmentsLoading}
					detail={
						<>
							<CountLine color="bg-violet-500">{appointmentCounts.upcoming} Upcoming</CountLine>
							<CountLine color="bg-emerald-500">{appointmentCounts.completed} Completed</CountLine>
						</>
					}
				/>
				<StatCard
					href={"/recordings" as Route}
					icon={Video01Icon}
					iconClassName="bg-rose-500 text-white"
					label="Session Recordings"
					value={recordingCount}
					loading={recordingsQ.isPending}
					detail={
						<>
							<CountLine color="bg-emerald-500">{recordingCount} Available</CountLine>
							<CountLine color="bg-amber-500">0 Expiring soon</CountLine>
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
								href={findNotaryHref}
								className="text-primary font-medium underline-offset-2 hover:underline"
							>
								Book a consultation
							</Link>
						</p>
					) : (
						<ul>
							{shownAppointments.map(appointment => {
								const detailsHref = `/appointments/${appointment.id}` as Route
								const canJoin = canAccessMeetingLobby(appointment, { viewerUserId: profile.id })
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
												className="text-foreground font-semibold break-words hover:underline"
											>
												{appointment.title}
											</Link>
											<p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
												<span className="break-words">{attyLabel(appointment.enpName)}</span>
												<span className="border-border inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5">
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
											{canJoin ? (
												<Link
													href={appointmentLobbyPath(appointment.id, profile.role)}
													className={cn(
														buttonVariants({ size: "sm" }),
														"w-full rounded-full sm:w-auto sm:min-w-28"
													)}
												>
													Join Session
												</Link>
											) : (
												<Link
													href={detailsHref}
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														"w-full rounded-full sm:w-auto sm:min-w-28"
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
											<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-950/40 dark:text-rose-300">
												<HugeiconsIcon
													icon={File01Icon}
													className="size-5"
													strokeWidth={2}
													aria-hidden
												/>
											</span>
											<span className="min-w-0 flex-1">
												<span className="text-foreground block font-semibold break-words">
													{transaction.title}
												</span>
												<span className="text-muted-foreground block text-xs break-words">
													{format(new Date(transaction.when), "MMM d, yyyy")}
													{" · "}
													{attyLabel(transaction.counterpart)}
												</span>
											</span>
											<span className="flex items-center justify-between gap-3 sm:justify-end">
												<span
													className={cn(
														"rounded-full px-2.5 py-1 text-xs font-semibold",
														pill.className
													)}
												>
													{pill.label}
												</span>
												{transaction.amount !== null ? (
													<span className="text-sm font-semibold text-sky-600 tabular-nums dark:text-sky-300">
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
				<section className="border-border bg-card order-1 flex h-full flex-col rounded-2xl border p-5 shadow-sm">
					<h2 className="text-foreground mb-3 flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon
							icon={Shield01FreeIcons}
							className="text-primary size-5"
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
					<ul className="mt-1 flex flex-1 flex-col justify-center gap-1">
						{identitySteps(profile).map(step => (
							<li key={step.label}>
								<Link
									href={kycHref}
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition"
								>
									<span className="text-foreground flex min-w-0 items-center gap-3 text-sm">
										<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												className="size-4"
												strokeWidth={2}
												aria-hidden
											/>
										</span>
										{step.label}
									</span>
									<span
										className={
											step.done
												? "shrink-0 text-xs font-semibold tracking-wide text-emerald-600 dark:text-emerald-300"
												: "shrink-0 text-xs font-semibold tracking-wide text-amber-600 dark:text-amber-300"
										}
									>
										{identityBlocked && step.label === "Identity verification"
											? "Blocked"
											: step.done
												? "VERIFIED"
												: "Pending"}
									</span>
								</Link>
							</li>
						))}
					</ul>
				</section>

				<section className="border-border bg-card order-3 flex h-full flex-col rounded-2xl border p-5 shadow-sm lg:col-span-2 xl:order-2 xl:col-span-1">
					<h2 className="text-foreground mb-4 flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon
							icon={Award04FreeIcons}
							className="size-5 text-amber-500"
							strokeWidth={2}
							aria-hidden
						/>
						Quick Actions
					</h2>
					<div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
						<QuickAction
							href={findNotaryHref}
							icon={Calendar03Icon}
							iconClassName="bg-indigo-600 text-white"
							tileClassName="bg-indigo-50 dark:bg-indigo-950/40"
							title="Book Consultation"
							description="Find a lawyer or ENP and book a session."
						/>
						<QuickAction
							href={"/messages" as Route}
							icon={Message01Icon}
							iconClassName="bg-violet-600 text-white"
							tileClassName="bg-violet-50 dark:bg-violet-950/40"
							title="QChat"
							description="Message an ENP"
						/>
						<QuickAction
							onClick={() => setUploadOpen(true)}
							icon={Upload04Icon}
							iconClassName="bg-fuchsia-600 text-white"
							tileClassName="bg-fuchsia-50 dark:bg-fuchsia-950/40"
							title="Upload Documents"
							description="Send a document for notarization."
						/>
						<QuickAction
							href={"/billing-statements" as Route}
							icon={CreditCardIcon}
							iconClassName="bg-amber-500 text-white"
							tileClassName="bg-amber-50 dark:bg-amber-950/40"
							title="View Billing Statements"
							description="Quotes, payments, and receipts."
						/>
						<QuickAction
							href={verifyDocumentPageHref({})}
							icon={SecurityCheckFreeIcons}
							iconClassName="bg-emerald-600 text-white"
							tileClassName="bg-emerald-50 dark:bg-emerald-950/40"
							title="Document verifier"
							description="Confirm a notarized PDF is authentic."
							wide
						/>
					</div>
				</section>

				<section className="border-border bg-card order-2 flex h-full flex-col rounded-2xl border p-5 shadow-sm xl:order-3">
					<h2 className="text-foreground flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon
							icon={HelpCircleFreeIcons}
							className="text-primary size-5"
							strokeWidth={2}
							aria-hidden
						/>
						Need Help?
					</h2>
					<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
						We're here to assist you with your notarizations and account.
					</p>
					<a
						href={supportHref}
						{...(isNotarioPh ? { target: "_blank", rel: "noreferrer" } : {})}
						className={cn(buttonVariants({ size: "sm" }), "mt-4 w-full rounded-xl")}
					>
						Contact Support
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" strokeWidth={2} aria-hidden />
					</a>
					<div className="text-muted-foreground mt-4 space-y-2 text-sm">
						<p className="flex items-start gap-2">
							<HugeiconsIcon
								icon={Call02Icon}
								className="mt-0.5 size-4 shrink-0"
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
								className="mt-0.5 size-4 shrink-0"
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
				<section className="flex flex-col gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-5 text-sky-950 sm:flex-row sm:items-center dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white">
						<HugeiconsIcon icon={Award04FreeIcons} className="size-7" strokeWidth={2} aria-hidden />
					</span>
					<div className="min-w-0 flex-1">
						<h2 className="text-lg font-semibold break-words">Are you a Lawyer?</h2>
						<p className="mt-1 text-sm leading-relaxed break-words opacity-80">
							Join the {brand.name} network and be part of a growing community of legal
							professionals.
						</p>
						<Link
							href={findNotaryHref}
							className={cn(
								buttonVariants({ variant: "outline", size: "sm" }),
								"bg-card mt-3 rounded-full text-sky-950 dark:bg-sky-900 dark:text-sky-50"
							)}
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

				<section className="flex flex-col gap-4 rounded-2xl border border-violet-100 bg-violet-50 p-5 text-violet-950 sm:flex-row sm:items-center dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-50">
					<span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white">
						<HugeiconsIcon icon={File01Icon} className="size-7" strokeWidth={2} aria-hidden />
					</span>
					<div className="min-w-0 flex-1">
						<h2 className="text-lg font-semibold break-words">Want to apply as an ENP?</h2>
						<p className="mt-1 text-sm leading-relaxed break-words opacity-80">
							Become an accredited Electronic Notary Public (ENP) on {brand.name}.
						</p>
						<div className="mt-3">
							<ApplyAsEnpButton
								profile={profile}
								visibility="always"
								className="h-10 rounded-full bg-violet-600 px-4 text-sm text-white hover:bg-violet-700"
							/>
						</div>
					</div>
				</section>
			</div>

			<UploadDocumentDialog open={uploadOpen} onOpenChange={setUploadOpen} />
		</div>
	)
}
