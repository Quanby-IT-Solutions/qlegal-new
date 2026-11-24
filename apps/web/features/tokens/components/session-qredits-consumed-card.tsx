"use client"

import { format, parseISO } from "date-fns"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { useSessionTokenChargePreviewQuery } from "@/features/tokens/api/session-token-estimate.hooks"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

function formatChargedAt(iso: string | null): string | null {
	if (!iso) return null
	const d = parseISO(iso)
	return Number.isNaN(d.getTime()) ? null : format(d, "MMM d, yyyy h:mm a")
}

export function SessionQreditsConsumedCard({
	appointmentId,
	appointmentPurpose = "notarization",
	className,
}: {
	appointmentId: string
	appointmentPurpose?: "notarization" | "consultation"
	className?: string
}) {
	const isConsultation = appointmentPurpose === "consultation"
	const previewQ = useSessionTokenChargePreviewQuery(appointmentId)

	if (previewQ.isLoading) {
		return (
			<Card className={cn("border-border/80", className)}>
				<CardHeader className="pb-2">
					<CardTitle className="text-sm">Qredits consumed</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-xs">Loading…</p>
				</CardContent>
			</Card>
		)
	}

	const preview = previewQ.data
	if (previewQ.isError || !preview) return null

	const charged = preview.charged
	const chargedAt = formatChargedAt(charged?.chargedAt ?? null)
	const signerCount = preview.expectedSessionSignerCount
	const signerLine =
		charged && !isConsultation
			? `${signerCount} signer${signerCount === 1 ? "" : "s"} for this session (including you). `
			: ""

	return (
		<Card className={cn("border-border/80 overflow-hidden", className)}>
			<CardHeader className="space-y-1 px-3 pb-2 sm:px-4">
				<CardTitle className="text-sm">Qredits consumed</CardTitle>
				<CardDescription className="text-xs leading-relaxed break-words">
					{charged
						? `${signerLine}${
								chargedAt
									? `Charged when the quote was paid (${chargedAt}).`
									: "Charged when the quote was paid."
							}`
						: "No Qredits were charged for this session."}
				</CardDescription>
			</CardHeader>
			{charged ? (
				<CardContent className="space-y-3 px-3 text-sm sm:px-4">
					<ul className="space-y-1.5">
						{charged.lines.map((line, index) => (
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
						<span className="tabular-nums">{formatQreditsLabel(charged.totalTokens)}</span>
					</div>
					{charged.postpaidTokens > 0 ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{formatQreditsLabel(charged.coveredByBalanceTokens)} from your balance ·{" "}
							{formatQreditsLabel(charged.postpaidTokens)} billed on your postpaid statement
						</p>
					) : null}
				</CardContent>
			) : null}
		</Card>
	)
}
