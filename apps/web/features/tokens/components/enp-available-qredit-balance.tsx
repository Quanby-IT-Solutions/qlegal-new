"use client"

import { cn } from "@/core/lib/utils"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

type EnpAvailableQreditBalanceProps = {
	availableTokens: number
	tokenDebt?: number
	pendingApprovalTokens?: number
	/** When true, use a stronger emphasis that the balance may not cover the quote. */
	insufficient?: boolean
	className?: string
}

/** Prominent ENP wallet balance for quote / session Qredit panels. */
export function EnpAvailableQreditBalance({
	availableTokens,
	tokenDebt = 0,
	pendingApprovalTokens = 0,
	insufficient = false,
	className,
}: EnpAvailableQreditBalanceProps) {
	const extras: string[] = []
	if (pendingApprovalTokens > 0) {
		extras.push(`${formatQreditsLabel(pendingApprovalTokens)} pending approval`)
	}
	if (tokenDebt > 0) {
		extras.push(`${formatQreditsLabel(tokenDebt)} debt`)
	}

	return (
		<div
			role="status"
			aria-label={`Your balance: ${formatQreditsLabel(availableTokens)}`}
			className={cn(
				"flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md border px-3 py-2.5",
				insufficient
					? "border-destructive/35 bg-destructive/10"
					: "border-primary/30 bg-primary/10",
				className
			)}
		>
			<span className="text-foreground text-sm font-semibold tracking-tight">Your balance</span>
			<span
				className={cn(
					"text-base font-bold tabular-nums",
					insufficient ? "text-destructive" : "text-primary"
				)}
			>
				{formatQreditsLabel(availableTokens)}
			</span>
			{extras.length > 0 ? (
				<p className="text-muted-foreground w-full text-xs leading-relaxed">{extras.join(" · ")}</p>
			) : null}
		</div>
	)
}
