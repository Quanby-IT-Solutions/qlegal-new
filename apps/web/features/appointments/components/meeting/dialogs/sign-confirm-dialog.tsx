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

export function SignConfirmDialog({
	open,
	onOpenChange,
	documentName,
	isConfirming,
	onConfirm,
	onCancel,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentName: string | null
	isConfirming: boolean
	onConfirm: () => void
	onCancel?: () => void
}) {
	const label = documentName?.trim() || "this document"

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => {
				if (next) onOpenChange(true)
			}}
		>
			<DialogContent className="z-[200] sm:max-w-md" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-sm">Confirm document signing</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						Did you finish signing <strong>{label}</strong> in Blockchain?
						<br />
						<br />
						If you did not complete signing, choose &quot;No&quot; and click Sign as notary again
						when you are ready.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={() => {
							if (onCancel) {
								onCancel()
								return
							}
							onOpenChange(false)
						}}
					>
						No, I didn&apos;t sign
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
								Verifying…
							</>
						) : (
							"Yes, I signed"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
