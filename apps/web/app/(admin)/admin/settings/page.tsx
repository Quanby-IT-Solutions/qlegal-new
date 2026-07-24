import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminMaintenanceSettings } from "@/features/admin/components/admin-maintenance-settings"
import { requireSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Settings",
}

export default async function AdminSettingsPage() {
	const { forbidden } = await requireSuperAdmin()
	if (forbidden) return forbidden

	return (
		<div className="space-y-6">
			<PageHeader
				title="Settings"
				description="Configure platform settings and schedule maintenance notices."
			/>
			<AdminMaintenanceSettings />
		</div>
	)
}
