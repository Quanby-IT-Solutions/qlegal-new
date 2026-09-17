import { env } from "@/env"

import type { EnterpriseApplicationDocumentType } from "@repo/contracts"

export const ENTERPRISE_APPLICATION_DOC_MAX_BYTES = 8 * 1024 * 1024

export function validateEnterpriseApplicationPdf(file: File): string | null {
	const mime = (file.type || "").toLowerCase()
	const isPdf = mime === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
	if (!isPdf) return "Only PDF files are accepted."
	if (file.size <= 0) return "File is empty."
	if (file.size > ENTERPRISE_APPLICATION_DOC_MAX_BYTES) {
		return "Each PDF must be 8MB or smaller."
	}
	return null
}

export async function uploadEnterpriseApplicationDocument(args: {
	documentType: EnterpriseApplicationDocumentType
	file: File
}): Promise<{
	stagingId: string
	documentType: EnterpriseApplicationDocumentType
	fileName: string
	mimeType: string
	sizeBytes: number
}> {
	const validationError = validateEnterpriseApplicationPdf(args.file)
	if (validationError) throw new Error(validationError)

	const form = new FormData()
	form.append("file", args.file)
	form.append("documentType", args.documentType)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/enterprise-applications/documents`, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		let message = "Document upload failed"
		try {
			const data = (await res.json()) as { message?: string }
			if (data.message) message = data.message
		} catch {
			/* ignore */
		}
		throw new Error(message)
	}

	return (await res.json()) as {
		stagingId: string
		documentType: EnterpriseApplicationDocumentType
		fileName: string
		mimeType: string
		sizeBytes: number
	}
}
