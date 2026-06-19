import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { NotaryDirectoryContent } from "@/features/notary-directory/components/notary-directory-content"

export const metadata: Metadata = {
	title: "Find a Notary",
}

export default function FindNotaryPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Find a Notary"
				description="Search for an electronic notary public, upload your document, and choose remote (REN) or in-person (IEN) review. Your notary validates the document and either sends a quote for a video session or approves it for QuickSign."
			/>
			<NotaryDirectoryContent />
		</div>
	)
}
