"use client"

import * as React from "react"
import { toast } from "sonner"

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
	useFirmBillingAccountsQuery,
	useGrantFirmBillingAccountMutation,
	useUpdateFirmBillingAccountMutation,
} from "@/features/client-billing/api/client-billing.hooks"
import { BillingAccountsTable } from "@/features/client-billing/components/billing-accounts-table"

export function AdminBillingAccountsContent({
	basePath = "/admin/billing-accounts",
}: {
	/** List/detail path for admin or secretary shell. */
	basePath?: "/admin/billing-accounts" | "/secretary/billing-accounts"
}) {
	const accountsQ = useFirmBillingAccountsQuery()
	const updateAccount = useUpdateFirmBillingAccountMutation()
	const [grantOpen, setGrantOpen] = React.useState(false)
	const items = accountsQ.data?.items ?? []

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="space-y-1">
					<p className="text-muted-foreground text-sm">
						Grant companies a monthly retainer for your firm. Any firm ENP can select these
						companies when sending a billing-arrangement quote.
					</p>
					<p className="text-muted-foreground text-xs">
						Companies migrated from individual ENPs may include the ENP&apos;s name in parentheses
						when the same company name existed more than once.
					</p>
				</div>
				<Button type="button" onClick={() => setGrantOpen(true)}>
					Grant company
				</Button>
			</div>

			{accountsQ.isLoading ? (
				<p className="text-muted-foreground text-sm">Loading companies…</p>
			) : null}
			{accountsQ.isError ? (
				<p className="text-destructive text-sm">Could not load billing companies.</p>
			) : null}
			{!accountsQ.isLoading && !accountsQ.isError && (
				<BillingAccountsTable
					items={items}
					basePath={basePath}
					pending={updateAccount.isPending}
					onStatusChange={(accountId, status) =>
						updateAccount.mutate(
							{ accountId, status },
							{ onError: () => toast.error("Could not update the company") }
						)
					}
				/>
			)}

			<GrantFirmBillingCompanyDialog open={grantOpen} onOpenChange={setGrantOpen} />
		</div>
	)
}

function GrantFirmBillingCompanyDialog({
	open,
	onOpenChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [companyName, setCompanyName] = React.useState("")
	const [notes, setNotes] = React.useState("")
	const grant = useGrantFirmBillingAccountMutation()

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
						Any ENP in your firm can draw from this company&apos;s monthly retainer when quoting.
						Set the retainer on the company detail page after granting.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					<div className="space-y-1">
						<Label htmlFor="firm-billing-account-company">Company name</Label>
						<Input
							id="firm-billing-account-company"
							value={companyName}
							maxLength={200}
							placeholder="e.g. Acme Holdings Inc."
							onChange={event => setCompanyName(event.target.value)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="firm-billing-account-notes">Notes</Label>
						<Textarea
							id="firm-billing-account-notes"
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
