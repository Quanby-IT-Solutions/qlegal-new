import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { SecretaryUploadForClientDialog } from "@/features/secretary/components/secretary-upload-for-client-dialog"

export const metadata: Metadata = { title: "Upload for client" }
export default function CreateSecretaryRequestPage() {
	return (
		<div className="w-full space-y-6">
			<PageHeader
				title="Upload for client"
				titleClassName="text-xl font-bold sm:text-3xl"
				description="Attach your client’s documents and complete the request details for your assigned ENP."
			/>
			<SearchableSelectScope>
				<SecretaryUploadForClientDialog pageLayout />
			</SearchableSelectScope>
		</div>
	)
}
