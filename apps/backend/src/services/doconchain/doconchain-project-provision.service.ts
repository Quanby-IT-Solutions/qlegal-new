import { Injectable, Logger } from "@nestjs/common"
import type { Readable } from "node:stream"
import { eq } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { buildAdobeNotarialCertificatePagePdf } from "@/services/adobe-sign/build-adobe-notarial-certificate-page"
import { AdobeSignService, type AdobeSignAgreementSigner } from "@/services/adobe-sign/adobe-sign.service"
import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import {
	adobeSignEmbeddedReturnUrl,
	doconchainDevMockOnFailure,
	env,
	publicAppUrlForDoconchainCommissionQr,
	resolveLiveSigningProvider,
} from "@/config/env.config"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { FilesService } from "@/modules/v1/files/files.service"
import { assertDoconchainUploadablePdf } from "@/utils/assert-doconchain-uploadable-pdf"
import {
	buildDoconchainStampJsonFromEnpRow,
	describeDoconchainStampQuanbyUrl,
	type AppointmentSessionMode,
	type DoconchainEnpStampRow,
	type DoconchainNotarialBookStampFields,
	type DoconchainStampLayout,
} from "@/utils/build-doconchain-document-stamp"
import {
	buildDoconchainNotarialCertificate,
	doconchainCertificatePageCount,
	doconchainCertificateTitle,
	resolveDoconchainNotarialTemplate,
} from "@/utils/doconchain-notarial-template"
import { resolveDoconchainDocumentPassword } from "@/utils/generate-doconchain-document-password"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { DOCONCHAIN_UPLOAD_FILENAME } from "./doconchain-multipart"
import {
	ensureDoconchainEnpMembershipForProjectCreate,
	isDoconchainGenerateTokenUnauthorizedError,
	isDoconchainUnauthorizedError,
	shouldRejoinEnpAfterDoconchainTokenFailure,
} from "./lib/ensure-doconchain-enp-project-access"
import { assertDoconchainCertificateStampHasPartySigners } from "./lib/assert-doconchain-certificate-stamp-signers"
import {
	countDoconchainCertificatePartyCandidates,
	resolveDoconchainJuratStampContext,
	type DoconchainPendingAffiant,
} from "./lib/resolve-doconchain-jurat-stamp-context"

export type DoconchainProjectCreateResult = {
	uuid: string
	documentPassword: string
}

export { resolveDoconchainDocumentPassword } from "@/utils/generate-doconchain-document-password"

/**
 * DocOnChain's generic create failure. A dedicated certificate must not block signing.
 *
 * Matched against what `createProjectFromPdf` actually throws, which is the status and the
 * raw response body — DocOnChain answers a rejected notarial template with nothing more
 * specific than `{"message":"An error has occurred while creating the project"}`. The earlier
 * wording here described a sentence the adapter never produces, so the template-0 retry below
 * was unreachable and a rejected certificate still failed the whole signing.
 *
 * The PDF rejection is excluded deliberately: those same bytes fail again under template 0,
 * so retrying buys nothing and spends a second call on a rate-limited API.
 */
function isDoconchainGenericCreateRejection(message: string): boolean {
	if (!/DC create project 400:/i.test(message)) return false
	return !/rejected the PDF/i.test(message)
}

/** Drop certificate prose so a template-0 retry is the same project without the rejected act text. */
function stampJsonWithoutNotarialCertificate(stampJson: string): string {
	try {
		const parsed = JSON.parse(stampJson) as Record<string, unknown>
		delete parsed.description
		delete parsed.additional_texts
		return JSON.stringify(parsed)
	} catch {
		return stampJson
	}
}

async function readableToBuffer(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
	}
	return Buffer.concat(chunks)
}

/** Appends every page of `extraPagePdf` to the end of `basePdf`. */
async function appendPdfPage(basePdf: Buffer, extraPagePdf: Buffer): Promise<Buffer> {
	const output = await PDFDocument.load(basePdf)
	const extra = await PDFDocument.load(extraPagePdf)
	const pages = await output.copyPages(extra, extra.getPageIndices())
	for (const page of pages) output.addPage(page)
	return Buffer.from(await output.save())
}

/**
 * Shared DocOnChain project creation for meeting uploads and QuickSign (same API as live session).
 */
