import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { NotarialRequestsHome } from "@/features/notarial-requests/components/notarial-requests-home"

export const metadata: Metadata = {
	title: "Notarial Request",
}

export default function NotarialRequestPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarial Request"
				description="Request a certified true copy of an electronically notarized document and follow your requests."
			/>
			<NotarialRequestsHome />
		</div>
	)
}
