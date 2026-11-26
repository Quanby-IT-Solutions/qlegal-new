"use client"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import type { CancelDocumentReviewRequest } from "@repo/contracts"

export type PublicPoolCancelAction = NonNullable<CancelDocumentReviewRequest["poolAction"]>

export function PublicPoolCancelDialog({
	open,
	onOpenChange,
	hasAssignedEnp,
	pending,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	hasAssignedEnp: boolean
	pending: boolean
	onConfirm: (action: PublicPoolCancelAction) => void
}) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Cancel this upload?</AlertDialogTitle>
					<AlertDialogDescription>Choose what happens next.</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="grid gap-2">
					<Button
						type="button"
						variant="outline"
						className="h-auto w-full flex-col items-start gap-0.5 py-2.5"
						disabled={pending}
						onClick={() => onConfirm("return_to_pool")}
					>
						<span>{hasAssignedEnp ? "Cancel for this ENP" : "Keep in public pool"}</span>
						<span className="text-muted-foreground text-xs font-normal">
							Other notaries can still claim it.
						</span>
					</Button>
					<Button
						type="button"
						variant="destructive"
						className="h-auto w-full flex-col items-start gap-0.5 py-2.5"
						disabled={pending}
						onClick={() => onConfirm("cancel_completely")}
					>
						<span>Cancel completely</span>
						<span className="text-xs font-normal text-destructive-foreground/80">
							Remove it from the pool.
						</span>
					</Button>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending}>Go back</AlertDialogCancel>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
