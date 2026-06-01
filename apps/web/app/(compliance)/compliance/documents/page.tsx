import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CompliancePlaceholderContent } from "@/features/compliance-audit/components/compliance-placeholder-content"

export const metadata: Metadata = {
	title: "Notarized Documents",
}

export default function NotarizedDocumentsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Notarized Documents" description="Read-only registry document view." />
			<CompliancePlaceholderContent title="Notarized documents" />
		</div>
	)
}
