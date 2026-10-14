"use client"

import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	QUANBY_BANK_ACCOUNT_NAME,
	QUANBY_BANK_ACCOUNTS,
} from "@/features/profile/lib/quanby-bank-accounts"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

async function copyAccountNumber(accountNumber: string) {
	try {
		await navigator.clipboard.writeText(accountNumber)
		toast.success("Account number copied")
	} catch {
		toast.error("Could not copy account number")
	}
}

/** Quanby's bank accounts for Qredit purchases paid by bank transfer, with copy buttons. */
export function QuanbyBankAccountsList({
	amountDuePhp,
	className,
}: {
	amountDuePhp?: number
	className?: string
}) {
	return (
		<dl className={cn("divide-y rounded-lg border text-sm", className)}>
			<div className="flex items-center justify-between gap-3 px-3 py-2">
				<dt className="text-muted-foreground">Account name</dt>
				<dd className="font-medium">{QUANBY_BANK_ACCOUNT_NAME}</dd>
			</div>
			{QUANBY_BANK_ACCOUNTS.map(({ bank, accountNumber }) => (
				<div key={bank} className="flex items-center justify-between gap-3 px-3 py-2">
					<dt className="text-muted-foreground">{bank}</dt>
					<dd className="flex items-center gap-1 font-medium tabular-nums">
						{accountNumber}
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={`Copy ${bank} account number`}
							onClick={() => void copyAccountNumber(accountNumber)}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
						</Button>
					</dd>
				</div>
			))}
			{typeof amountDuePhp === "number" && amountDuePhp > 0 ? (
				<div className="flex items-center justify-between gap-3 px-3 py-2">
					<dt className="text-muted-foreground">Amount</dt>
					<dd className="font-semibold tabular-nums">{formatPhp(amountDuePhp)}</dd>
				</div>
			) : null}
		</dl>
	)
}
