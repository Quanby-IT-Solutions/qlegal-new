"use client"

import type { SessionTokenChargePreview } from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

function EstimateSkeleton({ className }: { className?: string }) {
	return (
		<Card className={cn("border-border/80", className)}>
			<CardHeader className="pb-2">
				<CardTitle className="text-sm">Estimated session Qredits</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-xs">Loading estimate…</p>
			</CardContent>
		</Card>
	)
}

export function SessionQreditEstimateCard({
	preview,
	isLoading,
	isError,
	className,
	signerCountLabel,
}: {
	preview: SessionTokenChargePreview | undefined
	isLoading?: boolean
	isError?: boolean
	className?: string
	/** e.g. "Client declared 4 signers (including you and the principal)." */
	signerCountLabel?: string | null
}) {
	if (isLoading) return <EstimateSkeleton className={className} />

	if (isError || !preview) {
		return null
	}

	const shortfall =
		preview.totalTokens > preview.availableTokens
			? preview.totalTokens - preview.availableTokens
			: 0

	return (
		<Card className={cn("border-border/80", className)}>
			<CardHeader className="space-y-1 pb-2">
				<CardTitle className="text-sm">Estimated session Qredits</CardTitle>
				<CardDescription className="text-xs leading-relaxed">
					{signerCountLabel ??
						`${preview.expectedSessionSignerCount} signer${preview.expectedSessionSignerCount === 1 ? "" : "s"} expected (includes notary).`}
					{preview.isEstimate ? " This is an estimate before the session starts." : null}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				<ul className="space-y-1.5">
					{preview.breakdown.map(line => (
						<li key={line.label} className="flex items-start justify-between gap-3 text-xs">
							<span className="text-muted-foreground">{line.label}</span>
							<span className="shrink-0 font-medium tabular-nums">
								{formatQreditsLabel(line.tokens)}
							</span>
						</li>
					))}
				</ul>
				<div className="border-border flex items-center justify-between border-t pt-2 font-semibold">
					<span>Total</span>
					<span className="tabular-nums">{formatQreditsLabel(preview.totalTokens)}</span>
				</div>
				{preview.meetingTimeNote ? (
					<p className="text-muted-foreground text-xs leading-relaxed">{preview.meetingTimeNote}</p>
				) : null}
				<p className="text-muted-foreground text-xs leading-relaxed">
					Final Qredits may increase if additional signers join the session.
				</p>
				<p className="text-muted-foreground text-xs">
					Your balance: {formatQreditsLabel(preview.availableTokens)}
					{preview.tokenDebt > 0 ? ` · ${formatQreditsLabel(preview.tokenDebt)} debt` : null}
				</p>
				{shortfall > 0 ? (
					<p className="text-destructive text-xs font-medium">
						You may need {formatQreditsLabel(shortfall)} more before this session ends.
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
