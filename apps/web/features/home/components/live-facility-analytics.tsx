"use client"

import type { ReactNode } from "react"
import {
	Certificate01Icon,
	Clock01Icon,
	File01Icon,
	UserGroupIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	CUSTOMER_SERVICE_REVIEW_URL,
	LiveFacilityAnalyticsSchema,
	type LiveFacilityAnalytics as LiveFacilityAnalyticsSnapshot,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useLiveFacilityAnalyticsQuery } from "@/features/home/api/live-facility-analytics.hooks"

const shellClassName =
	"mx-auto max-w-7xl px-6 py-8 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24"

function isEmptySnapshot(snapshot: LiveFacilityAnalyticsSnapshot): boolean {
	return (
		snapshot.lawyersOnline === 0 &&
		snapshot.enpsOnline === 0 &&
		snapshot.consultationsOngoing === 0 &&
		snapshot.notarizationsOngoing === 0 &&
		snapshot.averageNotarizationSeconds === null
	)
}

function formatAverageNotarization(seconds: number | null): string {
	if (seconds === null) {
		return "—"
	}
	const hours = Math.floor(seconds / 3600)
	const minutes = Math.floor((seconds % 3600) / 60)
	const remainder = seconds % 60
	if (hours > 0) {
		return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
	}
	if (minutes > 0) {
		return remainder > 0 ? `${minutes}m ${remainder}s` : `${minutes} min`
	}
	return `${remainder}s`
}

function formatGeneratedAt(generatedAt: string): string {
	return new Intl.DateTimeFormat("en-PH", {
		hour: "numeric",
		minute: "2-digit",
		timeZone: "Asia/Manila",
	}).format(new Date(generatedAt))
}

function LiveDot() {
	return (
		<span className="relative flex size-2 shrink-0" aria-hidden>
			<span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
			<span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
		</span>
	)
}

export function LiveFacilityAnalytics() {
	const query = useLiveFacilityAnalyticsQuery()
	const parsed = query.data === undefined ? null : LiveFacilityAnalyticsSchema.safeParse(query.data)
	const snapshot = parsed?.success === true ? parsed.data : null
	const failed = query.isError || (parsed !== null && parsed.success === false)
	const reviewHref = snapshot?.reviewUrl ?? CUSTOMER_SERVICE_REVIEW_URL

	let body: ReactNode
	if (query.isPending && snapshot === null) {
		body = <LiveFacilityAnalyticsLoading />
	} else if (failed || snapshot === null) {
		body = (
			<LiveFacilityAnalyticsError
				onRetry={() => {
					void query.refetch()
				}}
			/>
		)
	} else if (isEmptySnapshot(snapshot)) {
		body = <LiveFacilityAnalyticsEmpty generatedAt={snapshot.generatedAt} />
	} else {
		body = <LiveFacilityAnalyticsStats snapshot={snapshot} />
	}

	return (
		<section aria-labelledby="live-facility-analytics-title" className="bg-muted/20 border-y">
			<div className={shellClassName}>
				<div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
					<div>
						<h2
							id="live-facility-analytics-title"
							className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl"
						>
							<LiveDot />
							Live facility
						</h2>
						<p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
							Lawyers and ENPs with a recent heartbeat, sessions in progress, and the average
							notarization length from the last 30 days.
						</p>
					</div>
					<a
						href={reviewHref}
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
					>
						Customer service reviews
					</a>
				</div>
				{body}
			</div>
		</section>
	)
}

function LiveFacilityAnalyticsLoading() {
	return (
		<div aria-busy="true">
			<p className="sr-only" role="status">
				Loading live facility analytics
			</p>
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-hidden>
				{Array.from({ length: 5 }, (_, index) => (
					<Skeleton key={index} className="h-24 rounded-xl" />
				))}
			</div>
		</div>
	)
}

function LiveFacilityAnalyticsError({ onRetry }: { onRetry: () => void }) {
	return (
		<div role="alert" className="border-destructive/30 bg-background rounded-xl border px-4 py-6">
			<p className="text-sm font-medium">Live facility numbers are unavailable right now.</p>
			<Button type="button" variant="outline" size="sm" className="mt-3" onClick={onRetry}>
				Try again
			</Button>
		</div>
	)
}

function LiveFacilityAnalyticsEmpty({ generatedAt }: { generatedAt: string }) {
	return (
		<div className="bg-background rounded-xl border border-dashed px-4 py-8 text-center">
			<p className="text-sm font-medium">No lawyers, ENPs, or sessions are active right now.</p>
			<p className="text-muted-foreground mt-1 text-xs">
				<time dateTime={generatedAt}>Updated {formatGeneratedAt(generatedAt)}</time>
			</p>
		</div>
	)
}

function LiveFacilityAnalyticsStats({ snapshot }: { snapshot: LiveFacilityAnalyticsSnapshot }) {
	const averageDetail =
		snapshot.averageSampleSize > 0
			? `Mean of ${snapshot.averageSampleSize} ${snapshot.averageSampleSize === 1 ? "session" : "sessions"} in the last 30 days`
			: "No notarizations finished in the last 30 days"

	const metrics = [
		{
			icon: UserGroupIcon,
			label: "Lawyers online",
			value: String(snapshot.lawyersOnline),
			detail: "ENPs offering consultation",
		},
		{
			icon: Certificate01Icon,
			label: "ENPs online",
			value: String(snapshot.enpsOnline),
			detail: "Offering notarization, or not yet chosen",
		},
		{
			icon: Video01Icon,
			label: "Consultations ongoing",
			value: String(snapshot.consultationsOngoing),
			detail: "In session now",
		},
		{
			icon: File01Icon,
			label: "Notarizations ongoing",
			value: String(snapshot.notarizationsOngoing),
			detail: "In session now",
		},
		{
			icon: Clock01Icon,
			label: "Average notarization",
			value: formatAverageNotarization(snapshot.averageNotarizationSeconds),
			detail: averageDetail,
		},
	]

	return (
		<div>
			<p className="text-muted-foreground mb-3 text-xs">
				<time dateTime={snapshot.generatedAt}>
					Updated {formatGeneratedAt(snapshot.generatedAt)}
				</time>
			</p>
			<dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
				{metrics.map(metric => (
					<div
						key={metric.label}
						className="border-border/70 rounded-xl border bg-white/90 px-4 py-4 shadow-sm dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)]/90"
					>
						<dt className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
							<HugeiconsIcon
								icon={metric.icon}
								strokeWidth={1.75}
								className="text-primary size-4 shrink-0"
								aria-hidden
							/>
							{metric.label}
						</dt>
						<dd className="mt-2 text-2xl font-bold tracking-tight">{metric.value}</dd>
						<p className="text-muted-foreground mt-1 text-xs leading-snug">{metric.detail}</p>
					</div>
				))}
			</dl>
		</div>
	)
}
