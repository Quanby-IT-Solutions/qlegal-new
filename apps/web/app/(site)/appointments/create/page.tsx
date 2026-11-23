import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { CreatePageGuide } from "@/features/document-review/components/create-page-guide"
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
		<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden px-4 py-4 sm:px-5 lg:px-6">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<PageHeader
						title="Upload for client"
						titleClassName="text-xl font-bold sm:text-3xl"
						description="Upload your client’s documents, complete the details, and send a quote."
					/>
				</div>
				<CreatePageGuide kind="appointment" />
			</div>
			<SearchableSelectScope>
				<EnpUploadForClientDialog pageLayout />
			</SearchableSelectScope>
		</div>
	)
}
