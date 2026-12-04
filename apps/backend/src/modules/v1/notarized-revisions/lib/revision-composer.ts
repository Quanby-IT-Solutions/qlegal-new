import { createHash } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, like } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import type {
	NotarizedRevisionPage,
	RevisionOverrides,
	RevisionTextOverlay,
	SealCardPosition,
} from "@repo/contracts"
import { fileObjects, registryActs } from "@repo/db/schema"
import {
	formatVerificationCode,
	notarialPageLayouts,
	NotarialRenderError,
	watermarkDraft,
	type SignatureToMerge,
	type TextOverlayBox,
} from "@repo/notarial-pdf"
import type { NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { db } from "@/common/database/database.client"
import { pdfLimits, withTimeout } from "@/common/signing/pdf-limits"
import { sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import type { FilesService } from "@/modules/v1/files/files.service"
import { liveNotarialRegistryId } from "@/modules/v1/qsign-document-access/lib/public-verification-record"
import type { QsignDocumentAccessRow } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import {
	composeQsignUnsignedPackage,
	loadNotaryCertificateSignatureInk,
	withNotaryCertificateInk,
	type UnsignedPackage,
} from "@/modules/v1/qsign-signing/qsign-notarize-package"
import { notarizedFooterNoteFor } from "@/modules/v1/qsign-signing/qsign-footer-note"
import { loadSealInk } from "@/modules/v1/qsign-signing/qsign-seal-ink"

import { applyCertificateOverrides } from "./certificate-overrides"
import { applyAffiantOverrides } from "./render-snapshot"
import type { LoadedSnapshot } from "./snapshot-backfill"

/**
 * T-015 §3.4: rebuild a corrected copy from the immutable original (`qs_original`) plus the
 * locked ceremony ink. Never writes to the database, never touches signing_document_fields
 * (signer ink is read-only here), and never signs with the ENP key.
 */

export type RevisionProject = {
	id: string
	title: string
	enpUserId: string
	documentFileObjectId: string
	signingMode: string | null
	appointmentId: string | null
}

export type RevisionBase = {
	project: RevisionProject
	access: QsignDocumentAccessRow
	snapshot: LoadedSnapshot
}

export type RevisionSources = {
	originalPdf: Uint8Array
	/** Ink only. */
	ink: SignatureToMerge[]
	/** Ink plus the filled text/date fields (for `includeTextFields`). */
	inkWithText: SignatureToMerge[]
	ceremonyNotaryInk: string | null
	liveNotarialRegistryId: string | null
	/** The JuanNotario footer note when the requesting client is tagged; absent otherwise. */
	footerNote?: readonly string[]
}

function unprocessable(message: string, code: string): never {
	throw new ORPCError("UNPROCESSABLE_CONTENT", { message, data: { code } })
}

/**
 * The certificate could not be drawn from the sealed snapshot (e.g. "Notary signature is
 * missing" when the snapshot has no signature image, or a layout overflow). That is a state of
 * the record, not a server fault: answer 422 with the renderer's message instead of a raw 500.
 */
export function revisionRenderErrorToOrpc(error: unknown): unknown {
	if (error instanceof NotarialRenderError) {
		return new ORPCError("UNPROCESSABLE_CONTENT", {
			message: error.message,
			data: { code: "CERTIFICATE_UNRENDERABLE" },
		})
	}
	return error
}

/** Signing scope of a sealed package: the meeting copy when the access row names one. */
export function revisionScope(base: Pick<RevisionBase, "access" | "project">) {
	return base.access.appointmentId && base.access.documentFileObjectId
		? ({
				kind: "meeting",
				appointmentId: base.access.appointmentId,
				documentFileObjectId: base.access.documentFileObjectId,
			} as const)
		: ({ kind: "quicksign", quicksignProjectId: base.project.id } as const)
}

/**
 * §5.3: the original must exist, be undeleted, hash to its recorded SHA-256 and pass the same
 * repair the seal used. Then the ink, the ceremony notary ink and the live NRID. All reads run
 * outside any write transaction.
 */
export async function loadRevisionSources(
	files: Pick<FilesService, "readStoredFileBuffer">,
	base: Pick<RevisionBase, "access" | "project">
): Promise<RevisionSources> {
	const [file] = await db
		.select({ deletedAt: fileObjects.deletedAt, sha256: fileObjects.sha256 })
		.from(fileObjects)
		.where(eq(fileObjects.id, base.project.documentFileObjectId))
		.limit(1)
	if (!file || file.deletedAt) {
		unprocessable("The original uploaded document is no longer available.", "ORIGINAL_UNAVAILABLE")
	}
	let stored: Buffer
	try {
		stored = await files.readStoredFileBuffer(base.project.documentFileObjectId)
	} catch {
		unprocessable("The original uploaded document could not be read.", "ORIGINAL_UNAVAILABLE")
	}
	if (!stored?.length || stored.subarray(0, 4).toString("ascii") !== "%PDF") {
		unprocessable("The original uploaded document is not a readable PDF.", "ORIGINAL_UNAVAILABLE")
	}
	const sha = createHash("sha256").update(stored).digest("hex")
	if (file.sha256 && sha.toLowerCase() !== file.sha256.toLowerCase()) {
		unprocessable(
			"The original uploaded document no longer matches its recorded fingerprint.",
			"ORIGINAL_INTEGRITY"
		)
	}
	let originalPdf: Uint8Array
	try {
		originalPdf = await sanitizePdfBytes(stored, "complete")
	} catch {
		unprocessable("The original uploaded document could not be prepared.", "ORIGINAL_UNAVAILABLE")
	}

	const scope = revisionScope(base)
	const documentFileObjectId = base.access.documentFileObjectId ?? base.project.documentFileObjectId
	return db.transaction(async tx => {
		const [ink, inkWithText, ceremonyNotaryInk, [act], footerNote] = await Promise.all([
			loadSealInk(tx, scope, base.project, { includeTextFields: false }),
			loadSealInk(tx, scope, base.project, { includeTextFields: true }),
			loadNotaryCertificateSignatureInk(tx, scope),
			tx
				.select({
					scExternalRef: registryActs.scExternalRef,
					scEnvironment: registryActs.scEnvironment,
				})
				.from(registryActs)
				.where(
					and(
						eq(registryActs.enpUserId, base.access.enpUserId),
						like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
					)
				)
				.orderBy(desc(registryActs.updatedAt))
				.limit(1),
			// A corrected copy keeps the JuanNotario footer note the sealed package printed.
			notarizedFooterNoteFor(tx, base.project.appointmentId ?? base.access.appointmentId),
		])
		return {
			originalPdf,
			ink,
			inkWithText,
			ceremonyNotaryInk,
			liveNotarialRegistryId: act
				? liveNotarialRegistryId(act.scExternalRef, act.scEnvironment)
				: null,
			...(footerNote ? { footerNote } : {}),
		}
	})
}

/**
 * The effective certificate input for a draft: snapshot → affiant corrections → certificate
 * details (T-015b; never the ENB entry) → NRID → ink.
 */
export function effectiveRenderInput(
	base: RevisionBase,
	sources: Pick<RevisionSources, "ceremonyNotaryInk" | "liveNotarialRegistryId">,
	overrides: RevisionOverrides
): NotarialRenderInput {
	let input = applyAffiantOverrides(base.snapshot.input, overrides.affiants)
	input = applyCertificateOverrides(input, overrides.certificate)
	if (sources.liveNotarialRegistryId) {
		input = { ...input, notarialRegistryId: sources.liveNotarialRegistryId }
	}
	return withNotaryCertificateInk(input, sources.ceremonyNotaryInk)
}

/** Whether a draft prints the filled text/date fields: the base's choice, or the admin's opt-in. */
export function revisionPrintsTextFields(base: RevisionBase, overrides: RevisionOverrides) {
	return base.snapshot.fieldTextRendered || overrides.includeTextFields === true
}

export function sealCardsByPage(
	cards: Record<string, SealCardPosition>
): Record<number, { x: number; y: number }> {
	return Object.fromEntries(Object.entries(cards).map(([page, card]) => [Number(page), card]))
}

export function overlayBoxes(overlays: readonly RevisionTextOverlay[]): TextOverlayBox[] {
	return overlays.map(overlay => ({ ...overlay, fontSize: overlay.fontSize ?? 10 }))
}

/** "Corrected copy · Revision 2 · issued 27 Nov 2026 · supersedes QS-ABCDE-FGHIJ" */
export function revisionNoticeText(input: {
	revisionNumber: number
	issuedAt: Date
	supersededCode: string
}): string {
	const date = new Intl.DateTimeFormat("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "Asia/Manila",
	}).format(input.issuedAt)
	return `Corrected copy · Revision ${input.revisionNumber} · issued ${date} · supersedes ${formatVerificationCode(input.supersededCode)}`
}

export type ComposeRevisionMode = "backdrop" | "preview" | "publish"

/**
 * Rebuild the package for a draft. `backdrop`: no content-page seal cards and no overlays (the
 * editor draws those as movable boxes), watermarked. `preview`: everything, watermarked.
 * `publish`: everything plus the revision notice, unwatermarked and unsigned (the caller seals).
 */
export async function composeRevision(input: {
	base: RevisionBase
	sources: RevisionSources
	overrides: RevisionOverrides
	mode: ComposeRevisionMode
	revisionNumber: number
	verificationCode?: string
	issuedAt?: Date
}): Promise<UnsignedPackage> {
	const { base, sources, overrides, mode } = input
	const renderInput = effectiveRenderInput(base, sources, overrides)
	const limits = pdfLimits()
	const budget = mode === "publish" ? limits.sealMs : Math.min(limits.sealMs, 60_000)
	const composed = await withTimeout(
		composeQsignUnsignedPackage({
			originalPdf: sources.originalPdf,
			preSanitized: true,
			signatures: revisionPrintsTextFields(base, overrides) ? sources.inkWithText : sources.ink,
			renderInput,
			layoutVersion: base.snapshot.layoutVersion,
			...(sources.footerNote?.length ? { footerNote: sources.footerNote } : {}),
			...(mode === "backdrop"
				? { includeSealCards: false }
				: {
						sealCards: sealCardsByPage(overrides.sealCards),
						textOverlays: overlayBoxes(overrides.textOverlays),
					}),
			...(mode === "publish"
				? {
						revisionNotice: revisionNoticeText({
							revisionNumber: input.revisionNumber,
							issuedAt: input.issuedAt ?? new Date(),
							supersededCode: base.access.verificationCode,
						}),
					}
				: {}),
			...(input.verificationCode ? { verificationCode: input.verificationCode } : {}),
		}),
		budget
	).catch((error: unknown) => {
		throw revisionRenderErrorToOrpc(error)
	})
	if (mode === "publish") return composed
	return { ...composed, bytes: await watermarkDraft(composed.bytes) }
}

/** Page geometry for the editor and the validator, from a composed package. */
export async function revisionPages(composed: UnsignedPackage): Promise<NotarizedRevisionPage[]> {
	const pdf = await PDFDocument.load(composed.bytes)
	const layouts = await notarialPageLayouts(pdf, {
		layoutVersion: composed.layoutVersion,
		totalPages: pdf.getPageCount(),
		certificatePages: composed.certificatePages,
	})
	return layouts.map(layout => ({
		page: layout.page,
		visualWidth: layout.visualWidth,
		visualHeight: layout.visualHeight,
		rotation: layout.rotation,
		isCertificate: layout.isCertificate,
		sealCardDefault: layout.sealCardDefault,
		sealCardMovable: layout.sealCardMovable,
	}))
}
