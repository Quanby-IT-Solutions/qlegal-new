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
	type SigningKey,
} from "@repo/signing"

import {
	notarialRenderInputFor,
	NOTARIO_COMPANY_NAME,
	NOTARIO_PRODUCT_NAME,
	type KycLogsSource,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import { certificateErrorToHttp } from "@/common/signing/enp-keystore"
import { pdfSanitizeToOrpc, sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import { encryptPdfWithOpenPassword } from "@/utils/encrypt-qsign-pdf"

import {
	NOTARY_CERTIFICATE_PURPOSE,
	readNotaryCertificateField,
} from "./qsign-notary-certificate-field"
import type { SigningTx } from "./qsign-signing.lock"

const NOTARY_REASON = `Notarized in ${NOTARIO_PRODUCT_NAME}`
const SEAL_REASON = `Platform seal by ${NOTARIO_COMPANY_NAME}`

/** Shown by the ceremony toast. The ENP ledger image was never saved. */
export const NOTARY_SIGNATURE_MISSING = "NOTARY_SIGNATURE_MISSING"
export const NOTARY_SIGNATURE_MISSING_MESSAGE = `Add your notary signature in your ENP profile before completing in ${NOTARIO_PRODUCT_NAME}.`

const notarySignatureLog = new Logger("QsignNotarizeSeal")
const encryptionLog = new Logger("QsignNotarizeEncryption")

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
}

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

	const openPassword = input.openPassword?.trim()
	if (openPassword) {
		const encrypted = await encryptForSigning(packageBytes, openPassword)
		if (encrypted) {
			try {
				const bytes = await signPackage(input, encrypted, { password: openPassword })
				return { bytes, frameSkips, verificationCode: code, encrypted: true }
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

	const bytes = await signPackage(input, packageBytes)
	return { bytes, frameSkips, verificationCode: code, encrypted: false }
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

/** ENP signature, then the platform seal when one is configured. */
async function signPackage(
	input: NotarizedPackageInput,
	pdf: Uint8Array,
	encryption?: { password: string }
): Promise<Uint8Array> {
	const enpSigned = await signPdfPades({
		pdf,
		signingKey: input.signingKey,
		certificate: input.certificate,
		reason: NOTARY_REASON,
		name: input.certificate.subjectCommonName ?? undefined,
		encryption,
	})

	if (!input.orgSeal) return enpSigned.bytes

	const sealKeystore = await input.orgSeal.load()
	try {
		const sealKey = await signingKeyForSeal(input.orgSeal)
		const sealed = await signPdfPades({
			pdf: enpSigned.bytes,
			signingKey: sealKey,
			certificate: sealKeystore.summary,
			reason: SEAL_REASON,
			name: NOTARIO_COMPANY_NAME,
			encryption,
		})
		return sealed.bytes
	} finally {
		releaseKeystore(sealKeystore)
	}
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
