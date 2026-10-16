"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

import {
	useClientBillingAccountsQuery,
	useClientBillingRealtimeSync,
} from "../api/client-billing.hooks"
import { accountStatusBadge, creditLimitLabel, formatBillingPhp } from "../lib/client-billing-display"
import { GrantBillingAccountDialog } from "./grant-billing-account-dialog"

/** ENP: clients with billing accounts, their balances, and the grant action. */
export function BillingAccountsContent() {
	const accountsQ = useClientBillingAccountsQuery()
	const [grantOpen, setGrantOpen] = React.useState(false)
	useClientBillingRealtimeSync()

	const accounts = accountsQ.data ?? []

	return (
		<div className="space-y-4">
			<div className="flex justify-end">
				<Button type="button" onClick={() => setGrantOpen(true)}>
					Grant billing account
				</Button>
			</div>

			{accountsQ.isLoading ? (
				<p className="text-muted-foreground text-sm">Loading billing accounts…</p>
			) : accountsQ.isError ? (
				<p className="text-destructive text-sm">Could not load billing accounts.</p>
			) : accounts.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
					No billing accounts yet. Grant one to a regular client so they can accept your quotes and
					pay monthly.
				</div>
			) : (
				<div className="rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Client</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Unbilled</TableHead>
								<TableHead className="text-right">Outstanding</TableHead>
								<TableHead className="hidden md:table-cell">Terms</TableHead>
								<TableHead className="hidden md:table-cell">Credit limit</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{accounts.map(account => {
								const status = accountStatusBadge(account.status)
								return (
									<TableRow key={account.id}>
										<TableCell>
											<Link
												href={`/billing-accounts/${account.id}` as Route}
												className="font-medium hover:underline"
											>
												{account.clientName}
											</Link>
											{account.clientEmail ? (
												<p className="text-muted-foreground text-xs">{account.clientEmail}</p>
											) : null}
										</TableCell>
										<TableCell>
											<div className="flex flex-wrap gap-1">
												<Badge variant={status.variant}>{status.label}</Badge>
												{account.hasOverdueStatement ? (
													<Badge variant="destructive">Overdue</Badge>
												) : null}
												{account.pendingPaymentCount > 0 ? (
													<Badge variant="outline">
														{account.pendingPaymentCount} payment
														{account.pendingPaymentCount === 1 ? "" : "s"} to confirm
													</Badge>
												) : null}
											</div>
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatBillingPhp(account.unbilledPhp)}
										</TableCell>
										<TableCell className="text-right font-medium tabular-nums">
											{formatBillingPhp(account.outstandingPhp)}
										</TableCell>
										<TableCell className="hidden md:table-cell">{account.termsDays} days</TableCell>
										<TableCell className="hidden md:table-cell">
											{creditLimitLabel(account)}
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				</div>
			)}

			<GrantBillingAccountDialog open={grantOpen} onOpenChange={setGrantOpen} />
		</div>
	)
}
