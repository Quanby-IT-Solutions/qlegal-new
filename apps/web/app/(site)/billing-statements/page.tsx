import type { Metadata } from "next"

import { BillingStatementsContent } from "@/features/client-billing/components/billing-statements-content"

export const metadata: Metadata = { title: "Billing statements" }

export default function BillingStatementsPage() {
	return <BillingStatementsContent />
}
