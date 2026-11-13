"use client"

import { useState } from "react"

import { UploadDocumentDialog } from "@/features/document-review/components/upload-document-dialog"

export function RmsUploadHandoff({ token }: { token: string }) {
	const [open, setOpen] = useState(true)
	return (
		<>
			<UploadDocumentDialog
				open={open}
				onOpenChange={setOpen}
				rmsHandoffToken={token}
				lockedPurpose="notarization"
			/>
			{!open && (
				<button type="button" className="text-primary underline" onClick={() => setOpen(true)}>
					Continue RMS document upload
				</button>
			)}
		</>
	)
}
