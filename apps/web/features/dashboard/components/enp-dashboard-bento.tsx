"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"

import type { AppointmentStatusCounts, EnpRegistryStats } from "@repo/contracts"

import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

import {
	AppointmentPipelineChart,
	MetricDonutChart,
	NotarialActsTrendChart,
	ScSyncDonutChart,
} from "./enp-activity-charts"

const VIZ_COLORS = {
	violet: "#8b5cf6",
	emerald: "#10b981",
	amber: "#f59e0b",
} as const

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]
type StatTone = "success" | "warning" | "neutral"

function toneDot(tone: StatTone) {
	if (tone === "success") {
		return (
			<span className="inline-flex size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
		)
	}
	if (tone === "warning") {
		return <span className="inline-flex size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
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
				fillHeight && "flex h-full flex-col",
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
					<div
						className={cn(
							"mt-3 w-full min-w-0",
							fillHeight && "min-h-[100px] flex-1"
						)}
					>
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
					"block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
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
					"block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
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
export function BentoCell({ className, children }: { className?: string; children: React.ReactNode }) {
	return <div className={cn("min-h-0", className)}>{children}</div>
}

export function BentoSectionTitle({ icon, children }: { icon: HugeIcon; children: React.ReactNode }) {
	return (
		<div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
			<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
			{children}
		</div>
	)
}

const accountStatusGridClass =
	"grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"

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
					subtitle="Platform access level"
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
	registryStats,
	registryLoading,
	appointmentsLoading,
	appointmentStatusCounts,
	completedSessions,
	pendingRequests,
	activeAppointments: _activeAppointments,
	icons,
}: {
	registryStats: EnpRegistryStats | undefined
	registryLoading: boolean
	appointmentsLoading: boolean
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	completedSessions: number
	pendingRequests: number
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
	const totalActs = registryStats?.totalActs ?? 0
	const actsThisMonth = registryStats?.actsThisMonth ?? 0
	const monthPeak = Math.max(
		...(registryStats?.actsByMonth ?? []).map(m => m.count),
		actsThisMonth,
		1
	)
	const appointmentTotal = appointmentStatusCounts?.all ?? 0

	return (
		<section className="space-y-3">
			<BentoSectionTitle icon={icons.notarialActs}>Activity statistics</BentoSectionTitle>
			<div className={activityBentoGridClass}>
				<BentoCell className="sm:col-span-2 lg:col-span-5 lg:row-span-2 lg:row-start-1 lg:col-start-1">
					<VizBentoTile
						fillHeight
						label="Notarial acts"
						icon={icons.notarialActs}
						href="/registry"
					>
						{registryLoading ? (
							<div className="bg-muted/40 min-h-[200px] animate-pulse rounded-xl" aria-hidden />
						) : (
							<NotarialActsTrendChart
								data={registryStats?.actsByMonth ?? []}
								total={totalActs}
							/>
						)}
					</VizBentoTile>
				</BentoCell>

				<BentoCell className="lg:col-span-3 lg:col-start-6 lg:row-start-1">
					<VizBentoTile fillHeight label="This month" icon={icons.thisMonth}>
						{registryLoading ? (
							<div className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full" aria-hidden />
						) : (
							<MetricDonutChart
								value={actsThisMonth}
								max={monthPeak}
								color={VIZ_COLORS.violet}
								centerCaption={
									registryStats?.currentBookLabel
										? (registryStats.currentBookLabel.split(" ")[0] ?? "Month")
										: "Month"
								}
							/>
						)}
					</VizBentoTile>
				</BentoCell>

				<BentoCell className="lg:col-span-4 lg:col-start-9 lg:row-start-1">
					<VizBentoTile
						fillHeight
						label="SC sync status"
						icon={icons.pendingScSync}
						href="/registry"
					>
						{registryLoading ? (
							<div className="bg-muted/40 mx-auto size-[140px] animate-pulse rounded-full" aria-hidden />
						) : (
							<ScSyncDonutChart
								breakdown={
									registryStats?.scSyncBreakdown ?? { synced: 0, pending: 0 }
								}
							/>
						)}
					</VizBentoTile>
				</BentoCell>

				<BentoCell className="lg:col-span-3 lg:col-start-6 lg:row-start-2">
					<VizBentoTile
						fillHeight
						label="Completed sessions"
						icon={icons.completedSessions}
						href="/appointments"
					>
						{appointmentsLoading ? (
							<div className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full" aria-hidden />
						) : (
							<MetricDonutChart
								value={completedSessions}
								max={appointmentTotal}
								color={VIZ_COLORS.emerald}
								centerCaption="ended"
							/>
						)}
					</VizBentoTile>
				</BentoCell>

				<BentoCell className="lg:col-span-4 lg:col-start-9 lg:row-start-2">
					<VizBentoTile
						fillHeight
						label="Pending requests"
						icon={icons.pendingRequests}
						href="/appointments"
					>
						{appointmentsLoading ? (
							<div className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full" aria-hidden />
						) : (
							<MetricDonutChart
								value={pendingRequests}
								max={Math.max(pendingRequests, appointmentTotal)}
								color={VIZ_COLORS.amber}
								centerCaption="waiting"
							/>
						)}
					</VizBentoTile>
				</BentoCell>

				<BentoCell className="sm:col-span-2 lg:col-span-12 lg:row-start-3">
					<VizBentoTile
						fillHeight
						label="Appointment pipeline"
						icon={icons.activeAppointments}
						href="/appointments"
					>
						{appointmentsLoading ? (
							<div className="bg-muted/40 h-[120px] animate-pulse rounded-xl" aria-hidden />
						) : (
							<AppointmentPipelineChart statusCounts={appointmentStatusCounts} />
						)}
					</VizBentoTile>
				</BentoCell>
			</div>
		</section>
	)
}