@Injectable()
export class DoconchainProjectProvisionService {
	private readonly log = new Logger(DoconchainProjectProvisionService.name)

	constructor(
		private readonly dc: DoconchainAdapterService,
		private readonly docusign: DocusignEsignService,
		private readonly adobeSign: AdobeSignService,
		private readonly files: FilesService,
		private readonly kycLogs: HypervergeKycLogsService
	) {}

	private async loadEnpForDoconchain(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				sealDisplayName: enpProfiles.sealDisplayName,
				email: users.email,
				rollNo: enpProfiles.rollNo,
				rollDate: enpProfiles.rollDate,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ptrNo: enpProfiles.ptrNo,
				ptrLocation: enpProfiles.ptrLocation,
				ptrDate: enpProfiles.ptrDate,
				ibpNo: enpProfiles.ibpNo,
				ibpDate: enpProfiles.ibpDate,
				ibpChapter: enpProfiles.ibpChapter,
				mcleStatus: enpProfiles.mcleStatus,
				mcleNo: enpProfiles.mcleNo,
				mclePeriod: enpProfiles.mclePeriod,
				mcleDate: enpProfiles.mcleDate,
				ulasCompliance: enpProfiles.ulasCompliance,
				notaryAddress: enpProfiles.notaryAddress,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row
	}

