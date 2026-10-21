"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { DocumentReviewApprovalPath } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { saveReviewQuicksignBootstrap } from "@/features/document-review/lib/review-quicksign-bootstrap"
import { clearPersistedQuicksignSession } from "@/features/quicksign/lib/quicksign-session"

import {
	useApproveDocumentReviewRequestMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { NOTARIZATION_TYPE_OPTIONS, type WizardNotarizationType } from "../lib/constants"

interface ApproveReviewDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function ApproveReviewDialog({ request, open, onOpenChange }: ApproveReviewDialogProps) {
	const router = useRouter()
	const approve = useApproveDocumentReviewRequestMutation()
	const [notarizationType, setNotarizationType] =
		React.useState<WizardNotarizationType>("acknowledgment")
	const [notes, setNotes] = React.useState("")

	React.useEffect(() => {
		if (!request) return
		if (request.notarizationType) setNotarizationType(request.notarizationType)
		else setNotarizationType("acknowledgment")
		setNotes("")
	}, [request])

	async function submit() {
		if (!request) return

		try {
			const approvalPath: DocumentReviewApprovalPath = "quicksign"
			const result = await approve.mutateAsync({
				id: request.id,
				approvalPath,
				notarizationType,
				notes: notes.trim() || undefined,
			})
			if (!result.quicksign) {
				throw new Error("IEN session bootstrap was not returned")
			}
			clearPersistedQuicksignSession()
			saveReviewQuicksignBootstrap({ ...result.quicksign, fromReview: true })
			toast.success(
				result.quicksign.queue.totalDocuments > 1
					? `Approved - starting IEN session (document 1 of ${result.quicksign.queue.totalDocuments})`
					: "Approved - opening IEN session"
			)
			onOpenChange(false)
			router.push("/ien-session")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Approval failed")
		}
	}

	const fileCount = request?.files.length ?? 0

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Approve for in-person (IEN)</DialogTitle>
					<DialogDescription>
						Start an IEN session for this in-person review. Remote (REN) requests use the quote flow
						instead.
					</DialogDescription>
				</DialogHeader>

				{request && (
					<div className="space-y-4">
						<p className="text-muted-foreground rounded-md border border-dashed p-3 text-xs leading-relaxed">
							{fileCount > 1
								? `All ${fileCount} reviewed documents will be processed one at a time in the IEN session.`
								: "The reviewed document will open in the IEN session for in-person signing."}
						</p>

						<div className="space-y-1.5">
							<Label htmlFor="ap-type">Notarization Type</Label>
							<Select
								value={notarizationType}
								onValueChange={v => setNotarizationType(v as WizardNotarizationType)}
							>
								<SelectTrigger id="ap-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NOTARIZATION_TYPE_OPTIONS.map(t => (
										<SelectItem key={t.value} value={t.value}>
											{t.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="ap-notes">Notes for the client (optional)</Label>
							<Textarea
								id="ap-notes"
								value={notes}
								onChange={e => setNotes(e.target.value)}
								rows={2}
							/>
						</div>
					</div>
				)}

				<DialogFooter>
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={approve.isPending}
					>
						Cancel
					</Button>
					<Button onClick={() => void submit()} disabled={!request || approve.isPending}>
						{approve.isPending ? "Approving…" : "Approve & Open IEN Session"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
