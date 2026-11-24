import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminRecordingExtensionsContent } from "@/features/admin/components/admin-recording-extensions-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Recording extensions",
}

export default async function AdminRecordingExtensionsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin" && profile?.role !== "admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Recording extensions"
				description="Users pay ₱50 by bank transfer to Quanby to keep an appointment's recordings accessible for 365 more days. One payment covers all of its recordings. Check the receipt against Quanby's Landbank account (6272-1130-23, Rotonda Branch), then confirm to extend access or reject with a reason."
			/>
			<AdminRecordingExtensionsContent />
		</div>
	)
}
