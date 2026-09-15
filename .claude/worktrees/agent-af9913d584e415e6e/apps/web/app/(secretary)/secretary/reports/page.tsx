import type { Metadata } from "next"

import { SecretaryReportsContent } from "@/features/secretary/components/secretary-reports-content"

export const metadata: Metadata = {
	title: "Secretary Reports",
}

export default function SecretaryReportsPage() {
	return <SecretaryReportsContent />
}
