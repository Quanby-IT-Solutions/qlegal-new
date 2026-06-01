import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { CompliancePlaceholderContent } from "@/features/compliance-audit/components/compliance-placeholder-content"

export const metadata: Metadata = {
	title: "AV Recordings",
}

export default function AvRecordingsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="AV Recordings" description="Session recording integrity records." />
			<CompliancePlaceholderContent title="AV recordings" />
		</div>
	)
}
