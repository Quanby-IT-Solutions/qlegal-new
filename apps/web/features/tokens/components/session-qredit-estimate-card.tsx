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

function QreditSkeleton({ className, isEstimate }: { className?: string; isEstimate: boolean }) {
	return (
		<Card className={cn("border-border/80", className)}>
			<CardHeader className="pb-2">
				<CardTitle className="text-sm">
					{isEstimate ? "Estimated session Qredits" : "Session Qredits"}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-xs">Loading…</p>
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
	isConsultation = false,
}: {
	preview: SessionTokenChargePreview | undefined
	isLoading?: boolean
	isError?: boolean
	className?: string
	/** e.g. "4 signers for this session (including you and the principal)." */
	signerCountLabel?: string | null
	isConsultation?: boolean
}) {
	const isEstimate = preview?.isEstimate ?? true

	if (isLoading) return <QreditSkeleton className={className} isEstimate={isEstimate} />

	if (isError || !preview) {
		return null
	}

	const shortfall =
		preview.totalTokens > preview.availableTokens
			? preview.totalTokens - preview.availableTokens
			: 0

	return (
		<Card className={cn("border-border/80 overflow-hidden", className)}>
			<CardHeader className="space-y-1 px-3 pb-2 sm:px-4">
				<CardTitle className="text-sm">
					{preview.isEstimate ? "Estimated session Qredits" : "Session Qredits"}
				</CardTitle>
				<CardDescription className="text-xs leading-relaxed break-words">
					{signerCountLabel ??
						`${preview.expectedSessionSignerCount} signer${preview.expectedSessionSignerCount === 1 ? "" : "s"} for this session (includes notary).`}
					{preview.isEstimate ? " This is an estimate before the quote is finalized." : null}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 px-3 text-sm sm:px-4">
				<ul className="space-y-1.5">
					{preview.breakdown.map((line, index) => (
						<li
							key={`${index}-${line.label}`}
							className="flex items-start justify-between gap-3 text-xs"
						>
							<span className="text-muted-foreground min-w-0 break-words">{line.label}</span>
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
				{preview.isEstimate ? (
					<p className="text-muted-foreground text-xs leading-relaxed">
						{isConsultation
							? "Consultation sessions charge 1 Qredit for every 30 minutes. Final total uses the actual meeting length when the session ends."
							: "1 Qredit per signer (including you). Final total uses the signer count on the quote."}
					</p>
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed">
						{isConsultation
							? "Based on session length (1 Qredit / 30 min). Final charge uses actual meeting length when the session ends."
							: "Based on signer counts you set when sending the quote. Additional participants cannot be added during the session."}
					</p>
				)}
				<p className="text-muted-foreground text-xs">
					Your balance: {formatQreditsLabel(preview.availableTokens)}
					{preview.pendingApprovalTokens
						? ` · ${formatQreditsLabel(preview.pendingApprovalTokens)} pending approval`
						: null}
					{preview.tokenDebt > 0 ? ` · ${formatQreditsLabel(preview.tokenDebt)} debt` : null}
				</p>
				{shortfall > 0 && preview.postpaidActive ? (
					<p className="text-muted-foreground text-xs font-medium">
						{formatQreditsLabel(shortfall)} billed on your next statement.
					</p>
				) : shortfall > 0 ? (
					<p className="text-destructive text-xs font-medium">
						{preview.postpaidSuspended
							? "Postpaid billing is paused until your overdue statement is paid. "
							: null}
						{preview.isEstimate
							? `You need ${formatQreditsLabel(shortfall)} more before you can approve or send a quote.`
							: `You may need ${formatQreditsLabel(shortfall)} more before this session ends.`}
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
