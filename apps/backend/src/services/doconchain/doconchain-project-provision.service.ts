import { Injectable, Logger } from "@nestjs/common"
import type { Readable } from "node:stream"
import { eq } from "drizzle-orm"

import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { db } from "@/common/database/database.client"
import {
	doconchainDevMockOnFailure,
	env,
	publicAppUrl,
	usesDocusignForLiveSigning,
} from "@/config/env.config"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { FilesService } from "@/modules/v1/files/files.service"
import {
	buildDoconchainStampJsonFromEnpRow,
	type AppointmentSessionMode,
	type DoconchainNotarialBookStampFields,
	type DoconchainStampLayout,
} from "@/utils/build-doconchain-document-stamp"
import { resolveDoconchainDocumentPassword } from "@/utils/generate-doconchain-document-password"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { ensureEnpMemberOfFirmDoconchainSubOrg } from "./ensure-enp-firm-doconchain-membership"
import { ensureFirmDoconchainApiCredentials } from "./ensure-firm-doconchain-api-credentials"
import {
	missingFirmDoconchainCredentialsMessage,
	resolvePreferredDoconchainApiCredentialsDetailed,
} from "./resolve-doconchain-api-credentials"

export type DoconchainProjectCreateResult = {
	uuid: string
	documentPassword: string
}

export { resolveDoconchainDocumentPassword } from "@/utils/generate-doconchain-document-password"

