import type { Metadata } from "next"

import { SecretaryReportsContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary Reports",
}

export default function SecretaryReportsPage() {
	return <SecretaryReportsContent />
}
