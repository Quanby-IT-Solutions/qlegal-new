import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { PrincipalUploadDocumentForm } from "@/features/document-review/components/principal-upload-document-form"

export const metadata: Metadata = {
	title: "Upload a Document",
}

export default function UploadDocumentPage() {
	return (
		<div className="w-full space-y-6">
			<PageHeader
				title="Upload a Document"
				description="Upload your document for notarization. You do not need to choose a notary — certified lawyers on QLegal can review your upload and contact you when they are available."
			/>
			<PrincipalUploadDocumentForm />
		</div>
	)
}
