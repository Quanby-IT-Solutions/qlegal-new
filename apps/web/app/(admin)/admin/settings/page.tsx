import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminCommerceModulesSettings } from "@/features/admin/components/admin-commerce-modules-settings"
import { AdminCommissionApplicationsModuleSettings } from "@/features/admin/components/admin-commission-applications-module-settings"
import { AdminEmailMfaSettings } from "@/features/admin/components/admin-email-mfa-settings"
import { AdminMaintenanceSettings } from "@/features/admin/components/admin-maintenance-settings"
import { AdminNotarizationModulesSettings } from "@/features/admin/components/admin-notarization-modules-settings"
import { AdminQlearnSyncSettings } from "@/features/admin/components/admin-qlearn-sync-settings"

export const metadata: Metadata = {
	title: "Settings",
}

export default function AdminSettingsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Settings"
				description="Configure platform settings and schedule maintenance notices."
			/>
			<AdminEmailMfaSettings />
			<AdminNotarizationModulesSettings />
			<AdminCommerceModulesSettings />
			<AdminCommissionApplicationsModuleSettings />
			<AdminQlearnSyncSettings />
			<AdminMaintenanceSettings />
		</div>
	)
}
