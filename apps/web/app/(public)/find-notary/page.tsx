import type { Metadata } from "next"

import { ContentContainer, PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Find a Notary",
}

export default function FindNotaryPage() {
	return (
		<ContentContainer className="py-10">
			<PageHeader
				title="Find a Notary"
				description="Search for electronic notary publics near you or available for remote sessions."
			/>
			<div className="text-muted-foreground mt-8 rounded-lg border border-dashed p-12 text-center text-sm">
				Notary search coming soon.
			</div>
		</ContentContainer>
	)
}
