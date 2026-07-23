import type { Metadata } from "next"

import { SecretaryOverviewContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary Console",
}

export default function SecretaryPage() {
	return <SecretaryOverviewContent />
}
