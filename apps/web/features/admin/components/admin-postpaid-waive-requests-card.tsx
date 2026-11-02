"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	AdminListPostpaidWaiveRequestsInput,
	AdminListPostpaidWaiveRequestsResult,
	AdminPostpaidWaiveRequest,
	PostpaidWaiveRequest,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpcClient } from "@/services/orpc/client"
import { formatPhpAmount, formatPostpaidDate } from "@/features/tokens/lib/postpaid-display"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

type WaiveAdminClient = {
	tokens: {
		adminListPostpaidWaiveRequests: (
			input: AdminListPostpaidWaiveRequestsInput
		) => Promise<AdminListPostpaidWaiveRequestsResult>
		adminApprovePostpaidWaiveRequest: (input: {
			requestId: string
		}) => Promise<PostpaidWaiveRequest>
		adminRejectPostpaidWaiveRequest: (input: {
			requestId: string
			reason: string
		}) => Promise<PostpaidWaiveRequest>
	}
}

const client = orpcClient as unknown as WaiveAdminClient

const QUERY_KEY = ["admin", "postpaid-waive-requests"] as const

type PendingDecision = { kind: "approve" | "reject"; request: AdminPostpaidWaiveRequest }

/** Pending ENP waive requests for open postpaid usage rows. */
export function AdminPostpaidWaiveRequestsCard() {
	const queryClient = useQueryClient()
	const [decision, setDecision] = React.useState<PendingDecision | null>(null)

	const listQ = useQuery({
		queryKey: QUERY_KEY,
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidWaiveRequests({ status: "pending", limit: 100, offset: 0 }),
	})

	const onDecided = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
			queryClient.invalidateQueries({ queryKey: ["admin", "postpaid-statements"] }),
		])

	const items = listQ.data?.items ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">
					Waive requests{items.length > 0 ? ` (${items.length})` : ""}
				</CardTitle>
			</CardHeader>
			<CardContent>
				{listQ.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-8 w-full" />
						<Skeleton className="h-8 w-full" />
					</div>
				) : listQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{getOrpcMutationErrorMessage(listQ.error, "Could not load waive requests.")}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No pending waive requests.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead>Charge</TableHead>
								<TableHead className="text-right">Qredits</TableHead>
								<TableHead>Reason</TableHead>
								<TableHead>Requested on</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(request => (
								<TableRow key={request.id}>
									<TableCell>
										<p className="font-medium">{request.enpName}</p>
										<p className="text-muted-foreground text-xs">{request.enpEmail}</p>
									</TableCell>
									<TableCell className="max-w-48">
										<p className="font-medium">{request.chargeLabel}</p>
										{request.appointmentTitle ? (
											<p className="text-muted-foreground truncate text-xs">
												{request.appointmentTitle}
												{request.clientName ? ` · ${request.clientName}` : ""}
											</p>
										) : null}
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{formatQreditsLabel(request.requestedTokens)}
										<span className="text-muted-foreground block text-xs">
											{formatPhpAmount(request.postpaidPhp)}
										</span>
									</TableCell>
									<TableCell className="max-w-56 text-sm whitespace-pre-wrap">
										{request.reason}
									</TableCell>
									<TableCell className="tabular-nums">
										{formatPostpaidDate(request.createdAt)}
									</TableCell>
									<TableCell>
										<div className="flex justify-end gap-1.5">
											<Button
												type="button"
												size="sm"
												onClick={() => setDecision({ kind: "approve", request })}
											>
												Approve
											</Button>
											<Button
												type="button"
												size="sm"
												variant="ghost"
												onClick={() => setDecision({ kind: "reject", request })}
											>
												Reject
											</Button>
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>

			<WaiveDecisionDialog
				decision={decision}
				onClose={() => setDecision(null)}
				onDecided={onDecided}
			/>
		</Card>
	)
}

function WaiveDecisionDialog({
	decision,
	onClose,
	onDecided,
}: {
	decision: PendingDecision | null
	onClose: () => void
	onDecided: () => Promise<unknown>
}) {
	const [reason, setReason] = React.useState("")

	React.useEffect(() => {
		if (decision) setReason("")
	}, [decision])

	const decideM = useMutation({
		mutationFn: async (input: PendingDecision & { reason: string }) =>
			input.kind === "approve"
				? client.tokens.adminApprovePostpaidWaiveRequest({ requestId: input.request.id })
				: client.tokens.adminRejectPostpaidWaiveRequest({
						requestId: input.request.id,
						reason: input.reason.trim(),
					}),
		onSuccess: async result => {
			toast.success(
				result.status === "approved"
					? `Waived ${formatQreditsLabel(result.requestedTokens)}`
					: "Waive request rejected"
			)
			onClose()
			await onDecided()
		},
		onError: err => toast.error(getOrpcMutationErrorMessage(err)),
	})

	const valid = decision?.kind === "approve" ? true : reason.trim().length > 0

	return (
		<Dialog
			open={decision !== null}
			onOpenChange={open => {
				if (!open) onClose()
			}}
		>
			<DialogContent className="sm:max-w-md">
				{decision ? (
					<form
						className="space-y-4"
						onSubmit={e => {
							e.preventDefault()
							if (valid) decideM.mutate({ ...decision, reason })
						}}
					>
						<DialogHeader>
							<DialogTitle>
								{decision.kind === "approve" ? "Approve waive" : "Reject waive"}
							</DialogTitle>
							<DialogDescription>
								{decision.request.enpName} asked to waive{" "}
								{formatQreditsLabel(decision.request.requestedTokens)} (
								{formatPhpAmount(decision.request.postpaidPhp)}) for{" "}
								{decision.request.chargeLabel.toLowerCase()}.
								{decision.kind === "approve"
									? " Approving removes those Qredits from their open postpaid bill."
									: " The ENP is emailed the reason."}
							</DialogDescription>
						</DialogHeader>
						{decision.kind === "reject" ? (
							<div className="space-y-1.5">
								<Label htmlFor="postpaid-waive-reject-reason">Reason</Label>
								<Textarea
									id="postpaid-waive-reject-reason"
									value={reason}
									maxLength={500}
									onChange={e => setReason(e.target.value)}
								/>
							</div>
						) : (
							<p className="text-muted-foreground text-sm whitespace-pre-wrap">
								ENP reason: {decision.request.reason}
							</p>
						)}
						<DialogFooter className="gap-2">
							<Button
								type="button"
								variant="outline"
								disabled={decideM.isPending}
								onClick={onClose}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								variant={decision.kind === "reject" ? "destructive" : "default"}
								disabled={!valid || decideM.isPending}
							>
								{decideM.isPending
									? "Saving…"
									: decision.kind === "approve"
										? "Approve waive"
										: "Reject request"}
							</Button>
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
