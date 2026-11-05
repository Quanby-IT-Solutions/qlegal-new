"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	PostpaidWaiveRequestStatusEnum,
	type AdminListPostpaidWaiveRequestsInput,
	type AdminListPostpaidWaiveRequestsResult,
	type AdminPostpaidWaiveRequest,
	type PostpaidWaiveRequest,
	type PostpaidWaiveRequestStatus,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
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

type StatusFilter = PostpaidWaiveRequestStatus | "all"
type PendingDecision = { kind: "approve" | "reject"; request: AdminPostpaidWaiveRequest }

const STATUS_LABELS: Record<StatusFilter, string> = {
	all: "All statuses",
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	cancelled: "Cancelled",
}

function currentMonthKey(): string {
	const now = new Date()
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

function monthLabel(monthKey: string): string {
	if (monthKey === "all") return "All time"
	const [year, mon] = monthKey.split("-").map(Number)
	if (!year || !mon) return monthKey
	return new Date(year, mon - 1, 1).toLocaleDateString("en-PH", {
		month: "long",
		year: "numeric",
	})
}

function statusBadge(status: PostpaidWaiveRequestStatus): {
	label: string
	variant: "default" | "secondary" | "destructive" | "outline"
} {
	switch (status) {
		case "approved":
			return { label: "Approved", variant: "default" }
		case "rejected":
			return { label: "Rejected", variant: "destructive" }
		case "cancelled":
			return { label: "Cancelled", variant: "outline" }
		default:
			return { label: "Pending", variant: "secondary" }
	}
}

/** ENP postpaid waive requests — shared by Superadmin and Accounting. */
export function AdminPostpaidWaiveRequestsCard() {
	const queryClient = useQueryClient()
	const [decision, setDecision] = React.useState<PendingDecision | null>(null)
	const [status, setStatus] = React.useState<StatusFilter>("pending")
	const [monthKey, setMonthKey] = React.useState("all")

	const listQ = useQuery({
		queryKey: [...QUERY_KEY, status, monthKey],
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidWaiveRequests({
				...(status === "all" ? {} : { status }),
				monthKey,
				limit: 100,
				offset: 0,
			}),
	})

	const onDecided = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
			queryClient.invalidateQueries({ queryKey: ["admin", "postpaid-statements"] }),
		])

	const items = listQ.data?.items ?? []
	const monthOptions = React.useMemo(() => {
		const keys = new Set<string>(["all", currentMonthKey(), ...(listQ.data?.months ?? [])])
		return [...keys]
	}, [listQ.data?.months])

	const emptyMessage =
		status === "pending" && monthKey === "all"
			? "No pending waive requests."
			: "No waive requests match these filters."

	return (
		<div className="space-y-4">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Filters</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
						<div className="space-y-2">
							<Label htmlFor="waive-status">Status</Label>
							<Select
								value={status}
								onValueChange={value => setStatus((value as StatusFilter) || "pending")}
							>
								<SelectTrigger id="waive-status" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">{STATUS_LABELS.all}</SelectItem>
									{PostpaidWaiveRequestStatusEnum.options.map(option => (
										<SelectItem key={option} value={option}>
											{STATUS_LABELS[option]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="waive-month">Month waived</Label>
							<Select
								value={monthKey}
								onValueChange={value => setMonthKey(String(value ?? "all"))}
							>
								<SelectTrigger id="waive-month" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{monthOptions.map(option => (
										<SelectItem key={option} value={option}>
											{monthLabel(option)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<p className="text-muted-foreground text-xs">
								Filters by when the request was approved or rejected. Pending rows only appear
								when Month is All time.
							</p>
						</div>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">
						Waive requests
						{listQ.data ? ` (${listQ.data.total})` : items.length > 0 ? ` (${items.length})` : ""}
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
						<p className="text-muted-foreground text-sm">{emptyMessage}</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>ENP</TableHead>
									<TableHead>Charge</TableHead>
									<TableHead className="text-right">Qredits</TableHead>
									<TableHead>Reason</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Requested on</TableHead>
									<TableHead>Waived on</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(request => {
									const badge = statusBadge(request.status)
									return (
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
											<TableCell>
												<Badge variant={badge.variant}>{badge.label}</Badge>
											</TableCell>
											<TableCell className="tabular-nums">
												{formatPostpaidDate(request.createdAt)}
											</TableCell>
											<TableCell className="tabular-nums">
												{request.decidedAt
													? formatPostpaidDate(request.decidedAt)
													: "—"}
											</TableCell>
											<TableCell>
												{request.status === "pending" ? (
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
												) : (
													<span className="text-muted-foreground block text-right text-xs">
														—
													</span>
												)}
											</TableCell>
										</TableRow>
									)
								})}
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
		</div>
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
