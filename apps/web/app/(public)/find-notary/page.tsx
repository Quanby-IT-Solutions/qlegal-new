import type { Metadata } from "next"

import { ContentContainer, PageHeader } from "@/core/components/page-header"
import { NotaryDirectoryContent } from "@/features/notary-directory/components/notary-directory-content"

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
			<div className="mt-8 space-y-4">
				<NotaryDirectoryContent />
			</div>
		</ContentContainer>
	)
}
