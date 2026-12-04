"use client"

import * as React from "react"
import { Cancel01Icon, Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
	/** From the shaped request (owner-only); included on the share link. */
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

/**
 * Mobile waiting card: the same claim link as the inline panel, in a centered dialog
 * opened from the QR icon button. QR first, the link under it, then Copy link.
 */
export function DocumentReviewClaimShareDialog({
	reviewRequestId,
	claimToken,
	open,
	onOpenChange,
}: {
	reviewRequestId: string
	claimToken?: string | null
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const shareUrl = buildDocumentReviewClaimAndQuoteUrl(reviewRequestId, null, claimToken)

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(shareUrl)
			toast.success("Claim link copied")
		} catch {
			toast.error("Could not copy link")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				overlayClassName="bg-black/45"
				className="bg-card text-card-foreground max-w-[calc(100%-3rem)] gap-3 rounded-[20px] px-4 pt-1.5 pb-4 shadow-[0_20px_50px_rgb(0_0_0/0.35)] ring-0"
			>
				<div className="flex items-center justify-between pt-1.5 pl-1">
					<DialogTitle className="text-base font-bold tracking-[-0.01em]">
						Share with your notary
					</DialogTitle>
					<DialogClose
						render={
							<Button
								variant="ghost"
								size="icon"
								className="text-muted-foreground -mr-2.5 size-11"
							/>
						}
					>
						<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
						<span className="sr-only">Close</span>
					</DialogClose>
				</div>
				<DialogDescription className="text-muted-foreground -mt-2 pl-1 text-[12.5px] leading-[1.45]">
					Your notary can scan the QR code or open the link to see this upload.
				</DialogDescription>
				<div className="flex size-[218px] items-center justify-center self-center rounded-2xl border bg-white p-3.5">
					<MeetingPaymentQrCanvas
						payload={shareUrl}
						label="QR code for notary to open this upload"
						width={188}
					/>
				</div>
				<p
					aria-label="Claim link for notary"
					className="bg-background text-foreground rounded-[10px] border px-3 py-[9px] font-mono text-[11px] leading-normal [overflow-wrap:anywhere]"
				>
					{shareUrl}
				</p>
				<Button
					type="button"
					className="h-[46px] w-full font-semibold"
					onClick={() => void copyLink()}
				>
					<HugeiconsIcon icon={Copy01Icon} className="size-[18px]" aria-hidden />
					Copy link
				</Button>
			</DialogContent>
		</Dialog>
	)
}
