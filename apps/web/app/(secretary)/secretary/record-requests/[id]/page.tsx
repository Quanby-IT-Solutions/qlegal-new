import type { Metadata } from "next"

import { SecretaryRecordRequestDetail } from "@/features/secretary/components/secretary-record-requests-content"

export const metadata: Metadata = {
	title: "Notarial record request",
}

/** RON-160: one Inspection / Reproduction request opened from the secretary console. */
export default async function SecretaryRecordRequestPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return <SecretaryRecordRequestDetail id={id} />
}
