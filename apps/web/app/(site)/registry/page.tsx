import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { StartNotarialBookTourButton } from "@/features/guided-tours/components/start-notarial-book-tour-button"
import { RegistryContent } from "@/features/registry/components/registry-content"

export const metadata: Metadata = {
	title: "Electronic Notarial Book",
}

export default async function RegistryPage() {
	// Resolve the role on the server so the notarial book query can fire on mount instead of
	// waiting on the client profile request (removes the profile → list waterfall).
	const initialProfile = await loadSessionBootstrap()

	return (
		<div className="w-full min-w-0 space-y-6">
			<PageHeader
				title="Electronic Notarial Book"
				description="Browse and manage your electronic notarial book entries. At the end of each month, ENPs must submit and sync their ENB with the Supreme Court within 10 days after month-end even when there are no notarization transactions."
				actions={<StartNotarialBookTourButton />}
			/>
			<RegistryContent initialProfile={initialProfile} />
		</div>
	)
}
