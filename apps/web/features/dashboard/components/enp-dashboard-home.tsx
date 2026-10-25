"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01FreeIcons,
	Award04FreeIcons,
	Calendar03Icon,
	Call02Icon,
	CheckmarkCircle02Icon,
	File01Icon,
	HelpCircleFreeIcons,
	LicenseFreeIcons,
	Mail01Icon,
	Message01Icon,
	Shield01FreeIcons,
	SignatureFreeIcons,
	StampFreeIcons,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import { sessionUsesVideoMeeting, type Appointment, type UserProfile } from "@repo/contracts"

import { brand, isNotarioPh } from "@/core/brand/brand"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { appointmentLobbyPath } from "@/features/appointments/lib/appointment-lobby-routes"
import { canAccessMeetingLobby } from "@/features/appointments/lib/meeting-access"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { identityReverificationBadgeLabel } from "@/features/kyc/lib/identity-reverification-copy"
import { profilePath } from "@/features/profile/lib/profile-routes"

const CLOSED = new Set<Appointment["status"]>(["cancelled", "declined"])

const SESSION_PILL: Record<string, { label: string; className: string }> = {
	ended: {
		label: "Completed",
		className: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
	},
	confirmed: {
		label: "Confirmed",
		className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
	},
	in_session: {
		label: "In session",
		className: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
	},
	quote_sent: {
		label: "Quote sent",
		className: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
	},
	pending: {
		label: "Pending",
		className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
	},
}

