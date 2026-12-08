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

export function CancelledReuploadDialog({
	open,
	onOpenChange,
	reason,
	onReupload,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	reason: string
	onReupload: () => void
}) {
	const notice = reason.trim()
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Upload cancelled</AlertDialogTitle>
					<AlertDialogDescription>
						{notice ||
							"This upload was removed from Available Documents. Please upload again."}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<p className="text-muted-foreground text-sm">
					Reupload keeps your documents and details so you do not start from scratch. Close
					this dialog if you want to create a brand-new upload instead.
				</p>
				<AlertDialogFooter>
					<AlertDialogCancel>Close</AlertDialogCancel>
					<Button
						type="button"
						onClick={() => {
							onReupload()
							onOpenChange(false)
						}}
					>
						Reupload
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

export function cancelledReuploadCreateHref(reviewRequestId: string): string {
	const id = reviewRequestId.trim()
	return `/transactions/create?fromCancelled=${encodeURIComponent(id)}`
}
