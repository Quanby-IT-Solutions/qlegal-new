import type { Metadata } from "next"

import { SecretaryConsoleContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary Overview",
}

export default function SecretaryOverviewPage() {
	return <SecretaryConsoleContent />
}
