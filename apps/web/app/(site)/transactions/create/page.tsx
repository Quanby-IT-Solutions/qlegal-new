import { Suspense } from "react"
import type { Metadata } from "next"

import { CreateTransactionPage } from "@/features/document-review/components/create-transaction-page"

export const metadata: Metadata = { title: "Create transaction" }

export default function Page() {
	return (
		<Suspense fallback={<p className="py-6 px-4">Loading transaction…</p>}>
			<CreateTransactionPage />
		</Suspense>
	)
}
