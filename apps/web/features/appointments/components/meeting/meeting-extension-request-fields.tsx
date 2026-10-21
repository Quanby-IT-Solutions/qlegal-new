"use client"

import * as React from "react"

import { ExternalPaymentDetailsSchema, type ExternalPaymentDetails } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

/** Optional account the client can pay into. Blank leaves online checkout available. */
export function MeetingExtensionRequestFields({
	onChange,
}: {
	onChange: (details: ExternalPaymentDetails | undefined, error: string | null) => void
}) {
	const [method, setMethod] = React.useState("")
	const [accountName, setAccountName] = React.useState("")
	const [accountNumber, setAccountNumber] = React.useState("")
	const [bankName, setBankName] = React.useState("")

	React.useEffect(() => {
		const blank = !method && !accountName.trim() && !accountNumber.trim() && !bankName.trim()
		if (blank) {
			onChange(undefined, null)
			return
		}
		const parsed = ExternalPaymentDetailsSchema.safeParse({
			method,
			accountName,
			accountNumber,
			bankName: bankName.trim() || undefined,
		})
		onChange(
			parsed.success ? parsed.data : undefined,
			parsed.success ? null : "Enter a complete GCash, Maya, or bank account, or leave these blank."
		)
	}, [accountName, accountNumber, bankName, method, onChange])

	return (
		<div className="space-y-2 text-sm">
			<p className="text-muted-foreground text-xs leading-relaxed">
				Add the account the client should pay if they pay you directly. Leave this blank to keep
				online checkout only.
			</p>
			<label className="block space-y-1">
				<span className="text-xs font-medium">Method</span>
				<select
					className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
					value={method}
					onChange={e => setMethod(e.target.value)}
				>
					<option value="">Online checkout only</option>
					<option value="gcash">GCash</option>
					<option value="maya">Maya</option>
					<option value="bank_transfer">Bank transfer</option>
				</select>
			</label>
			<div className="space-y-1">
				<Label htmlFor="ext-account-name">Account name</Label>
				<Input
					id="ext-account-name"
					value={accountName}
					onChange={e => setAccountName(e.target.value)}
					maxLength={120}
				/>
			</div>
			<div className="space-y-1">
				<Label htmlFor="ext-account-number">
					{method === "bank_transfer" ? "Account number" : "Mobile number"}
				</Label>
				<Input
					id="ext-account-number"
					value={accountNumber}
					onChange={e => setAccountNumber(e.target.value)}
					placeholder={method === "bank_transfer" ? "Account number" : "09XXXXXXXXX"}
				/>
			</div>
			{method === "bank_transfer" ? (
				<div className="space-y-1">
					<Label htmlFor="ext-bank-name">Bank name</Label>
					<Input id="ext-bank-name" value={bankName} onChange={e => setBankName(e.target.value)} />
				</div>
			) : null}
		</div>
	)
}
