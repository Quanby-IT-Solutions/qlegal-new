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
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentName: string | null
	isConfirming: boolean
	onConfirm: () => void
}) {
	const label = documentName?.trim() || "this document"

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
						Choose <strong>Yes</strong> only if signature and date fields are placed for each
						signer. Closing without answering can leave the DocOnChain project unusable.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={() => onOpenChange(false)}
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
