"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AdminIdentityAudit } from "@repo/contracts"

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
import { Textarea } from "@/core/components/ui/textarea"
import { useApproveIdentityAuditMutation } from "@/features/admin/api/admin.hooks"

export const APPROVE_REASON_MAX = 2000

type Props = {
	entry: AdminIdentityAudit | null
	onClose: () => void
}

/** Super admin: approve a declined KYC record. A reason is required and kept in the audit log. */
export function AdminIdentityApproveDialog({ entry, onClose }: Props) {
	const approve = useApproveIdentityAuditMutation()
	const [reason, setReason] = React.useState("")
	const trimmed = reason.trim()

	React.useEffect(() => {
		if (!entry) setReason("")
	}, [entry])

	const close = () => {
		if (approve.isPending) return
		setReason("")
		onClose()
	}

	const confirm = () => {
		if (!entry || !trimmed) return
		approve.mutate(
			{ id: entry.id, reason: trimmed },
			{
				onSuccess: () => {
					toast.success(`${entry.userName}: KYC approved. Identity is now verified.`)
					setReason("")
					onClose()
				},
				onError: err =>
					toast.error(err instanceof Error ? err.message : "Could not approve this KYC"),
			}
		)
	}

	return (
		<Dialog open={entry !== null} onOpenChange={open => (open ? undefined : close())}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Approve this declined KYC?</DialogTitle>
					<DialogDescription>
						{entry
							? `${entry.userName} (${entry.userEmail}) will be marked verified, the same as a manual approval. The original ${entry.status.replaceAll("_", " ")} decision stays in the record's history. Nothing is changed in HyperVerge.`
							: "The user will be marked verified, the same as a manual approval."}
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-2">
					<Label htmlFor="kyc-approve-reason">Reason (required)</Label>
					<Textarea
						id="kyc-approve-reason"
						value={reason}
						maxLength={APPROVE_REASON_MAX}
						onChange={e => setReason(e.target.value)}
						placeholder="Why this decline was wrong, e.g. the ID is valid and the face matches."
					/>
					<p className="text-muted-foreground text-xs">
						Recorded with your name and the time. Hyper Bot receives it as a manual approval.
					</p>
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={close} disabled={approve.isPending}>
						Cancel
					</Button>
					<Button type="button" onClick={confirm} disabled={!trimmed || approve.isPending}>
						{approve.isPending ? "Approving…" : "Approve KYC"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
