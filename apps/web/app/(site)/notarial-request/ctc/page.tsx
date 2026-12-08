import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CtcNotarialRequestForm } from "@/features/notarial-requests/components/ctc-notarial-request-form"

export const metadata: Metadata = {
	title: "Request a Certified True Copy",
}

export default function CtcNotarialRequestPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Request a Certified True Copy"
				description="Fill in the request letter, match the ENB entry number with the ENP, attach your ID, and sign."
			/>
			<CtcNotarialRequestForm />
		</div>
	)
}
