"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Alert02FreeIcons,
	ArrowRight01FreeIcons,
	Award04FreeIcons,
	BookOpen01Icon,
	Calendar03Icon,
	Call02Icon,
	CheckmarkCircle02Icon,
	Download04FreeIcons,
	File01Icon,
	HelpCircleFreeIcons,
	Invoice01Icon,
	LicenseFreeIcons,
	Mail01Icon,
	Message01Icon,
	RefreshIcon,
	Shield01FreeIcons,
	SignatureFreeIcons,
	StampFreeIcons,
	UserIcon,
	Video01Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import { sessionUsesVideoMeeting, type Appointment, type UserProfile } from "@repo/contracts"

import { brand, isNotarioPh } from "@/core/brand/brand"
import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	surfaceMark,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { appointmentLobbyPath } from "@/features/appointments/lib/appointment-lobby-routes"
import { canAccessMeetingLobby } from "@/features/appointments/lib/meeting-access"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { EnpCommissionCertificateFileActions } from "@/features/enp-commission-certificate/components/enp-commission-certificate-file-actions"
import {
	isEnpNotarizationRowFrozen,
	NotarizationUnavailableLine,
} from "@/features/enp-commission-certificate/components/enp-commission-revoked-notice"
import { StartEnpDashboardTourButton } from "@/features/guided-tours/components/start-enp-dashboard-tour-button"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { StatusPill } from "@/features/notary-directory/components/client-status-pill"
import { clientStatusFromAppointment } from "@/features/notary-directory/lib/client-transaction-rows"
import { profilePath } from "@/features/profile/lib/profile-routes"

import {
	flatAccentButtonClass,
	FlatAccentCert,
	FlatAccentChip,
	FlatAccentChips,
	FlatAccentNote,
	FlatAccentStat,
	FlatAccentStatusPill,
	type ClientStatTone,
} from "./dashboard-flat-accent"

const CLOSED = new Set<Appointment["status"]>(["cancelled", "declined"])

