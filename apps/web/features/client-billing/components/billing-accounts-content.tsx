"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import type { ClientBillingEligibleClient } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useBillingAccountsQuery,
	useBillingEligibleClientsQuery,
	useGrantBillingAccountMutation,
	useUpdateBillingAccountMutation,
} from "@/features/client-billing/api/client-billing.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function BillingAccountsContent() {
	const accountsQ = useBillingAccountsQuery()
	const updateAccount = useUpdateBillingAccountMutation()
	const [grantOpen, setGrantOpen] = React.useState(false)
	const items = accountsQ.data?.items ?? []

	return (
		<div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Billing accounts</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Clients on a billing arrangement pay ₱0 on the platform. Their fees are paid outside and
						listed on a monthly statement.
					</p>
				</div>
				<Button type="button" onClick={() => setGrantOpen(true)}>
					Grant account
				</Button>
			</div>

			{accountsQ.isLoading ? <p className="text-muted-foreground text-sm">Loading accounts…</p> : null}
			{accountsQ.isError ? (
				<p className="text-destructive text-sm">Could not load billing accounts.</p>
			) : null}
			{!accountsQ.isLoading && items.length === 0 ? (
				<p className="text-muted-foreground text-sm">No billing accounts yet.</p>
			) : null}

			<ul className="space-y-3">
				{items.map(account => (
					<li key={account.id} className="rounded-lg border p-4">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<Link href={`/billing-accounts/${account.id}`} className="font-medium hover:underline">
									{account.clientName}
								</Link>
								<p className="text-muted-foreground text-xs">{account.clientEmail}</p>
								{account.companyName ? (
									<p className="text-muted-foreground text-xs">{account.companyName}</p>
								) : null}
								<p className="mt-2 text-sm">
									Outside fees not yet on a statement: {formatPhp(account.arrangementUnbilledPhp)}
								</p>
								{account.activeRetainer ? (
									<p className="text-sm">
										Retainer: {formatPhp(account.activeRetainer.remainingPhp)} of{" "}
										{formatPhp(account.activeRetainer.monthlyAmountPhp)} left this month
									</p>
								) : null}
								<p className="text-sm">Due on the platform: {formatPhp(account.platformDuePhp)}</p>
							</div>
							<div className="flex flex-wrap gap-2">
								<span className="text-muted-foreground text-xs capitalize">{account.status}</span>
								{account.status === "active" ? (
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={updateAccount.isPending}
										onClick={() =>
											updateAccount.mutate(
												{ accountId: account.id, status: "suspended" },
												{ onError: () => toast.error("Could not update the account") }
											)
										}
									>
										Suspend
									</Button>
								) : (
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={updateAccount.isPending}
										onClick={() =>
											updateAccount.mutate(
												{ accountId: account.id, status: "active" },
												{ onError: () => toast.error("Could not update the account") }
											)
										}
									>
										Reactivate
									</Button>
								)}
							</div>
						</div>
					</li>
				))}
			</ul>
			<GrantBillingAccountDialog open={grantOpen} onOpenChange={setGrantOpen} />
		</div>
	)
}

function GrantBillingAccountDialog({
	open,
	onOpenChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [search, setSearch] = React.useState("")
	const [selected, setSelected] = React.useState<ClientBillingEligibleClient | null>(null)
	const [companyName, setCompanyName] = React.useState("")
	const [notes, setNotes] = React.useState("")
	const clientsQ = useBillingEligibleClientsQuery(search, open)
	const grant = useGrantBillingAccountMutation()

	React.useEffect(() => {
		if (!open) {
			setSearch("")
			setSelected(null)
			setCompanyName("")
			setNotes("")
		}
	}, [open])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Grant a billing account</DialogTitle>
					<DialogDescription>
						The client can accept billing-arrangement quotes without paying on the platform.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					<div className="space-y-1">
						<Label htmlFor="billing-client-search">Client</Label>
						<Input
							id="billing-client-search"
							value={search}
							placeholder="Search name or email"
							onChange={event => setSearch(event.target.value)}
						/>
					</div>
					<ul className="max-h-40 space-y-1 overflow-y-auto">
						{(clientsQ.data?.items ?? []).map(client => (
							<li key={client.clientUserId}>
								<button
									type="button"
									className={`w-full rounded-md px-2 py-1.5 text-left text-sm ${
										selected?.clientUserId === client.clientUserId ? "bg-muted" : "hover:bg-muted/60"
									}`}
									onClick={() => setSelected(client)}
								>
									{client.name}
									<span className="text-muted-foreground block text-xs">
										{client.email}
										{client.hasAccount ? " · already has an account" : ""}
									</span>
								</button>
							</li>
						))}
					</ul>
					<div className="space-y-1">
						<Label htmlFor="billing-account-company">Company</Label>
						<Input
							id="billing-account-company"
							value={companyName}
							maxLength={200}
							placeholder="e.g. Acme Holdings Inc."
							onChange={event => setCompanyName(event.target.value)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="billing-account-notes">Notes</Label>
						<Textarea
							id="billing-account-notes"
							value={notes}
							rows={2}
							maxLength={500}
							onChange={event => setNotes(event.target.value)}
						/>
					</div>
					<Button
						type="button"
						disabled={!selected || grant.isPending}
						onClick={() => {
							if (!selected) return
							grant.mutate(
								{
									clientUserId: selected.clientUserId,
									termsDays: 30,
									notes: notes.trim() || undefined,
									...(companyName.trim() ? { companyName: companyName.trim() } : {}),
								},
								{
									onSuccess: () => {
										toast.success("Billing account granted")
										onOpenChange(false)
									},
									onError: error => {
										toast.error(error instanceof Error ? error.message : "Could not grant the account")
									},
								}
							)
						}}
					>
						Grant account
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
