"use client"

import { CUSTOMER_SERVICE_REVIEW_URL } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { useLiveFacilityAnalyticsQuery } from "@/features/home/api/live-analytics.hooks"

function formatAverage(seconds: number | null): string {
	if (seconds === null) return "—"
	const total = Math.max(0, Math.round(seconds))
	const minutes = Math.floor(total / 60)
	const hours = Math.floor(minutes / 60)
	if (hours > 0) {
		const remaining = minutes % 60
		return remaining > 0 ? `${hours}h ${remaining}m` : `${hours}h`
	}
	if (minutes > 0) return `${minutes}m`
	return `${total}s`
}

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<p className="text-2xl font-semibold tracking-normal text-[var(--brand-navy)] tabular-nums dark:text-white">
				{value}
			</p>
			<p className="text-muted-foreground mt-1 text-xs leading-snug">{label}</p>
		</div>
	)
}

/** Public live snapshot: online lawyers and ENPs, sessions in progress, average notarization time. */
export function LiveFacilityAnalytics() {
	const analyticsQ = useLiveFacilityAnalyticsQuery()
	const data = analyticsQ.data

	return (
		<section
			aria-labelledby="live-facility-heading"
			className="mx-auto w-full max-w-7xl px-4 py-4 min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] sm:px-6 lg:px-8 xl:max-w-[88rem] xl:px-10 2xl:max-w-[100rem] 2xl:px-12"
		>
			<div className="rounded-2xl border border-[var(--brand-navy)]/10 bg-white/80 p-5 shadow-sm backdrop-blur-sm dark:border-white/10 dark:bg-white/5">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div>
						<h2 id="live-facility-heading" className="text-sm font-semibold">
							Live at {brand.shortName}
						</h2>
						<p className="text-muted-foreground mt-1 text-xs">
							Average time is based on notarizations finished in the last 30 days. “Online” means
							active in the last 3 minutes.
						</p>
					</div>
					<a
						href={data?.reviewUrl ?? CUSTOMER_SERVICE_REVIEW_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="text-sm font-medium text-[var(--brand-royal)] underline-offset-4 hover:underline"
					>
						Leave a review
					</a>
				</div>
				<dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
					<Stat
						label="Average time to notarize"
						value={
							analyticsQ.isLoading ? "…" : formatAverage(data?.averageNotarizationSeconds ?? null)
						}
					/>
					<Stat
						label="Lawyers online"
						value={analyticsQ.isLoading ? "…" : String(data?.lawyersOnline ?? "—")}
					/>
					<Stat
						label="ENPs online"
						value={analyticsQ.isLoading ? "…" : String(data?.enpsOnline ?? "—")}
					/>
					<Stat
						label="Consultations ongoing"
						value={analyticsQ.isLoading ? "…" : String(data?.consultationsOngoing ?? "—")}
					/>
					<Stat
						label="Notarizations ongoing"
						value={analyticsQ.isLoading ? "…" : String(data?.notarizationsOngoing ?? "—")}
					/>
				</dl>
			</div>
		</section>
	)
}
