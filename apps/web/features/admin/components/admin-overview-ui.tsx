"use client"

import { useId, type ReactNode } from "react"
import { Alert02FreeIcons, RefreshFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { Area, AreaChart } from "recharts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { ChartContainer, type ChartConfig } from "@/core/components/ui/chart"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"

/** Whole-percent change vs last month; null when last month was zero. */
export function percentChange(thisMonth: number, lastMonth: number): number | null {
	if (lastMonth === 0) return null
	return Math.round(((thisMonth - lastMonth) / lastMonth) * 100)
}

export function formatPhp(amount: number): string {
	return `₱${Math.round(amount).toLocaleString("en-PH")}`
}

export function compactPhp(amount: number): string {
	if (Math.abs(amount) >= 1_000_000) return `₱${(amount / 1_000_000).toFixed(1)}M`
	if (Math.abs(amount) >= 1_000) return `₱${Math.round(amount / 1_000)}k`
	return `₱${amount}`
}

/** Section label above a group of cards. */
export function SectionHeading({ title, description }: { title: string; description?: string }) {
	return (
		<div className="flex flex-col gap-0.5">
			<h2 className="text-foreground text-sm font-semibold tracking-tight">{title}</h2>
			{description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
		</div>
	)
}

export function DeltaPill({ thisMonth, lastMonth }: { thisMonth: number; lastMonth: number }) {
	const pct = percentChange(thisMonth, lastMonth)
	if (pct === null) {
		return (
			<span className="bg-muted text-muted-foreground inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-medium">
				New this month
			</span>
		)
	}
	const tone =
		pct > 0
			? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
			: pct < 0
				? "bg-red-500/10 text-red-700 dark:text-red-400"
				: "bg-muted text-muted-foreground"
	return (
		<span
			className={cn(
				"inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums",
				tone
			)}
			aria-label={`${pct > 0 ? "Up" : pct < 0 ? "Down" : "No change"} ${Math.abs(pct)} percent vs last month`}
		>
			{pct > 0 ? "▲" : pct < 0 ? "▼" : "–"} {Math.abs(pct)}%
		</span>
	)
}

const sparkConfig = {
	value: { label: "Value", theme: { light: "#2563eb", dark: "#60a5fa" } },
} satisfies ChartConfig

export function Sparkline({ values }: { values: number[] }) {
	const id = useId().replace(/:/g, "")
	if (values.every(v => v === 0)) return null
	const data = values.map((value, index) => ({ index, value }))
	return (
		<ChartContainer
			config={sparkConfig}
			className="aspect-auto h-10 w-24 shrink-0"
			initialDimension={{ width: 96, height: 40 }}
			aria-hidden
		>
			<AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
				<defs>
					<linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.35} />
						<stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
					</linearGradient>
				</defs>
				<Area
					type="monotone"
					dataKey="value"
					stroke="var(--color-value)"
					strokeWidth={1.75}
					fill={`url(#spark-${id})`}
					isAnimationActive={false}
					dot={false}
				/>
			</AreaChart>
		</ChartContainer>
	)
}

export type MetricTone = "primary" | "warning" | "danger" | "success"

const ICON_TONE: Record<MetricTone, string> = {
	primary: "bg-primary/10 text-primary",
	warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
	danger: "bg-red-500/10 text-red-600 dark:text-red-400",
	success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
}

/** KPI card: icon, label, big value, optional delta pill, footnote and sparkline. */
export function MetricCard({
	title,
	value,
	icon,
	tone = "primary",
	subtitle,
	delta,
	trend,
}: {
	title: string
	value: ReactNode
	icon: IconSvgElement
	tone?: MetricTone
	subtitle?: ReactNode
	delta?: { thisMonth: number; lastMonth: number }
	trend?: number[]
}) {
	return (
		<Card className="gap-0 py-0">
			<CardContent className="flex h-full flex-col gap-3 p-4">
				<div className="flex items-center justify-between gap-2">
					<p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
						{title}
					</p>
					<span
						className={cn(
							"flex size-8 shrink-0 items-center justify-center rounded-lg",
							ICON_TONE[tone]
						)}
						aria-hidden
					>
						<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
					</span>
				</div>
				<div className="flex items-end justify-between gap-2">
					<div className="min-w-0">
						<p className="text-2xl leading-none font-bold tracking-tight tabular-nums">{value}</p>
						<div className="mt-2 flex flex-wrap items-center gap-1.5">
							{delta ? <DeltaPill {...delta} /> : null}
							{subtitle ? <span className="text-muted-foreground text-xs">{subtitle}</span> : null}
						</div>
					</div>
					{trend ? <Sparkline values={trend} /> : null}
				</div>
			</CardContent>
		</Card>
	)
}

export function MetricCardSkeleton() {
	return (
		<Card className="gap-0 py-0">
			<CardContent className="space-y-3 p-4">
				<div className="flex items-center justify-between">
					<Skeleton className="h-3 w-24" />
					<Skeleton className="size-8 rounded-lg" />
				</div>
				<Skeleton className="h-7 w-20" />
				<Skeleton className="h-4 w-28 rounded-full" />
			</CardContent>
		</Card>
	)
}

/** Friendly empty state for charts and lists. */
export function EmptyPanel({
	message,
	hint,
	className,
}: {
	message: string
	hint?: string
	className?: string
}) {
	return (
		<div
			className={cn(
				"border-border/60 bg-muted/20 flex min-h-[200px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 text-center",
				className
			)}
			role="img"
			aria-label={message}
		>
			<p className="text-foreground text-sm font-medium">{message}</p>
			{hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
		</div>
	)
}

/** Error card with a retry button. */
export function ErrorPanel({
	message,
	onRetry,
	retrying,
	className,
}: {
	message: string
	onRetry: () => void
	retrying?: boolean
	className?: string
}) {
	return (
		<Card className={cn("border-destructive/30", className)} role="alert">
			<CardContent className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-center gap-3">
					<span className="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-lg">
						<HugeiconsIcon icon={Alert02FreeIcons} className="size-4" strokeWidth={2} />
					</span>
					<p className="text-sm">{message}</p>
				</div>
				<Button
					variant="outline"
					size="sm"
					onClick={onRetry}
					disabled={retrying}
					className="gap-1.5"
				>
					<HugeiconsIcon
						icon={RefreshFreeIcons}
						className={cn("size-3.5", retrying && "animate-spin")}
						strokeWidth={2}
					/>
					{retrying ? "Retrying…" : "Try again"}
				</Button>
			</CardContent>
		</Card>
	)
}
