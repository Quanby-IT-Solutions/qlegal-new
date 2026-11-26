import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { ProfilePageContent } from "@/features/profile/components/profile-page-content"

export const metadata: Metadata = {
	title: "Profile",
}

export default async function AdminProfilePage() {
	const profile = await loadSessionBootstrap()
	const isFirmAdmin = profile?.role === "sub_org_admin"

	return (
		<div className="space-y-6">
			<PageHeader
				title="Profile"
				description={
					isFirmAdmin
						? "Manage your account details."
						: "Manage your account details and complete identity verification for admin actions."
				}
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading profile…</p>}>
				<ProfilePageContent />
			</Suspense>
		</div>
	)
}
