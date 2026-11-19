import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EnpUploadForClientDialog } from "@/features/document-review/components/enp-upload-for-client-dialog"
import { ModuleMaintenancePage } from "@/features/platform-modules/components/module-maintenance-page"

export const metadata: Metadata = { title: "Upload for client" }
export default async function CreateAppointmentPage() {
	const bootstrap = await loadSessionBootstrap()
	if (bootstrap?.appointmentsModuleEnabled === false)
		return (
			<ModuleMaintenancePage
				moduleName="appointments"
				description="Appointments are currently undergoing maintenance."
			/>
		)
	return (
		<div className="w-full space-y-6">
			<PageHeader
				title="Upload for client"
				titleClassName="text-xl font-bold sm:text-3xl"
				description="Upload your client’s documents, complete the details, and send a quote."
			/>
			<SearchableSelectScope>
				<EnpUploadForClientDialog pageLayout />
			</SearchableSelectScope>
		</div>
	)
}
