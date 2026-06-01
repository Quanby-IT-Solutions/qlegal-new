import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CompliancePlaceholderContent } from "@/features/compliance-audit/components/compliance-placeholder-content"

export const metadata: Metadata = {
	title: "Compliance Exports",
}

export default function ComplianceExportsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Exports" description="Generate admissible audit exports." />
			<CompliancePlaceholderContent title="Exports" />
		</div>
	)
}
