/**
 * QUA-614. A sealed QSIGN act's `documentUrl` is the relative path
 * `/api/v1/quicksign/{projectId}/notarized-pdf`, which the registry's HTTP fetch (built for
 * DocOnChain's absolute pre-signed URLs) cannot follow. The Supreme Court upload therefore got no
 * bytes and recorded `missing_pdf`. The sealed package is a `file_objects` row, so it is read
 * straight from the file storage the seal wrote it to, never over HTTP.
 *
 * QSIGN_SC_PDFA_COPY_ENABLED: the seal may also store an unencrypted PDF/A-2b copy for the
 * Supreme Court (`sc_pdfa_file_object_id`). The SC sync prefers it and falls back to the user copy
 * (`notarized_file_object_id`) for packages sealed before it existed or when it failed. Either way
 * the bytes are checked for encryption: an encrypted PDF is never sent.
 */

import { pdfIsEncrypted } from "@/common/signing/pdf-encryption"

export type SealedQsignPackageRef = {
	signingProvider: string | null
	status: string
	notarizedFileObjectId: string | null
	scPdfaFileObjectId?: string | null
}

/** Which stored copy went (or would go) to the Supreme Court. */
export type SealedQsignPackageKind = "sc_pdfa" | "notarized_fallback"

export type SealedQsignPackageFile = { fileObjectId: string; kind: SealedQsignPackageKind }

export type SealedQsignPdf = {
	bytes: Buffer
	fileObjectId: string
	kind: SealedQsignPackageKind
	/** The bytes are password-encrypted. The caller must not send them to the Supreme Court. */
	encrypted: boolean
}

export const SC_ENCRYPTED_PDF_BLOCKED_MESSAGE =
	"Sealed copy is password-encrypted; Supreme Court copy (PDF/A) is missing. Rebuild the SC copy."

const PDF_MAGIC = "%PDF"

function sealedQsignProject(project: SealedQsignPackageRef | null | undefined): boolean {
	return Boolean(project && project.signingProvider === "qsign" && project.status === "completed")
}

/** The user/ENP copy's file object, or null when the project is not sealed QSIGN. */
export function sealedQsignPackageFileId(
	project: SealedQsignPackageRef | null | undefined
): string | null {
	if (!sealedQsignProject(project)) return null
	return project!.notarizedFileObjectId?.trim() || null
}

/** The file object the Supreme Court sync should send: the SC copy first, then the user copy. */
export function sealedQsignScFile(
	project: SealedQsignPackageRef | null | undefined
): SealedQsignPackageFile | null {
	if (!sealedQsignProject(project)) return null
	const sc = project!.scPdfaFileObjectId?.trim()
	if (sc) return { fileObjectId: sc, kind: "sc_pdfa" }
	const notarized = project!.notarizedFileObjectId?.trim()
	return notarized ? { fileObjectId: notarized, kind: "notarized_fallback" } : null
}

/**
 * The bytes for the Supreme Court, or null when the project is not a sealed QSIGN one, the read
 * fails, or the bytes are not a PDF. Never throws, like the DocOnChain fetch it sits beside, so one
 * unreadable package fails that act's upload and nothing else. An unreadable SC copy falls back to
 * the user copy.
 */
export async function loadSealedQsignPdfBytes(
	project: SealedQsignPackageRef | null | undefined,
	readStoredFile: (fileObjectId: string) => Promise<Buffer>,
	onError?: (message: string) => void
): Promise<SealedQsignPdf | null> {
	const first = sealedQsignScFile(project)
	if (!first) return null
	const candidates: SealedQsignPackageFile[] = [first]
	const notarized = sealedQsignPackageFileId(project)
	if (first.kind === "sc_pdfa" && notarized) {
		candidates.push({ fileObjectId: notarized, kind: "notarized_fallback" })
	}
	for (const candidate of candidates) {
		try {
			const bytes = await readStoredFile(candidate.fileObjectId)
			if (!bytes?.length || bytes.subarray(0, 4).toString("ascii") !== PDF_MAGIC) {
				onError?.(`${candidate.kind} copy is empty or not a PDF`)
				continue
			}
			return { bytes, ...candidate, encrypted: pdfIsEncrypted(bytes) }
		} catch (e) {
			onError?.(`${candidate.kind} copy: ${e instanceof Error ? e.message : String(e)}`)
		}
	}
	return null
}
