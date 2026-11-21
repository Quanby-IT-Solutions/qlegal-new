"use client"

import * as React from "react"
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
import { BillingAccountsTable } from "@/features/client-billing/components/billing-accounts-table"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

export function BillingAccountsContent() {
	const profileQ = useAuthProfileMeQuery()
	const readOnly = Boolean(profileQ.data?.firmBranding)
	const accountsQ = useBillingAccountsQuery()
	const updateAccount = useUpdateBillingAccountMutation()
	const [grantOpen, setGrantOpen] = React.useState(false)
	const items = accountsQ.data?.items ?? []
	return (
		<div className="mx-auto w-full space-y-6">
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
			{!accountsQ.isLoading && !accountsQ.isError && (
				<BillingAccountsTable
					items={items}
					basePath={"/billing-accounts"}
					readOnly={readOnly}
					pending={updateAccount.isPending}
					onStatusChange={(accountId, status) =>
						updateAccount.mutate(
							{ accountId, status },
							{ onError: () => toast.error("Could not update the company") }
						)
					}
				/>
			)}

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
