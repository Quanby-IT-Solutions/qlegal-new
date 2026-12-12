import type { Metadata } from "next"

import { SecretaryRecordRequestsContent } from "@/features/secretary/components/secretary-record-requests-content"

export const metadata: Metadata = {
	title: "Secretary record requests",
}

/** RON-160: Inspection / Reproduction requests for the secretary's assigned ENPs. */
export default function SecretaryRecordRequestsPage() {
	return <SecretaryRecordRequestsContent />
}