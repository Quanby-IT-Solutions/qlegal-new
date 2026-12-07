import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { NotarialRequestDetailView } from "@/features/notarial-requests/components/notarial-request-detail-view"

export const metadata: Metadata = {
	title: "Notarial Request",
}

/** One notarial request (client, addressed ENP or super admin); the step emails link here. */
export default async function NotarialRequestDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return (
		<div className="space-y-6">
			<PageHeader title="Notarial Request" description="Status, letters, files and next steps." />
			<NotarialRequestDetailView id={id} />
		</div>
	)
}
