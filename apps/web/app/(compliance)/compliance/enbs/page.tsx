import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CompliancePlaceholderContent } from "@/features/compliance-audit/components/compliance-placeholder-content"

export const metadata: Metadata = {
	title: "Electronic Notarial Books",
}

export default function EnbsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Electronic Notarial Books" description="ENB summaries by notary and book." />
			<CompliancePlaceholderContent title="Electronic notarial books" />
		</div>
	)
}
