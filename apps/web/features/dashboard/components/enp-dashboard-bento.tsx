"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment, AppointmentStatusCounts, EnpDocumentTypeOverview } from "@repo/contracts"

import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { mapDocumentTypeOverviewChartData } from "@/features/dashboard/lib/document-type-overview"

import { DocumentTypeOverviewPieChart, MonthlyEarningsBarChart } from "./enp-activity-charts"

const DOCUMENT_TYPE_COLORS = ["#4a0173", "#8b30ec", "#c300b0", "#e22c9a", "#ff5e7e"] as const

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]
type StatTone = "success" | "warning" | "neutral"

function toneDot(tone: StatTone) {
	if (tone === "success") {
		return <span className="bg-primary inline-flex size-1.5 shrink-0 rounded-full" aria-hidden />
	}
	if (tone === "warning") {
		return (
			<span
				className="inline-flex size-1.5 shrink-0 rounded-full bg-[var(--brand-red,#ba1318)]"
				aria-hidden
			/>
		)
	}
	return null
}

function BentoTile({
	label,
	value,
	subtitle,
	icon,
	tone = "neutral",
	featured = false,
	fillHeight = false,
	className,
	href,
	children,
}: {
	label: string
	value: string
	subtitle: string
	icon: HugeIcon
	tone?: StatTone
	featured?: boolean
	/** Stretch to fill a bento grid cell (use with explicit row/column spans). */
	fillHeight?: boolean
	className?: string
	href?: Route
	children?: React.ReactNode
}) {
	const isNumericValue = value === "—" || /^[\d,]+$/.test(value.trim())
	const valueClass = featured
		? isNumericValue
			? "text-2xl font-bold tabular-nums sm:text-3xl"
			: "text-base font-semibold"
		: "text-base font-semibold"

	const tile = (
		<Card
			className={cn(
				"border-border shadow-sm transition-colors",
				fillHeight ? "flex h-full flex-col" : "h-full",
				href && "hover:border-primary/30 hover:shadow-md",
				className
			)}
		>
			<CardHeader className="pb-2">
				<div className="flex items-start justify-between gap-3">
					<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
						{label}
					</p>
					<span className="bg-primary/10 text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-lg">
						<HugeiconsIcon icon={icon} className="size-[18px]" strokeWidth={2} />
					</span>
				</div>
				<div className="flex items-center gap-2">
					{toneDot(tone)}
					<p className={cn("text-foreground leading-snug", valueClass)}>{value}</p>
				</div>
			</CardHeader>
			<CardContent
				className={cn(
					"text-muted-foreground pt-0 text-sm leading-relaxed",
					fillHeight && children && "flex min-h-0 flex-1 flex-col"
				)}
			>
				<p>{subtitle}</p>
				{children ? (
					<div className={cn("mt-3 w-full min-w-0", fillHeight && "min-h-[100px] flex-1")}>
						{children}
					</div>
				) : null}
			</CardContent>
		</Card>
	)

	if (href) {
		return (
			<Link
				href={href}
				className={cn(
					"focus-visible:ring-primary focus-visible:ring-offset-background block rounded-xl focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
					fillHeight && "h-full"
				)}
				aria-label={`${label}: ${value}. ${subtitle}`}
			>
				{tile}
			</Link>
		)
	}

	return tile
}

/** Chart-first bento tile — label + icon header, visualization fills the card. */
export function VizBentoTile({
	label,
	icon,
	href,
	fillHeight = false,
	className,
	children,
}: {
	label: string
	icon: HugeIcon
	href?: Route
	fillHeight?: boolean
	className?: string
	children: React.ReactNode
}) {
	const tile = (
		<Card
			className={cn(
				"border-border shadow-sm transition-colors",
				fillHeight && "flex h-full flex-col",
				href && "hover:border-primary/30 hover:shadow-md",
				className
			)}
		>
			<CardHeader className="pb-0">
				<div className="flex items-center justify-between gap-3">
					<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
						{label}
					</p>
					<span className="bg-primary/10 text-primary inline-flex size-8 shrink-0 items-center justify-center rounded-lg">
						<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
					</span>
				</div>
			</CardHeader>
			<CardContent className={cn("pt-3", fillHeight && "flex min-h-0 flex-1 flex-col")}>
				{children}
			</CardContent>
		</Card>
	)

	if (href) {
		return (
			<Link
				href={href}
				className={cn(
					"focus-visible:ring-primary focus-visible:ring-offset-background block rounded-xl focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
					fillHeight && "h-full"
				)}
				aria-label={label}
			>
				{tile}
			</Link>
		)
	}

	return tile
}

