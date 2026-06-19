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
				description="Search for an electronic notary public, upload your document, and send it for remote (REN) review. Your notary will validate it, send a quote, and schedule a video session after you accept."
			/>
			<NotaryDirectoryContent />
		</div>
	)
}