function formatPeso(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function enpDisplayName(profile: UserProfile): string {
	const named = [profile.firstName?.trim(), profile.lastName?.trim()].filter(Boolean).join(" ")
	if (named) return named
	const parts = profile.name?.trim().split(/\s+/).filter(Boolean) ?? []
	return parts[0] ?? ""
}

function withAttyPrefix(name: string): string {
	if (/^atty\.?\s/i.test(name)) return name
	return `Atty. ${name}`
}

function initialsFrom(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "EN"
	return parts
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")
}

function clientLabel(name: string | null | undefined): string {
	const trimmed = name?.trim()
	return trimmed || "Client not assigned"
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

function shownAppointments(appointments: Appointment[]): Appointment[] {
	const open = appointments
		.filter(appointment => !CLOSED.has(appointment.status) && appointment.status !== "ended")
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

function recentSessions(appointments: Appointment[]): Appointment[] {
	return appointments
		.filter(appointment => !CLOSED.has(appointment.status))
		.toSorted(
			(left, right) => new Date(right.scheduledAt).getTime() - new Date(left.scheduledAt).getTime()
		)
		.slice(0, 3)
}

function sessionPlace(appointment: Appointment): string {
	if (!sessionUsesVideoMeeting(appointment.sessionMode)) return "In person"
	return appointment.sessionMode === "hybrid" ? "Hybrid" : "Online"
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
	valueSize = "default",
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
	value: string
	detail: React.ReactNode
	loading?: boolean
	tone: ClientStatTone
	valueColor?: "ink" | "red" | "tone"
	valueSize?: "default" | "money"
}) {
	return (
		<FlatAccentStat
			href={href}
			icon={icon}
			tone={tone}
			label={label}
			value={loading ? "…" : value}
			valueColor={valueColor}
			valueSize={valueSize}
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
	icon,
	title,
	description,
	tone = "navy",
	wide = false,
	external = false,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	title: string
	description: string
	tone?: SurfaceTone
	wide?: boolean
	external?: boolean
}) {
	return (
		<Link
			href={href}
			{...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
			className={cn(
				"hover:bg-muted/50 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 text-left transition",
				wide && "sm:col-span-2"
			)}
		>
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
		</Link>
	)
}

export function EnpDashboardHome({
	profile,
	appointments,
	appointmentsLoading,
	pendingCount,
	availableDocumentsCount = 0,
	pendingTransactionsCount = 0,
	activeCount,
	upcomingCount,
	completedCount,
	appointmentTotal,
	quotedTotal,
	certificationLabel,
	onboardingLabel,
	scLabel,
	scHint,
	certId,
	certified,
	certificateHint,
	canViewCertificate,
	certificateViewDisabled,
	onViewCertificate,
	onDownloadCertificate,
	onRefreshCertificate,
	refreshing,
	courseHref,
	verifyHref,
	commissionHref,
	commissionLabel,
	showCommission,
}: {
	profile: UserProfile
	appointments: Appointment[]
	appointmentsLoading: boolean
	pendingCount: number
	availableDocumentsCount?: number
	pendingTransactionsCount?: number
	activeCount: number
	upcomingCount: number
	completedCount: number
	appointmentTotal: number
	quotedTotal: number
	certificationLabel: string
	onboardingLabel: string
	scLabel: string
	scHint: string
	certId: string
	certified: boolean
	certificateHint: React.ReactNode
	canViewCertificate: boolean
	certificateViewDisabled: boolean
	onViewCertificate: () => void
	onDownloadCertificate: () => void
	onRefreshCertificate: () => void
	refreshing: boolean
	courseHref: string | null
	verifyHref: string | null
	commissionHref: Route
	commissionLabel: string
	showCommission: boolean
}) {
	const identityBlocked = isIdentityBlockedAsDuplicate(profile)
	const identityNeedsAction = identityBlocked || profile.identityStatus !== "verified"
	const commissionBlocked = Boolean(profile.commissionValidation?.blocked)
	const queuePendingTotal = pendingCount + availableDocumentsCount + pendingTransactionsCount
	const actionCount = queuePendingTotal + (identityNeedsAction ? 1 : 0) + (commissionBlocked ? 1 : 0)
	const displayName = enpDisplayName(profile)
	const welcome = displayName ? `Welcome back, ${withAttyPrefix(displayName)}!` : "Welcome back!"
	const profileHref = profilePath(profile.role)
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = "/appointments" as Route
	const actionHref: Route = identityNeedsAction
		? kycHref
		: commissionBlocked
			? profileHref
			: pendingCount > 0
				? appointmentsHref
				: availableDocumentsCount > 0
					? ("/available-documents" as Route)
					: pendingTransactionsCount > 0
						? ("/transactions" as Route)
						: appointmentsHref
	const supportHref = isNotarioPh ? "https://support.notario.ph/" : `mailto:${brand.supportEmail}`
	const visibleAppointments = shownAppointments(appointments)
	const sessions = recentSessions(appointments)
	const practiceRows = [
		...identitySteps(profile).map(step => ({
			label: step.label,
			value:
				identityBlocked && step.label === "Identity verification"
					? "Blocked"
					: step.done
						? "VERIFIED"
						: "Pending",
			done: step.done && !(identityBlocked && step.label === "Identity verification"),
			href: kycHref,
		})),
		{
			label: "ENP certification",
			value: certificationLabel,
			done: certified,
			href: profileHref,
		},
		{
			label: "SC commission",
			value: scLabel,
			done: scLabel === "Active",
			href: showCommission ? commissionHref : profileHref,
		},
		{
			label: "Onboarding",
			value: onboardingLabel,
			done: profile.onboardingStep === "complete",
			href: profileHref,
		},
	]

	return (
		<div className="space-y-4 sm:space-y-5">
			<div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
				<div className="flex min-w-0 flex-1 items-center gap-4">
					<Avatar className="size-12 shrink-0">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className={cn("text-sm font-medium", surfaceSolid.navy)}>
							{initialsFrom(displayName || profile.name || "")}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0 flex-1">
						<div className="flex w-full items-start justify-between gap-3">
							<div className="min-w-0">
								<h1 className={cn("text-2xl font-semibold break-words", surfaceText.navy)}>
									{welcome}
								</h1>
							</div>
						</div>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
							Review client requests, upcoming sessions, and your notarial commission.
						</p>
						{profile.subOrgName ? (
							<p className="text-muted-foreground mt-1 text-sm break-words">
								Notary public at{" "}
								<span className="text-foreground font-medium">{profile.subOrgName}</span>
							</p>
						) : null}
					</div>
				</div>
				<div className="flex w-full min-w-0 shrink-0 items-center justify-end gap-2 sm:w-auto">
					<StartEnpDashboardTourButton />
					<PageNoticeButton />
				</div>
			</div>

			<div id="enp-overview-stats" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					href={actionHref}
					icon={actionCount > 0 ? Alert02FreeIcons : CheckmarkCircle02Icon}
					tone="action"
					valueColor={actionCount > 0 ? "red" : "ink"}
					label="Action Required"
					value={String(actionCount)}
					loading={appointmentsLoading}
					detail={
						actionCount > 0 ? (
							<FlatAccentNote>
								{queuePendingTotal} item{queuePendingTotal === 1 ? "" : "s"} across queues.
							</FlatAccentNote>
						) : (
							<FlatAccentNote dot="ok">You&apos;re all caught up.</FlatAccentNote>
						)
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Calendar03Icon}
					tone="appointments"
					label="Appointments"
					value={String(appointmentTotal)}
					loading={appointmentsLoading}
					detail={
						<FlatAccentChips>
							<FlatAccentChip count={upcomingCount}>upcoming</FlatAccentChip>
							<FlatAccentChip count={completedCount} dot="ok">
								completed
							</FlatAccentChip>
						</FlatAccentChips>
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Invoice01Icon}
					tone="documents"
					valueSize="money"
					label="Quoted earnings"
					value={formatPeso(quotedTotal)}
					loading={appointmentsLoading}
					detail={<FlatAccentNote>Open quotes that are not cancelled</FlatAccentNote>}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Video01Icon}
					tone="recordings"
					label="Active sessions"
					value={String(activeCount)}
					loading={appointmentsLoading}
					detail={<FlatAccentNote>{upcomingCount} still ahead</FlatAccentNote>}
				/>
			</div>

			{queuePendingTotal > 0 ? (
				<div
					aria-label="Needs action queues"
					className="bg-card flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
				>
					<span className="text-foreground font-semibold">
						Needs action ({queuePendingTotal}):
					</span>
					{pendingCount > 0 ? (
						<Link
							href={appointmentsHref}
							className="bg-primary/10 text-primary hover:bg-primary/15 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors"
						>
							Appointments ({pendingCount})
						</Link>
					) : null}
					{availableDocumentsCount > 0 ? (
						<Link
							href={"/available-documents" as Route}
							className="bg-primary/10 text-primary hover:bg-primary/15 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors"
						>
							Available Documents ({availableDocumentsCount})
						</Link>
					) : null}
					{pendingTransactionsCount > 0 ? (
						<Link
							href={"/transactions" as Route}
							className="bg-primary/10 text-primary hover:bg-primary/15 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors"
						>
							Transactions ({pendingTransactionsCount})
						</Link>
					) : null}
				</div>
			) : null}

			<div className="grid gap-4 xl:grid-cols-2">
				<SectionCard title="Your Appointments" icon={Calendar03Icon} viewAllHref={appointmentsHref}>
					{appointmentsLoading ? (
						<div className="bg-muted/50 mt-3 h-28 animate-pulse rounded-xl" aria-hidden />
					) : visibleAppointments.length === 0 ? (
						<p className="text-muted-foreground px-1 py-8 text-center text-sm">
							No client appointments yet. New requests appear in{" "}
							<Link
								href={appointmentsHref}
								className="text-primary font-medium underline-offset-2 hover:underline"
							>
								Appointments
							</Link>
							.
						</p>
					) : (
						<ul>
							{visibleAppointments.map(appointment => {
								const detailsHref = `/appointments/${appointment.id}` as Route
								const canJoin = canAccessMeetingLobby(appointment, { viewerUserId: profile.id })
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
												<span className="break-words">{clientLabel(appointment.clientName)}</span>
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
													{sessionPlace(appointment)}
												</span>
											</p>
											{isEnpNotarizationRowFrozen(profile, appointment) ? (
												<NotarizationUnavailableLine />
											) : null}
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
														"w-full sm:w-auto sm:min-w-28"
													)}
												>
													Join Session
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

				<SectionCard title="Recent Sessions" icon={File01Icon} viewAllHref={appointmentsHref}>
					{appointmentsLoading ? (
						<div className="bg-muted/50 mt-3 h-28 animate-pulse rounded-xl" aria-hidden />
					) : sessions.length === 0 ? (
						<p className="text-muted-foreground px-1 py-8 text-center text-sm">
							Completed and quoted sessions will show here with the client and amount.
						</p>
					) : (
						<ul>
							{sessions.map(appointment => {
								const amount =
									typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
										? formatPeso(appointment.quoteTotalPhp)
										: null
								return (
									<li
										key={appointment.id}
										className="border-border flex items-center gap-3 border-b py-4 last:border-b-0"
									>
										<DateBlock iso={appointment.scheduledAt} />
										<div className="min-w-0 flex-1">
											<Link
												href={`/appointments/${appointment.id}` as Route}
												className={cn(
													"font-semibold break-words hover:underline",
													surfaceText.navy
												)}
											>
												{appointment.title}
											</Link>
											<p className="text-muted-foreground mt-1 text-xs break-words">
												{clientLabel(appointment.clientName)}
											</p>
										</div>
										<div className="flex shrink-0 flex-col items-end gap-1">
											<StatusPill status={clientStatusFromAppointment(appointment)} />
											{amount ? (
												<span className={cn("text-sm font-semibold", surfaceText.navy)}>
													{amount}
												</span>
											) : null}
										</div>
									</li>
								)
							})}
						</ul>
					)}
				</SectionCard>
			</div>

			<div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,0.95fr)_minmax(22rem,1.5fr)_minmax(0,0.95fr)]">
				<section className="border-border bg-card order-1 flex h-full flex-col rounded-xl border p-5 xl:order-1">
					<h2 className={cn("mb-1 flex items-center gap-2 text-sm font-medium", surfaceText.navy)}>
						<HugeiconsIcon
							icon={Shield01FreeIcons}
							className="size-4"
							strokeWidth={2}
							aria-hidden
						/>
						Practice Status
					</h2>
					<p className="text-muted-foreground mb-3 text-sm">
						Identity, certification, and Supreme Court commission.
					</p>
					{identityBlocked ? (
						<IdentityDuplicateBlockedNotice
							reference={profile.identityBlockedReference}
							showSupportLink={false}
						/>
					) : null}
					<ul className="divide-border divide-y">
						{practiceRows.map(row => (
							<li key={row.label}>
								<Link
									href={row.href}
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-md px-2 py-3 transition"
								>
									<span className="text-foreground flex min-w-0 items-center gap-3 text-sm">
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											className={cn(
												"size-4 shrink-0",
												row.done ? surfaceText.teal : surfaceText.crimson
											)}
											strokeWidth={2}
											aria-hidden
										/>
										<span className="break-words">{row.label}</span>
									</span>
									<span
										className={cn(
											"shrink-0 text-xs font-medium",
											row.done ? surfaceText.teal : surfaceText.crimson
										)}
									>
										{row.value}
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
							href={appointmentsHref}
							icon={Calendar03Icon}
							tone="navy"
							title="Appointments"
							description="Review requests, quotes, and live sessions."
						/>
						<QuickAction
							href={"/registry" as Route}
							icon={StampFreeIcons}
							tone="teal"
							title="Notarial Book"
							description="Open the electronic notarial registry."
						/>
						<QuickAction
							href={"/qchat" as Route}
							icon={Message01Icon}
							tone="navy"
							title="QChat"
							description="Message clients and the support desks."
						/>
						<QuickAction
							href={"/ien-session" as Route}
							icon={SignatureFreeIcons}
							tone="teal"
							title="IEN Session"
							description="Resume an in-person electronic session."
						/>
						<QuickAction
							href={verifyDocumentPageHref({}) as Route}
							external
							icon={Shield01FreeIcons}
							tone="crimson"
							title="Document verifier"
							description="Confirm a notarized PDF is authentic."
							wide
						/>
					</div>
				</section>

				<section className="border-border bg-card order-2 flex h-full flex-col rounded-xl border p-5 lg:order-2 xl:order-3">
					<h2 className={cn("mb-4 flex items-center gap-2 text-sm font-medium", surfaceText.navy)}>
						<HugeiconsIcon
							icon={HelpCircleFreeIcons}
							className={cn("size-4", surfaceText.teal)}
							strokeWidth={2}
							aria-hidden
						/>
						Need Help?
					</h2>
					<div className="flex flex-1 flex-col justify-between gap-4">
						<p className="text-muted-foreground text-sm leading-relaxed">
							Questions about a session, a commission filing, or your notarial book? The{" "}
							{brand.shortName} support team can help.
						</p>
						<div className="space-y-2 text-sm">
							<p className="flex items-center gap-2">
								<HugeiconsIcon
									icon={Mail01Icon}
									className={cn("size-4", surfaceText.teal)}
									strokeWidth={2}
									aria-hidden
								/>
								<a
									href={`mailto:${brand.supportEmail}`}
									className="text-primary break-all hover:underline"
								>
									{brand.supportEmail}
								</a>
							</p>
							<p className="flex items-center gap-2">
								<HugeiconsIcon
									icon={Call02Icon}
									className={cn("size-4", surfaceText.teal)}
									strokeWidth={2}
									aria-hidden
								/>
								<a href={supportHref} className="text-primary hover:underline">
									{isNotarioPh ? "Notario support" : "Contact support"}
								</a>
							</p>
						</div>
					</div>
				</section>
			</div>

			<div id="enp-overview-certificates" className="grid gap-5 lg:grid-cols-2">
				<FlatAccentCert
					tone="navy"
					icon={LicenseFreeIcons}
					title={courseHref ? `Your ${brand.shortName} ENP Certificate` : "Your Certificate"}
					pill={certified ? <FlatAccentStatusPill>Certified</FlatAccentStatusPill> : null}
					actions={
						<>
							{canViewCertificate ? (
								<>
									<Button
										type="button"
										variant="ghost"
										disabled={certificateViewDisabled}
										onClick={onViewCertificate}
										className={flatAccentButtonClass("primary")}
									>
										<HugeiconsIcon icon={ViewIcon} className="size-4" strokeWidth={2} aria-hidden />
										View
									</Button>
									<Button
										type="button"
										variant="ghost"
										disabled={certificateViewDisabled}
										onClick={onDownloadCertificate}
										className={flatAccentButtonClass("soft")}
									>
										<HugeiconsIcon
											icon={Download04FreeIcons}
											className="size-4"
											strokeWidth={2}
											aria-hidden
										/>
										Download
									</Button>
								</>
							) : (
								<p className="text-[13px] leading-relaxed font-normal">
									View and download unlock when a QLearn certificate is issued.
								</p>
							)}
							{courseHref ? (
								<Link
									href={courseHref}
									target="_blank"
									rel="noopener noreferrer"
									className={flatAccentButtonClass("outline")}
								>
									<HugeiconsIcon
										icon={BookOpen01Icon}
										className="size-4"
										strokeWidth={2}
										aria-hidden
									/>
									{brand.shortName} ENP Course
								</Link>
							) : null}
							{verifyHref ? (
								<Link
									href={verifyHref}
									target="_blank"
									rel="noopener noreferrer"
									className={flatAccentButtonClass("outline")}
								>
									Verify
								</Link>
							) : null}
							{courseHref ? (
								<Button
									type="button"
									variant="ghost"
									disabled={refreshing}
									onClick={onRefreshCertificate}
									className={flatAccentButtonClass("ghost", "sm:ml-auto")}
								>
									<HugeiconsIcon
										icon={RefreshIcon}
										className="size-4"
										strokeWidth={2}
										aria-hidden
									/>
									{refreshing ? "Refreshing" : "Refresh"}
								</Button>
							) : null}
						</>
					}
				>
					<p className="font-mono text-xs break-all">{certId}</p>
					<div className="mt-1">{certificateHint}</div>
				</FlatAccentCert>

				{showCommission ? (
					<FlatAccentCert
						tone="teal"
						icon={StampFreeIcons}
						title="Electronic Notarial Commission"
						actions={
							<>
								{profile.enpCommissionCertificate?.fileObjectId ? (
									<EnpCommissionCertificateFileActions
										fileObjectId={profile.enpCommissionCertificate.fileObjectId}
										viewClassName={flatAccentButtonClass("primary")}
										downloadClassName={flatAccentButtonClass("soft")}
										className="contents"
									/>
								) : null}
								<Link href={commissionHref} className={flatAccentButtonClass("primary")}>
									{commissionLabel}
								</Link>
							</>
						}
					>
						Submit qualifications, supporting documents, and undertakings to the Electronic Notary
						Administrator.
					</FlatAccentCert>
				) : (
					<FlatAccentCert
						tone="teal"
						icon={StampFreeIcons}
						title="Supreme Court commission"
						pill={scLabel === "Active" ? <FlatAccentStatusPill>Active</FlatAccentStatusPill> : null}
						actions={
							<>
								{profile.enpCommissionCertificate?.fileObjectId ? (
									<EnpCommissionCertificateFileActions
										fileObjectId={profile.enpCommissionCertificate.fileObjectId}
										viewClassName={flatAccentButtonClass("primary")}
										downloadClassName={flatAccentButtonClass("soft")}
										className="contents"
									/>
								) : null}
								<Link href={profileHref} className={flatAccentButtonClass("outline")}>
									<HugeiconsIcon icon={UserIcon} className="size-4" strokeWidth={2} aria-hidden />
									View profile
								</Link>
							</>
						}
					>
						{scLabel}. {scHint}
					</FlatAccentCert>
				)}
			</div>
		</div>
	)
}