/** Grid cell wrapper — keeps bento tiles aligned within explicit row/column tracks. */
export function BentoCell({
	className,
	children,
}: {
	className?: string
	children: React.ReactNode
}) {
	return <div className={cn("min-h-0", className)}>{children}</div>
}

export function BentoSectionTitle({
	icon,
	children,
}: {
	icon: HugeIcon
	children: React.ReactNode
}) {
	return (
		<div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
			<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
			{children}
		</div>
	)
}

const accountStatusGridClass = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"

/**
 * Bento activity grid (lg+):
 * ┌─────────────┬───────────┬────────────┐
 * │ Notarial    │ This month│ Pending SC │
 * │ (tall)      ├───────────┼────────────┤
 * │             │ Completed │ Pending    │
 * ├─────────────┴───────────────────────┤
 * │       Active appointments (wide)    │
 * └─────────────────────────────────────┘
 */
export const activityBentoGridClass =
	"grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[minmax(7.5rem,1fr)_minmax(7.5rem,1fr)_auto] lg:items-stretch"

export function EnpAccountStatusBento({
	onboarding,
	certification,
	kyc,
	scCommission,
	certSubtitle,
	onboardingTone,
	certTone,
	kycTone,
	scTone,
	roleLabel,
	organizationName,
	icons,
}: {
	onboarding: { title: string; subtitle: string }
	certification: { title: string; subtitle: string }
	kyc: { title: string; subtitle: string }
	scCommission: { label: string; hint: string }
	certSubtitle?: React.ReactNode
	onboardingTone: StatTone
	certTone: StatTone
	kycTone: StatTone
	scTone: StatTone
	roleLabel: string
	organizationName?: string | null
	icons: {
		onboarding: HugeIcon
		role: HugeIcon
		certification: HugeIcon
		kyc: HugeIcon
		scCommission: HugeIcon
	}
}) {
	return (
		<section className="space-y-3">
			<BentoSectionTitle icon={icons.certification}>Account status</BentoSectionTitle>
			<div className={accountStatusGridClass}>
				<BentoTile
					label="Certification"
					value={certification.title}
					subtitle={certification.subtitle}
					icon={icons.certification}
					tone={certTone}
				>
					{certSubtitle ?? certification.subtitle}
				</BentoTile>
				<BentoTile
					label="Onboarding"
					value={onboarding.title}
					subtitle={onboarding.subtitle}
					icon={icons.onboarding}
					tone={onboardingTone}
				/>
				<BentoTile
					label="Account role"
					value={roleLabel}
					subtitle={organizationName ? `Member of ${organizationName}` : "Platform access level"}
					icon={icons.role}
					tone="neutral"
				/>
				<BentoTile
					label="KYC status"
					value={kyc.title}
					subtitle={kyc.subtitle}
					icon={icons.kyc}
					tone={kycTone}
				/>
				<BentoTile
					label="SC Commission"
					value={scCommission.label}
					subtitle={scCommission.hint}
					icon={icons.scCommission}
					tone={scTone}
				/>
			</div>
		</section>
	)
}

