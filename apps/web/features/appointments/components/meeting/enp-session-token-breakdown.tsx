"use client"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { useSessionTokenChargePreviewQuery } from "@/features/tokens/api/tokens.hooks"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

/** Compact ENP session token estimate (liveness + documents). */
export function EnpSessionTokenBreakdown({
	appointmentId,
	className,
	compact = false,
}: {
	appointmentId: string
	className?: string
	compact?: boolean
}) {
	const previewQ = useSessionTokenChargePreviewQuery(appointmentId, {
		enabled: Boolean(appointmentId),
		refetchIntervalMs: 12_000,
	})
	const data = previewQ.data as SessionTokenChargePreview | undefined

	if (previewQ.isLoading && !data) {
		return (
			<div
				className={cn(
					"border-border/60 bg-muted/30 text-muted-foreground rounded-md border px-3 py-2 text-xs",
					className
				)}
			>
				Loading token estimate…
			</div>
		)
	}

	if (!data) return null

	return (
		<section
			className={cn(
				"rounded-md border px-3 py-2.5",
				data.alreadyCharged
					? "border-emerald-500/30 bg-emerald-500/5"
					: "border-border/60 bg-muted/30",
				className
			)}
			aria-label="Session token breakdown"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-2">
				<p className="text-[10px] font-semibold tracking-[0.18em] text-emerald-800 uppercase dark:text-emerald-300">
					Token usage
					{data.alreadyCharged ? " · Charged" : null}
				</p>
				<p className="text-sm font-semibold tabular-nums">
					{formatTokens(data.totalTokens)} token{data.totalTokens === 1 ? "" : "s"}
				</p>
			</div>
			{compact ? (
				<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
					{formatTokens(data.livenessTokens)} liveness ({formatTokens(data.participantCount)}{" "}
					people) + {formatTokens(data.documentTokens)} document
					{data.documentCount === 1 ? "" : "s"}
				</p>
			) : (
				<ul className="text-muted-foreground mt-2 space-y-1 text-xs">
					<li className="flex justify-between gap-3">
						<span>
							Liveness · {formatTokens(data.participantCount)} unique{" "}
							{data.participantCount === 1 ? "person" : "people"}
						</span>
						<span className="text-foreground shrink-0 font-medium tabular-nums">
							{formatTokens(data.livenessTokens)}
						</span>
					</li>
					<li className="flex justify-between gap-3">
						<span>
							Documents · {formatTokens(data.documentCount)} file
							{data.documentCount === 1 ? "" : "s"}
						</span>
						<span className="text-foreground shrink-0 font-medium tabular-nums">
							{formatTokens(data.documentTokens)}
						</span>
					</li>
				</ul>
			)}
		</section>
	)
}
