import type { Metadata } from "next"

import { SecretaryRequestsContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary Requests",
}

export default function SecretaryRequestsPage() {
	return <SecretaryRequestsContent />
}
