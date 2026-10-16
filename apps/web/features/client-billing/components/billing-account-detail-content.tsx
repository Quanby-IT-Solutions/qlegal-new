"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import {
	CLIENT_BILLING_PAYMENT_METHOD_LABELS,
	type ClientBillingAccount,
	type ClientBillingAccountStatus,
	type ClientBillingStatement,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAddClientBillingAdjustmentMutation,
	useClientBillingAccountQuery,
	useClientBillingRealtimeSync,
	useUpdateClientBillingAccountMutation,
	useVoidClientBillingStatementMutation,
} from "../api/client-billing.hooks"
import {
	accountStatusBadge,
	creditLimitLabel,
	formatBillingDate,
	formatBillingPhp,
	paymentStatusBadge,
	statementAcceptsPayment,
	statementStatusBadge,
} from "../lib/client-billing-display"
import {
	RecordManualPaymentDialog,
	ReviewPaymentButtons,
	ViewPaymentProofButton,
} from "./billing-payment-actions"

function SummaryTile({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-lg border p-3">
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="text-lg font-semibold tabular-nums">{value}</p>
		</div>
	)
}

/** ENP: one client's billing account with charges, statements, payments, and settings. */
export function BillingAccountDetailContent({ accountId }: { accountId: string }) {
	const accountQ = useClientBillingAccountQuery(accountId)
	useClientBillingRealtimeSync()
	const [recordFor, setRecordFor] = React.useState<ClientBillingStatement | null>(null)

	if (accountQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading billing account…</p>
	}
	if (accountQ.isError || !accountQ.data) {
		return <p className="text-destructive text-sm">Could not load this billing account.</p>
	}

	const { account, unbilledCharges, statements, payments } = accountQ.data
	const status = accountStatusBadge(account.status)
	const statementById = new Map(statements.map(statement => [statement.id, statement]))

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center gap-2">
				<h2 className="text-lg font-semibold">{account.clientName}</h2>
				<Badge variant={status.variant}>{status.label}</Badge>
				{account.hasOverdueStatement ? <Badge variant="destructive">Overdue</Badge> : null}
				{account.clientEmail ? (
					<span className="text-muted-foreground text-sm">{account.clientEmail}</span>
				) : null}
			</div>

			<div className="grid grid-cols-2 gap-3 md:grid-cols-4">
				<SummaryTile label="Unbilled" value={formatBillingPhp(account.unbilledPhp)} />
				<SummaryTile label="Outstanding" value={formatBillingPhp(account.outstandingPhp)} />
				<SummaryTile label="Terms" value={`${account.termsDays} days`} />
				<SummaryTile label="Credit limit" value={creditLimitLabel(account)} />
			</div>

			<Tabs defaultValue="unbilled">
				<TabsList>
					<TabsTrigger value="unbilled">Unbilled charges</TabsTrigger>
					<TabsTrigger value="statements">Statements</TabsTrigger>
					<TabsTrigger value="payments">
						Payments
						{account.pendingPaymentCount > 0 ? ` (${account.pendingPaymentCount})` : ""}
					</TabsTrigger>
					<TabsTrigger value="settings">Settings</TabsTrigger>
				</TabsList>

				<TabsContent value="unbilled" className="space-y-4">
					<p className="text-muted-foreground text-sm">
						These go on the statement issued on the 1st of next month.
					</p>
					{unbilledCharges.length === 0 ? (
						<p className="text-muted-foreground text-sm">No unbilled charges.</p>
					) : (
						<div className="rounded-lg border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Date</TableHead>
										<TableHead>Description</TableHead>
										<TableHead className="text-right">Amount</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{unbilledCharges.map(charge => (
										<TableRow key={charge.id}>
											<TableCell>{formatBillingDate(charge.chargedAt)}</TableCell>
											<TableCell>
												{charge.kind === "adjustment" ? (
													<Badge variant="secondary" className="mr-2">
														Adjustment
													</Badge>
												) : null}
												{charge.description}
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{formatBillingPhp(charge.amountPhp)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					)}
					{account.status !== "closed" ? <AddAdjustmentForm accountId={account.id} /> : null}
				</TabsContent>

				<TabsContent value="statements" className="space-y-4">
					{statements.length === 0 ? (
						<p className="text-muted-foreground text-sm">No statements issued yet.</p>
					) : (
						<div className="rounded-lg border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Period</TableHead>
										<TableHead>Status</TableHead>
										<TableHead className="text-right">Total</TableHead>
										<TableHead className="text-right">Balance</TableHead>
										<TableHead className="hidden md:table-cell">Due</TableHead>
										<TableHead className="text-right">Actions</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{statements.map(statement => (
										<StatementRow
											key={statement.id}
											statement={statement}
											onRecordPayment={() => setRecordFor(statement)}
										/>
									))}
								</TableBody>
							</Table>
						</div>
					)}
				</TabsContent>

				<TabsContent value="payments" className="space-y-4">
					{payments.length === 0 ? (
						<p className="text-muted-foreground text-sm">No payments yet.</p>
					) : (
						<div className="rounded-lg border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Submitted</TableHead>
										<TableHead>Statement</TableHead>
										<TableHead>Method</TableHead>
										<TableHead className="text-right">Amount</TableHead>
										<TableHead>Status</TableHead>
										<TableHead className="text-right">Actions</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{payments.map(payment => {
										const badge = paymentStatusBadge(payment.status)
										return (
											<TableRow key={payment.id}>
												<TableCell>{formatBillingDate(payment.createdAt)}</TableCell>
												<TableCell>
													{statementById.get(payment.statementId)?.periodLabel ?? "—"}
												</TableCell>
												<TableCell>
													{CLIENT_BILLING_PAYMENT_METHOD_LABELS[payment.method]}
													{payment.referenceNo ? (
														<span className="text-muted-foreground block text-xs">
															Ref. {payment.referenceNo}
														</span>
													) : null}
												</TableCell>
												<TableCell className="text-right tabular-nums">
													{formatBillingPhp(payment.amountPhp)}
												</TableCell>
												<TableCell>
													<Badge variant={badge.variant}>{badge.label}</Badge>
													{payment.rejectReason ? (
														<span className="text-muted-foreground block text-xs">
															{payment.rejectReason}
														</span>
													) : null}
												</TableCell>
												<TableCell>
													<div className="flex justify-end gap-2">
														<ViewPaymentProofButton payment={payment} />
														<ReviewPaymentButtons payment={payment} />
													</div>
												</TableCell>
											</TableRow>
										)
									})}
								</TableBody>
							</Table>
						</div>
					)}
				</TabsContent>

				<TabsContent value="settings">
					<AccountSettingsForm account={account} />
				</TabsContent>
			</Tabs>

			<RecordManualPaymentDialog
				statement={recordFor}
				open={recordFor !== null}
				onOpenChange={open => {
					if (!open) setRecordFor(null)
				}}
			/>
		</div>
	)
}

function StatementRow({
	statement,
	onRecordPayment,
}: {
	statement: ClientBillingStatement
	onRecordPayment: () => void
}) {
	const voidStatement = useVoidClientBillingStatementMutation()
	const badge = statementStatusBadge(statement.status)
	const canVoid = statement.status !== "void" && statement.paymentsPhp === 0

	function handleVoid() {
		if (!window.confirm("Void this statement? Its charges go back to unbilled.")) return
		voidStatement.mutate(statement.id, {
			onSuccess: () => toast.success("Statement voided"),
			onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not void statement")),
		})
	}

	return (
		<TableRow>
			<TableCell>
				<Link
					href={`/billing-statements/${statement.id}` as Route}
					className="font-medium hover:underline"
				>
					{statement.periodLabel}
				</Link>
			</TableCell>
			<TableCell>
				<Badge variant={badge.variant}>{badge.label}</Badge>
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{formatBillingPhp(statement.totalDuePhp)}
			</TableCell>
			<TableCell className="text-right font-medium tabular-nums">
				{formatBillingPhp(statement.balancePhp)}
			</TableCell>
			<TableCell className="hidden md:table-cell">{formatBillingDate(statement.dueAt)}</TableCell>
			<TableCell>
				<div className="flex justify-end gap-2">
					{statementAcceptsPayment(statement) ? (
						<Button type="button" size="sm" variant="outline" onClick={onRecordPayment}>
							Record payment
						</Button>
					) : null}
					{canVoid ? (
						<Button
							type="button"
							size="sm"
							variant="ghost"
							onClick={handleVoid}
							disabled={voidStatement.isPending}
						>
							Void
						</Button>
					) : null}
				</div>
			</TableCell>
		</TableRow>
	)
}

function AddAdjustmentForm({ accountId }: { accountId: string }) {
	const addAdjustment = useAddClientBillingAdjustmentMutation()
	const [amount, setAmount] = React.useState("")
	const [description, setDescription] = React.useState("")

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		const amountPhp = Number(amount)
		if (!Number.isInteger(amountPhp) || amountPhp === 0) {
			toast.error("Enter a whole peso amount (negative for a credit)")
			return
		}
		if (!description.trim()) {
			toast.error("Describe the adjustment")
			return
		}
		addAdjustment.mutate(
			{ accountId, amountPhp, description: description.trim() },
			{
				onSuccess: () => {
					toast.success(amountPhp > 0 ? "Charge added" : "Credit added")
					setAmount("")
					setDescription("")
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not add adjustment")),
			}
		)
	}

	return (
		<form onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-3">
			<p className="text-sm font-medium">Add adjustment</p>
			<p className="text-muted-foreground text-xs">
				Use a positive amount for an extra charge or a negative amount for a credit.
			</p>
			<div className="grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
				<div className="space-y-1">
					<Label htmlFor="adjustment-amount">Amount (₱)</Label>
					<Input
						id="adjustment-amount"
						inputMode="numeric"
						placeholder="-500"
						value={amount}
						onChange={e => setAmount(e.target.value)}
					/>
				</div>
				<div className="space-y-1">
					<Label htmlFor="adjustment-description">Description</Label>
					<Input
						id="adjustment-description"
						maxLength={200}
						value={description}
						onChange={e => setDescription(e.target.value)}
					/>
				</div>
				<Button type="submit" disabled={addAdjustment.isPending}>
					{addAdjustment.isPending ? "Adding…" : "Add"}
				</Button>
			</div>
		</form>
	)
}

const STATUS_ACTIONS: Record<
	ClientBillingAccountStatus,
	{ status: ClientBillingAccountStatus; label: string; confirm?: string }[]
> = {
	active: [
		{ status: "suspended", label: "Suspend" },
		{
			status: "closed",
			label: "Close account",
			confirm: "Close this account? The client can no longer accept billed quotes.",
		},
	],
	suspended: [
		{ status: "active", label: "Reactivate" },
		{
			status: "closed",
			label: "Close account",
			confirm: "Close this account? The client can no longer accept billed quotes.",
		},
	],
	closed: [{ status: "active", label: "Reopen" }],
}

function AccountSettingsForm({ account }: { account: ClientBillingAccount }) {
	const update = useUpdateClientBillingAccountMutation()
	const [termsDays, setTermsDays] = React.useState(String(account.termsDays))
	const [creditLimit, setCreditLimit] = React.useState(
		account.creditLimitPhp ? String(account.creditLimitPhp) : ""
	)
	const [notes, setNotes] = React.useState(account.notes ?? "")

	React.useEffect(() => {
		setTermsDays(String(account.termsDays))
		setCreditLimit(account.creditLimitPhp ? String(account.creditLimitPhp) : "")
		setNotes(account.notes ?? "")
	}, [account.termsDays, account.creditLimitPhp, account.notes])

	function handleSave(e: React.FormEvent) {
		e.preventDefault()
		const terms = Number(termsDays)
		if (!Number.isInteger(terms) || terms < 1 || terms > 120) {
			toast.error("Payment terms must be between 1 and 120 days")
			return
		}
		const trimmedLimit = creditLimit.trim()
		const limit = trimmedLimit ? Number(trimmedLimit) : null
		if (limit !== null && (!Number.isInteger(limit) || limit <= 0)) {
			toast.error("Credit limit must be a whole peso amount")
			return
		}
		update.mutate(
			{
				accountId: account.id,
				termsDays: terms,
				creditLimitPhp: limit,
				notes: notes.trim() || null,
			},
			{
				onSuccess: () => toast.success("Billing account updated"),
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not update account")),
			}
		)
	}

	function handleStatus(action: (typeof STATUS_ACTIONS)[ClientBillingAccountStatus][number]) {
		if (action.confirm && !window.confirm(action.confirm)) return
		update.mutate(
			{ accountId: account.id, status: action.status },
			{
				onSuccess: () => toast.success("Billing account updated"),
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not update account")),
			}
		)
	}

	return (
		<div className="space-y-6">
			<form onSubmit={handleSave} className="max-w-md space-y-3">
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1">
						<Label htmlFor="account-terms">Payment terms (days)</Label>
						<Input
							id="account-terms"
							inputMode="numeric"
							value={termsDays}
							onChange={e => setTermsDays(e.target.value)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="account-limit">Credit limit (₱)</Label>
						<Input
							id="account-limit"
							inputMode="numeric"
							placeholder="No limit"
							value={creditLimit}
							onChange={e => setCreditLimit(e.target.value)}
						/>
					</div>
				</div>
				<div className="space-y-1">
					<Label htmlFor="account-notes">Notes</Label>
					<Textarea
						id="account-notes"
						rows={2}
						maxLength={500}
						value={notes}
						onChange={e => setNotes(e.target.value)}
					/>
				</div>
				<Button type="submit" disabled={update.isPending}>
					{update.isPending ? "Saving…" : "Save changes"}
				</Button>
			</form>

			<div className="space-y-2">
				<p className="text-sm font-medium">Account status</p>
				<p className="text-muted-foreground text-xs">
					Suspended and closed accounts can&apos;t take new billed quotes. Existing statements stay
					payable.
				</p>
				<div className="flex flex-wrap gap-2">
					{STATUS_ACTIONS[account.status].map(action => (
						<Button
							key={action.status}
							type="button"
							variant={action.status === "active" ? "default" : "outline"}
							onClick={() => handleStatus(action)}
							disabled={update.isPending}
						>
							{action.label}
						</Button>
					))}
				</div>
			</div>
		</div>
	)
}
