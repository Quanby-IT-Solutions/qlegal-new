import type { Metadata } from "next"

import { BillingAccountsContent } from "@/features/client-billing/components/billing-accounts-content"

export const metadata: Metadata = { title: "Billing accounts" }

export default function BillingAccountsPage() {
	return <BillingAccountsContent />
}
