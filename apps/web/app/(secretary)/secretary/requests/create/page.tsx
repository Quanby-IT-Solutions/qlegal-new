import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { CreatePageGuide } from "@/features/document-review/components/create-page-guide"
import { SecretaryUploadForClientDialog } from "@/features/secretary/components/secretary-upload-for-client-dialog"

export const metadata: Metadata = { title: "Upload for client" }
export default function CreateSecretaryRequestPage() {
	return (
		<div className="w-full space-y-6">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<PageHeader
						title="Upload for client"
						titleClassName="text-xl font-bold sm:text-3xl"
						description="Attach your client’s documents and complete the request details for your assigned ENP."
					/>
				</div>
				<CreatePageGuide kind="secretary" />
			</div>
			<SearchableSelectScope>
				<SecretaryUploadForClientDialog pageLayout />
			</SearchableSelectScope>
		</div>
	)
}
