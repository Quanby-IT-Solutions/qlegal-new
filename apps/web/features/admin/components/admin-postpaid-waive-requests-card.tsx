"use client"

import * as React from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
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
import { Card, CardContent } from "@/core/components/ui/card"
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { buildCalendarMonthKeys } from "@/core/lib/calendar-month-options"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpcClient } from "@/services/orpc/client"
import {
	PostpaidListError,
	PostpaidListPaging,
	PostpaidListSkeleton,
	waiveStatusBadge,
} from "@/features/admin/components/admin-postpaid-list-parts"
import { AdminPostpaidWaiveDetailsDialog } from "@/features/admin/components/admin-postpaid-waive-details-dialog"
import { POSTPAID_ADMIN_PAGE_SIZE } from "@/features/admin/lib/postpaid-admin-tabs"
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

export const WAIVE_REQUESTS_QUERY_KEY = ["admin", "postpaid-waive-requests"] as const

type StatusFilter = PostpaidWaiveRequestStatus | "all"
export type WaiveDecisionKind = "approve" | "reject"
type PendingDecision = { kind: WaiveDecisionKind; request: AdminPostpaidWaiveRequest }

const STATUS_LABELS: Record<StatusFilter, string> = {
	all: "All statuses",
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	cancelled: "Cancelled",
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

/** ENP postpaid waive requests — shared by Superadmin and Accounting. */
export function AdminPostpaidWaiveRequestsPanel() {
	const queryClient = useQueryClient()
	const [decision, setDecision] = React.useState<PendingDecision | null>(null)
	const [detailId, setDetailId] = React.useState<string | null>(null)
	const [status, setStatus] = React.useState<StatusFilter>("pending")
	const [monthKey, setMonthKey] = React.useState("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(0)

	React.useEffect(() => {
		const t = window.setTimeout(() => {
			const next = searchInput.trim()
			if (next !== search) {
				setSearch(next)
				setPage(0)
			}
		}, 300)
		return () => window.clearTimeout(t)
	}, [searchInput, search])

	const offset = page * POSTPAID_ADMIN_PAGE_SIZE
	const listQ = useQuery({
		queryKey: [...WAIVE_REQUESTS_QUERY_KEY, "list", status, monthKey, search, offset],
		staleTime: 15_000,
		placeholderData: keepPreviousData,
		queryFn: () =>
			client.tokens.adminListPostpaidWaiveRequests({
				...(status === "all" ? {} : { status }),
				monthKey,
				...(search ? { search } : {}),
				limit: POSTPAID_ADMIN_PAGE_SIZE,
				offset,
			}),
	})

	const onDecided = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: WAIVE_REQUESTS_QUERY_KEY }),
			queryClient.invalidateQueries({ queryKey: ["admin", "postpaid-statements"] }),
		])

	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const monthOptions = React.useMemo(() => {
		// Always list every calendar month through the current one, even months with no requests.
		return ["all", ...buildCalendarMonthKeys(listQ.data?.months ?? [])]
	}, [listQ.data?.months])

	const emptyMessage = search
		? `No results for “${search}”.`
		: status === "pending" && monthKey === "all"
			? "No pending waive requests."
			: "No waive requests match these filters."

	return (
		<Card>
			<CardContent className="space-y-4">
				<div className="flex flex-wrap items-end gap-3">
					<div className="min-w-56 flex-1 space-y-1.5">
						<Label htmlFor="waive-search" className="sr-only">
							Search
						</Label>
						<Input
							id="waive-search"
							type="search"
							value={searchInput}
							onChange={e => setSearchInput(e.target.value)}
							placeholder="Search ENP, client, email, or appointment"
						/>
					</div>
					<div className="w-full space-y-1.5 sm:w-44">
						<Label htmlFor="waive-status">Status</Label>
						<Select
							value={status}
							onValueChange={value => {
								setStatus((value as StatusFilter) || "pending")
								setPage(0)
							}}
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
					<div className="w-full space-y-1.5 sm:w-52">
						<Label htmlFor="waive-month">Month waived</Label>
						<Select
							value={monthKey}
							onValueChange={value => {
								setMonthKey(String(value ?? "all"))
								setPage(0)
							}}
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
					</div>
				</div>
				<p className="text-muted-foreground -mt-2 text-xs">
					Filters by when the request was approved or rejected. Pending rows only appear when Month
					is All time.
				</p>

				{listQ.isPending ? (
					<PostpaidListSkeleton />
				) : listQ.isError ? (
					<PostpaidListError
						message="Could not load waive requests."
						onRetry={() => void listQ.refetch()}
					/>
				) : items.length === 0 ? (
					<p className="text-muted-foreground py-6 text-center text-sm">{emptyMessage}</p>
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
								const badge = waiveStatusBadge(request.status)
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
										<TableCell className="max-w-56 text-sm">
											<p className="line-clamp-3 whitespace-pre-wrap" title={request.reason}>
												{request.reason}
											</p>
										</TableCell>
										<TableCell>
											<Badge variant={badge.variant}>{badge.label}</Badge>
										</TableCell>
										<TableCell className="tabular-nums">
											{formatPostpaidDate(request.createdAt)}
										</TableCell>
										<TableCell className="tabular-nums">
											{request.decidedAt ? formatPostpaidDate(request.decidedAt) : "—"}
										</TableCell>
										<TableCell>
											<div className="flex justify-end gap-1.5">
												<Button
													type="button"
													size="sm"
													variant="link"
													onClick={() => setDetailId(request.id)}
												>
													View details
												</Button>
												{request.status === "pending" ? (
													<>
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
													</>
												) : null}
											</div>
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				)}

				{!listQ.isPending && !listQ.isError ? (
					<PostpaidListPaging page={page} total={total} onPageChange={setPage} />
				) : null}
			</CardContent>

			<AdminPostpaidWaiveDetailsDialog
				requestId={detailId}
				onClose={() => setDetailId(null)}
				onDecide={(kind, request) => setDecision({ kind, request })}
			/>
			<WaiveDecisionDialog
				decision={decision}
				onClose={() => setDecision(null)}
				onDecided={onDecided}
			/>
		</Card>
	)
}

/** Accounting page still imports the card name. */
export const AdminPostpaidWaiveRequestsCard = AdminPostpaidWaiveRequestsPanel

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
			<DialogContent className="z-[60] sm:max-w-md" overlayClassName="z-[60]">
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
