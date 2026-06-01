import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CompliancePlaceholderContent } from "@/features/compliance-audit/components/compliance-placeholder-content"

export const metadata: Metadata = {
	title: "Compliance Access Log",
}

export default function ComplianceAccessLogPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Access Log" description="Tamper-evident access trail." />
			<CompliancePlaceholderContent title="Access log" />
		</div>
	)
}
