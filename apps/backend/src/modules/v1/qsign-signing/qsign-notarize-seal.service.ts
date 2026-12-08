import { Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, isNull, like, sql } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import {
	enpProfiles,
	qsignRenderSnapshots,
	quicksignProjects,
	registryActs,
	signingAuditEvents,
} from "@repo/db/schema"
import { clauseKeyForRenderInput, type FrameSkipReport } from "@repo/notarial-pdf"
import { certificateTextFieldsRequired } from "@repo/qsign-contracts/jurat-layout"
import {
	PdfSanitizeError,
	type CertificateSource,
	type PadesLevel,
	type TrustAnchorStore,
} from "@repo/signing"

import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import {
	NOTARIO_PRODUCT_NAME,
	prefetchKycLogsForRender,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import { PadesLtvService } from "@/common/signing/pades-ltv.service"
import { pdfLimits, withTimeout } from "@/common/signing/pdf-limits"
import { isQsignPdfaEnabled } from "@/common/signing/pdfa/pdfa-flag"
import { sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import { notarialAnchorsConfigured } from "@/common/signing/signing-host.config"
import { ORG_SEAL_SOURCE, TRUST_ANCHORS } from "@/common/signing/signing.tokens"
import { assertCtcCertificationAllowed } from "@/modules/v1/document-review-requests/lib/ctc-certification"
import { FilesService } from "@/modules/v1/files/files.service"
import { renderSnapshotValues } from "@/modules/v1/notarized-revisions/lib/render-snapshot"
import { createQsignDocumentAccess } from "@/modules/v1/qsign-document-access/lib/create-qsign-document-access"
import { isCtcQuicksignProject } from "@/modules/v1/qsign-signing/qsign-ctc-fields"
import { completeRegistryActsForSealedQsignProject } from "@/modules/v1/registry/lib/complete-registry-act-on-qsign-seal"
import { reserveEnbEntriesForPaidQuote } from "@/modules/v1/registry/lib/reserve-enb-on-quote-paid"

import { assertQuicksignCeremonyScopeOpen } from "./qsign-ceremony-scope"
import { footerNoteAppointmentId, notarizedFooterNoteFor } from "./qsign-footer-note"
import {
	assertEnpLedgerSignature,
	certificateTextFieldsMessage,
	composeQsignNotarizedPackageWithReport,
	loadNotarialRenderInput,
	loadNotaryCertificateFieldGeometry,
	loadNotaryCertificateSignatureInk,
	loadNotaryTextFields,
	pdfPageCount,
	sha256Hex,
	withNotaryCertificateInk,
	type ComposedQsignPackage,
	type NotarizedPackageInput,
	type PdfaOutcome,
} from "./qsign-notarize-package"
import { certificateLayoutVersionForNotaryField } from "./qsign-notary-certificate-field"
import { sealFailure } from "./qsign-seal-failure"
import { loadSealInk } from "./qsign-seal-ink"
import { handoffEnpNotarization, type HeldEnpKeystore } from "./qsign-signing.enp"
import { readCeremonyLink, type SigningTx } from "./qsign-signing.lock"
import type {
	EnpHandoffContext,
	EnpHandoffPrepared,
	EnpHandoffResult,
	QsignEnpHandoff,
} from "./qsign-signing.ports"

/** Same refusal Qsign uses when the trust store has no anchors. */
const ANCHORS_UNSET_MESSAGE =
	"No trusted certificate authorities are configured for this deployment, so certificate trust cannot be verified."

const ALREADY_NOTARIZED_MESSAGE = "This document is already notarized in Notario.PH by Qlegal."

type ProjectSealRow = {
	id: string
	enpUserId: string
	documentFileObjectId: string
	title: string
	status: string
	signingProvider: string | null
	signingMode: string | null
	notarizedFileObjectId: string | null
	sealedAt: Date | null
	appointmentId: string | null
}

type PackageBuilder = {
	prepare?(scope: SigningScope): Promise<EnpHandoffPrepared | undefined>
	compose(input: {
		tx: SigningTx
		ctx: EnpHandoffContext
		project: ProjectSealRow
		material: HeldEnpKeystore
		orgSeal: CertificateSource | null
	}): Promise<ComposedQsignPackage>
}

/**
 * Time kept free at the end of the seal cap after the PDF/A conversion, for signing, storing and
 * linking the package. The conversion falls back to the plain package before this point.
 */
const PDFA_RESERVE_MS = 30_000

let notarizeGap: (() => Promise<void>) | null = null
let notarizeUploadGap: (() => Promise<void>) | null = null

/** Test-only delay while the signing transaction still holds the parent lock. */
export function setNotarizeSealGapForTest(gap: (() => Promise<void>) | null) {
	if (process.env.NODE_ENV !== "test") {
		throw new Error("Notarize seal gaps are only available when NODE_ENV is test")
	}
	notarizeGap = gap
}

/** Test-only crash after the sealed file row is inserted and before commit. */
export function setNotarizeUploadGapForTest(gap: (() => Promise<void>) | null) {
	if (process.env.NODE_ENV !== "test") {
		throw new Error("Notarize seal gaps are only available when NODE_ENV is test")
	}
	notarizeUploadGap = gap
}

@Injectable()
export class QsignNotarizedPackageBuilder implements PackageBuilder {
	constructor(
		private readonly files: FilesService,
		@Optional() private readonly kycLogs?: HypervergeKycLogsService,
		@Optional() private readonly ltv?: PadesLtvService
	) {}

	/** The `file_objects` row is read on the seal's transaction. Storage reads need no connection. */
	protected readOriginal(tx: SigningTx, fileObjectId: string): Promise<Buffer> {
		return this.files.readStoredFileBuffer(fileObjectId, tx)
	}

	/**
	 * The render input, read on the seal's transaction. HyperVerge logs come from `ctx.prepared`
	 * (fetched before the transaction opened); the live service only runs when nothing was
	 * prepared, which is the one path that still takes a pool connection.
	 */
	protected loadRenderInput(input: {
		tx: SigningTx
		ctx: EnpHandoffContext
		project: ProjectSealRow
	}) {
		return loadNotarialRenderInput(
			input.ctx.scope,
			input.project.id,
			input.ctx.signedAt,
			input.ctx.prepared?.kycLogs ?? this.kycLogs,
			input.tx
		)
	}

	/**
	 * Before the transaction opens, with no locks held: fetch the HyperVerge logs the render would
	 * look up, so the transaction answers them from memory instead of taking a second pool
	 * connection, and read and repair the original PDF, so the heavy parse and rewrite does not run
	 * while the appointment lock is held. A file over a cap, or one that cannot be repaired, is
	 * returned as a `refusal` for the caller to throw before it takes any lock.
	 */
	async prepare(scope: SigningScope): Promise<EnpHandoffPrepared | undefined> {
		const prepared: EnpHandoffPrepared = {}
		if (this.kycLogs) {
			const ref =
				scope.kind === "quicksign"
					? ({ kind: "quicksign", projectId: scope.quicksignProjectId } as const)
					: ({
							kind: "meeting",
							appointmentId: scope.appointmentId,
							documentFileObjectId: scope.documentFileObjectId,
						} as const)
			// A failed prefetch means "no logs prepared", as before; the original is still checked.
			prepared.kycLogs = await prefetchKycLogsForRender(ref, this.kycLogs).catch(() => undefined)
		}
		Object.assign(prepared, await this.preflightOriginal(scope))
		// The CRL for the sealed package's validation store, read on the pool
		// before any lock is taken. Already best-effort inside the service.
		if (this.ltv?.configured()) {
			const revocation = await this.ltv.revocationMaterial()
			if (revocation.crls.length > 0) prepared.ltvCrls = revocation.crls
			if (revocation.note) prepared.ltvRevocationNote = revocation.note
		}
		return prepared.kycLogs ||
			prepared.original ||
			prepared.refusal ||
			prepared.ltvCrls ||
			prepared.ltvRevocationNote
			? prepared
			: undefined
	}

	/** The primary project's file and title, read on the pool before any lock is taken. */
	protected async locatePrimary(
		scope: SigningScope
	): Promise<{ projectId: string; title: string; documentFileObjectId: string } | null> {
		const link = await readCeremonyLink(db, scope)
		if (link.projectIds.length === 0) return null
		const rows = await db
			.select({
				id: quicksignProjects.id,
				title: quicksignProjects.title,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, link.projectIds))
			.orderBy(asc(quicksignProjects.id))
		const primary =
			scope.kind === "quicksign"
				? rows.find(row => row.id === scope.quicksignProjectId)
				: rows.find(row => row.documentFileObjectId === scope.documentFileObjectId)
		const row = primary ?? rows[0]
		return row
			? { projectId: row.id, title: row.title, documentFileObjectId: row.documentFileObjectId }
			: null
	}

	/** The stored original, from storage on the pool (not the signing transaction). */
	protected readOriginalOnPool(fileObjectId: string): Promise<Buffer> {
		return this.files.readStoredFileBuffer(fileObjectId)
	}

	/**
	 * Read and repair the original with no lock held. Only a refusal the user can act on (a cap, an
	 * encrypted or unreadable file) is reported; any other trouble means "nothing prepared" and the
	 * transaction does the same work itself, as it always did.
	 */
	private async preflightOriginal(
		scope: SigningScope
	): Promise<Pick<EnpHandoffPrepared, "original" | "refusal">> {
		let primary: Awaited<ReturnType<QsignNotarizedPackageBuilder["locatePrimary"]>> = null
		try {
			primary = await this.locatePrimary(scope)
			if (!primary) return {}
			const stored = await this.readOriginalOnPool(primary.documentFileObjectId)
			if (!stored?.length || stored.subarray(0, 4).toString("ascii") !== "%PDF") return {}
			const bytes = await sanitizePdfBytes(stored, "complete")
			return { original: { fileObjectId: primary.documentFileObjectId, bytes } }
		} catch (error) {
			if (primary && error instanceof PdfSanitizeError) {
				return {
					refusal: sealFailure(error, { projectId: primary.projectId, title: primary.title }),
				}
			}
			return {}
		}
	}

	async compose(input: {
		tx: SigningTx
		ctx: EnpHandoffContext
		project: ProjectSealRow
		material: HeldEnpKeystore
		orgSeal: CertificateSource | null
	}): Promise<ComposedQsignPackage> {
		const preflight = input.ctx.prepared?.original
		const preSanitized = preflight?.fileObjectId === input.project.documentFileObjectId
		const original = preSanitized
			? Buffer.from(preflight.bytes)
			: await this.readOriginal(input.tx, input.project.documentFileObjectId)
		if (!original?.length || original.subarray(0, 4).toString("ascii") !== "%PDF") {
			throw new ORPCError("BAD_REQUEST", { message: "The original PDF is not available." })
		}
		// Filled text/date fields always print on the sealed PDF (same as signatures/initials).
		// QSIGN_STAMP_TEXT_FIELDS remains for revision diffs / older snapshots that omitted them.
		const includeTextFields = true
		const [signatures, renderInput, ceremonyNotaryInk, field, footerNote, ctcCopy] =
			await Promise.all([
				loadSealInk(input.tx, input.ctx.scope, input.project, { includeTextFields }),
				this.loadRenderInput(input),
				loadNotaryCertificateSignatureInk(input.tx, input.ctx.scope),
				loadNotaryCertificateFieldGeometry(input.tx, input.ctx.scope),
				// Partner-page clients (JuanNotario, PRC Notaryo) get their channel's footer note.
				notarizedFooterNoteFor(input.tx, footerNoteAppointmentId(input.project, input.ctx.scope)),
				isCtcQuicksignProject(input.tx, input.project.id),
			])
		const sealedInput = withNotaryCertificateInk(renderInput, ceremonyNotaryInk)
		assertEnpLedgerSignature(sealedInput.enp.signatureImage)
		const clause = clauseKeyForRenderInput(sealedInput)
		const layoutVersion = certificateLayoutVersionForNotaryField(
			field,
			sealedInput.affiants.length,
			clause
		)
		// Contract Affecting Land: no seal until the ENP's text fields on the certificate's empty
		// pages and parcels blanks are plotted and filled. Every other act requires none.
		const requiredTextFields = certificateTextFieldsRequired(clause)
		if (requiredTextFields > 0) {
			const message = certificateTextFieldsMessage(
				await loadNotaryTextFields(input.tx, input.ctx.scope),
				await pdfPageCount(original),
				requiredTextFields
			)
			if (message) throw new ORPCError("BAD_REQUEST", { message })
		}
		// Every read on `tx` is done. What is left is PDF work with no connection, so it can be
		// abandoned at the cap without leaving a query running on a transaction that has rolled
		// back. The caller turns the timeout into a friendly error and the lock is released.
		const limits = pdfLimits()
		const startedAt = Date.now()
		const composed = await withTimeout(
			this.composePackage({
				originalPdf: original,
				signatures,
				renderInput: sealedInput,
				signingKey: input.material.signingKey,
				certificate: input.material.certificate,
				orgSeal: input.orgSeal,
				layoutVersion,
				preSanitized,
				...(footerNote ? { footerNote } : {}),
				// RON-216: a Certified True Copy's pages are the sealed original, already framed.
				// RON-236: each copied page gets the CERTIFIED TRUE COPY stamp and the ENP's signature.
				...(ctcCopy ? { preframedContentPages: true, ctcCopyStamp: true } : {}),
				// QSIGN_PDFA_ENABLED: PDF/A-2b, with a conversion that ends PDFA_RESERVE_MS before
				// the seal cap. The notarized PDF never carries an open password.
				pdfa: isQsignPdfaEnabled()
					? {
							deadlineAt: startedAt + limits.sealMs - PDFA_RESERVE_MS,
							timeoutMs: limits.pdfaMs,
						}
					: null,
				ltv: this.ltv
					? ({ encrypted, pdfa }) =>
							this.ltv!.createArchiver({
								crls: input.ctx.prepared?.ltvCrls,
								encrypted,
								pdfa,
								notes: input.ctx.prepared?.ltvRevocationNote
									? [input.ctx.prepared.ltvRevocationNote]
									: undefined,
								revocationGap: Boolean(input.ctx.prepared?.ltvRevocationNote),
							})
					: null,
			}),
			limits.sealMs
		)
		return {
			...composed,
			renderSnapshot: { input: sealedInput, layoutVersion, fieldTextRendered: includeTextFields },
		}
	}

	/** The PDF work itself: merge, certificate, stamp and sign. Pure; it uses no connection. */
	protected composePackage(input: NotarizedPackageInput): Promise<ComposedQsignPackage> {
		return composeQsignNotarizedPackageWithReport(input)
	}
}

/**
 * FEAT-008 seal. Runs on `ctx.tx` inside the signing transaction.
 *
 * A throw rolls the notary signature back with the package link. The sealed
 * `file_objects` row is inserted on `ctx.tx`, so that rollback removes it.
 * This service does not open a second transaction on `quicksign_projects`.
 */
@Injectable()
export class QsignNotarizeSealService implements QsignEnpHandoff {
	private readonly log = new Logger(QsignNotarizeSealService.name)

	constructor(
		private readonly files: FilesService,
		@Inject(TRUST_ANCHORS) private readonly anchors: TrustAnchorStore,
		@Inject(ORG_SEAL_SOURCE) private readonly orgSeal: CertificateSource | null,
		@Optional() private readonly packages?: QsignNotarizedPackageBuilder
	) {}

	async prepare(scope: SigningScope): Promise<EnpHandoffPrepared | undefined> {
		return this.packages?.prepare(scope)
	}

	async complete(
		ctx: EnpHandoffContext,
		persistCeremony: () => Promise<void>,
		material?: HeldEnpKeystore
	): Promise<EnpHandoffResult> {
		if (ctx.signingProvider !== "qsign") handoffEnpNotarization(ctx.signingProvider)
		// Live IEN projects seal the meeting-scope copy, where parties signed. Pre-signed IEN
		// projects keep the QuickSign scope for the ENP's seal; compose also reads invited-party
		// ink from the linked meeting-scope copy.
		await assertQuicksignCeremonyScopeOpen(ctx.tx, ctx.scope)

		const projects = await this.loadProjects(ctx)
		// RON-129: a Certified True Copy is certified only once approved and its payment confirmed.
		await assertCtcCertificationAllowed(
			ctx.tx,
			projects.map(project => project.id)
		)
		if (projects.some(project => projectIsSealed(project))) {
			throw new ORPCError("CONFLICT", {
				message: ALREADY_NOTARIZED_MESSAGE,
				data: { code: "ALREADY_NOTARIZED" },
			})
		}
		if (!this.anchors || !notarialAnchorsConfigured(this.anchors)) {
			throw new ORPCError("UNPROCESSABLE_CONTENT", { message: ANCHORS_UNSET_MESSAGE })
		}
		if (!material?.signingKey || !material.certificate) {
			throw new ORPCError("BAD_REQUEST", {
				message: `The ENP certificate and passphrase are required to complete in ${NOTARIO_PRODUCT_NAME}.`,
			})
		}

		if (notarizeGap) await notarizeGap()

		const primary = primaryProject(ctx, projects)
		await this.reserveRegistryActs(projects, ctx.tx)
		// One file's failure names that file and says why. The transaction rolls back, so the other
		// documents in the session are untouched and the lock is released.
		const { bytes, frameSkips, verificationCode, pdfa, padesLevel, padesNotes, renderSnapshot } =
			await this.builder()
				.compose({
					tx: ctx.tx,
					ctx,
					project: primary,
					material,
					orgSeal: this.orgSeal,
				})
				.catch((error: unknown) => {
					throw sealFailure(error, { projectId: primary.id, title: primary.title })
				})
		if (pdfa?.status === "fallback") {
			this.log.warn(`Sealed project ${primary.id} without PDF/A (plain signed PDF): ${pdfa.error}`)
		}
		// A deployment that configured a timestamp authority and still emitted B-B
		// needs to find out from its logs, not from a relying party years later.
		//
		// Defaulted rather than trusted. The seal is reached through the
		// `PackageBuilder` seam, and a builder that reports no level is saying
		// "B-B with nothing to note" — the state every package was in before this
		// existed. A notarized document must never be lost over an audit field.
		const sealedLevel: PadesLevel = padesLevel ?? "B-B"
		for (const note of padesNotes ?? []) {
			this.log.warn(`Sealed project ${primary.id} at PAdES ${sealedLevel}: ${note}`)
		}
		const sha256 = sha256Hex(bytes)
		const profile = await this.enpSubOrg(ctx.tx, primary.enpUserId)
		const uploaded = await this.files.uploadNotarizedPdfBuffer({
			subOrgId: profile,
			ownerUserId: primary.enpUserId,
			buffer: Buffer.from(bytes),
			originalName: primary.title,
			tx: ctx.tx,
		})
		if (notarizeUploadGap) await notarizeUploadGap()
		await this.linkPackage(
			ctx,
			projects,
			uploaded.fileObjectId,
			sha256,
			frameSkips,
			{ level: sealedLevel, notes: padesNotes ?? [] },
			pdfa
		)
		// The access gate for `/verify/document/{code}`: the stamped code plus a fresh
		// verification-page password (hash + encrypted copy), generated by
		// createQsignDocumentAccess. It is not a PDF open password: the notarized PDF has none.
		// Same transaction, so it rolls back with the seal.
		const { accessId } = await createQsignDocumentAccess(ctx.tx, {
			verificationCode,
			notarizedFileObjectId: uploaded.fileObjectId,
			primaryQuicksignProjectId: primary.id,
			scope: ctx.scope,
			enpUserId: primary.enpUserId,
			sha256,
			sealedAt: ctx.signedAt,
			password: null,
		})
		if (renderSnapshot) await this.saveRenderSnapshot(ctx.tx, accessId, primary.id, renderSnapshot)
		await persistCeremony()
		return { frameSkips }
	}

	/**
	 * T-015: freeze the certificate data this package was printed with, so a Super Admin
	 * correction rebuilds from it. A savepoint: a failure is logged and never fails the seal (the
	 * lazy backfill in createDraft covers a missing row).
	 */
	private async saveRenderSnapshot(
		tx: SigningTx,
		accessId: string,
		projectId: string,
		snapshot: NonNullable<ComposedQsignPackage["renderSnapshot"]>
	) {
		try {
			await tx.transaction(async savepoint => {
				await savepoint.insert(qsignRenderSnapshots).values(
					renderSnapshotValues({
						accessId,
						primaryQuicksignProjectId: projectId,
						source: "seal",
						input: snapshot.input,
						layoutVersion: snapshot.layoutVersion,
						fieldTextRendered: snapshot.fieldTextRendered,
					})
				)
			})
		} catch (error) {
			const detail = error instanceof Error ? error.message : "unknown error"
			this.log.warn(
				`Sealed project ${projectId} without a render snapshot (${detail}); a correction will backfill it.`
			)
		}
	}

	/**
	 * A paid quote reserves the notarial book entry. Qsign finalize and the
	 * local demo call that same function. Completion calls it again so an
	 * appointment that reached signing without that step still has an act.
	 * The reservation runs on the signing transaction (`tx`), never a second connection: that
	 * transaction holds FOR UPDATE on the appointment, and the registry_acts insert needs a key
	 * share on it. It is idempotent.
	 */
	private async reserveRegistryActs(projects: ProjectSealRow[], tx: SigningTx): Promise<void> {
		const appointmentIds = [
			...new Set(
				projects
					.map(project => project.appointmentId?.trim())
					.filter((id): id is string => Boolean(id))
			),
		].sort()
		for (const appointmentId of appointmentIds) {
			try {
				await reserveEnbEntriesForPaidQuote(appointmentId, tx)
			} catch (error) {
				const detail = error instanceof Error ? error.message : "unknown error"
				throw new ORPCError("UNPROCESSABLE_CONTENT", {
					message: `${NOTARIO_PRODUCT_NAME} could not reserve the notarial book entry. ${detail}`,
				})
			}
		}
	}

	private builder(): PackageBuilder {
		if (!this.packages) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `${NOTARIO_PRODUCT_NAME} could not seal this document.`,
			})
		}
		return this.packages
	}

	private async loadProjects(ctx: EnpHandoffContext): Promise<ProjectSealRow[]> {
		const link = await readCeremonyLink(ctx.tx, ctx.scope)
		const ids =
			ctx.scope.kind === "quicksign"
				? [...new Set([ctx.scope.quicksignProjectId, ...link.projectIds])].sort()
				: [...link.projectIds].sort()
		if (ids.length === 0) {
			throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		}
		const rows = await ctx.tx
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				signingProvider: quicksignProjects.signingProvider,
				signingMode: quicksignProjects.signingMode,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				sealedAt: quicksignProjects.sealedAt,
				appointmentId: quicksignProjects.appointmentId,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, ids))
			.orderBy(asc(quicksignProjects.id))
		if (rows.length !== ids.length) {
			throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		}
		for (const row of rows) {
			if (row.signingProvider !== "qsign") handoffEnpNotarization(row.signingProvider)
		}
		return rows
	}

	private async enpSubOrg(tx: SigningTx, enpUserId: string): Promise<string> {
		const [profile] = await tx
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!profile?.subOrgId) {
			throw new ORPCError("UNPROCESSABLE_CONTENT", {
				message: `An ENP profile is required before notarizing in ${NOTARIO_PRODUCT_NAME}.`,
			})
		}
		return profile.subOrgId
	}

	private async linkPackage(
		ctx: EnpHandoffContext,
		projects: ProjectSealRow[],
		fileObjectId: string,
		sha256: string,
		frameSkips: readonly FrameSkipReport[],
		pades: { level: PadesLevel; notes: readonly string[] },
		pdfa?: PdfaOutcome
	) {
		const signedAt = ctx.signedAt
		for (const project of projects) {
			await ctx.tx
				.update(quicksignProjects)
				.set({
					notarizedFileObjectId: fileObjectId,
					// T-015: the first sealed package, kept when a correction moves the pointer.
					originalNotarizedFileObjectId: sql`coalesce(${quicksignProjects.originalNotarizedFileObjectId}, ${fileObjectId})`,
					notarizedPdfSha256: sha256,
					sealedAt: signedAt,
					completedAt: signedAt,
					status: "completed",
					updatedAt: signedAt,
				})
				.where(eq(quicksignProjects.id, project.id))
			await ctx.tx.insert(signingAuditEvents).values([
				auditEvent(project.id, ctx.actorUserId, "notarized", signedAt, {
					sha256,
					fileObjectId,
				}),
				auditEvent(project.id, ctx.actorUserId, "sealed", signedAt, {
					sha256,
					fileObjectId,
					platformSeal: Boolean(this.orgSeal),
					/**
					 * The PAdES level this package actually reached, and why it is not
					 * higher. Recorded because the answer is not derivable later: a
					 * document that went out at B-B during a timestamp-authority outage
					 * is indistinguishable from one sealed before the authority existed.
					 */
					padesLevel: pades.level,
					padesNotes: [...pades.notes],
					// QSIGN_PDFA_ENABLED: PDF/A-2b, or the fallback to a plain signed PDF and why.
					// Absent when the flag is off. Never an open password either way.
					...(pdfa ? { pdfa } : {}),
					// A durable record of what the sealed package went out without (QUA-630).
					frameSkips: frameSkips.map(({ pageNumber, part, code, reason }) => ({
						pageNumber,
						part,
						code,
						reason,
					})),
				}),
			])
			await ctx.tx
				.update(registryActs)
				.set({
					documentUrl: `/api/v1/quicksign/${project.id}/notarized-pdf`,
					updatedAt: signedAt,
				})
				.where(
					and(
						eq(registryActs.enpUserId, project.enpUserId),
						like(registryActs.description, `%qlegal-file:${project.documentFileObjectId}%`),
						isNull(registryActs.documentUrl)
					)
				)
			await this.completeRegistryAct(ctx.tx, project, signedAt)
		}
	}

	/**
	 * The seal is the completion event for the ENB act (QUA-609): mark it completed, clear the
	 * incomplete reason and circumstances, and fill parties, fee and title from the signers and
	 * quote. It runs on the signing transaction with `signedAt` (a JS Date, not SQL now()), so it
	 * commits or rolls back with the seal, and it is idempotent, so a retry or re-seal rewrites
	 * nothing and cannot regress an act.
	 *
	 * It runs in a savepoint: if the registry write itself fails, the seal still commits and the
	 * act is completed later by the registry repair, which only completes sealed projects.
	 */
	private async completeRegistryAct(tx: SigningTx, project: ProjectSealRow, signedAt: Date) {
		try {
			await tx.transaction(async savepoint => {
				await completeRegistryActsForSealedQsignProject(
					savepoint,
					{
						id: project.id,
						enpUserId: project.enpUserId,
						documentFileObjectId: project.documentFileObjectId,
						appointmentId: project.appointmentId,
					},
					signedAt,
					"seal"
				)
			})
		} catch (error) {
			const detail = error instanceof Error ? error.message : "unknown error"
			this.log.warn(
				`Sealed project ${project.id} but could not complete its ENB act now (${detail}); the registry repair will.`
			)
		}
	}
}

function projectIsSealed(project: ProjectSealRow): boolean {
	return (
		project.status === "completed" &&
		Boolean(project.notarizedFileObjectId?.trim()) &&
		project.sealedAt instanceof Date
	)
}

function primaryProject(ctx: EnpHandoffContext, projects: ProjectSealRow[]): ProjectSealRow {
	const scope = ctx.scope
	if (scope.kind === "quicksign") {
		return projects.find(project => project.id === scope.quicksignProjectId) ?? projects[0]!
	}
	return (
		projects.find(project => project.documentFileObjectId === scope.documentFileObjectId) ??
		projects[0]!
	)
}

function auditEvent(
	projectId: string,
	actorUserId: string,
	event: "notarized" | "sealed",
	createdAt: Date,
	metadata: Record<string, unknown>
) {
	return {
		quicksignProjectId: projectId,
		appointmentId: null,
		documentFileObjectId: null,
		actorUserId,
		event,
		assentVersionId: null,
		clientTimezone: null,
		metadata,
		createdAt,
	}
}
