import { HttpException, Logger, NotFoundException } from "@nestjs/common"
import { createHash } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, isNotNull, or } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import type { SigningScope } from "@repo/contracts"
import { signingDocumentFields } from "@repo/db/schema"
import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutVersionForClause,
	clauseKeyForAct,
	composeResolvedNotarizedPdf,
	describeFrameSkips,
	enpCommissionVerifyUrl,
	generateVerificationCode,
	juratSnapshotFromNotarialRenderInput,
	mergeSignatures,
	NotarialRenderError,
	renderNotarialCertificate,
	stampNotarialDocumentPages,
	type FrameSkipReport,
	type SignatureToMerge,
} from "@repo/notarial-pdf"
import type { NotarialRenderAct, NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"
import {
	CertificateError,
	EncryptedSealSource,
	keystoreSigningKey,
	PdfSanitizeError,
	releaseKeystore,
	sanitizePdfForSigning,
	signPdfPades,
	type CertificateSource,
	type CertificateSummary,
	type PadesArchiver,
	type PadesLevel,
	type SigningKey,
} from "@repo/signing"

import {
	notarialRenderInputFor,
	NOTARIO_ACCREDITED_FACILITY,
	NOTARIO_PRODUCT_NAME,
	type KycLogsSource,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import { certificateErrorToHttp } from "@/common/signing/enp-keystore"
import { StepTimeoutError, withTimeout } from "@/common/signing/pdf-limits"
import { convertPdfToPdfA, type PdfaConversion } from "@/common/signing/pdfa/convert-to-pdfa"
import { finalizePdfA } from "@/common/signing/pdfa/finalize-pdfa"
import { pdfSanitizeToOrpc, sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import { encryptPdfWithOpenPassword } from "@/utils/encrypt-qsign-pdf"

import {
	NOTARY_CERTIFICATE_PURPOSE,
	readNotaryCertificateField,
} from "./qsign-notary-certificate-field"
import { runSealStage } from "./qsign-seal-stage"
import type { SigningTx } from "./qsign-signing.lock"

const NOTARY_REASON = `Notarized in ${NOTARIO_PRODUCT_NAME}`
const SEAL_REASON = `Platform seal by ${NOTARIO_ACCREDITED_FACILITY}`

/** Shown by the ceremony toast. The ENP ledger image was never saved. */
export const NOTARY_SIGNATURE_MISSING = "NOTARY_SIGNATURE_MISSING"
export const NOTARY_SIGNATURE_MISSING_MESSAGE = `Add your notary signature in your ENP profile before completing in ${NOTARIO_PRODUCT_NAME}.`

const notarySignatureLog = new Logger("QsignNotarizeSeal")
const encryptionLog = new Logger("QsignNotarizeEncryption")
const scCopyLog = new Logger("QsignNotarizeScCopy")

/**
 * Refuse before any PDF is merged, rendered, or signed.
 * A missing ledger image used to escape as an unlogged 500 from the certificate embedder.
 */
export function assertEnpLedgerSignature(image: string | null | undefined): void {
	const value = image?.trim() ?? ""
	if (
		value.startsWith("data:image/png") ||
		value.startsWith("data:image/jpeg") ||
		value.startsWith("data:image/jpg")
	) {
		return
	}
	notarySignatureLog.warn(
		`Refusing notarization before compose: ${NOTARY_SIGNATURE_MISSING}. The ENP ledger signature image is missing.`
	)
	throw new ORPCError("UNPROCESSABLE_CONTENT", {
		message: NOTARY_SIGNATURE_MISSING_MESSAGE,
		data: { code: NOTARY_SIGNATURE_MISSING },
	})
}

export type NotarizedPackageInput = {
	originalPdf: Uint8Array
	signatures: SignatureToMerge[]
	renderInput: NotarialRenderInput
	signingKey: SigningKey
	certificate: CertificateSummary
	/** Present only when ORG_SEAL_SOURCE is configured. Never a persisted key. */
	orgSeal: CertificateSource | null
	/**
	 * Layout of the certificate page being appended. Defaults to the current
	 * version for the act (v11 for a jurat, v10 for the other acts). An
	 * in-flight notary field placed on v9 or v10 passes that number so the ink
	 * uses the slot the field already sits on.
	 */
	layoutVersion?: number
	/**
	 * `originalPdf` already went through the repair step (the seal does it before the transaction
	 * opens). Repairing is deterministic, so skipping it here changes nothing but the time spent.
	 */
	preSanitized?: boolean
	/**
	 * The document's open password (QSIGN_ENCRYPT_NOTARIZED_PDF). When set, the stamped
	 * package is sanitized, encrypted with qpdf (AES-256) and only then signed by the ENP
	 * and the platform seal. Absent: signed unencrypted, exactly as before.
	 */
	openPassword?: string | null
	/**
	 * Raises the signed package towards PAdES B-LTA: a timestamp on each
	 * signature, then the certificate chain, the CRL and a document timestamp.
	 *
	 * Absent, or returning an archiver with no authority configured, leaves the
	 * package at B-B — the signing time is the server clock, which is what every
	 * package sealed before this existed carries. The level actually reached is
	 * read back off the archiver and recorded; it is never assumed from the fact
	 * one was supplied.
	 *
	 * A factory rather than an instance because an archiver counts what it
	 * attempted, and the encrypted path may sign twice: once encrypted, then —
	 * if the encrypted file is structurally refused — again without a password.
	 * The second attempt needs its own counters, and an `encrypted: false`
	 * archiver, or it would both double-count and skip the validation store the
	 * unencrypted fallback can actually carry.
	 */
	ltv?: ((options: { encrypted: boolean; pdfa?: boolean }) => PadesArchiver) | null
	/**
	 * QSIGN_SC_PDFA_COPY_ENABLED. After the user copy is signed, also build the Supreme Court
	 * copy from the same unencrypted stamped bytes: Ghostscript, repair, finalize as PDF/A-2b,
	 * then a separate ENP and platform signature with a fresh archiver, never encrypted. Absent:
	 * composed and signed exactly as before, and no SC copy.
	 */
	scCopy?: ScCopyOptions | null
}

/** How the Supreme Court PDF/A copy is built inside the seal. */
export type ScCopyOptions = {
	/**
	 * Wall-clock time (ms since epoch) the SC step must finish by. The seal sets it inside its own
	 * cap with room left to store both copies, so the SC step is abandoned before the seal times out.
	 */
	deadlineAt: number
	/** Longest the SC step may run (QSIGN_SC_PDFA_TIMEOUT_MS). */
	timeoutMs: number
	/** Ghostscript conversion. Injected by tests; defaults to `convertPdfToPdfA`. */
	convert?: (pdf: Uint8Array, options: { timeoutMs: number }) => Promise<PdfaConversion>
}

/**
 * The Supreme Court copy's outcome. `failed` never fails the seal: the user copy is sealed
 * either way, and the reason is recorded on the project.
 */
export type ScCopyResult =
	| { status: "built"; bytes: Uint8Array; padesLevel: PadesLevel; padesNotes: string[] }
	| { status: "failed"; error: string }

/** Below this much time left, the SC step is not started at all. */
const SC_COPY_MIN_MS = 5_000

/**
 * Merge ink, append the FEAT-007 certificate, resolve it, then PAdES-sign.
 *
 * Order is fixed: images, certificate and seal card, (optional) encryption, ENP
 * signature, then the platform seal signature. A later visual edit would sit outside
 * the signed byte range, and encrypting after signing would invalidate both signatures.
 */
export async function composeQsignNotarizedPackage(
	input: NotarizedPackageInput
): Promise<Uint8Array> {
	return (await composeQsignNotarizedPackageWithReport(input)).bytes
}

/** The sealed package plus every frame part it went out without (QUA-630). */
export type ComposedQsignPackage = {
	bytes: Uint8Array
	frameSkips: FrameSkipReport[]
	/**
	 * The canonical code stamped into the QR, its link and the footer. The seal persists
	 * exactly this value, so `/verify/document/{code}` resolves to this package.
	 */
	verificationCode: string
	/** True when `bytes` is password-protected with `openPassword`. */
	encrypted?: boolean
	/**
	 * The Supreme Court PDF/A copy (QSIGN_SC_PDFA_COPY_ENABLED). Absent when the flag is off.
	 * Same verification code and visible content as `bytes`, signed separately, never encrypted.
	 */
	scCopy?: ScCopyResult
	/**
	 * The PAdES level this package actually reached, and why it is not higher.
	 *
	 * Always reported, never inferred from configuration: a deployment with a
	 * timestamp authority still emits B-B while that authority is down, and the
	 * `sealed` audit event records which it was.
	 */
	padesLevel: PadesLevel
	/** What the archiver skipped and why. Empty when nothing was skipped. */
	padesNotes: string[]
}

export async function composeQsignNotarizedPackageWithReport(
	input: NotarizedPackageInput
): Promise<ComposedQsignPackage> {
	assertEnpLedgerSignature(input.renderInput.enp.signatureImage)
	try {
		return await composeQsignNotarizedPackageBytes(input)
	} catch (error) {
		throw renderFailure(error)
	}
}

async function composeQsignNotarizedPackageBytes(
	input: NotarizedPackageInput
): Promise<ComposedQsignPackage> {
	// One shared repair for every file: the preview backdrop and the upload run the same step, so
	// the bytes merged, stamped and signed here are the bytes the signer placed fields on.
	const original = input.preSanitized
		? input.originalPdf
		: await sanitizePdfBytes(input.originalPdf, "complete")
	const merged = await mergeSignatures(original, input.signatures)
	const layoutVersion =
		input.layoutVersion ??
		certificateLayoutVersionForClause(clauseKeyForAct(input.renderInput.actType))
	const certificateBytes = await renderNotarialCertificate(input.renderInput, { layoutVersion })
	const appended = await appendCertificate(merged.bytes, certificateBytes)
	const layout = certificateLayout(
		layoutVersion,
		input.renderInput.affiants.length,
		clauseKeyForAct(input.renderInput.actType)
	)
	const code = generateVerificationCode()
	// Only v11 stamps the reference header and seal card on uploaded pages. A
	// v10 (or older) package renders exactly as it did at 4759584: the
	// registration frame and no stamped pages (QUA-562).
	const referenceFrame = layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION
	const resolved = await composeResolvedNotarizedPdf({
		merged: appended.bytes,
		snapshot: juratSnapshotFromNotarialRenderInput(input.renderInput),
		code,
		verifyBaseUrl: verifyBaseUrl(input.renderInput.verifyUrl),
		certificatePages: appended.certificatePages,
		layoutVersion: layout.version,
		signerCount: input.renderInput.affiants.length,
		notarialLayout: layoutKeyForAct(input.renderInput.actType),
		// v11 stamps the reference header and seal card after resolve, so the
		// signature covers them. v10 and older keep the registration frame.
		pageFrame: referenceFrame ? "qsign-reference" : "registration",
	})
	const stamped = referenceFrame
		? await stampReferenceFrame(resolved.bytes, {
				layoutVersion: layout.version,
				notary: {
					name: input.renderInput.enp.fullName,
					rollNumber: input.renderInput.enp.rollNumber,
				},
				// The card QR encodes the notary's commission status page, as the
				// reference card does (QUA-564).
				commissionUrl: enpCommissionVerifyUrl(
					input.renderInput.verifyUrl,
					input.renderInput.enp.commissionNumber,
					input.renderInput.enp.rollNumber
				),
				certificatePages: appended.certificatePages,
			})
		: { bytes: resolved.bytes, frameSkips: [] }
	const packageBytes = stamped.bytes
	const frameSkips = stamped.frameSkips

	// The user/ENP copy first, exactly as before the SC copy existed. Its failure fails the seal.
	const user = await signUserCopy(input, packageBytes)
	const result: ComposedQsignPackage = {
		bytes: user.bytes,
		frameSkips,
		verificationCode: code,
		encrypted: user.encrypted,
		padesLevel: user.padesLevel,
		padesNotes: user.padesNotes,
	}
	if (!input.scCopy) return result
	// Then the Supreme Court copy from the same unencrypted stamped bytes. Never throws.
	return { ...result, scCopy: await buildScCopy(input, packageBytes, input.scCopy) }
}

/** The user/ENP copy: encrypted when an open password is set and qpdf can, else plain. */
async function signUserCopy(
	input: NotarizedPackageInput,
	packageBytes: Uint8Array
): Promise<SignedPackage & { encrypted: boolean }> {
	const openPassword = input.openPassword?.trim()
	if (openPassword) {
		const encrypted = await encryptForSigning(packageBytes, openPassword)
		if (encrypted) {
			try {
				const signed = await signPackage(input, encrypted, { password: openPassword })
				return { ...signed, encrypted: true }
			} catch (error) {
				// Only a structural refusal of the encrypted file falls back; certificate,
				// key and keystore errors propagate exactly as they do unencrypted.
				if (!(error instanceof PdfSanitizeError)) throw error
				encryptionLog.warn(
					`Encrypted signing refused the package (${error.pdfCode}); sealing it without a PDF password.`
				)
			}
		}
	}

	const signed = await signPackage(input, packageBytes)
	return { ...signed, encrypted: false }
}

/**
 * The Supreme Court copy: Ghostscript on the unencrypted stamped bytes (it embeds every font and
 * writes the PDF/A-2 structure), the shared repair, PDF/A-2b finalize (XMP and Info in step, sRGB
 * OutputIntent, printable annotations, trailer /ID), then the ENP and platform signatures with the
 * PDF/A signing options and a fresh archiver. Never encrypted.
 *
 * Kept inside its own time budget and `deadlineAt`, and every failure, timeout included, is
 * returned rather than thrown: the user copy is already signed and must seal regardless.
 */
async function buildScCopy(
	input: NotarizedPackageInput,
	packageBytes: Uint8Array,
	options: ScCopyOptions
): Promise<ScCopyResult> {
	const budgetMs = Math.min(options.timeoutMs, options.deadlineAt - Date.now())
	if (budgetMs < SC_COPY_MIN_MS) {
		return scCopyFailed("not enough time left in the seal to build the Supreme Court copy")
	}
	const convert = options.convert ?? convertPdfToPdfA
	try {
		return await withTimeout(
			(async (): Promise<ScCopyResult> => {
				const converted = await convert(packageBytes, { timeoutMs: budgetMs })
				if (!converted.ok) return scCopyFailed(`PDF/A conversion failed: ${converted.reason}`)
				const repaired = await sanitizePdfBytes(converted.bytes, "complete")
				const signed = await signPackage(input, await finalizePdfA(repaired), undefined, true)
				return {
					status: "built",
					bytes: signed.bytes,
					padesLevel: signed.padesLevel,
					padesNotes: signed.padesNotes,
				}
			})(),
			budgetMs
		)
	} catch (error) {
		if (error instanceof StepTimeoutError) {
			return scCopyFailed(`timed out after ${budgetMs} ms`)
		}
		const message = error instanceof Error ? error.message : String(error)
		return scCopyFailed(message)
	}
}

function scCopyFailed(reason: string): ScCopyResult {
	const error = reason.slice(0, 500)
	scCopyLog.warn(`Supreme Court PDF/A copy not built: ${error}`)
	return { status: "failed", error }
}

/**
 * Sanitize (the encrypted path skips it at signing time), then encrypt with qpdf. Null
 * when the host cannot encrypt (qpdf missing or failing): the package is then sealed
 * without a PDF password rather than not sealed at all, and the reason is logged.
 */
async function encryptForSigning(
	packageBytes: Uint8Array,
	openPassword: string
): Promise<Uint8Array | null> {
	const sanitized = await sanitizePdfForSigning(packageBytes)
	try {
		return new Uint8Array(await encryptPdfWithOpenPassword(sanitized.bytes, openPassword))
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		encryptionLog.warn(`PDF encryption skipped: ${message.slice(0, 200)}`)
		return null
	}
}

/**
 * ENP signature, then the platform seal when one is configured, then the
 * long-term validation data.
 *
 * Each signature is timestamped immediately after it is made and before the
 * next one, which is the only order that works: a signature timestamp rewrites
 * the `/Contents` of its own signature, and the platform seal covers those
 * bytes. Timestamping the ENP signature after the seal existed would therefore
 * break the seal. The rewrite is padded to the identical length, so doing it in
 * this order moves nothing.
 *
 * The chain PEMs handed to `archive` are the ones the signing keys carry, so
 * the embedded material describes the certificates that actually signed rather
 * than whatever the deployment currently holds.
 */
async function signPackage(
	input: NotarizedPackageInput,
	pdf: Uint8Array,
	encryption?: { password: string },
	pdfa = false
): Promise<SignedPackage> {
	const ltv =
		input.ltv?.(pdfa ? { encrypted: false, pdfa } : { encrypted: Boolean(encryption) }) ?? null
	const enpSigned = await runSealStage("enp-signature", () =>
		signPdfPades({
			pdf,
			signingKey: input.signingKey,
			certificate: input.certificate,
			reason: NOTARY_REASON,
			name: input.certificate.subjectCommonName ?? undefined,
			encryption,
			...(pdfa ? { pdfa } : {}),
		})
	)

	let bytes = await applyLtvStep(ltv, enpSigned.bytes, "signature timestamp", archiver =>
		archiver.timestampSignature(enpSigned.bytes)
	)
	const certificatePems = [input.signingKey.certificatePem, ...input.signingKey.chainPem]

	if (input.orgSeal) {
		const sealKeystore = await runSealStage("seal-material", () => input.orgSeal!.load())
		try {
			const sealKey = await runSealStage("seal-material", () => signingKeyForSeal(input.orgSeal!))
			const sealed = await runSealStage("platform-signature", () =>
				signPdfPades({
					pdf: bytes,
					signingKey: sealKey,
					certificate: sealKeystore.summary,
					reason: SEAL_REASON,
					// Matches the seal certificate's CN. The /Name entry is only a
					// label — a verifier reads the certificate subject — so the two
					// must not disagree about who sealed the document.
					name: NOTARIO_ACCREDITED_FACILITY,
					encryption,
					...(pdfa ? { pdfa } : {}),
				})
			)
			bytes = await applyLtvStep(ltv, sealed.bytes, "signature timestamp", archiver =>
				archiver.timestampSignature(sealed.bytes)
			)
			certificatePems.push(sealKey.certificatePem, ...sealKey.chainPem)
		} finally {
			releaseKeystore(sealKeystore)
		}
	}

	if (!ltv) return { bytes, padesLevel: "B-B", padesNotes: [] }

	const archived = await applyLtvStep(ltv, bytes, "validation material", archiver =>
		archiver.archive(bytes, { certificatePems })
	)
	return { bytes: archived, padesLevel: ltv.level, padesNotes: [...ltv.notes] }
}

/**
 * A timestamp, DSS, or document-timestamp failure keeps the bytes from the
 * previous step when the policy is `proceed`. The ENP and platform signatures
 * are not optional; these are. `refuse` lets the error out so the signing
 * transaction rolls back.
 */
async function applyLtvStep(
	ltv: PadesArchiver | null,
	pdf: Uint8Array,
	step: string,
	run: (archiver: PadesArchiver) => Promise<Uint8Array>
): Promise<Uint8Array> {
	if (!ltv) return pdf
	try {
		return await run(ltv)
	} catch (error) {
		if (ltv.refuses) throw error
		ltv.noteStepFailure(step, error)
		return pdf
	}
}

/** The signed bytes plus the PAdES level that attempt reached. */
type SignedPackage = {
	bytes: Uint8Array
	padesLevel: PadesLevel
	padesNotes: string[]
}

/**
 * The encrypted organization seal keeps its private key inside `sign`.
 * A PKCS#12 seal reloads the source on every signature. Neither path stores
 * the key.
 */
async function signingKeyForSeal(source: CertificateSource): Promise<SigningKey> {
	if (source instanceof EncryptedSealSource) return source.signingKey
	return keystoreSigningKey(source)
}

export function sha256Hex(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

export async function loadCeremonySignatures(
	tx: SigningTx,
	scope: SigningScope
): Promise<SignatureToMerge[]> {
	const rows = await tx
		.select({
			id: signingDocumentFields.id,
			role: signingDocumentFields.role,
			type: signingDocumentFields.type,
			purpose: signingDocumentFields.purpose,
			page: signingDocumentFields.page,
			x: signingDocumentFields.x,
			y: signingDocumentFields.y,
			width: signingDocumentFields.width,
			height: signingDocumentFields.height,
			rotation: signingDocumentFields.rotation,
			signatureValue: signingDocumentFields.signatureValue,
			signatureType: signingDocumentFields.signatureType,
		})
		.from(signingDocumentFields)
		.where(signedFieldFilter(scope))

	const signatures: SignatureToMerge[] = []
	for (const field of rows) {
		// Locked certificate slot ink is painted by the certificate resolver.
		// Hand-placed notary marks on content pages still merge like other ink.
		if (field.purpose === NOTARY_CERTIFICATE_PURPOSE) continue
		if (field.type !== "signature" && field.type !== "initials") continue
		if (!field.signatureValue || !field.signatureType) continue
		signatures.push({
			id: field.id,
			signatureValue: field.signatureValue,
			signatureType: field.signatureType,
			x: field.x,
			y: field.y,
			width: field.width,
			height: field.height,
			pageNumber: field.page,
			rotation: fieldRotation(field.rotation),
		})
	}
	return signatures
}

/**
 * Ink the ENP applied on the locked certificate signature field during the
 * ceremony. Preferred over the profile ledger image when sealing so the
 * finished certificate shows what was just signed.
 */
export async function loadNotaryCertificateSignatureInk(
	tx: SigningTx,
	scope: SigningScope
): Promise<string | null> {
	const [row] = await tx
		.select({
			signatureValue: signingDocumentFields.signatureValue,
		})
		.from(signingDocumentFields)
		.where(
			and(
				signedFieldFilter(scope),
				eq(signingDocumentFields.purpose, NOTARY_CERTIFICATE_PURPOSE),
				eq(signingDocumentFields.role, "notary"),
				eq(signingDocumentFields.type, "signature")
			)
		)
		.orderBy(asc(signingDocumentFields.createdAt), asc(signingDocumentFields.id))
		.limit(1)
	const value = row?.signatureValue?.trim() ?? ""
	if (
		value.startsWith("data:image/png") ||
		value.startsWith("data:image/jpeg") ||
		value.startsWith("data:image/jpg")
	) {
		return value
	}
	return null
}

/**
 * The locked certificate slot, signed or not.
 *
 * Placement stores it before anyone signs. The seal uses its rectangle to
 * pick v9 or the current layout, so the query cannot require ink.
 */
export async function loadNotaryCertificateFieldGeometry(
	tx: SigningTx,
	scope: SigningScope
): Promise<{ x: number; y: number; width: number; height: number } | null> {
	const scopeMatch =
		scope.kind === "quicksign"
			? eq(signingDocumentFields.quicksignProjectId, scope.quicksignProjectId)
			: and(
					eq(signingDocumentFields.appointmentId, scope.appointmentId),
					eq(signingDocumentFields.documentFileObjectId, scope.documentFileObjectId)
				)
	return readNotaryCertificateField(tx, scopeMatch!)
}

/** Prefer ceremony locked-field ink; fall back to the ENP profile ledger image. */
export function withNotaryCertificateInk(
	renderInput: NotarialRenderInput,
	ceremonyInk: string | null
): NotarialRenderInput {
	if (!ceremonyInk) return renderInput
	return {
		...renderInput,
		enp: {
			...renderInput.enp,
			signatureImage: ceremonyInk,
		},
	}
}

export async function loadNotarialRenderInput(
	scope: SigningScope,
	projectId: string,
	notarizedAt: Date,
	kycLogs?: KycLogsSource,
	/** The seal's signing transaction, so the lookup sees the act reserved inside it. */
	tx?: SigningTx
): Promise<NotarialRenderInput> {
	try {
		const ref =
			scope.kind === "quicksign"
				? ({ kind: "quicksign", projectId } as const)
				: ({
						kind: "meeting",
						appointmentId: scope.appointmentId,
						documentFileObjectId: scope.documentFileObjectId,
					} as const)
		return await notarialRenderInputFor(ref, { notarizedAt, kycLogs, executor: tx })
	} catch (error) {
		throw renderFailure(error)
	}
}

function signedFieldFilter(scope: SigningScope) {
	const scopeMatch =
		scope.kind === "quicksign"
			? eq(signingDocumentFields.quicksignProjectId, scope.quicksignProjectId)
			: and(
					eq(signingDocumentFields.appointmentId, scope.appointmentId),
					eq(signingDocumentFields.documentFileObjectId, scope.documentFileObjectId)
				)
	return and(
		scopeMatch,
		or(isNotNull(signingDocumentFields.signedAt), isNotNull(signingDocumentFields.signatureValue))
	)!
}

function fieldRotation(rotation: number): 0 | 90 | 180 | 270 {
	if (rotation === 90 || rotation === 180 || rotation === 270) return rotation
	return 0
}

async function stampReferenceFrame(
	bytes: Uint8Array,
	input: {
		layoutVersion: number
		notary: { name: string; rollNumber: string }
		commissionUrl: string
		certificatePages: number
	}
): Promise<{ bytes: Uint8Array; frameSkips: FrameSkipReport[] }> {
	const pdf = await PDFDocument.load(bytes)
	const skips = await stampNotarialDocumentPages(pdf, {
		...input,
		totalPages: pdf.getPageCount(),
	})
	// Still logged for the server, and now also returned so the ENP is told (QUA-630).
	for (const skip of skips) {
		notarySignatureLog.warn(`Page ${skip.pageNumber} ${skip.part} skipped: ${skip.reason}`)
	}
	return {
		bytes: await pdf.save({ useObjectStreams: false }),
		frameSkips: describeFrameSkips(skips),
	}
}

async function appendCertificate(
	merged: Uint8Array,
	certificate: Uint8Array
): Promise<{ bytes: Uint8Array; certificatePages: number }> {
	const document = await PDFDocument.load(merged)
	const extra = await PDFDocument.load(certificate)
	const certificatePages = extra.getPageCount()
	if (certificatePages < 1) {
		throw new ORPCError("UNPROCESSABLE_CONTENT", {
			message: `${NOTARIO_PRODUCT_NAME} could not render the notarial certificate.`,
		})
	}
	const pages = await document.copyPages(extra, extra.getPageIndices())
	for (const page of pages) document.addPage(page)
	const bytes = await document.save({ useObjectStreams: false })
	return { bytes, certificatePages }
}

function verifyBaseUrl(verifyUrl: string): string {
	const url = new URL(verifyUrl)
	url.search = ""
	url.hash = ""
	return url.toString().replace(/\/$/, "")
}

function layoutKeyForAct(act: NotarialRenderAct): string {
	switch (act) {
		case "ACKNOWLEDGMENT":
			return "CONTRACT_ACKNOWLEDGMENT"
		case "OATH":
			return "OATH_AFFIRMATION"
		case "SIGNATURE_WITNESSING":
			return "SIGNATURE_WITNESSING"
		default:
			return "AFFIDAVIT_JURAT"
	}
}

function renderFailure(error: unknown): unknown {
	if (error instanceof ORPCError) return error
	if (error instanceof NotFoundException) {
		return new ORPCError("NOT_FOUND", { message: "Notarial document not found." })
	}
	if (error instanceof HttpException) {
		const status = error.getStatus()
		const message = httpMessage(error)
		if (status === 422) return new ORPCError("UNPROCESSABLE_CONTENT", { message })
		if (status === 404) return new ORPCError("NOT_FOUND", { message })
		return new ORPCError("BAD_REQUEST", { message })
	}
	if (error instanceof NotarialRenderError) {
		return new ORPCError("UNPROCESSABLE_CONTENT", {
			message: `${NOTARIO_PRODUCT_NAME} could not render the notarial certificate. ${error.message}`,
		})
	}
	if (error instanceof PdfSanitizeError) return pdfSanitizeToOrpc(error)
	if (error instanceof CertificateError) {
		return renderFailure(certificateErrorToHttp(error))
	}
	return error
}

function httpMessage(error: HttpException): string {
	const body = error.getResponse()
	if (typeof body === "string") return body
	if (body && typeof body === "object" && "message" in body) {
		const message = (body as { message?: unknown }).message
		if (typeof message === "string") return message
	}
	return `${NOTARIO_PRODUCT_NAME} could not render the notarial certificate.`
}
