"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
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
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	useClientBillingEligibleClientsQuery,
	useGrantClientBillingAccountMutation,
} from "../api/client-billing.hooks"

function parseOptionalPositiveInt(raw: string): number | null | "invalid" {
	const trimmed = raw.trim()
	if (!trimmed) return null
	const value = Number(trimmed)
	return Number.isInteger(value) && value > 0 ? value : "invalid"
}

/** ENP picks a client they have served and opens a billing account for them. */
export function GrantBillingAccountDialog({
	open,
	onOpenChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [search, setSearch] = React.useState("")
	const [clientUserId, setClientUserId] = React.useState<string | null>(null)
	const [termsDays, setTermsDays] = React.useState("30")
	const [creditLimit, setCreditLimit] = React.useState("")
	const [notes, setNotes] = React.useState("")
	const clientsQ = useClientBillingEligibleClientsQuery(search, open)
	const grant = useGrantClientBillingAccountMutation()

	React.useEffect(() => {
		if (open) return
		setSearch("")
		setClientUserId(null)
		setTermsDays("30")
		setCreditLimit("")
		setNotes("")
	}, [open])

	const clients = clientsQ.data ?? []

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!clientUserId) {
			toast.error("Choose a client")
			return
		}
		const terms = Number(termsDays)
		if (!Number.isInteger(terms) || terms < 1 || terms > 120) {
			toast.error("Payment terms must be between 1 and 120 days")
			return
		}
		const limit = parseOptionalPositiveInt(creditLimit)
		if (limit === "invalid") {
			toast.error("Credit limit must be a whole peso amount")
			return
		}
		grant.mutate(
			{
				clientUserId,
				termsDays: terms,
				creditLimitPhp: limit,
				notes: notes.trim() || undefined,
			},
			{
				onSuccess: account => {
					toast.success(`Billing account opened for ${account.clientName}`)
					onOpenChange(false)
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not open the billing account"))
				},
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<form onSubmit={handleSubmit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Grant billing account</DialogTitle>
						<DialogDescription>
							The client can accept your quotes without paying upfront. Charges go on a monthly
							statement of account.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-2">
						<Label htmlFor="grant-billing-search">Client</Label>
						<Input
							id="grant-billing-search"
							placeholder="Search clients you have served"
							value={search}
							onChange={e => setSearch(e.target.value)}
						/>
						<div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-1">
							{clientsQ.isLoading ? (
								<p className="text-muted-foreground p-2 text-xs">Loading clients…</p>
							) : clients.length === 0 ? (
								<p className="text-muted-foreground p-2 text-xs">
									No clients found. You can grant accounts to clients you have had appointments or
									reviews with.
								</p>
							) : (
								clients.map(client => (
									<button
										key={client.clientUserId}
										type="button"
										disabled={client.hasAccount}
										onClick={() => setClientUserId(client.clientUserId)}
										className={cn(
											"hover:bg-muted flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60",
											clientUserId === client.clientUserId && "bg-muted ring-primary ring-1"
										)}
									>
										<span className="min-w-0">
											<span className="block truncate font-medium">{client.name}</span>
											{client.email ? (
												<span className="text-muted-foreground block truncate text-xs">
													{client.email}
												</span>
											) : null}
										</span>
										{client.hasAccount ? (
											<span className="text-muted-foreground shrink-0 text-xs">Has account</span>
										) : null}
									</button>
								))
							)}
						</div>
					</div>

					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1">
							<Label htmlFor="grant-billing-terms">Payment terms (days)</Label>
							<Input
								id="grant-billing-terms"
								inputMode="numeric"
								value={termsDays}
								onChange={e => setTermsDays(e.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="grant-billing-limit">Credit limit (₱, optional)</Label>
							<Input
								id="grant-billing-limit"
								inputMode="numeric"
								placeholder="No limit"
								value={creditLimit}
								onChange={e => setCreditLimit(e.target.value)}
							/>
						</div>
					</div>
					<div className="space-y-1">
						<Label htmlFor="grant-billing-notes">Notes (optional)</Label>
						<Textarea
							id="grant-billing-notes"
							rows={2}
							maxLength={500}
							value={notes}
							onChange={e => setNotes(e.target.value)}
						/>
					</div>

					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={grant.isPending || !clientUserId}>
							{grant.isPending ? "Opening…" : "Grant account"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
