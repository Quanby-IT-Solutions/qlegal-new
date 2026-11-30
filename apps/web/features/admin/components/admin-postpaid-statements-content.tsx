"use client"

import * as React from "react"
import { MoreHorizontalCircle01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	POSTPAID_CREDIT_LIMIT_MAX_TOKENS,
	type AdminListPostpaidStatementsInput,
	type AdminListPostpaidStatementsResult,
	type AdminPostpaidBankProof,
	type AdminPostpaidStatement,
	type AdminSetPostpaidCreditLimitInput,
	type AdminSetPostpaidCreditLimitResult,
	type PostpaidStatement,
	type PostpaidStatementStatus,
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
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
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
import {
	PostpaidAuditFooterNote,
	PostpaidConflictBox,
	postpaidConflictStatus,
	PostpaidDecisionSummary,
} from "@/features/admin/components/admin-postpaid-decision-parts"
import { ExternalTokenPurchaseProofDialog } from "@/features/tokens/components/external-token-purchase-proof-dialog"
import {
	formatPhpAmount,
	formatPostpaidDate,
	postpaidStatusBadge,
} from "@/features/tokens/lib/postpaid-display"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

const PAGE_SIZE = 25

type StatusFilter = PostpaidStatementStatus | "all"

const STATUS_FILTERS: StatusFilter[] = [
	"all",
	"pending_issue",
	"issued",
	"overdue",
	"paid",
	"settled",
	"void",
]

type PostpaidAdminClient = {
	tokens: {
		adminListPostpaidStatements: (
			input: AdminListPostpaidStatementsInput
		) => Promise<AdminListPostpaidStatementsResult>
		adminVoidPostpaidStatement: (input: {
			statementId: string
			note?: string
		}) => Promise<PostpaidStatement>
		adminMarkPostpaidStatementPaid: (input: {
			statementId: string
			note?: string
			/** CAS (T-008 §3.3): the status the admin saw. */
			expectedStatus: PostpaidStatementStatus
		}) => Promise<PostpaidStatement>
		adminLiftPostpaidSuspension: (input: {
			userId: string
			workspaceSubOrgId: string
		}) => Promise<{ lifted: boolean }>
		adminSetPostpaidCreditLimit: (
			input: AdminSetPostpaidCreditLimitInput
		) => Promise<AdminSetPostpaidCreditLimitResult>
	}
}

const client = orpcClient as unknown as PostpaidAdminClient

type PendingAction = { kind: "void" | "mark-paid"; statement: AdminPostpaidStatement }

const ACTION_COPY = {
	"void": {
		title: "Void statement",
		description:
			"The ENP will no longer owe this amount, its usage will not be billed again, and any open Billeroo invoice is cancelled.",
		confirm: "Void statement",
		success: "Statement voided",
	},
	"mark-paid": {
		title: "Mark statement paid?",
		description:
			"Use this for payments collected outside Billeroo. The statement is settled without redeeming vouchers and any suspension is lifted.",
		confirm: "Mark paid",
		success: "Statement marked paid",
	},
} as const

function canVoid(status: PostpaidStatementStatus): boolean {
	return status !== "settled" && status !== "void"
}

/** T-008 R7: a paid statement is never re-marked (the server also answers 409). */
function canMarkPaid(statement: AdminPostpaidStatement): boolean {
	if (statement.actions) return statement.actions.markPaid
	const status = statement.status
	return status === "pending_issue" || status === "issued" || status === "overdue"
}

function isStatementStatus(value: string): value is PostpaidStatementStatus {
	return (STATUS_FILTERS as readonly string[]).includes(value) && value !== "all"
}

function StatementStatusBadge({ status }: { status: PostpaidStatementStatus }) {
	const badge = postpaidStatusBadge(status)
	return <Badge variant={badge.variant}>{badge.label}</Badge>
}

function bankProofsWithFile(statement: AdminPostpaidStatement): AdminPostpaidBankProof[] {
	return (statement.bankProofs ?? []).filter(proof => proof.hasProof)
}

function proofDialogDescription(
	statement: AdminPostpaidStatement,
	proof: AdminPostpaidBankProof
): string {
	const parts = [
		statement.enpName,
		statement.periodLabel,
		proof.amountPhp !== null && proof.amountPhp !== undefined
			? formatPhpAmount(proof.amountPhp)
			: null,
		proof.referenceNo ? `Reference no. ${proof.referenceNo}` : null,
	].filter(Boolean)
	return parts.join(" · ")
}

function StatementRowActionsMenu({
	statement,
	actions,
	liftPending,
	onViewProof,
	onSetLimit,
	onMarkPaid,
	onLiftSuspension,
	onVoid,
}: {
	statement: AdminPostpaidStatement
	actions: Required<AdminPostpaidStatementsActions>
	liftPending: boolean
	onViewProof: (proof: AdminPostpaidBankProof) => void
	onSetLimit: () => void
	onMarkPaid: () => void
	onLiftSuspension: () => void
	onVoid: () => void
}) {
	const proofs = bankProofsWithFile(statement)
	const canSetLimit = actions.setLimit
	const canMark = actions.markPaid && canMarkPaid(statement)
	const canLift = actions.liftSuspension && statement.status === "overdue"
	const canVoidRow = actions.void && canVoid(statement.status)
	const hasMenu = proofs.length > 0 || canSetLimit || canMark || canLift || canVoidRow

	if (!hasMenu) {
		return <span className="text-muted-foreground text-xs">—</span>
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={`Actions for ${statement.enpName} ${statement.periodLabel}`}
					/>
				}
			>
				<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-4" strokeWidth={2} />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-44">
				{proofs.length === 1 ? (
					<DropdownMenuItem onClick={() => onViewProof(proofs[0]!)}>View proof</DropdownMenuItem>
				) : null}
				{proofs.length > 1 ? (
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>View proof</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="min-w-44">
							{[...proofs].reverse().map((proof, index) => (
								<DropdownMenuItem key={proof.paymentIntentId} onClick={() => onViewProof(proof)}>
									{proof.referenceNo ? `Ref ${proof.referenceNo}` : `Proof ${index + 1}`}
									{proof.amountPhp !== null && proof.amountPhp !== undefined
										? ` · ${formatPhpAmount(proof.amountPhp)}`
										: ""}
								</DropdownMenuItem>
							))}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				) : null}
				{canSetLimit ? <DropdownMenuItem onClick={onSetLimit}>Set limit</DropdownMenuItem> : null}
				{canMark ? <DropdownMenuItem onClick={onMarkPaid}>Mark paid</DropdownMenuItem> : null}
				{canLift ? (
					<DropdownMenuItem disabled={liftPending} onClick={onLiftSuspension}>
						Lift suspension
					</DropdownMenuItem>
				) : null}
				{canVoidRow ? (
					<DropdownMenuItem variant="destructive" onClick={onVoid}>
						Void
					</DropdownMenuItem>
				) : null}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

export type AdminPostpaidStatementsActions = {
	/** Record offline payments. Default true. */
	markPaid?: boolean
	/** Void / write off a statement. Default true. */
	void?: boolean
	/** Edit the ENP wallet credit limit. Default true. */
	setLimit?: boolean
	/** Restore billing after overdue suspension. Default true. */
	liftSuspension?: boolean
}

const DEFAULT_ACTIONS: Required<AdminPostpaidStatementsActions> = {
	markPaid: true,
	void: true,
	setLimit: true,
	liftSuspension: true,
}

export function AdminPostpaidStatementsContent({
	actions: actionsProp,
}: {
	/** Which statement actions to show. Accounting typically only marks paid. */
	actions?: AdminPostpaidStatementsActions
} = {}) {
	const actions = { ...DEFAULT_ACTIONS, ...actionsProp }
	const queryClient = useQueryClient()
	const [page, setPage] = React.useState(0)
	const [status, setStatus] = React.useState<StatusFilter>("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [pending, setPending] = React.useState<PendingAction | null>(null)
	const [note, setNote] = React.useState("")
	const [conflictStatus, setConflictStatus] = React.useState<string | null>(null)
	const [limitTarget, setLimitTarget] = React.useState<AdminPostpaidStatement | null>(null)
	const [proofTarget, setProofTarget] = React.useState<{
		statement: AdminPostpaidStatement
		proof: AdminPostpaidBankProof
	} | null>(null)

	const closeProof = React.useCallback((open: boolean) => {
		if (!open) setProofTarget(null)
	}, [])

	React.useEffect(() => {
		const t = window.setTimeout(() => {
			setSearch(searchInput.trim())
			setPage(0)
		}, 300)
		return () => window.clearTimeout(t)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const listQ = useQuery({
		queryKey: ["admin", "postpaid-statements", PAGE_SIZE, offset, status, search],
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidStatements({
				limit: PAGE_SIZE,
				offset,
				...(status === "all" ? {} : { status }),
				...(search ? { search } : {}),
			}),
	})

	const invalidate = () =>
		queryClient.invalidateQueries({ queryKey: ["admin", "postpaid-statements"] })

	const actionM = useMutation({
		mutationFn: async (action: PendingAction & { note: string }) => {
			const input = {
				statementId: action.statement.id,
				...(action.note.trim() ? { note: action.note.trim() } : {}),
			}
			return action.kind === "void"
				? client.tokens.adminVoidPostpaidStatement(input)
				: client.tokens.adminMarkPostpaidStatementPaid({
						...input,
						expectedStatus: action.statement.status,
					})
		},
		onSuccess: async (_data, action) => {
			toast.success(
				ACTION_COPY[action.kind].success,
				action.kind === "mark-paid"
					? {
							description: `${action.statement.enpName} · ${action.statement.periodLabel}. Recorded in the audit log.`,
						}
					: undefined
			)
			setPending(null)
			setNote("")
			await invalidate()
		},
		onError: async (err, action) => {
			const current = action.kind === "mark-paid" ? postpaidConflictStatus(err) : null
			if (current) {
				// Keep the dialog (and the typed note) open with the conflict state (design §7).
				setConflictStatus(current)
				await invalidate()
				return
			}
			toast.error(getOrpcMutationErrorMessage(err))
		},
	})

	const liftM = useMutation({
		mutationFn: (statement: AdminPostpaidStatement) =>
			client.tokens.adminLiftPostpaidSuspension({
				userId: statement.userId,
				workspaceSubOrgId: statement.workspaceSubOrgId,
			}),
		onSuccess: async result => {
			toast.success(result.lifted ? "Suspension lifted" : "Wallet was not suspended")
			await invalidate()
		},
		onError: err => toast.error(getOrpcMutationErrorMessage(err)),
	})

	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

	return (
		<Card>
			<CardHeader className="space-y-4">
				<CardTitle className="text-base">Statements</CardTitle>
				<div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
					<div className="space-y-1.5">
						<Label htmlFor="postpaid-search">ENP name or email</Label>
						<Input
							id="postpaid-search"
							value={searchInput}
							onChange={e => setSearchInput(e.target.value)}
							placeholder="Search…"
						/>
					</div>
					<div className="space-y-1.5">
						<Label>Status</Label>
						<Select
							value={status}
							onValueChange={value => {
								setStatus((value as StatusFilter | null) ?? "all")
								setPage(0)
							}}
						>
							<SelectTrigger className="w-full">
								<SelectValue>
									{status === "all" ? "All statuses" : postpaidStatusBadge(status).label}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{STATUS_FILTERS.map(option => (
									<SelectItem key={option} value={option}>
										{option === "all" ? "All statuses" : postpaidStatusBadge(option).label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>
			</CardHeader>
			<CardContent className="space-y-4">
				{listQ.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-8 w-full" />
						<Skeleton className="h-8 w-full" />
						<Skeleton className="h-8 w-full" />
					</div>
				) : listQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{getOrpcMutationErrorMessage(listQ.error, "Could not load statements.")}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No statements match these filters.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead>Period</TableHead>
								<TableHead className="text-right">Usage</TableHead>
								<TableHead className="text-right">Amount</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Due</TableHead>
								<TableHead>Invoice</TableHead>
								<TableHead className="text-right">Limit</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(statement => {
								const badge = postpaidStatusBadge(statement.status)
								const isPartial = statement.amountPaidPhp > 0 && statement.amountRemainingPhp > 0
								return (
									<TableRow key={statement.id}>
										<TableCell>
											<p className="font-medium">{statement.enpName}</p>
											<p className="text-muted-foreground text-xs">{statement.enpEmail}</p>
										</TableCell>
										<TableCell>{statement.periodLabel}</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQreditsLabel(statement.usageTokens)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											<div>{formatPhpAmount(statement.amountPhp)}</div>
											{statement.vatPhp > 0 ? (
												<div className="text-muted-foreground text-xs">
													incl. {formatPhpAmount(statement.vatPhp)} VAT
												</div>
											) : null}
											{isPartial ? (
												<div className="text-muted-foreground text-xs">
													{formatPhpAmount(statement.amountPaidPhp)} paid ·{" "}
													{formatPhpAmount(statement.amountRemainingPhp)} remaining
												</div>
											) : null}
										</TableCell>
										<TableCell>
											<Badge variant={badge.variant}>{badge.label}</Badge>
										</TableCell>
										<TableCell className="tabular-nums">
											{formatPostpaidDate(statement.dueAt)}
										</TableCell>
										<TableCell className="text-muted-foreground font-mono text-xs">
											{statement.billerooInvoiceReference ?? "—"}
										</TableCell>
										<TableCell className="text-right">
											<p className="tabular-nums">
												{formatQreditsLabel(statement.creditLimitTokens)}
											</p>
											<p className="text-muted-foreground text-xs">
												{statement.isDefaultLimit ? "Default" : "Custom"}
											</p>
										</TableCell>
										<TableCell className="text-right">
											<StatementRowActionsMenu
												statement={statement}
												actions={actions}
												liftPending={liftM.isPending}
												onViewProof={proof => setProofTarget({ statement, proof })}
												onSetLimit={() => setLimitTarget(statement)}
												onMarkPaid={() => setPending({ kind: "mark-paid", statement })}
												onLiftSuspension={() => liftM.mutate(statement)}
												onVoid={() => setPending({ kind: "void", statement })}
											/>
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				)}

				{total > PAGE_SIZE ? (
					<div className="flex items-center justify-between gap-3 text-sm">
						<span className="text-muted-foreground tabular-nums">
							Page {page + 1} of {pageCount} · {total} statements
						</span>
						<div className="flex gap-2">
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={page === 0}
								onClick={() => setPage(p => Math.max(0, p - 1))}
							>
								Previous
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={page + 1 >= pageCount}
								onClick={() => setPage(p => p + 1)}
							>
								Next
							</Button>
						</div>
					</div>
				) : null}
			</CardContent>

			<Dialog
				open={pending !== null}
				onOpenChange={open => {
					if (!open) {
						setPending(null)
						setNote("")
						setConflictStatus(null)
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					{pending ? (
						<>
							<DialogHeader>
								<DialogTitle>{ACTION_COPY[pending.kind].title}</DialogTitle>
								<DialogDescription>
									{pending.statement.enpName} · {pending.statement.periodLabel} ·{" "}
									{formatPhpAmount(pending.statement.amountPhp)}.{" "}
									{ACTION_COPY[pending.kind].description}
								</DialogDescription>
							</DialogHeader>
							<PostpaidDecisionSummary
								rows={[
									{
										label: "ENP",
										value: `${pending.statement.enpName} · ${pending.statement.enpEmail}`,
									},
									{ label: "Period", value: pending.statement.periodLabel },
									{ label: "Amount", value: formatPhpAmount(pending.statement.amountPhp) },
									{
										label: "Status",
										value: (
											<StatementStatusBadge
												status={
													conflictStatus && isStatementStatus(conflictStatus)
														? conflictStatus
														: pending.statement.status
												}
											/>
										),
									},
								]}
							/>
							<div className="space-y-1.5">
								<Label htmlFor="postpaid-action-note">Note (optional)</Label>
								<Textarea
									id="postpaid-action-note"
									value={note}
									maxLength={500}
									aria-describedby="postpaid-action-note-help"
									onChange={e => setNote(e.target.value)}
								/>
								<p
									id="postpaid-action-note-help"
									className="text-muted-foreground flex justify-between text-xs"
								>
									<span>Saved with the audit record.</span>
									<span className="tabular-nums">{note.length}/500</span>
								</p>
							</div>
							{conflictStatus ? (
								<PostpaidConflictBox
									detail={`Someone else updated it to ${
										isStatementStatus(conflictStatus)
											? postpaidStatusBadge(conflictStatus).label
											: conflictStatus
									}. Nothing was changed by you.`}
								/>
							) : null}
							{pending.kind === "mark-paid" ? <PostpaidAuditFooterNote /> : null}
							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									disabled={actionM.isPending}
									onClick={() => {
										setPending(null)
										setConflictStatus(null)
									}}
								>
									Cancel
								</Button>
								{conflictStatus ? (
									<Button
										type="button"
										onClick={() => {
											void invalidate()
											setPending(null)
											setNote("")
											setConflictStatus(null)
										}}
									>
										Refresh
									</Button>
								) : (
									<Button
										type="button"
										variant={pending.kind === "void" ? "destructive" : "default"}
										disabled={actionM.isPending}
										onClick={() => actionM.mutate({ ...pending, note })}
									>
										{actionM.isPending ? "Saving…" : ACTION_COPY[pending.kind].confirm}
									</Button>
								)}
							</DialogFooter>
						</>
					) : null}
				</DialogContent>
			</Dialog>

			<ExternalTokenPurchaseProofDialog
				paymentIntentId={proofTarget?.proof.paymentIntentId ?? null}
				description={
					proofTarget ? proofDialogDescription(proofTarget.statement, proofTarget.proof) : null
				}
				onOpenChange={closeProof}
			/>

			<CreditLimitDialog
				statement={limitTarget}
				onClose={() => setLimitTarget(null)}
				onSaved={invalidate}
			/>
		</Card>
	)
}

function CreditLimitDialog({
	statement,
	onClose,
	onSaved,
}: {
	statement: AdminPostpaidStatement | null
	onClose: () => void
	onSaved: () => Promise<unknown>
}) {
	const [draft, setDraft] = React.useState("")

	React.useEffect(() => {
		if (statement) setDraft(String(statement.creditLimitTokens))
	}, [statement])

	const saveM = useMutation({
		mutationFn: (creditLimitTokens: number | null) => {
			if (!statement) throw new Error("No ENP selected")
			return client.tokens.adminSetPostpaidCreditLimit({
				userId: statement.userId,
				workspaceSubOrgId: statement.workspaceSubOrgId,
				creditLimitTokens,
			})
		},
		onSuccess: async result => {
			toast.success(
				result.isDefaultLimit
					? `Reset to the default limit (${formatQreditsLabel(result.creditLimitTokens)})`
					: `Limit set to ${formatQreditsLabel(result.creditLimitTokens)}`
			)
			onClose()
			await onSaved()
		},
		onError: err => toast.error(getOrpcMutationErrorMessage(err)),
	})

	const parsed = Number(draft)
	const valid =
		draft.trim() !== "" &&
		Number.isInteger(parsed) &&
		parsed >= 0 &&
		parsed <= POSTPAID_CREDIT_LIMIT_MAX_TOKENS

	return (
		<Dialog
			open={statement !== null}
			onOpenChange={open => {
				if (!open) onClose()
			}}
		>
			<DialogContent className="sm:max-w-md">
				{statement ? (
					<form
						className="space-y-4"
						onSubmit={e => {
							e.preventDefault()
							if (valid) saveM.mutate(parsed)
						}}
					>
						<DialogHeader>
							<DialogTitle>Postpaid limit</DialogTitle>
							<DialogDescription>
								{statement.enpName} · currently {formatQreditsLabel(statement.creditLimitTokens)}
								{statement.isDefaultLimit ? " (platform default)" : ""}. New spends are blocked once
								unbilled usage plus unpaid statements reach this limit.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor="postpaid-credit-limit">Limit (Qredits)</Label>
							<Input
								id="postpaid-credit-limit"
								type="number"
								inputMode="numeric"
								min={0}
								max={POSTPAID_CREDIT_LIMIT_MAX_TOKENS}
								step={1}
								className="tabular-nums"
								value={draft}
								onChange={e => setDraft(e.target.value)}
								aria-invalid={draft.trim() !== "" && !valid}
							/>
						</div>
						<DialogFooter className="gap-2 sm:justify-between">
							<Button
								type="button"
								variant="ghost"
								disabled={saveM.isPending || statement.isDefaultLimit}
								onClick={() => saveM.mutate(null)}
							>
								Use default
							</Button>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									disabled={saveM.isPending}
									onClick={onClose}
								>
									Cancel
								</Button>
								<Button type="submit" disabled={!valid || saveM.isPending}>
									{saveM.isPending ? "Saving…" : "Save limit"}
								</Button>
							</div>
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
