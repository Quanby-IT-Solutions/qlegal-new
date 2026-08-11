"use client"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

export function SigningScreenShareDialog({
	open,
	isScreenShareActive,
	isSubmitting,
	onStartScreenShare,
	onContinue,
	onOpenChange,
}: {
	open: boolean
	isScreenShareActive: boolean
	isSubmitting: boolean
	onStartScreenShare: () => void
	onContinue: () => void
	onOpenChange: (open: boolean) => void
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="z-[200] max-w-md">
				<DialogHeader>
					<DialogTitle className="text-sm">Share your screen before signing</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						For notarial compliance, your screen must be shared while you complete this signing
						step. Start screen sharing, keep this meeting tab visible, then continue to signing.
					</DialogDescription>
				</DialogHeader>
				<div className="rounded-md border px-3 py-2 text-sm leading-relaxed">
					Screen sharing is required for every signer when it is their turn, including ENPs.
				</div>
				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isSubmitting}
						onClick={onStartScreenShare}
					>
						Start screen sharing
					</Button>
					<Button
						type="button"
						size="sm"
						className="text-xs"
						disabled={!isScreenShareActive || isSubmitting}
						onClick={onContinue}
					>
						Continue to signing
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
