import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { NotarialRequestDetail } from "@/features/notarial-record-requests/components/notarial-request-detail"

export const metadata: Metadata = {
	title: "Notarial record request",
}

/** RON-144: an Inspection / Reproduction request (the step emails link here). */
export default async function NotarialRecordRequestPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarial record request"
				description="Status, history and documents for an inspection or reproduction request."
			/>
			<NotarialRequestDetail id={id} />
		</div>
	)
}