function formatPeso(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function enpDisplayName(profile: UserProfile): string {
	const named = [profile.firstName?.trim(), profile.lastName?.trim()].filter(Boolean).join(" ")
	if (named) return named
	const parts = profile.name?.trim().split(/\s+/).filter(Boolean) ?? []
	return parts[0] ?? ""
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

function identityHeadline(profile: UserProfile, blocked: boolean, certified: boolean): string {
	if (blocked) return "Identity already registered"
	if (certified) return "You are ENP Certified"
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

function IconBubble({
	icon,
	className,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	className: string
}) {
	return (
		<span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", className)}>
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
	value: string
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
				icon={ArrowRight01FreeIcons}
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
					<HugeiconsIcon icon={icon} className="text-primary size-5 shrink-0" strokeWidth={2} aria-hidden />
					<span className="break-words">{title}</span>
				</h2>
				<Link
					href={viewAllHref}
					className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 rounded-full")}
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
			<span className="text-[10px] font-semibold tracking-wide uppercase">{format(date, "MMM")}</span>
			<span className="text-lg leading-none font-bold">{format(date, "d")}</span>
			<span className="text-muted-foreground text-[10px]">{format(date, "EEE")}</span>
		</div>
	)
}

function QuickAction({
	href,
	icon,
	iconClassName,
	tileClassName,
	title,
	description,
	wide = false,
	external = false,
}: {
	href: Route
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	iconClassName: string
	tileClassName: string
	title: string
	description: string
	wide?: boolean
	external?: boolean
}) {
	return (
		<Link
			href={href}
			{...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
			className={cn(
				"relative flex min-w-0 rounded-2xl p-4 text-left transition hover:shadow-sm",
				wide ? "flex-row items-center gap-3 sm:col-span-2" : "min-h-40 flex-col items-start gap-3",
				tileClassName
			)}
		>
			<span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", iconClassName)}>
				<HugeiconsIcon icon={icon} className="size-5" strokeWidth={2} aria-hidden />
			</span>
			<span className="min-w-0">
				<span className="text-foreground block text-sm leading-snug font-semibold">{title}</span>
				<span className="text-muted-foreground mt-1 block text-xs leading-relaxed">{description}</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className={cn("text-muted-foreground size-4 shrink-0", wide ? "ml-auto" : "absolute top-4 right-4")}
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
	const actionCount = pendingCount + (identityNeedsAction ? 1 : 0) + (commissionBlocked ? 1 : 0)
	const displayName = enpDisplayName(profile)
	const welcome = displayName ? `Welcome back, ${displayName}!` : "Welcome back!"
	const reverificationLabel =
		profile.identityStatus === "verified" ? identityReverificationBadgeLabel(profile) : null
	const profileHref = profilePath(profile.role)
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const appointmentsHref = "/appointments" as Route
	const actionHref: Route = identityNeedsAction
		? kycHref
		: commissionBlocked
			? profileHref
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
			<div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
				<div className="flex min-w-0 items-center gap-4">
					<Avatar className="size-16 sm:size-20">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
							{initialsFrom(displayName || profile.name || "")}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0">
						<h1 className="text-foreground text-2xl font-bold break-words sm:text-3xl">{welcome}</h1>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed break-words">
							Review client requests, upcoming sessions, and your notarial commission.
						</p>
						{profile.subOrgName ? (
							<p className="text-muted-foreground mt-1 text-sm break-words">
								Notary public at <span className="text-foreground font-medium">{profile.subOrgName}</span>
							</p>
						) : null}
					</div>
				</div>

				<section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sky-950 sm:flex-row sm:items-center sm:p-5 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<div className="relative flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/70 dark:text-sky-100">
						<HugeiconsIcon icon={Shield01FreeIcons} className="size-8" strokeWidth={2} aria-hidden />
						{certified && profile.identityStatus === "verified" && !identityBlocked ? (
							<span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4" strokeWidth={2} aria-hidden />
							</span>
						) : null}
					</div>
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-base font-semibold break-words">
								{identityHeadline(profile, identityBlocked, certified)}
							</h2>
							{reverificationLabel ? <Badge variant="outline">{reverificationLabel}</Badge> : null}
						</div>
						<p className="mt-1 text-sm leading-relaxed break-words opacity-80">
							{identityBlocked
								? "This identity is already registered to another account. Notarization stays locked until support reviews it."
								: certified
									? `${scLabel}. ${scHint}${profile.commissionNumber ? ` Commission ${profile.commissionNumber}.` : ""}`
									: profile.identityStatus === "verified"
										? `Finish certification to notarize documents and open your notarial book on ${brand.shortName}.`
										: "Complete liveness check and upload a valid government ID before you notarize."}
						</p>
					</div>
					<Link
						href={identityNeedsAction ? kycHref : profileHref}
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card shrink-0 rounded-full")}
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
					value={String(actionCount)}
					loading={appointmentsLoading}
					detail={
						actionCount > 0
							? `${pendingCount} pending request${pendingCount === 1 ? "" : "s"}.`
							: "You're all caught up."
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Calendar03Icon}
					iconClassName="bg-violet-600 text-white"
					label="Appointments"
					value={String(appointmentTotal)}
					loading={appointmentsLoading}
					detail={
						<>
							<CountLine color="bg-violet-500">{upcomingCount} Upcoming</CountLine>
							<CountLine color="bg-emerald-500">{completedCount} Completed</CountLine>
						</>
					}
				/>
				<StatCard
					href={appointmentsHref}
					icon={File01Icon}
					iconClassName="bg-emerald-500 text-white"
					label="Quoted earnings"
					value={formatPeso(quotedTotal)}
					loading={appointmentsLoading}
					detail={<CountLine color="bg-emerald-500">Open quotes that are not cancelled</CountLine>}
				/>
				<StatCard
					href={appointmentsHref}
					icon={Video01Icon}
					iconClassName="bg-rose-500 text-white"
					label="Active sessions"
					value={String(activeCount)}
					loading={appointmentsLoading}
					detail={<CountLine color="bg-rose-500">{upcomingCount} Still ahead</CountLine>}
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				<SectionCard title="Your Appointments" icon={Calendar03Icon} viewAllHref={appointmentsHref}>
					{appointmentsLoading ? (
						<div className="bg-muted/50 mt-3 h-28 animate-pulse rounded-xl" aria-hidden />
					) : visibleAppointments.length === 0 ? (
						<p className="text-muted-foreground px-1 py-8 text-center text-sm">
							No client appointments yet. New requests appear in{" "}
							<Link href={appointmentsHref} className="text-primary font-medium underline-offset-2 hover:underline">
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
											<Link href={detailsHref} className="text-foreground font-semibold break-words hover:underline">
												{appointment.title}
											</Link>
											<p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
												<span className="break-words">{clientLabel(appointment.clientName)}</span>
												<span className="border-border inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5">
													<HugeiconsIcon icon={Video01Icon} className="size-3" strokeWidth={2} aria-hidden />
													{sessionPlace(appointment)}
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
													className={cn(buttonVariants({ size: "sm" }), "w-full rounded-full sm:w-auto sm:min-w-28")}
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
								const pill = SESSION_PILL[appointment.status] ?? SESSION_PILL.pending!
								const amount =
									typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
										? formatPeso(appointment.quoteTotalPhp)
										: null
								return (
									<li key={appointment.id} className="border-border flex items-center gap-3 border-b py-4 last:border-b-0">
										<DateBlock iso={appointment.scheduledAt} />
										<div className="min-w-0 flex-1">
											<Link
												href={`/appointments/${appointment.id}` as Route}
												className="text-foreground font-semibold break-words hover:underline"
											>
												{appointment.title}
											</Link>
											<p className="text-muted-foreground mt-1 text-xs break-words">
												{clientLabel(appointment.clientName)}
											</p>
										</div>
										<div className="flex shrink-0 flex-col items-end gap-1">
											<span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", pill.className)}>
												{pill.label}
											</span>
											{amount ? <span className="text-foreground text-sm font-semibold">{amount}</span> : null}
										</div>
									</li>
								)
							})}
						</ul>
					)}
				</SectionCard>
			</div>

			<div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,0.95fr)_minmax(22rem,1.5fr)_minmax(0,0.95fr)]">
				<section className="border-border bg-card order-1 flex h-full flex-col rounded-2xl border p-5 shadow-sm xl:order-1">
					<h2 className="text-foreground mb-1 flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon icon={Shield01FreeIcons} className="text-primary size-5" strokeWidth={2} aria-hidden />
						Practice Status
					</h2>
					<p className="text-muted-foreground mb-3 text-sm">Identity, certification, and Supreme Court commission.</p>
					{identityBlocked ? (
						<IdentityDuplicateBlockedNotice reference={profile.identityBlockedReference} showSupportLink={false} />
					) : null}
					<ul className="divide-border divide-y">
						{practiceRows.map(row => (
							<li key={row.label}>
								<Link
									href={row.href}
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition"
								>
									<span className="text-foreground flex min-w-0 items-center gap-3 text-sm">
										<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
											<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4" strokeWidth={2} aria-hidden />
										</span>
										<span className="break-words">{row.label}</span>
									</span>
									<span
										className={
											row.done
												? "shrink-0 text-xs font-semibold tracking-wide text-emerald-600 dark:text-emerald-300"
												: "shrink-0 text-xs font-semibold tracking-wide text-amber-600 dark:text-amber-300"
										}
									>
										{row.value}
									</span>
								</Link>
							</li>
						))}
					</ul>
				</section>

				<section className="border-border bg-card order-3 flex h-full flex-col rounded-2xl border p-5 shadow-sm lg:col-span-2 xl:order-2 xl:col-span-1">
					<h2 className="text-foreground mb-4 flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon icon={Award04FreeIcons} className="size-5 text-amber-500" strokeWidth={2} aria-hidden />
						Quick Actions
					</h2>
					<div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
						<QuickAction
							href={appointmentsHref}
							icon={Calendar03Icon}
							iconClassName="bg-indigo-600 text-white"
							tileClassName="bg-indigo-50 dark:bg-indigo-950/40"
							title="Appointments"
							description="Review requests, quotes, and live sessions."
						/>
						<QuickAction
							href={"/registry" as Route}
							icon={StampFreeIcons}
							iconClassName="bg-violet-600 text-white"
							tileClassName="bg-violet-50 dark:bg-violet-950/40"
							title="Notarial Book"
							description="Open the electronic notarial registry."
						/>
						<QuickAction
							href={"/messages" as Route}
							icon={Message01Icon}
							iconClassName="bg-fuchsia-600 text-white"
							tileClassName="bg-fuchsia-50 dark:bg-fuchsia-950/40"
							title="QChat"
							description="Message clients and the support desks."
						/>
						<QuickAction
							href={"/ien-session" as Route}
							icon={SignatureFreeIcons}
							iconClassName="bg-amber-500 text-white"
							tileClassName="bg-amber-50 dark:bg-amber-950/40"
							title="IEN Session"
							description="Resume an in-person electronic session."
						/>
						<QuickAction
							href={verifyDocumentPageHref({}) as Route}
							external
							icon={Shield01FreeIcons}
							iconClassName="bg-sky-600 text-white"
							tileClassName="bg-sky-50 dark:bg-sky-950/40"
							title="Document verifier"
							description="Confirm a notarized PDF is authentic."
							wide
						/>
					</div>
				</section>

				<section className="border-border bg-card order-2 flex h-full flex-col rounded-2xl border p-5 shadow-sm lg:order-2 xl:order-3">
					<h2 className="text-foreground mb-4 flex items-center gap-2 text-base font-semibold sm:text-lg">
						<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-5 text-sky-600" strokeWidth={2} aria-hidden />
						Need Help?
					</h2>
					<div className="flex flex-1 flex-col justify-between gap-4">
						<p className="text-muted-foreground text-sm leading-relaxed">
							Questions about a session, a commission filing, or your notarial book? The {brand.shortName}{" "}
							support team can help.
						</p>
						<div className="space-y-2 text-sm">
							<p className="flex items-center gap-2">
								<HugeiconsIcon icon={Mail01Icon} className="text-muted-foreground size-4" strokeWidth={2} aria-hidden />
								<a href={`mailto:${brand.supportEmail}`} className="text-primary break-all hover:underline">
									{brand.supportEmail}
								</a>
							</p>
							<p className="flex items-center gap-2">
								<HugeiconsIcon icon={Call02Icon} className="text-muted-foreground size-4" strokeWidth={2} aria-hidden />
								<a href={supportHref} className="text-primary hover:underline">
									{isNotarioPh ? "Notario support" : "Contact support"}
								</a>
							</p>
						</div>
					</div>
				</section>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<section className="flex flex-col gap-3 rounded-2xl border border-sky-100 bg-sky-50 p-5 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<div className="flex items-start gap-3">
						<span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
							<HugeiconsIcon icon={LicenseFreeIcons} className="size-5" strokeWidth={2} aria-hidden />
						</span>
						<div className="min-w-0">
							<h2 className="text-base font-semibold">
								{courseHref ? `Your ${brand.shortName} ENP Certificate` : "Your Certificate"}
							</h2>
							<p className="mt-1 font-mono text-xs break-all opacity-80">{certId}</p>
						</div>
					</div>
					<div className="text-sm leading-relaxed opacity-80">{certificateHint}</div>
					<div className="mt-auto flex flex-wrap gap-2">
						{canViewCertificate ? (
							<>
								<Button type="button" size="sm" disabled={certificateViewDisabled} onClick={onViewCertificate}>
									View
								</Button>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="bg-card"
									disabled={certificateViewDisabled}
									onClick={onDownloadCertificate}
								>
									Download
								</Button>
							</>
						) : (
							<p className="text-xs leading-relaxed">
								View and download unlock when a QLearn certificate is issued.
							</p>
						)}
						{courseHref ? (
							<Link
								href={courseHref}
								target="_blank"
								rel="noopener noreferrer"
								className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card")}
							>
								{brand.shortName} ENP Course
							</Link>
						) : null}
						{courseHref ? (
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="bg-card"
								disabled={refreshing}
								onClick={onRefreshCertificate}
							>
								{refreshing ? "Refreshing" : "Refresh"}
							</Button>
						) : null}
						{verifyHref ? (
							<Link
								href={verifyHref}
								target="_blank"
								rel="noopener noreferrer"
								className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card")}
							>
								Verify
							</Link>
						) : null}
					</div>
				</section>

				{showCommission ? (
					<section className="flex flex-col gap-3 rounded-2xl border border-violet-100 bg-violet-50 p-5 text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-50">
						<div className="flex items-start gap-3">
							<span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
								<HugeiconsIcon icon={StampFreeIcons} className="size-5" strokeWidth={2} aria-hidden />
							</span>
							<div>
								<h2 className="text-base font-semibold">Electronic Notarial Commission</h2>
								<p className="mt-1 text-sm leading-relaxed opacity-80">
									Submit qualifications, supporting documents, and undertakings to the Electronic Notary
									Administrator.
								</p>
							</div>
						</div>
						<Link
							href={commissionHref}
							className={cn(buttonVariants({ size: "sm" }), "mt-auto w-fit rounded-full")}
						>
							{commissionLabel}
						</Link>
					</section>
				) : (
					<section className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-5">
						<h2 className="text-base font-semibold">Supreme Court commission</h2>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{scLabel}. {scHint}
						</p>
						<Link
							href={profileHref}
							className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit rounded-full")}
						>
							View profile
						</Link>
					</section>
				)}
			</div>
		</div>
	)
}
