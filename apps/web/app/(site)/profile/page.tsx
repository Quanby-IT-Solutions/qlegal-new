import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/core/components/page-header"
import { ProfilePageContent } from "@/features/profile/components/profile-page-content"

export const metadata: Metadata = {
	title: "Profile",
}

export default function ProfilePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Profile"
				description="Manage your personal information and credentials."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading profile…</p>}>
				<ProfilePageContent />
			</Suspense>
		</div>
	)
}
