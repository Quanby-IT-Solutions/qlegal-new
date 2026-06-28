import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { ContractCopilotContent } from "@/features/contract-copilot/components/contract-copilot-content"

export const metadata: Metadata = {
	title: "Contract Copilot",
}

export default function ContractCopilotPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Contract Copilot"
				description="Create drafts, improve clauses, and review contract risks with structured AI assistance."
			/>
			<ContractCopilotContent />
		</div>
	)
}
