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
	onCancel,
	provider,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentName: string | null
	isConfirming: boolean
	onConfirm: () => void
	/**
	 * Only used when provider is "adobe_sign" — lets "No" actually cancel instead
	 * of also confirming. Ignored otherwise, where either answer proceeds (see
	 * description below): DocOnChain/DocuSign plot links are single-use once the
	 * plotter tab closes, so there's nothing left to "go back" to either way.
	 */
	onCancel?: () => void
	provider?: "doconchain" | "docusign" | "adobe_sign"
}) {
	const label = documentName?.trim() || "this document"
	// Adobe sends the agreement on confirm and has no reliable "were fields
	// actually placed" signal (see AdobeSignService docs) — an accidental Yes
	// locks in Adobe's default field placement with no undo short of
	// recreating the whole agreement. Worth a real No/Yes split; DocOnChain
	// and DocuSign plot links are single-use once the plotter tab closes, so
	// there's nothing left to go back to regardless of which button is hit.
	const isAdobeSign = provider === "adobe_sign" && Boolean(onCancel)
	const handleNo = isAdobeSign ? onCancel! : onConfirm

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => {
				// Outside click / Escape must not dismiss — only Yes or No.
				if (next) onOpenChange(true)
			}}
		>
			<DialogContent className="z-[200] max-w-md" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-sm">Confirm signature plotting</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						Did you finish plotting signatures for <strong>{label}</strong>?
						<br />
						<br />
						{isAdobeSign ? (
							<>
								Answering Yes sends the agreement to signers now. If you haven&apos;t placed fields
								yet, choose No to keep editing — Adobe has no way to undo a send except recreating
								the agreement from scratch.
							</>
						) : (
							<>
								DocOnChain plot links are single-use after the plotter closes. To keep this
								session moving, either answer records plotting as complete.
							</>
						)}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={handleNo}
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
