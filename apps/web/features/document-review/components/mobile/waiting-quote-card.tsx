"use client"

import * as React from "react"
import { QrCodeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"

import { DocumentReviewClaimShareDialog } from "../document-review-claim-share"
import { MarketplaceOfferCountdown } from "../marketplace-offer-countdown"

/**
 * Mobile client card while an open upload waits for quotes: the status chip, a QR button
 * that opens the share dialog, the one waiting line, and the quote timer under a divider.
 */
export function WaitingQuoteCard({
	statusLabel,
	offersOpenUntil,
	reviewRequestId,
	claimToken,
	showShare,
	message = "Waiting for an ENP to pick it up.",
	timerMode = "offer",
	showTimer = true,
}: {
	statusLabel: string
	offersOpenUntil: string | null | undefined
	reviewRequestId: string
	claimToken?: string | null
	/** The claim link is for the client only; no QR button without it. */
	showShare: boolean
	/** The one sentence under the chip. */
	message?: string
	/** `offer`: open pool, competing quotes. `send-quote`: the chosen ENP has 30 minutes. */
	timerMode?: "offer" | "send-quote"
	/** Off once the quote is sent: the quote payment countdown takes over. */
	showTimer?: boolean
}) {
	const [shareOpen, setShareOpen] = React.useState(false)
	return (
		<section
			aria-label="Waiting for a notary"
			className="bg-card text-card-foreground rounded-2xl border p-3.5 shadow-xs"
		>
			<div className="flex items-center justify-between gap-2">
				<Badge variant="secondary" className="border-border h-7 px-3 text-[12.5px] font-semibold">
					{statusLabel}
				</Badge>
				{showShare ? (
					<button
						type="button"
						aria-label="Show QR code to share with a notary"
						aria-haspopup="dialog"
						onClick={() => setShareOpen(true)}
						className="bg-background text-foreground focus-visible:ring-ring dark:border-input dark:bg-input/30 -my-1 -mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-xl border outline-none focus-visible:ring-2"
					>
						<HugeiconsIcon icon={QrCodeIcon} className="size-[22px]" aria-hidden />
					</button>
				) : null}
			</div>
			<p className="mt-2.5 text-[17px] leading-[1.3] font-semibold tracking-[-0.01em]">{message}</p>
			{showTimer ? (
				<MarketplaceOfferCountdown
					variant="embedded"
					offersOpenUntil={offersOpenUntil}
					mode={timerMode}
				/>
			) : null}
			{showShare ? (
				<DocumentReviewClaimShareDialog
					reviewRequestId={reviewRequestId}
					claimToken={claimToken}
					open={shareOpen}
					onOpenChange={setShareOpen}
				/>
			) : null}
		</section>
	)
}

/** Slim row under the waiting card: the notarization mode. */
export function NotarizationModeRow({ modeLabel }: { modeLabel: string | null }) {
	if (!modeLabel) return null
	return (
		<div className="bg-card flex min-h-12 items-center justify-between gap-3 rounded-[14px] border px-3.5 text-sm">
			<span className="text-muted-foreground">Notarization mode</span>
			<span className="font-bold">{modeLabel}</span>
		</div>
	)
}
