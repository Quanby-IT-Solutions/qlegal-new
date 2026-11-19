/**
 * QUA-614. A sealed QSIGN act's `documentUrl` is the relative path
 * `/api/v1/quicksign/{projectId}/notarized-pdf`, which the registry's HTTP fetch (built for
 * DocOnChain's absolute pre-signed URLs) cannot follow. The Supreme Court upload therefore got no
 * bytes and recorded `missing_pdf`. The sealed package is a `file_objects` row, so it is read
 * straight from the file storage the seal wrote it to, never over HTTP.
 */

export type SealedQsignPackageRef = {
	signingProvider: string | null
	status: string
	notarizedFileObjectId: string | null
}

const PDF_MAGIC = "%PDF"

/**
 * Recorded as the act's SC upload error when the sealed QSIGN package is password-encrypted
 * (sealed with the retired QSIGN_ENCRYPT_NOTARIZED_PDF). Such a file is never sent to the
 * Supreme Court; new seals have no open password, so this only concerns older packages.
 */
export const SC_ENCRYPTED_PDF_BLOCKED_MESSAGE =
	"The sealed PDF is password-encrypted (sealed before PDF passwords were removed), so it was not sent to the Supreme Court."

/** The file object holding a sealed QSIGN package, or null when the project is not sealed QSIGN. */
export function sealedQsignPackageFileId(
	project: SealedQsignPackageRef | null | undefined
): string | null {
	if (!project || project.signingProvider !== "qsign" || project.status !== "completed") return null
	return project.notarizedFileObjectId?.trim() || null
}

/**
 * Sealed package bytes, or null when the project is not a sealed QSIGN one, the read fails, or the
 * bytes are not a PDF. Never throws, like the DocOnChain fetch it sits beside, so one unreadable
 * package fails that act's upload and nothing else.
 */
export async function loadSealedQsignPdfBytes(
	project: SealedQsignPackageRef | null | undefined,
	readStoredFile: (fileObjectId: string) => Promise<Buffer>,
	onError?: (message: string) => void
): Promise<Buffer | null> {
	const fileId = sealedQsignPackageFileId(project)
	if (!fileId) return null
	try {
		const bytes = await readStoredFile(fileId)
		if (!bytes?.length || bytes.subarray(0, 4).toString("ascii") !== PDF_MAGIC) {
			onError?.("sealed package is empty or not a PDF")
			return null
		}
		return bytes
	} catch (e) {
		onError?.(e instanceof Error ? e.message : String(e))
		return null
	}
}