	async createProjectUuidFromPdfFile(args: {
		enpUserId: string
		subOrgIds: string[]
		fileObjectId: string
		documentName: string
		/** Appointment `session_mode` — drives REN vs IEN on the notarial seal. */
		sessionMode?: AppointmentSessionMode | null
		/** `live` for REN/IEN plotting/signing; `presigned` for pre-signed seal (default). */
		stampLayout?: DoconchainStampLayout
		/** Optional ENB doc/page/book/series when known at project creation. */
		notarialBook?: DoconchainNotarialBookStampFields
		/** SC entry number (presigned layout) — e.g. `561-001-04-2026`. */
		entryNumber?: string | null
		/** Meeting / QuickSign appointment — resolves affiants, eDST and session location for the jurat. */
		appointmentId?: string | null
		/** Principals from the request when signer rows are written after Create Project. */
		pendingAffiants?: DoconchainPendingAffiant[]
		logContext:
			| "meeting.upload"
			| "quicksign.createProject"
			| "quicksign.retryDcProject"
			| "quicksign.initiateSigningProject"
			| "quicksign.recreateForPlot"
			| "quicksign.applyPresignedSeal"
		/** Meeting sessions: defer ENP as signer until explicit add-signers (correct DC order). */
		creatorAsViewer?: boolean
		/** Password for the completed signed PDF (DocOnChain `document_password`). */
		documentPassword?: string
		/** QuickSign project row id, if already known — used to build the Adobe Sign post-sign redirect URL. */
		quicksignProjectId?: string | null
		/**
		 * Full signer roster for Adobe Sign, when known. Adobe can't update
		 * participants on an existing draft (see AdobeSignService.updateDraftSigners) —
		 * the roster must be correct at creation time. Callers that don't pass
		 * this get an ENP-only agreement, matching createDocusignEnvelopeFromPdfFile's
		 * default.
		 */
		adobeSignSigners?: AdobeSignAgreementSigner[]
		/** Session Personal vs Firm — firm DocOnChain branding only when `"firm"`. */
		activeContext?: "personal" | "firm" | null
	}): Promise<DoconchainProjectCreateResult> {
		const [[fileRow], enp, govId, commission] = await Promise.all([
			db
				.select({ mime: fileObjects.mime, sizeBytes: fileObjects.sizeBytes })
				.from(fileObjects)
				.where(eq(fileObjects.id, args.fileObjectId))
				.limit(1),
			this.loadEnpForDoconchain(args.enpUserId),
			assertGovernmentIdAllowsNotarialActs(args.enpUserId),
			assertEnpCommissionAllowsNotarialActs(args.enpUserId),
		])
		const mime = (fileRow?.mime ?? "").toLowerCase()
		if (mime !== "application/pdf") {
			throw new Error(
				"Signing requires a PDF. Upload a PDF file, or use a different format only for local viewing."
			)
		}

		if (!enp?.email?.trim()) {
			throw new Error("ENP profile email is required for document signing")
		}
		if (!govId.ok) {
			throw new Error(govId.detail)
		}
		if (!commission.ok) {
			throw new Error(commission.detail)
		}
		const rollNo = enp.rollNo?.trim() ?? ""
		const commissionNo = enp.npnCommissionNo?.trim() ?? ""
		if (!rollNo || !commissionNo) {
			throw new Error(
				"ENP roll number and NPN commission number are required on the profile before notarizing. Update Profile → Commission details so the seal QR can link to commission status."
			)
		}
		if (!args.subOrgIds.length) {
			throw new Error("No sub-organization context for file access")
		}

		const signingMode = args.stampLayout === "presigned" ? "pre_signed" : "live"
		const provider = resolveLiveSigningProvider(signingMode)
		if (provider === "docusign") {
			return this.createDocusignEnvelopeFromPdfFile({
				...args,
				enpEmail: enp.email.trim(),
				enpName:
					[enp.prefix, enp.firstName, enp.lastName, enp.suffix].filter(Boolean).join(" ").trim() ||
					enp.email.trim(),
			})
		}
		if (provider === "adobe_sign") {
			return this.createAdobeSignAgreementFromPdfFile({
				...args,
				enp,
				enpEmail: enp.email.trim(),
				enpName:
					[enp.prefix, enp.firstName, enp.lastName, enp.suffix].filter(Boolean).join(" ").trim() ||
					enp.email.trim(),
			})
		}

		const pdfPromise = this.files
			.openDownloadStreamForTenant(args.fileObjectId, args.subOrgIds)
			.then(({ stream }) => readableToBuffer(stream))
		// Settled here so a failed download is not an unhandled rejection while the jurat stamp resolves.
		void pdfPromise.catch(() => undefined)
		const jurat = await resolveDoconchainJuratStampContext({
			enpUserId: args.enpUserId,
			fileObjectId: args.fileObjectId,
			appointmentId: args.appointmentId,
			documentName: args.documentName,
			pendingAffiants: args.pendingAffiants,
			kycLogs: this.kycLogs,
		}).catch((err: unknown) => {
			this.log.warn(
				`DC jurat stamp context failed ${args.logContext} enpUserId=${args.enpUserId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
			return null
		})
		if (jurat) {
			const missingId = jurat.signers.filter(s => !s.validIdNumber).length
			this.log.log(
				`DC jurat stamp ${args.logContext} signers=${jurat.signers.length} missingIdNumber=${missingId} edst=${jurat.edst ? "yes" : "no"} ipLocation=${jurat.electronicNotary.ipLocation ? "set" : "—"}`
			)
		}
		const stampLayout = args.stampLayout ?? "presigned"
		const notarialTemplate = resolveDoconchainNotarialTemplate({
			documentType: jurat?.documentType || args.documentName,
			notarizationType: jurat?.notarizationType,
		})
		const pdf = await pdfPromise
		assertDoconchainUploadablePdf(pdf, { expectedSizeBytes: fileRow?.sizeBytes })
		const certificatePageCount = notarialTemplate === 0 ? null : doconchainCertificatePageCount(pdf)
		const certificate =
			notarialTemplate === 0 || certificatePageCount === null
				? null
				: buildDoconchainNotarialCertificate({
						template: notarialTemplate,
						signedAt: jurat?.electronicNotary.signedAt ?? new Date(),
						pageCount: certificatePageCount,
					})
		if (notarialTemplate) {
			this.log.log(
				`DC notarial template ${args.logContext} template=${notarialTemplate} documentType=${jurat?.documentType || args.documentName} notarizationType=${jurat?.notarizationType ?? "—"} pages=${certificatePageCount ?? "—"}`
			)
		}
		// Certificate `signers` are immutable after Create Project. Refuse empty tables when
		// principals/witnesses are already assigned (pre-signed used to seal with signers: []).
		const expectedPartyCount = await countDoconchainCertificatePartyCandidates({
			enpUserId: args.enpUserId,
			fileObjectId: args.fileObjectId,
			appointmentId: args.appointmentId,
			pendingAffiants: args.pendingAffiants,
		})
		assertDoconchainCertificateStampHasPartySigners({
			notarialTemplate,
			expectedPartyCount,
			resolvedSignerCount: jurat?.signers.length ?? 0,
			logContext: args.logContext,
		})
		const docStamp = buildDoconchainStampJsonFromEnpRow(enp, {
			sessionMode: args.sessionMode,
			layout: stampLayout,
			notarialBook: args.notarialBook,
			entryNumber: args.entryNumber,
			publicAppUrl: publicAppUrlForDoconchainCommissionQr(),
			signers: jurat?.signers,
			electronicNotary: jurat?.electronicNotary,
			edst: jurat?.edst,
			certificate,
			title: doconchainCertificateTitle(jurat?.notarizationType),
		})
		const quanbyUrl = describeDoconchainStampQuanbyUrl(docStamp)
		const commissionQrOrigin = (() => {
			try {
				return quanbyUrl ? new URL(quanbyUrl).origin : null
			} catch {
				return null
			}
		})()
		if (!quanbyUrl?.includes("commission=") || !quanbyUrl.includes("roll=")) {
			this.log.warn(
				`DC stamp quanby_url missing commission/roll query params ${args.logContext} enpUserId=${args.enpUserId} quanbyUrl=${quanbyUrl ?? "—"}`
			)
		} else {
			this.log.log(
				`DC stamp quanby_url ${args.logContext} enpUserId=${args.enpUserId} quanbyUrl=${quanbyUrl} origin=${commissionQrOrigin ?? "—"}`
			)
			if (env.DOCONCHAIN_API_URL?.includes("sb-api2.doconchain.com")) {
				this.log.warn(
					`DC prelive (sb-api2): ENP Commission QR requires DocOnChain partner config for quanby_url on org ${env.DOCONCHAIN_ORGANIZATION_ID ?? "—"}. If the seal QR still opens sb-app DOC Verify, ask DocOnChain to enable Quanby commission redirect on prelive.`
				)
			}
		}
		const devMock = doconchainDevMockOnFailure()
		const tokenOpts = {
			allowOrgFallback: false,
			preferGenerated: true,
			allowMock: devMock || !this.dc.isConfigured(),
			activeContext: args.activeContext,
		}
		/** New Initiate Signing / meeting project create — mint once for the session (DB upsert). */
		const remintForSigningSession =
			args.logContext === "quicksign.initiateSigningProject" || args.logContext === "meeting.upload"
		// One retry after a 401 / "User not found": join the ENP, then mint with the parent client.
		const maxCreateAttempts = 2
		const documentPassword = resolveDoconchainDocumentPassword(args.documentPassword)
		let membershipEnsured = false

		const ensureMembership = async (force = false) => {
			if (membershipEnsured && !force) return
			try {
				await ensureDoconchainEnpMembershipForProjectCreate(this.dc, {
					enpUserId: args.enpUserId,
					email: enp.email.trim(),
					firstName: enp.firstName?.trim() ?? "",
					lastName: enp.lastName?.trim() ?? "",
					force,
					activeContext: args.activeContext,
				})
				membershipEnsured = true
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err)
				// Org-admin mint (qlegal@) is not the create-project bearer. A failure there
				// must not surface as "Could not create DocOnChain project".
				if (/could not obtain doconchain token/i.test(message)) {
					this.log.warn(
						`DC org token unavailable before create ${args.logContext} enp=${enp.email}; continuing with ENP token: ${message.slice(0, 180)}`
					)
					membershipEnsured = true
					return
				}
				throw err
			}
		}

		// Create-project uses the ENP JWT only. Do not mint the parent org email first.

		// Firm sub-org keys are stored per onboarding. A key created on stg-api2 returns 401
		// when this process is pointed at sb-api2 (and the reverse). After that 401, mint with
		// this server's parent client instead.
		let mintWithParentCredentials = false
		const obtainEnpToken = async (): Promise<string> => {
			const mintOptions = mintWithParentCredentials
				? { ...tokenOpts, forceParentCredentials: true }
				: tokenOpts
			if (remintForSigningSession) {
				return this.dc.remintAccessTokenForSigningSession(enp.email, mintOptions)
			}
			return this.dc.getAccessToken(enp.email, mintOptions)
		}

		for (let attempt = 0; attempt < maxCreateAttempts; attempt++) {
			let token: string
			try {
				token = await obtainEnpToken()
			} catch (tokenErr) {
				const tokenMsg = tokenErr instanceof Error ? tokenErr.message : String(tokenErr)
				if (
					shouldRejoinEnpAfterDoconchainTokenFailure(tokenMsg) &&
					attempt < maxCreateAttempts - 1
				) {
					const unauthorized = isDoconchainGenerateTokenUnauthorizedError(tokenMsg)
					this.log.warn(
						`DC token ${unauthorized ? "401" : "User not found"} ${args.logContext} email=${enp.email} api=${env.DOCONCHAIN_API_URL ?? "unset"} org=${env.DOCONCHAIN_ORGANIZATION_ID ?? "unset"}; forcing org join and retrying (${attempt + 2}/${maxCreateAttempts})`
					)
					await this.dc.clearTokenCacheForEmail(enp.email)
					membershipEnsured = false
					await ensureMembership(true)
					if (unauthorized) mintWithParentCredentials = true
					continue
				}
				if (isDoconchainGenerateTokenUnauthorizedError(tokenMsg)) {
					throw new Error(
						`${tokenMsg} DocOnChain refused a token for ${enp.email.trim()} on ${env.DOCONCHAIN_API_URL ?? "the configured API"} (organization ${env.DOCONCHAIN_ORGANIZATION_ID ?? "unset"}). This notary is registered under a different DocOnChain API client. QLegal staging (stg-api2) and Notario prelive (sb-api2) do not share users — onboard the notary on this deployment's organization, or run this environment with the DocOnChain URL and client credentials where the account was created.`
					)
				}
				throw tokenErr
			}
			if (this.dc.isSensitiveLoggingEnabled()) {
				this.log.warn(`DC TOKEN (sensitive) ${args.logContext} email=${enp.email} token=${token}`)
			}

			let uuid: string
			try {
				const created = await this.dc.createProjectFromPdf({
					token,
					pdf,
					filename: DOCONCHAIN_UPLOAD_FILENAME,
					documentStampJson: docStamp,
					creatorAsViewer: args.creatorAsViewer ?? false,
					userListEditable: false,
					projectType: "DOCUMENT",
					documentPassword,
					notarialTemplate,
					allowMock: devMock || !this.dc.isConfigured() || token.startsWith("mock_dc_token_"),
				})
				uuid = created.uuid
			} catch (createErr) {
				const msg = createErr instanceof Error ? createErr.message : String(createErr)
				if (isDoconchainUnauthorizedError(msg) && attempt < maxCreateAttempts - 1) {
					this.log.warn(
						`DC create unauthorized ${args.logContext} email=${enp.email}; ensuring membership and retrying (${attempt + 2}/${maxCreateAttempts})`
					)
					await this.dc.clearTokenCacheForEmail(enp.email)
					membershipEnsured = false
					await ensureMembership(true)
					continue
				}
				// Acknowledgment and jurat certificates are sent first. If DocOnChain rejects
				// that template, create the same project with the default template so IEN and
				// REN, live and pre-signed, can still start signing.
				if (notarialTemplate !== 0 && isDoconchainGenericCreateRejection(msg)) {
					this.log.warn(
						`DC create rejected notarial template ${notarialTemplate} ${args.logContext}; retrying with the default template so signing can start`
					)
					const created = await this.dc.createProjectFromPdf({
						token,
						pdf,
						filename: DOCONCHAIN_UPLOAD_FILENAME,
						documentStampJson: stampJsonWithoutNotarialCertificate(docStamp),
						creatorAsViewer: args.creatorAsViewer ?? false,
						userListEditable: false,
						projectType: "DOCUMENT",
						documentPassword,
						notarialTemplate: 0,
						allowMock: devMock || !this.dc.isConfigured() || token.startsWith("mock_dc_token_"),
					})
					uuid = created.uuid
				} else {
					throw createErr
				}
			}

			if (token.startsWith("mock_dc_token_")) {
				return { uuid, documentPassword }
			}

			// Soft-accept on prelive: flag=0 is common; notario opens plot anyway and normalizes.
			// Diagnostic only, so it must not hold up the create response.
			void this.dc
				.readProjectApiIntegrationFlag({ token, projectUuid: uuid })
				.then(apiIntegrated => {
					if (apiIntegrated === false) {
						this.log.warn(
							`DC project ${args.logContext} uuid=…${uuid.slice(-12)} reports is_api_integration=0; accepting create (plot will normalize ENTERPRISE_API workspace params)`
						)
					}
				})
				.catch(() => undefined)
			if (this.dc.isSensitiveLoggingEnabled()) {
				this.log.warn(`DC PROJECT (sensitive) ${args.logContext} uuid=${uuid} email=${enp.email}`)
			} else {
				this.log.debug(
					`DC project created ${args.logContext} uuid=…${uuid.slice(-12)} email=${enp.email} password=set`
				)
			}
			return { uuid, documentPassword }
		}

