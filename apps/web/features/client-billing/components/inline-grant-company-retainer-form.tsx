"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useGrantBillingAccountMutation,
	useSetBillingRetainerMutation,
} from "@/features/client-billing/api/client-billing.hooks"

function manilaTodayDateKey(): string {
	return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })
}

/** Create a billing company and monthly retainer without leaving the send-quote dialog. */
export function InlineGrantCompanyRetainerForm({
	idPrefix,
	disabled,
	onCreated,
}: {
	idPrefix: string
	disabled?: boolean
	onCreated: (accountId: string) => void
}) {
	const grant = useGrantBillingAccountMutation()
	const setRetainer = useSetBillingRetainerMutation()
	const [companyName, setCompanyName] = React.useState("")
	const [monthlyAmountPhp, setMonthlyAmountPhp] = React.useState("")
	const [startsOn, setStartsOn] = React.useState(manilaTodayDateKey)
	const [coverage, setCoverage] = React.useState("")
	const pending = grant.isPending || setRetainer.isPending

	async function onSave() {
		const name = companyName.trim()
		if (!name) {
			toast.error("Enter the company name.")
			return
		}
		const amount = Number.parseInt(monthlyAmountPhp, 10)
		if (!Number.isInteger(amount) || amount < 1) {
			toast.error("Enter the monthly retainer amount.")
			return
		}
		if (coverage.trim().length === 0) {
			toast.error("Describe what the retainer covers.")
			return
		}
		if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) {
			toast.error("Choose the date the retainer starts.")
			return
		}

		try {
			const account = await grant.mutateAsync({
				companyName: name,
				termsDays: 30,
			})
			await setRetainer.mutateAsync({
				accountId: account.id,
				monthlyAmountPhp: amount,
				coverage: coverage.trim(),
				startsOn,
				companyName: name,
			})
			toast.success("Company retainer saved.")
			onCreated(account.id)
			setCompanyName("")
			setMonthlyAmountPhp("")
			setCoverage("")
			setStartsOn(manilaTodayDateKey())
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not save the company retainer."))
		}
	}

	return (
		<div className="ml-6 space-y-3 border-l pl-3">
			<p className="text-muted-foreground text-xs">
				Create a billing company and monthly retainer here, then send the quote.
			</p>
			<div className="grid gap-3 sm:grid-cols-2">
				<div className="space-y-1 sm:col-span-2">
					<Label className="text-xs" htmlFor={`${idPrefix}-grant-company`}>
						Company name
					</Label>
					<Input
						id={`${idPrefix}-grant-company`}
						maxLength={200}
						placeholder="e.g. Acme Holdings Inc."
						value={companyName}
						disabled={disabled || pending}
						onChange={event => setCompanyName(event.target.value)}
					/>
				</div>
				<div className="space-y-1">
					<Label className="text-xs" htmlFor={`${idPrefix}-grant-amount`}>
						Monthly amount (PHP)
					</Label>
					<Input
						id={`${idPrefix}-grant-amount`}
						type="number"
						min={1}
						step={1}
						inputMode="numeric"
						placeholder="e.g. 20000"
						value={monthlyAmountPhp}
						disabled={disabled || pending}
						onChange={event => setMonthlyAmountPhp(event.target.value)}
					/>
				</div>
				<div className="space-y-1">
					<Label className="text-xs" htmlFor={`${idPrefix}-grant-starts`}>
						Starts
					</Label>
					<Input
						id={`${idPrefix}-grant-starts`}
						type="date"
						value={startsOn}
						disabled={disabled || pending}
						onChange={event => setStartsOn(event.target.value)}
					/>
				</div>
				<div className="space-y-1 sm:col-span-2">
					<Label className="text-xs" htmlFor={`${idPrefix}-grant-coverage`}>
						What it covers
					</Label>
					<Textarea
						id={`${idPrefix}-grant-coverage`}
						rows={2}
						maxLength={500}
						placeholder="Secretary’s certificates, board resolutions, bank signature cards"
						value={coverage}
						disabled={disabled || pending}
						onChange={event => setCoverage(event.target.value)}
					/>
				</div>
				<div className="sm:col-span-2">
					<Button type="button" size="sm" disabled={disabled || pending} onClick={() => void onSave()}>
						{pending ? "Saving…" : "Save company retainer"}
					</Button>
				</div>
			</div>
		</div>
	)
}