export function EnpActivityBento({
	appointmentsLoading,
	documentTypeOverviewLoading,
	appointmentStatusCounts,
	appointments,
	documentTypeOverview,
	activeAppointments,
	icons,
}: {
	appointmentsLoading: boolean
	documentTypeOverviewLoading: boolean
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	appointments: Appointment[]
	documentTypeOverview: EnpDocumentTypeOverview | undefined
	activeAppointments: number
	icons: {
		notarialActs: HugeIcon
		thisMonth: HugeIcon
		pendingScSync: HugeIcon
		completedSessions: HugeIcon
		pendingRequests: HugeIcon
		activeAppointments: HugeIcon
	}
}) {
	const [nowMs] = React.useState(() => Date.now())
	const appointmentTotal = appointmentStatusCounts?.all ?? appointments.length
	const quotedAppointments = appointments.filter(
		appointment =>
			typeof appointment.quoteTotalPhp === "number" &&
			appointment.quoteTotalPhp > 0 &&
			appointment.status !== "cancelled" &&
			appointment.status !== "declined"
	)
	const totalQuotedEarnings = quotedAppointments.reduce(
		(sum, appointment) => sum + (appointment.quoteTotalPhp ?? 0),
		0
	)
	const upcomingSessions = appointments
		.filter(appointment => {
			if (appointment.status === "cancelled" || appointment.status === "declined") return false
			if (appointment.status === "ended") return false
			return new Date(appointment.scheduledAt).getTime() >= nowMs - 60 * 60 * 1000
		})
		.sort(
			(left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
		)
		.slice(0, 4)

	const documentTypeOverviewChart = mapDocumentTypeOverviewChartData(
		documentTypeOverview,
		DOCUMENT_TYPE_COLORS
	)

	const monthFormatter = new Intl.DateTimeFormat("en-US", { month: "short" })
	const monthlyEarnings = Array.from({ length: 6 }, (_, offset) => {
		const date = new Date()
		date.setDate(1)
		date.setMonth(date.getMonth() - (5 - offset))
		const year = date.getFullYear()
		const month = date.getMonth()
		const amount = quotedAppointments
			.filter(appointment => {
				const scheduledAt = new Date(appointment.scheduledAt)
				return scheduledAt.getFullYear() === year && scheduledAt.getMonth() === month
			})
			.reduce((sum, appointment) => sum + (appointment.quoteTotalPhp ?? 0), 0)
		return { month: monthFormatter.format(date), amount }
	})

	const formatPhp = (amount: number) =>
		`₱${amount.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`
	const formatSessionTime = (value: string) =>
		new Intl.DateTimeFormat("en-PH", {
			month: "short",
			day: "numeric",
			hour: "numeric",
			minute: "2-digit",
		}).format(new Date(value))

	return (
		<section className="space-y-3">
			<BentoSectionTitle icon={icons.notarialActs}>Activity statistics</BentoSectionTitle>
			<div className="grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<BentoTile
					fillHeight
					label="Total appointments"
					value={appointmentsLoading ? "—" : appointmentTotal.toLocaleString()}
					subtitle="All appointment requests"
					icon={icons.activeAppointments}
					href="/appointments"
				/>
				<BentoTile
					fillHeight
					label="Active sessions"
					value={appointmentsLoading ? "—" : activeAppointments.toLocaleString()}
					subtitle="Confirmed or currently in session"
					icon={icons.completedSessions}
					href="/appointments"
					tone={activeAppointments > 0 ? "success" : "neutral"}
				/>
				<BentoTile
					fillHeight
					label="Total earnings"
					value={appointmentsLoading ? "—" : formatPhp(totalQuotedEarnings)}
					subtitle="Quoted earnings from loaded appointments"
					icon={icons.thisMonth}
					tone={totalQuotedEarnings > 0 ? "success" : "neutral"}
				/>
				<BentoTile
					fillHeight
					label="Upcoming sessions"
					value={appointmentsLoading ? "—" : upcomingSessions.length.toLocaleString()}
					subtitle="Upcoming active requests"
					icon={icons.pendingRequests}
					href="/appointments"
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-3">
				<VizBentoTile
					fillHeight
					label="Document type overview"
					icon={icons.notarialActs}
					href="/appointments"
					className="min-h-[360px]"
				>
					{documentTypeOverviewLoading ? (
						<div
							className="bg-muted/40 h-full min-h-[190px] animate-pulse rounded-xl"
							aria-hidden
						/>
					) : (
						<DocumentTypeOverviewPieChart
							data={documentTypeOverviewChart.data}
							total={documentTypeOverviewChart.total}
							className="min-h-[190px]"
						/>
					)}
				</VizBentoTile>

				<VizBentoTile
					fillHeight
					label="Monthly earnings"
					icon={icons.thisMonth}
					className="min-h-[360px]"
				>
					{appointmentsLoading ? (
						<div
							className="bg-muted/40 h-full min-h-[190px] animate-pulse rounded-xl"
							aria-hidden
						/>
					) : (
						<MonthlyEarningsBarChart data={monthlyEarnings} className="h-full" />
					)}
				</VizBentoTile>

				<VizBentoTile
					fillHeight
					label="Upcoming sessions"
					icon={icons.pendingRequests}
					href="/appointments"
					className="min-h-[360px]"
				>
					{appointmentsLoading ? (
						<div
							className="bg-muted/40 h-full min-h-[190px] animate-pulse rounded-xl"
							aria-hidden
						/>
					) : upcomingSessions.length > 0 ? (
						<div className="divide-border/70 flex h-full flex-col divide-y">
							{upcomingSessions.map(appointment => (
								<div key={appointment.id} className="flex items-start gap-3 py-2.5 first:pt-0">
									<div className="min-w-0 flex-1">
										<p className="text-sm leading-snug font-semibold break-words">
											{appointment.clientName}
										</p>
										<p className="text-muted-foreground text-xs leading-relaxed break-words">
											{NOTARIZATION_TYPE_LABELS[appointment.notarizationType]}
										</p>
									</div>
									{HIDE_SCHEDULE_TIMES ? null : (
										<p className="text-muted-foreground shrink-0 text-right text-xs leading-relaxed">
											{formatSessionTime(appointment.scheduledAt)}
										</p>
									)}
								</div>
							))}
						</div>
					) : (
						<div className="text-muted-foreground border-border/60 bg-muted/20 flex h-full min-h-[190px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs leading-relaxed">
							No upcoming sessions
						</div>
					)}
				</VizBentoTile>
			</div>
		</section>
	)
}
