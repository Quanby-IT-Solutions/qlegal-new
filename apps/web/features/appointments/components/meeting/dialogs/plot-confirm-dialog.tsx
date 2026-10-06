"use client"

import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

export function PlotConfirmDialog({
	open,
	onOpenChange,
	documentName,
	isConfirming,
	onConfirm,
	onDecline,
	provider,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentName: string | null
	isConfirming: boolean
	onConfirm: () => void
	/** Defaults to closing the dialog without recording plotting. */
	onDecline?: () => void
	/** Only affects wording: Adobe has no separate "Send" step — answering Yes is what sends. */
	provider?: "doconchain" | "docusign" | "adobe_sign" | null
}) {
	const label = documentName?.trim() || "this document"
	// Adobe sends the agreement on confirm and has no reliable "were fields
	// actually placed" signal (see AdobeSignService docs) — an accidental Yes
	// locks in Adobe's default field placement with no undo short of
	// recreating the whole agreement.
	const isAdobeSign = provider === "adobe_sign"

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => {
				// Outside click / Escape must not dismiss — only Yes or No.
				if (next) onOpenChange(true)
			}}
		>
			<DialogContent className="z-[200] sm:max-w-md" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-sm">Confirm signature plotting</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						{isAdobeSign ? (
							<>
								Did you finish plotting signatures for <strong>{label}</strong>?
								<br />
								<br />
								Answering <strong>Yes</strong> sends the agreement to signers now. If you
								haven&apos;t placed fields yet, choose <strong>No</strong> to keep editing — Adobe
								has no way to undo a send except recreating the agreement from scratch.
							</>
						) : (
							<>
								Did you finish plotting signatures for <strong>{label}</strong> and click{" "}
								<strong>Send</strong> in DocOnChain?
								<br />
								<br />
								Choose <strong>No</strong> if you closed the plotter early — signers will not be
								able to sign until you open Plot Signature Fields again and send the document.
							</>
						)}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={() => (onDecline ? onDecline() : onOpenChange(false))}
					>
						No
					</Button>
					<Button
						type="button"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={onConfirm}
					>
						{isConfirming ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-4 animate-spin"
									strokeWidth={2}
								/>
								Saving…
							</>
						) : (
							"Yes"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
