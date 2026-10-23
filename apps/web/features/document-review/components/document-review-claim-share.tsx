"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"

import { buildDocumentReviewClaimAndQuoteUrl } from "../lib/document-review-claim-link"

type DocumentReviewClaimShareVariant = "panel" | "compact"

/**
 * Client share surface: QR + copy link for certified ENPs.
 * Opening the link approves the upload and opens Send quote.
 */
export function DocumentReviewClaimShare({
	reviewRequestId,
	claimToken,
	variant = "panel",
	className,
}: {
	reviewRequestId: string
	/** From the shaped request (owner-only); lets the scanned notary skip the deck. */
	claimToken?: string | null
	variant?: DocumentReviewClaimShareVariant
	className?: string
}) {
	const [shareUrl, setShareUrl] = React.useState(() =>
		buildDocumentReviewClaimAndQuoteUrl(reviewRequestId, null, claimToken)
	)

	React.useEffect(() => {
		setShareUrl(buildDocumentReviewClaimAndQuoteUrl(reviewRequestId, null, claimToken))
	}, [reviewRequestId, claimToken])

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(shareUrl)
			toast.success("Claim link copied")
		} catch {
			toast.error("Could not copy link")
		}
	}

	if (variant === "compact") {
		return (
			<div className={cn("mt-3 flex flex-col gap-3 sm:flex-row sm:items-center", className)}>
				<MeetingPaymentQrCanvas
					payload={shareUrl}
					label="QR code for notary to open this upload"
					width={112}
					className="shrink-0"
				/>
				<div className="min-w-0 flex-1 space-y-2">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Share this QR or link with your notary. When they open it, they can send a quote right
						away.
					</p>
					<div className="flex gap-2">
						<Input
							readOnly
							value={shareUrl}
							aria-label="Quote link for notary"
							className="h-8 font-mono text-[0.6875rem]"
						/>
						<Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
							Copy
						</Button>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className={cn("flex flex-col items-center gap-3 pt-1", className)}>
			<MeetingPaymentQrCanvas
				payload={shareUrl}
				label="QR code for notary to open this upload"
				width={160}
			/>
			<p className="text-muted-foreground text-center text-xs leading-relaxed">
				Share with your notary. Opening this link approves the upload and opens Send quote.
			</p>
			<div className="flex w-full gap-2">
				<Input
					readOnly
					value={shareUrl}
					aria-label="Claim link for notary"
					className="h-8 font-mono text-[0.6875rem]"
				/>
				<Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
					Copy
				</Button>
			</div>
		</div>
	)
}
