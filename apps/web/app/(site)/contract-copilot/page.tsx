import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { cn } from "@/core/lib/utils"
import { ContractCopilotContent } from "@/features/contract-copilot/components/contract-copilot-content"
import { getSitePortalBrand } from "@/features/navigation/lib/site-portal-brand"

export const metadata: Metadata = {
	title: "Contract Agent",
}

export default function ContractCopilotPage() {
	const portal = getSitePortalBrand()

	return (
		<div className={cn("space-y-6", portal.contractPageClass)}>
			<PageHeader
				title="AI Chatbot - Contract Agent"
				description="Create drafts, improve clauses, and review contract risks with structured AI assistance."
			/>
			<ContractCopilotContent />
		</div>
	)
}
