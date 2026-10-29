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
				<CardTitle className="text-base">Recharge Qredits via bank transfer</CardTitle>
				<CardDescription>
					You can pay for Qredits by depositing to any of Quanby&apos;s bank accounts below. Start
					with Buy Qredits and choose Bank transfer, then upload your receipt so Quanby can confirm
					it and add your Qredits.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<QuanbyBankAccountsList />
			</CardContent>
		</Card>
	)
}
