"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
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
	useGrantBillingAccountMutation,
	useUpdateBillingAccountMutation,
} from "@/features/client-billing/api/client-billing.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function accountTitle(account: { companyName: string | null; clientName: string | null }): string {
	return account.companyName?.trim() || account.clientName?.trim() || "Billing account"
}

export function BillingAccountsContent() {
	const profileQ = useAuthProfileMeQuery()
	const readOnly = Boolean(profileQ.data?.firmBranding)
	const accountsQ = useBillingAccountsQuery()
	const updateAccount = useUpdateBillingAccountMutation()
	const [grantOpen, setGrantOpen] = React.useState(false)
	const items = accountsQ.data?.items ?? []

	return (
		<div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<div className="flex w-full items-start justify-between gap-3">
						<div className="min-w-0">
							<h1 className="text-2xl font-semibold tracking-tight">Billing accounts</h1>
						</div>
						<PageNoticeButton />
					</div>
					<p className="text-muted-foreground mt-1 text-sm">
						{readOnly
							? "View firm billing companies and remaining retainer. Your firm admin sets retainers; you can use them when quoting."
							: "Grant companies a monthly retainer. Quotes draw from that pool and record which client used it. Clients pay ₱0 on the platform."}
					</p>
				</div>
				{readOnly ? null : (
					<Button type="button" onClick={() => setGrantOpen(true)}>
						Grant company
					</Button>
				)}
			</div>

			{accountsQ.isLoading ? (
				<p className="text-muted-foreground text-sm">Loading companies…</p>
			) : null}
			{accountsQ.isError ? (
				<p className="text-destructive text-sm">Could not load billing companies.</p>
			) : null}
			{!accountsQ.isLoading && items.length === 0 ? (
				<p className="text-muted-foreground text-sm">No billing companies yet.</p>
			) : null}

			<ul className="space-y-3">
				{items.map(account => (
					<li key={account.id} className="rounded-lg border p-4">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<Link
									href={`/billing-accounts/${account.id}`}
									className="font-medium hover:underline"
								>
									{accountTitle(account)}
								</Link>
								{account.clientName ? (
									<p className="text-muted-foreground text-xs">
										Legacy client account · {account.clientName}
										{account.clientEmail ? ` · ${account.clientEmail}` : ""}
									</p>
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
							</div>
							<div className="flex flex-wrap gap-2">
								<span className="text-muted-foreground text-xs capitalize">{account.status}</span>
								{readOnly ? null : account.status === "active" ? (
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={updateAccount.isPending}
										onClick={() =>
											updateAccount.mutate(
												{ accountId: account.id, status: "suspended" },
												{ onError: () => toast.error("Could not update the company") }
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
												{ onError: () => toast.error("Could not update the company") }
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
			{readOnly ? null : <GrantBillingCompanyDialog open={grantOpen} onOpenChange={setGrantOpen} />}
		</div>
	)
}

function GrantBillingCompanyDialog({
	open,
	onOpenChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [companyName, setCompanyName] = React.useState("")
	const [notes, setNotes] = React.useState("")
	const grant = useGrantBillingAccountMutation()

	React.useEffect(() => {
		if (!open) {
			setCompanyName("")
			setNotes("")
		}
	}, [open])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Grant a billing company</DialogTitle>
					<DialogDescription>
						Any client you quote can draw from this company&apos;s monthly retainer. Set the
						retainer on the company detail page after granting.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					<div className="space-y-1">
						<Label htmlFor="billing-account-company">Company name</Label>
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
						disabled={!companyName.trim() || grant.isPending}
						onClick={() => {
							const name = companyName.trim()
							if (!name) return
							grant.mutate(
								{
									companyName: name,
									termsDays: 30,
									notes: notes.trim() || undefined,
								},
								{
									onSuccess: () => {
										toast.success("Billing company granted")
										onOpenChange(false)
									},
									onError: error => {
										toast.error(
											error instanceof Error ? error.message : "Could not grant the company"
										)
									},
								}
							)
						}}
					>
						Grant company
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
