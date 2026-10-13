"use client"

import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import {
	QUANBY_BANK_ACCOUNT_NAME,
	QUANBY_BANK_ACCOUNTS,
} from "@/features/profile/lib/quanby-bank-accounts"

async function copyAccountNumber(accountNumber: string) {
	try {
		await navigator.clipboard.writeText(accountNumber)
		toast.success("Account number copied")
	} catch {
		toast.error("Could not copy account number")
	}
}

export function EnpQreditsBankTransferCard({ className }: { className?: string }) {
	return (
		<Card className={cn("border-border/80 shadow-sm", className)}>
			<CardHeader className="space-y-1 pb-3">
				<CardTitle className="text-base">Buy Qredits via bank transfer</CardTitle>
				<CardDescription>
					You can buy Qredits outside the platform by depositing to any of Quanby&apos;s bank
					accounts below.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<dl className="divide-y rounded-lg border text-sm">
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
				</dl>
			</CardContent>
		</Card>
	)
}
