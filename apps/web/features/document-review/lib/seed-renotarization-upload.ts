import type { RenotarizationHandoffSibling } from "@/features/registry/lib/renotarization-handoff"

import type { UploadedDocument } from "../components/documents-upload-step"

export type RenotarizationReuploadResult = {
	docs: UploadedDocument[]
	remarksByFileObjectId: Record<string, string>
	failedCount: number
}

function filenameForSibling(sibling: RenotarizationHandoffSibling): string {
	const title = sibling.documentTitle.trim() || sibling.entryNumber
	return title.toLowerCase().endsWith(".pdf") ? title : `${title}.pdf`
}

/**
 * Downloads each sibling PDF and re-uploads as a fresh ENP-for-client file so
 * `assertFreshEnpUploadsForClient` accepts the new review.
 */
export async function reuploadRenotarizationSiblingFiles(args: {
	siblings: readonly RenotarizationHandoffSibling[]
	fetchBlob: (fileObjectId: string) => Promise<Blob>
	uploadFile: (file: File) => Promise<{ fileObjectId: string }>
}): Promise<RenotarizationReuploadResult> {
	const docs: UploadedDocument[] = []
	const remarksByFileObjectId: Record<string, string> = {}
	let failedCount = 0

	for (const sibling of args.siblings) {
		const sourceId = sibling.documentFileObjectId?.trim()
		if (!sourceId) {
			failedCount += 1
			continue
		}
		try {
			const blob = await args.fetchBlob(sourceId)
			const filename = filenameForSibling(sibling)
			const mimeType =
				blob.type && blob.type !== "application/octet-stream"
					? blob.type
					: "application/pdf"
			const file = new File([blob], filename, { type: mimeType })
			const uploaded = await args.uploadFile(file)
			docs.push({
				fileObjectId: uploaded.fileObjectId,
				displayName: filename,
				sizeBytes: file.size,
				mimeType: file.type || "application/pdf",
			})
			remarksByFileObjectId[uploaded.fileObjectId] = sibling.feeRemarks
		} catch {
			failedCount += 1
		}
	}

	return { docs, remarksByFileObjectId, failedCount }
}