		throw new Error("Could not create DocOnChain project")
	}

	private async createDocusignEnvelopeFromPdfFile(
		args: Parameters<DoconchainProjectProvisionService["createProjectUuidFromPdfFile"]>[0] & {
			enpEmail: string
			enpName: string
		}
	): Promise<DoconchainProjectCreateResult> {
		const { stream } = await this.files.openDownloadStreamForTenant(
			args.fileObjectId,
			args.subOrgIds
		)
		const pdf = await readableToBuffer(stream)
		const documentPassword = resolveDoconchainDocumentPassword(args.documentPassword)

		const { envelopeId } = await this.docusign.createDraftEnvelopeFromPdf({
			pdf,
			documentName: args.documentName,
			emailSubject: `QLegal: ${args.documentName}`,
			signers: [
				{
					email: args.enpEmail,
					name: args.enpName,
					clientUserId: args.enpUserId,
					routingOrder: args.creatorAsViewer ? 99 : 1,
					role: "notary",
				},
			],
		})

		this.log.log(
			`DocuSign envelope ${args.logContext} uuid=…${envelopeId.slice(-12)} email=${args.enpEmail}`
		)
		return { uuid: envelopeId, documentPassword }
	}

	private async createAdobeSignAgreementFromPdfFile(
		args: Parameters<DoconchainProjectProvisionService["createProjectUuidFromPdfFile"]>[0] & {
			enp: DoconchainEnpStampRow
			enpEmail: string
			enpName: string
		}
	): Promise<DoconchainProjectCreateResult> {
		const { stream } = await this.files.openDownloadStreamForTenant(
			args.fileObjectId,
			args.subOrgIds
		)
		const originalPdf = await readableToBuffer(stream)
		const documentPassword = resolveDoconchainDocumentPassword(args.documentPassword)

		// Adobe Sign has no equivalent of DocOnChain's own server-generated notarial
		// certificate page — append our own (build-adobe-notarial-certificate-page.ts)
		// BEFORE authoring/signing so the ENP can plot their signature onto it the same
		// way they already do for the rest of the document.
		let pdf = originalPdf
		try {
			const certificatePage = await buildAdobeNotarialCertificatePagePdf({
				enp: args.enp,
				sessionMode: args.sessionMode,
				notarialBook: args.notarialBook,
				verifyActNumber: args.notarialBook?.docNo,
				publicAppUrl: publicAppUrlForDoconchainCommissionQr(),
			})
			pdf = await appendPdfPage(originalPdf, certificatePage)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`Adobe Sign notarial certificate page skipped ${args.logContext} enpUserId=${args.enpUserId}: ${msg.slice(0, 200)}`
			)
		}

		const { agreementId } = await this.adobeSign.createDraftAgreementFromPdf({
			pdf,
			documentName: args.documentName,
			emailSubject: `QLegal: ${args.documentName}`,
			signers: args.adobeSignSigners ?? [
				{ email: args.enpEmail, name: args.enpName, role: "notary" },
			],
			signReturnUrl: args.quicksignProjectId
				? adobeSignEmbeddedReturnUrl({ kind: "sign", projectId: args.quicksignProjectId })
				: undefined,
			actingUserEmail: args.enpEmail,
		})

		this.log.log(
			`Adobe Sign agreement ${args.logContext} uuid=…${agreementId.slice(-12)} email=${args.enpEmail}`
		)
		return { uuid: agreementId, documentPassword }
	}
}
