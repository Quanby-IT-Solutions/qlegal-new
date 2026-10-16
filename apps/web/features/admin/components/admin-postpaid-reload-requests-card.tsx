"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	POSTPAID_CREDIT_LIMIT_MAX_TOKENS,
	type AdminListPostpaidReloadRequestsInput,
	type AdminListPostpaidReloadRequestsResult,
	type AdminPostpaidReloadRequest,
	type PostpaidReloadRequest,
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
import { Input } from "@/core/components/ui/input"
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
import { formatPostpaidDate } from "@/features/tokens/lib/postpaid-display"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

type ReloadAdminClient = {
	tokens: {
		adminListPostpaidReloadRequests: (
			input: AdminListPostpaidReloadRequestsInput
		) => Promise<AdminListPostpaidReloadRequestsResult>
		adminApprovePostpaidReloadRequest: (input: {
			requestId: string
			approvedTokens?: number
		}) => Promise<PostpaidReloadRequest>
		adminRejectPostpaidReloadRequest: (input: {
			requestId: string
			reason: string
		}) => Promise<PostpaidReloadRequest>
	}
}

const client = orpcClient as unknown as ReloadAdminClient

const QUERY_KEY = ["admin", "postpaid-reload-requests"] as const

type PendingDecision = { kind: "approve" | "reject"; request: AdminPostpaidReloadRequest }

/** Pending ENP reload requests; approving raises that ENP's postpaid limit. */
export function AdminPostpaidReloadRequestsCard() {
	const queryClient = useQueryClient()
	const [decision, setDecision] = React.useState<PendingDecision | null>(null)

	const listQ = useQuery({
		queryKey: QUERY_KEY,
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidReloadRequests({ status: "pending", limit: 100, offset: 0 }),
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
					Reload requests{items.length > 0 ? ` (${items.length})` : ""}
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
						{getOrpcMutationErrorMessage(listQ.error, "Could not load reload requests.")}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No pending reload requests.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead className="text-right">Requested</TableHead>
								<TableHead className="text-right">Used / limit</TableHead>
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
									<TableCell className="text-right tabular-nums">
										{formatQreditsLabel(request.requestedTokens)}
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{formatQreditsLabel(request.outstandingTokens)} of{" "}
										{formatQreditsLabel(request.creditLimitTokens)}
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

			<ReloadDecisionDialog
				decision={decision}
				onClose={() => setDecision(null)}
				onDecided={onDecided}
			/>
		</Card>
	)
}

function ReloadDecisionDialog({
	decision,
	onClose,
	onDecided,
}: {
	decision: PendingDecision | null
	onClose: () => void
	onDecided: () => Promise<unknown>
}) {
	const [tokensDraft, setTokensDraft] = React.useState("")
	const [reason, setReason] = React.useState("")

	React.useEffect(() => {
		if (decision) {
			setTokensDraft(String(decision.request.requestedTokens))
			setReason("")
		}
	}, [decision])

	const decideM = useMutation({
		mutationFn: async (input: PendingDecision & { approvedTokens: number; reason: string }) =>
			input.kind === "approve"
				? client.tokens.adminApprovePostpaidReloadRequest({
						requestId: input.request.id,
						approvedTokens: input.approvedTokens,
					})
				: client.tokens.adminRejectPostpaidReloadRequest({
						requestId: input.request.id,
						reason: input.reason.trim(),
					}),
		onSuccess: async result => {
			toast.success(
				result.status === "approved"
					? `Limit raised to ${formatQreditsLabel(result.limitAfterTokens ?? 0)}`
					: "Reload request rejected"
			)
			onClose()
			await onDecided()
		},
		onError: err => toast.error(getOrpcMutationErrorMessage(err)),
	})

	const parsed = Number(tokensDraft)
	const tokensValid =
		tokensDraft.trim() !== "" &&
		Number.isInteger(parsed) &&
		parsed >= 1 &&
		parsed <= POSTPAID_CREDIT_LIMIT_MAX_TOKENS
	const valid = decision?.kind === "approve" ? tokensValid : reason.trim().length > 0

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
							if (valid) decideM.mutate({ ...decision, approvedTokens: parsed, reason })
						}}
					>
						<DialogHeader>
							<DialogTitle>
								{decision.kind === "approve" ? "Approve reload" : "Reject reload"}
							</DialogTitle>
							<DialogDescription>
								{decision.request.enpName} asked for{" "}
								{formatQreditsLabel(decision.request.requestedTokens)}. Their limit is{" "}
								{formatQreditsLabel(decision.request.creditLimitTokens)} with{" "}
								{formatQreditsLabel(decision.request.outstandingTokens)} used.
								{decision.kind === "approve"
									? " The approved Qredits are added to their postpaid limit and billed on their monthly statement as they're used."
									: " The ENP is emailed the reason."}
							</DialogDescription>
						</DialogHeader>
						{decision.kind === "approve" ? (
							<div className="space-y-1.5">
								<Label htmlFor="postpaid-reload-approve-tokens">Qredits to add</Label>
								<Input
									id="postpaid-reload-approve-tokens"
									type="number"
									inputMode="numeric"
									min={1}
									max={POSTPAID_CREDIT_LIMIT_MAX_TOKENS}
									step={1}
									className="tabular-nums"
									value={tokensDraft}
									onChange={e => setTokensDraft(e.target.value)}
									aria-invalid={tokensDraft.trim() !== "" && !tokensValid}
								/>
								{tokensValid ? (
									<p className="text-muted-foreground text-xs">
										New limit:{" "}
										{formatQreditsLabel(
											Math.min(
												decision.request.creditLimitTokens + parsed,
												POSTPAID_CREDIT_LIMIT_MAX_TOKENS
											)
										)}
									</p>
								) : null}
							</div>
						) : (
							<div className="space-y-1.5">
								<Label htmlFor="postpaid-reload-reject-reason">Reason</Label>
								<Textarea
									id="postpaid-reload-reject-reason"
									value={reason}
									maxLength={500}
									onChange={e => setReason(e.target.value)}
								/>
							</div>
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
										? "Approve and raise limit"
										: "Reject request"}
							</Button>
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
