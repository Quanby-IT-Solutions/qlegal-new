"use client"

import type { Route } from "next"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

import {
	useClientBillingRealtimeSync,
	useMyClientBillingAccountsQuery,
	useMyClientBillingStatementsQuery,
} from "../api/client-billing.hooks"
import {
	accountStatusBadge,
	formatBillingDate,
	formatBillingPhp,
	statementStatusBadge,
} from "../lib/client-billing-display"

/** Client: billing accounts notaries have granted, and every statement of account. */
export function BillingStatementsContent() {
	const accountsQ = useMyClientBillingAccountsQuery()
	const statementsQ = useMyClientBillingStatementsQuery()
	useClientBillingRealtimeSync()

	const accounts = accountsQ.data ?? []
	const statements = statementsQ.data ?? []

	if (accountsQ.isLoading || statementsQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading billing statements…</p>
	}
	if (accountsQ.isError || statementsQ.isError) {
		return <p className="text-destructive text-sm">Could not load your billing statements.</p>
	}
	if (accounts.length === 0) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
				You don&apos;t have a billing account with any notary. A notary can open one so you can
				accept their quotes now and pay monthly.
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<section className="space-y-3" aria-labelledby="billing-accounts-heading">
				<h2 id="billing-accounts-heading" className="text-base font-semibold">
					Billing accounts
				</h2>
				<div className="grid gap-3 md:grid-cols-2">
					{accounts.map(account => {
						const status = accountStatusBadge(account.status)
						return (
							<div key={account.id} className="space-y-2 rounded-lg border p-4">
								<div className="flex flex-wrap items-center gap-2">
									<p className="font-medium">{account.enpName}</p>
									<Badge variant={status.variant}>{status.label}</Badge>
									{account.hasOverdueStatement ? (
										<Badge variant="destructive">Overdue</Badge>
									) : null}
								</div>
								<dl className="grid grid-cols-2 gap-2 text-sm">
									<div>
										<dt className="text-muted-foreground text-xs">Outstanding</dt>
										<dd className="font-semibold tabular-nums">
											{formatBillingPhp(account.outstandingPhp)}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs">Not yet billed</dt>
										<dd className="tabular-nums">{formatBillingPhp(account.unbilledPhp)}</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs">Terms</dt>
										<dd>{account.termsDays} days after statement</dd>
									</div>
								</dl>
							</div>
						)
					})}
				</div>
			</section>

			<section className="space-y-3" aria-labelledby="billing-statements-heading">
				<h2 id="billing-statements-heading" className="text-base font-semibold">
					Statements of account
				</h2>
				{statements.length === 0 ? (
					<p className="text-muted-foreground text-sm">
						No statements yet. Statements are issued on the 1st of each month for the previous
						month&apos;s charges.
					</p>
				) : (
					<div className="rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Period</TableHead>
									<TableHead>Notary</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Balance</TableHead>
									<TableHead className="hidden md:table-cell">Due</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{statements.map(statement => {
									const badge = statementStatusBadge(statement.status)
									return (
										<TableRow key={statement.id}>
											<TableCell>
												<Link
													href={`/billing-statements/${statement.id}` as Route}
													className="font-medium hover:underline"
												>
													{statement.periodLabel}
												</Link>
											</TableCell>
											<TableCell>{statement.enpName}</TableCell>
											<TableCell>
												<Badge variant={badge.variant}>{badge.label}</Badge>
											</TableCell>
											<TableCell className="text-right font-medium tabular-nums">
												{formatBillingPhp(statement.balancePhp)}
											</TableCell>
											<TableCell className="hidden md:table-cell">
												{formatBillingDate(statement.dueAt)}
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					</div>
				)}
			</section>
		</div>
	)
}
