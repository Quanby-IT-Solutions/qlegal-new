"use client"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { QuanbyBankAccountsList } from "@/features/profile/components/quanby-bank-accounts-list"

export function EnpQreditsBankTransferCard({ className }: { className?: string }) {
	return (
		<Card className={cn("border-border/80 shadow-sm", className)}>
			<CardHeader className="space-y-1 pb-3">
				<CardTitle className="text-base">Pay Qredit invoices via bank transfer</CardTitle>
				<CardDescription>
					You can pay your monthly postpaid Qredit invoice by depositing to Quanby&apos;s Landbank account
					below. Please include your invoice number as the reference so Quanby can match your payment.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<QuanbyBankAccountsList />
			</CardContent>
		</Card>
	)
}
