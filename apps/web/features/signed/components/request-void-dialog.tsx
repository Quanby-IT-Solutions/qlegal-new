"use client"

import * as React from "react"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

interface RequestVoidDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentTitle: string
	enpName: string
	isSubmitting?: boolean
	onSubmit: (reason: string) => void
}

export function RequestVoidDialog({
	open,
	onOpenChange,
	documentTitle,
	enpName,
	isSubmitting = false,
	onSubmit,
}: RequestVoidDialogProps) {
	const [reason, setReason] = React.useState("")

	function reset() {
		setReason("")
	}

	const trimmed = reason.trim()
	const canSubmit = trimmed.length > 0 && !isSubmitting

	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next) reset()
				onOpenChange(next)
			}}
		>
			<AlertDialogContent size="sm">
				<AlertDialogHeader>
					<AlertDialogTitle>Request void?</AlertDialogTitle>
					<AlertDialogDescription>
						Ask {enpName} to mark{" "}
						<strong className="text-foreground">{documentTitle || "this document"}</strong> as void
						in the notarial registry. Provide a reason for your request.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-2">
					<Label htmlFor="void-request-reason">Reason</Label>
					<Textarea
						id="void-request-reason"
						value={reason}
						onChange={e => setReason(e.target.value)}
						placeholder="Explain why this notarized document should be voided…"
						rows={4}
						maxLength={2000}
						disabled={isSubmitting}
					/>
					<p className="text-muted-foreground text-right text-[11px]">{trimmed.length}/2000</p>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						variant="destructive"
						disabled={!canSubmit}
						onClick={event => {
							event.preventDefault()
							if (!canSubmit) return
							onSubmit(trimmed)
						}}
					>
						{isSubmitting ? "Sending…" : "Send void request"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
