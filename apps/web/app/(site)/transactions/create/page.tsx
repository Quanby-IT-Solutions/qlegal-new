import { Suspense } from "react"
import type { Metadata } from "next"

import { SearchableSelectScope } from "@/core/components/ui/select"
import { CreateTransactionPage } from "@/features/document-review/components/create-transaction-page"

export const metadata: Metadata = { title: "Start a notarization" }

export default function Page() {
	return (
		<Suspense fallback={<p className="px-4 py-6">Loading transaction…</p>}>
			<SearchableSelectScope mobileSheet>
				<CreateTransactionPage />
			</SearchableSelectScope>
		</Suspense>
	)
}