function pdfFilenameForDoconchain(name: string): string {
	const base = name.trim() || "document"
	return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`
}

async function readableToBuffer(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
	}
	return Buffer.concat(chunks)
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
		private readonly files: FilesService
	) {}

	private async loadEnpForDoconchain(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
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
				mcleNo: enpProfiles.mcleNo,
				mclePeriod: enpProfiles.mclePeriod,
				mcleDate: enpProfiles.mcleDate,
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
	}): Promise<DoconchainProjectCreateResult> {
		const [fileRow] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, args.fileObjectId))
			.limit(1)
		const mime = (fileRow?.mime ?? "").toLowerCase()
		if (mime !== "application/pdf") {
			throw new Error(
				"Signing requires a PDF. Upload a PDF file, or use a different format only for local viewing."
			)
		}

		const enp = await this.loadEnpForDoconchain(args.enpUserId)
		if (!enp?.email?.trim()) {
			throw new Error("ENP profile email is required for document signing")
		}
		const govId = await assertGovernmentIdAllowsNotarialActs(args.enpUserId)
		if (!govId.ok) {
			throw new Error(govId.detail)
		}
		const commission = await assertEnpCommissionAllowsNotarialActs(args.enpUserId)
		if (!commission.ok) {
			throw new Error(commission.detail)
		}
		if (!args.subOrgIds.length) {
			throw new Error("No sub-organization context for file access")
		}

		const signingMode = args.stampLayout === "presigned" ? "pre_signed" : "live"
		if (usesDocusignForLiveSigning(signingMode)) {
			return this.createDocusignEnvelopeFromPdfFile({
				...args,
				enpEmail: enp.email.trim(),
				enpName:
					[enp.prefix, enp.firstName, enp.lastName, enp.suffix].filter(Boolean).join(" ").trim() ||
					enp.email.trim(),
			})
		}

		const { stream } = await this.files.openDownloadStreamForTenant(
			args.fileObjectId,
			args.subOrgIds
		)
		const pdf = await readableToBuffer(stream)
		const docStamp = buildDoconchainStampJsonFromEnpRow(enp, {
			sessionMode: args.sessionMode,
			layout: args.stampLayout ?? "presigned",
			notarialBook: args.notarialBook,
			entryNumber: args.entryNumber,
			publicAppUrl: publicAppUrl(),
		})
		const devMock = doconchainDevMockOnFailure()
		const resolved = await resolvePreferredDoconchainApiCredentialsDetailed(args.subOrgIds, {
			enpEmail: enp.email,
		})
		let doconchainApiCreds = resolved.creds
		if (!doconchainApiCreds && resolved.firmSubOrgIdMissingCreds) {
			try {
				doconchainApiCreds = await ensureFirmDoconchainApiCredentials({
					dc: this.dc,
					firmSubOrgId: resolved.firmSubOrgIdMissingCreds,
					enpEmail: enp.email,
					enpFirstName: enp.firstName,
					enpLastName: enp.lastName,
					log: this.log,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Auto-create firm DocOnChain credentials failed: ${msg.slice(0, 240)}`)
				// Lead with the ensure failure — outer callers truncate ~240 chars and would
				// otherwise hide it behind the long Admin paste instructions.
				throw new Error(
					`Could not auto-provision DocOnChain API credentials for ${resolved.firmNameMissingCreds?.trim() || "firm"}: ${msg.slice(0, 200)}. ${missingFirmDoconchainCredentialsMessage(resolved.firmNameMissingCreds)}`
				)
			}
		} else if (doconchainApiCreds) {
			this.log.debug(
				`DC project create using sub-org API credentials from DB for ${enp.email}`
			)
		} else {
			this.log.warn(
				`No DocOnChain sub-org API credentials in DB for ${enp.email}; using parent org env credentials`
			)
		}

		const firmDcUuid = resolved.firmDoconchainSubOrgUuid?.trim()
		if (doconchainApiCreds && firmDcUuid) {
			await ensureEnpMemberOfFirmDoconchainSubOrg({
				dc: this.dc,
				firmDoconchainSubOrgUuid: firmDcUuid,
				enpEmail: enp.email,
				enpFirstName: enp.firstName,
				enpLastName: enp.lastName,
				alsoSearchOrganizationUuids: [
					resolved.previousDoconchainSubOrgUuid,
					firmDcUuid,
				].filter((u): u is string => Boolean(u?.trim())),
				log: this.log,
			})
		}

		const tokenOpts = {
			allowOrgFallback: false,
			preferGenerated: true,
			allowMock: devMock || !this.dc.isConfigured(),
			...(doconchainApiCreds
				? {
						clientKey: doconchainApiCreds.clientKey,
						clientSecret: doconchainApiCreds.clientSecret,
					}
				: {}),
		}
		const maxCreateAttempts = 3
		// One password for the whole create/retry series so DC + our DB never drift across attempts.
		const documentPassword = resolveDoconchainDocumentPassword(args.documentPassword)

		const mintProvisionToken = async () => {
			try {
				return await this.dc.getAccessToken(enp.email, tokenOpts)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				if (
					doconchainApiCreds &&
					firmDcUuid &&
					/user not found/i.test(msg)
				) {
					this.log.warn(
						`Firm-key token mint User not found for ${enp.email}; re-syncing DocOnChain membership and retrying once`
					)
					await ensureEnpMemberOfFirmDoconchainSubOrg({
						dc: this.dc,
						firmDoconchainSubOrgUuid: firmDcUuid,
						enpEmail: enp.email,
						enpFirstName: enp.firstName,
						enpLastName: enp.lastName,
						alsoSearchOrganizationUuids: [
							resolved.previousDoconchainSubOrgUuid,
							firmDcUuid,
						].filter((u): u is string => Boolean(u?.trim())),
						log: this.log,
					})
					this.dc.clearTokenCooldownsForEmail(enp.email)
					this.dc.clearTokenCacheForEmail(enp.email)
					return this.dc.getAccessToken(enp.email, tokenOpts)
				}
				throw e
			}
		}

		for (let attempt = 0; attempt < maxCreateAttempts; attempt++) {
			if (attempt > 0) {
				this.dc.clearTokenCacheForEmail(enp.email)
			}
			const token = await mintProvisionToken()
			if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
				this.log.warn(`DC TOKEN (sensitive) ${args.logContext} email=${enp.email} token=${token}`)
			}
			const { uuid } = await this.dc.createProjectFromPdf({
				token,
				pdf,
				filename: pdfFilenameForDoconchain(args.documentName),
				documentStampJson: docStamp,
				creatorAsViewer: args.creatorAsViewer ?? false,
				userListEditable: false,
				projectType: "DOCUMENT",
				documentPassword,
				allowMock: devMock || !this.dc.isConfigured() || token.startsWith("mock_dc_token_"),
			})

			if (token.startsWith("mock_dc_token_")) {
				return { uuid, documentPassword }
			}

			const apiIntegrated = await this.dc.readProjectApiIntegrationFlag({
				token,
				projectUuid: uuid,
			})
			if (apiIntegrated !== false) {
				if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
					this.log.warn(`DC PROJECT (sensitive) ${args.logContext} uuid=${uuid} email=${enp.email}`)
				} else {
					this.log.debug(
						`DC project created ${args.logContext} uuid=…${uuid.slice(-12)} email=${enp.email} apiIntegrated=${apiIntegrated ?? "unknown"} password=set`
					)
				}
				return { uuid, documentPassword }
			}

			if (attempt < maxCreateAttempts - 1) {
				this.log.warn(
					`DC project ${args.logContext} uuid=…${uuid.slice(-12)} has is_api_integration=0; retrying create (${attempt + 2}/${maxCreateAttempts})`
				)
				continue
			}

			this.log.warn(
				`DC project ${args.logContext} uuid=…${uuid.slice(-12)} still has is_api_integration=0 after ${maxCreateAttempts} attempts`
			)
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
}
