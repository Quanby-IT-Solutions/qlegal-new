import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, eq, sql } from "drizzle-orm"
import type { Response } from "express"

import type { VerifyDocumentResult } from "@repo/contracts"
import { appointments, enpProfiles, quicksignProjects, registryActs, users } from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { db } from "@/common/database/database.client"
import { doconchainDevMockOnFailure, doconchainOrgEmailFallback } from "@/config/env.config"
import { deriveEnpCommissionRecordStatus } from "@/modules/v1/auth-profile/lib/derive-enp-commission-record-status"
import {
	formatDcCommissionValidUntil,
	formatDcRollDate,
	formatEnpSealName,
	normalizeDoconchainCommissionLookupId,
} from "@/utils/build-doconchain-document-stamp"

const MEETING_DC_DEDUPE_PREFIX = "qlegal-dc:"
const MEETING_DC_CODE_PREFIX = "qlegal-dc-code:"
const CERTIFICATE_ACCESS_TTL_MS = 15 * 60 * 1000

function escapeLikePattern(value: string): string {
	return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function parseDocumentCodeFromActDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const segment of description.split("|")) {
		const trimmed = segment.trim()
		if (trimmed.startsWith(MEETING_DC_CODE_PREFIX)) {
			return trimmed.slice(MEETING_DC_CODE_PREFIX.length).trim() || null
		}
	}
	return null
}

type CertificateAccessEntry = {
	token: string
	projectUuid: string | null
	verificationUuid: string | null
	certificateUrl: string | null
	expiresAt: number
}

export type VerifyEnpCommissionStatusResult = {
	found: boolean
	enpName: string | null
	commissionNo: string | null
	rollNo: string | null
	commissionValidUntil: string | null
	scCommissionStatus: string | null
	commissionRecordStatus: "active" | "expired" | "suspended" | null
	headline: string | null
	message: string | null
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "Electronic Notary Public"
}

function parseProjectUuidFromActDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const segment of description.split("|")) {
		const trimmed = segment.trim()
		if (trimmed.startsWith(MEETING_DC_DEDUPE_PREFIX)) {
			const uuid = trimmed.slice(MEETING_DC_DEDUPE_PREFIX.length).trim()
			return uuid || null
		}
	}
	return null
}

@Injectable()
export class VerifyService {
	private readonly log = new Logger(VerifyService.name)
	private readonly certificateAccess = new Map<string, CertificateAccessEntry>()

	constructor(private readonly dc: DoconchainAdapterService) {}

	async verifyDocument(input: {
		code?: string
		qrCode?: string
		actNumber?: string
		projectUuid?: string
		pdf?: Buffer
		filename?: string
	}): Promise<VerifyDocumentResult> {
		const now = new Date()
		const nowIso = now.toISOString()
		const code = (input.code ?? input.qrCode)?.trim() || undefined
		const actNumber = input.actNumber?.trim() || undefined
		const projectUuidInput = input.projectUuid?.trim() || undefined
		const hasPdf = Boolean(input.pdf && input.pdf.length > 0)

		if (!code && !hasPdf) {
			throw new BadRequestException("Provide a document code or upload a PDF file.")
		}

		if (hasPdf && input.pdf) {
			const mimeHint = (input.filename ?? "").toLowerCase()
			if (!mimeHint.endsWith(".pdf") && input.pdf.subarray(0, 5).toString("utf8") !== "%PDF-") {
				throw new BadRequestException("Only PDF documents can be verified.")
			}
		}

		// Prefer the local notarial ledger (backfilled vault code + optional archived PDF) so
		// verification keeps working after DocOnChain is removed. Fall through to live DocOnChain
		// only when this code is not on file yet.
		if (code && !hasPdf) {
			const local = await this.verifyFromLocalLedger({
				code,
				actNumber,
				projectUuid: projectUuidInput,
				now,
				nowIso,
			})
			if (local) return local
		}

		let registryContext = await this.loadRegistryContext({
			actNumber,
			projectUuid: projectUuidInput,
			code,
		})
		const tokenEmail = registryContext.enpEmail ?? doconchainOrgEmailFallback() ?? null

		if (!tokenEmail) {
			return this.failureResult({
				now,
				nowIso,
				verificationStatus: "unavailable",
				reason:
					"Could not determine which notary performed this act. Provide an act number or contact support.",
				message: "Verification is temporarily unavailable.",
				registryContext,
			})
		}

		const devMock = doconchainDevMockOnFailure()
		const tokenOpts = {
			allowOrgFallback: true,
			allowMock: devMock || !this.dc.isConfigured(),
		} as const

		let token: string
		try {
			token = await this.dc.getAccessToken(tokenEmail, tokenOpts)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Verify: DocOnChain token failed for ${tokenEmail}: ${msg.slice(0, 200)}`)
			return this.failureResult({
				now,
				nowIso,
				verificationStatus: "unavailable",
				reason: "Could not connect to DocOnChain verification.",
				message: msg.slice(0, 240),
				registryContext,
			})
		}

		let resolved = await this.dc.resolveDoconchainVerifyUserUuid(token)
		// Memory-cached opaque tokens skip auth/verify; another remint can revoke them while this
		// process still serves the dead Bearer. Remint once on 401 from GET /my/profile.
		if (!resolved.uuid && resolved.unauthorized) {
			this.log.warn(
				`Verify: DocOnChain /my/profile 401 for ${tokenEmail}; clearing token cache and reminting once`
			)
			await this.dc.clearTokenCacheForEmail(tokenEmail)
			try {
				token = await this.dc.getAccessToken(tokenEmail, tokenOpts)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Verify: DocOnChain remint after profile 401 failed for ${tokenEmail}: ${msg.slice(0, 200)}`
				)
				return this.failureResult({
					now,
					nowIso,
					verificationStatus: "unavailable",
					reason: "Could not connect to DocOnChain verification.",
					message: msg.slice(0, 240),
					registryContext,
				})
			}
			resolved = await this.dc.resolveDoconchainVerifyUserUuid(token)
		}

		const userUuid = resolved.uuid
		if (!userUuid) {
			return this.failureResult({
				now,
				nowIso,
				verificationStatus: "unavailable",
				reason:
					"Could not resolve DocOnChain user uuid (GET /my/profile). Ensure the notary/org token is valid, or set DOCONCHAIN_VERIFY_USER_UUID.",
				message:
					"Document verification could not determine the DocOnChain account for this document.",
				registryContext,
			})
		}

		const dcResult = await this.dc.verifyDocumentAuthenticity({
			token,
			userUuid,
			code,
			pdf: input.pdf,
			filename: input.filename,
			allowMock: devMock || !this.dc.isConfigured() || token.startsWith("mock_dc_token_"),
		})

		const verifiedAt = dcResult.verifiedAt ?? nowIso

		if (dcResult.ok) {
			const doconchainVerificationUuid = dcResult.verificationUuid?.trim() || null
			let doconchainProjectUuid =
				dcResult.projectUuid?.trim() ||
				projectUuidInput ||
				registryContext.doconchainProjectUuid ||
				null

			let doconchainDetails: VerifyDocumentResult["doconchainDetails"] = null
			let certificateAccessKey: string | null = null
			let hasCertificateOfCompletion = false
			let certificateUrl: string | null = null

			if (!token.startsWith("mock_dc_token_") && doconchainVerificationUuid) {
				const show = await this.dc.fetchDoconchainVerificationDetails({
					token,
					verificationUuid: doconchainVerificationUuid,
				})
				doconchainProjectUuid = doconchainProjectUuid || show.projectUuid?.trim() || null
				doconchainDetails = {
					documentName: show.documentName,
					verificationDate: show.verificationDate,
					projectName: show.projectName,
					projectReferenceNumber: show.projectReferenceNumber,
					projectUuid: show.projectUuid,
					doconchainStatus: show.status,
					signers: show.signers,
				}

				if (doconchainProjectUuid) {
					const passport = await this.dc.fetchProjectPassportCertificateUrl({
						token,
						projectUuid: doconchainProjectUuid,
					})
					certificateUrl = passport.certificateUrl
				}

				if (certificateUrl) {
					certificateAccessKey = this.issueCertificateAccess({
						token,
						projectUuid: doconchainProjectUuid,
						verificationUuid: doconchainVerificationUuid,
						certificateUrl,
					})
					hasCertificateOfCompletion = true
				} else if (doconchainProjectUuid) {
					this.log.warn(
						`Verify: passport certificate_url missing for project ${doconchainProjectUuid.slice(0, 12)}`
					)
				}
			}

			// A code alone finds no register entry up front: the lookup reads an act number or a
			// project uuid. DocOnChain has now named the project, so read the register by it, or
			// the notary, the act number and the date come back empty for a sealed document.
			if (!registryContext.actId && doconchainProjectUuid) {
				registryContext = await this.loadRegistryContext({ projectUuid: doconchainProjectUuid })
			}

			return {
				isValid: true,
				verificationStatus: dcResult.status,
				documentId: registryContext.actId,
				documentCode: dcResult.documentCode,
				actNumber: registryContext.actNumber,
				title: registryContext.title ?? doconchainDetails?.projectName ?? null,
				enpName: registryContext.enpName,
				executedAt: registryContext.executedAt,
				verifiedAt,
				reason: null,
				message: dcResult.message,
				doconchainProjectUuid,
				doconchainVerificationUuid,
				certificateAccessKey,
				hasCertificateOfCompletion,
				doconchainDetails,
				createdAt: now,
				updatedAt: now,
			}
		}

		return {
			isValid: false,
			verificationStatus: dcResult.status,
			documentId: registryContext.actId,
			documentCode: dcResult.documentCode ?? code ?? null,
			actNumber: registryContext.actNumber,
			title: registryContext.title,
			enpName: registryContext.enpName,
			executedAt: registryContext.executedAt,
			verifiedAt,
			reason: dcResult.message,
			message: dcResult.message,
			doconchainProjectUuid:
				dcResult.projectUuid?.trim() || projectUuidInput || registryContext.doconchainProjectUuid,
			doconchainVerificationUuid: dcResult.verificationUuid?.trim() || null,
			certificateAccessKey: null,
			hasCertificateOfCompletion: false,
			doconchainDetails: null,
			createdAt: now,
			updatedAt: now,
		}
	}

	async streamCertificateOfCompletion(
		accessKey: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		const key = accessKey.trim()
		if (!key) throw new NotFoundException("Certificate access key is required.")

		const entry = this.certificateAccess.get(key)
		if (!entry || Date.now() > entry.expiresAt) {
			this.certificateAccess.delete(key)
			throw new NotFoundException(
				"Certificate access expired. Verify the document again to view the Certificate of Completion."
			)
		}

		const ok = await this.dc.streamCertificateOfCompletionToResponse(res, {
			token: entry.token,
			projectUuid: entry.projectUuid,
			verificationUuid: entry.verificationUuid,
			certificateUrl: entry.certificateUrl,
			asAttachment: opts?.download === true,
		})
		if (!ok) {
			throw new NotFoundException(
				"Could not load the Certificate of Completion PDF from DocOnChain."
			)
		}
	}

	private issueCertificateAccess(args: {
		token: string
		projectUuid: string | null
		verificationUuid: string | null
		certificateUrl: string
	}): string {
		const key = randomUUID()
		this.certificateAccess.set(key, {
			token: args.token,
			projectUuid: args.projectUuid,
			verificationUuid: args.verificationUuid,
			certificateUrl: args.certificateUrl,
			expiresAt: Date.now() + CERTIFICATE_ACCESS_TTL_MS,
		})
		if (this.certificateAccess.size > 500) this.pruneCertificateAccess()
		return key
	}

	private pruneCertificateAccess(): void {
		const now = Date.now()
		for (const [key, entry] of this.certificateAccess) {
			if (entry.expiresAt <= now) this.certificateAccess.delete(key)
		}
	}

	private failureResult(args: {
		now: Date
		nowIso: string
		verificationStatus: string
		reason: string
		message: string
		registryContext: Awaited<ReturnType<VerifyService["loadRegistryContext"]>>
	}): VerifyDocumentResult {
		return {
			isValid: false,
			verificationStatus: args.verificationStatus,
			documentId: args.registryContext.actId,
			documentCode: null,
			actNumber: args.registryContext.actNumber,
			title: args.registryContext.title,
			enpName: args.registryContext.enpName,
			executedAt: args.registryContext.executedAt,
			verifiedAt: args.nowIso,
			reason: args.reason,
			message: args.message,
			doconchainProjectUuid: args.registryContext.doconchainProjectUuid,
			doconchainVerificationUuid: null,
			certificateAccessKey: null,
			hasCertificateOfCompletion: false,
			doconchainDetails: null,
			createdAt: args.now,
			updatedAt: args.now,
		}
	}

	/**
	 * Local ledger path for DocOnChain-era vault codes stored as `qlegal-dc-code:…` on the
	 * registry act (and optionally an archived sealed PDF on the QuickSign project). Returns
	 * null when the code is not on file so callers can fall through to live DocOnChain.
	 */
	private async verifyFromLocalLedger(args: {
		code: string
		actNumber?: string
		projectUuid?: string
		now: Date
		nowIso: string
	}): Promise<VerifyDocumentResult | null> {
		const act = await this.findActByDocumentCode(args.code)
		if (!act) return null

		if (args.actNumber && act.actNumber !== args.actNumber) {
			this.log.warn(
				`Verify local ledger: code ${args.code.slice(0, 12)}… matches act ${act.actNumber} but request sent ${args.actNumber}`
			)
			return null
		}

		const storedCode = parseDocumentCodeFromActDescription(act.description) ?? args.code
		const doconchainProjectUuid =
			parseProjectUuidFromActDescription(act.description) ??
			(args.projectUuid?.trim() || null)

		if (
			args.projectUuid?.trim() &&
			doconchainProjectUuid &&
			args.projectUuid.trim() !== doconchainProjectUuid
		) {
			return null
		}

		let title = act.title
		let hasArchive = false
		if (doconchainProjectUuid) {
			const [project] = await db
				.select({
					title: quicksignProjects.title,
					notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.doconchainProjectUuid, doconchainProjectUuid))
				.limit(1)
			if (project?.title?.trim()) title = project.title.trim()
			hasArchive = Boolean(project?.notarizedFileObjectId)
		}

		const enpName = await this.loadEnpDisplayName(act.enpUserId)

		return {
			isValid: true,
			verificationStatus: "verified",
			documentId: act.id,
			documentCode: storedCode,
			actNumber: act.actNumber,
			title,
			enpName,
			executedAt: act.executedAt.toISOString(),
			verifiedAt: args.nowIso,
			reason: null,
			message: hasArchive
				? "Verified against the local sealed document ledger."
				: "Verified against the notarial register (document code on file).",
			doconchainProjectUuid,
			doconchainVerificationUuid: null,
			certificateAccessKey: null,
			hasCertificateOfCompletion: false,
			doconchainDetails: null,
			createdAt: args.now,
			updatedAt: args.now,
		}
	}

	private async findActByDocumentCode(
		code: string
	): Promise<typeof registryActs.$inferSelect | null> {
		const trimmed = code.trim()
		if (!trimmed) return null
		const needle = `${MEETING_DC_CODE_PREFIX}${escapeLikePattern(trimmed)}`
		const rows = await db
			.select()
			.from(registryActs)
			.where(sql`${registryActs.description} LIKE ${`%${needle}%`} ESCAPE '\\'`)
			.limit(25)
		const lower = trimmed.toLowerCase()
		return (
			rows.find(
				row => parseDocumentCodeFromActDescription(row.description)?.toLowerCase() === lower
			) ?? null
		)
	}

	private async loadRegistryContext(input: {
		actNumber?: string
		projectUuid?: string
		code?: string
	}): Promise<{
		actId: string | null
		actNumber: string | null
		title: string | null
		enpName: string | null
		executedAt: string | null
		enpEmail: string | null
		doconchainProjectUuid: string | null
	}> {
		const empty = {
			actId: null,
			actNumber: null,
			title: null,
			enpName: null,
			executedAt: null,
			enpEmail: null,
			doconchainProjectUuid: input.projectUuid?.trim() || null,
		}

		let actRow: typeof registryActs.$inferSelect | undefined

		if (input.actNumber) {
			const [row] = await db
				.select()
				.from(registryActs)
				.where(eq(registryActs.actNumber, input.actNumber))
				.limit(1)
			actRow = row
		} else if (input.projectUuid) {
			const needle = `${MEETING_DC_DEDUPE_PREFIX}${input.projectUuid}`
			const [row] = await db
				.select()
				.from(registryActs)
				.where(sql`${registryActs.description} LIKE ${`%${needle}%`}`)
				.limit(1)
			actRow = row
		} else if (input.code?.trim()) {
			actRow = (await this.findActByDocumentCode(input.code.trim())) ?? undefined
		}

		if (!actRow && input.projectUuid) {
			const [qs] = await db
				.select({ enpUserId: appointments.enpUserId })
				.from(quicksignProjects)
				.innerJoin(appointments, eq(quicksignProjects.appointmentId, appointments.id))
				.where(eq(quicksignProjects.doconchainProjectUuid, input.projectUuid))
				.limit(1)
			if (qs?.enpUserId) {
				const enpEmail = await this.loadEnpEmail(qs.enpUserId)
				return { ...empty, enpEmail, doconchainProjectUuid: input.projectUuid }
			}
		}

		if (!actRow) return empty

		const enpEmail = await this.loadEnpEmail(actRow.enpUserId)
		const enpName = await this.loadEnpDisplayName(actRow.enpUserId)
		const doconchainProjectUuid =
			parseProjectUuidFromActDescription(actRow.description) ?? empty.doconchainProjectUuid

		return {
			actId: actRow.id,
			actNumber: actRow.actNumber,
			title: actRow.title,
			enpName,
			executedAt: actRow.executedAt.toISOString(),
			enpEmail,
			doconchainProjectUuid,
		}
	}

	private async loadEnpEmail(userId: string): Promise<string | null> {
		const [row] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return row?.email?.trim() || null
	}

	private async loadEnpDisplayName(userId: string): Promise<string | null> {
		const [profile] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (profile) return formatEnpName(profile)

		const [user] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return user?.name?.trim() || null
	}

	async lookupEnpCommissionStatus(input: {
		commissionNo: string
		rollNo: string
	}): Promise<VerifyEnpCommissionStatusResult> {
		const commissionKey = normalizeDoconchainCommissionLookupId(input.commissionNo, "NPN")
		const rollKey = normalizeDoconchainCommissionLookupId(input.rollNo, "RN")
		if (!commissionKey || !rollKey) {
			throw new BadRequestException("commission and roll are required.")
		}

		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				sealDisplayName: enpProfiles.sealDisplayName,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				scCommissionStatus: enpProfiles.scCommissionStatus,
				certificateStatus: enpProfiles.certificateStatus,
			})
			.from(enpProfiles)
			.where(
				and(
					sql`regexp_replace(trim(lower(coalesce(${enpProfiles.npnCommissionNo}, ''))), '^npn-?', '') = ${commissionKey}`,
					sql`regexp_replace(trim(lower(coalesce(${enpProfiles.rollNo}, ''))), '^rn-?', '') = ${rollKey}`
				)
			)
			.limit(1)

		if (!row) {
			return {
				found: false,
				enpName: null,
				commissionNo: null,
				rollNo: null,
				commissionValidUntil: null,
				scCommissionStatus: null,
				commissionRecordStatus: null,
				headline: "Not found",
				message: "No Electronic Notary Public matches that commission and roll number.",
			}
		}

		const enpName = formatEnpSealName(row)
		const commissionRecordStatus = deriveEnpCommissionRecordStatus(row)
		const commissionValidUntil = formatDcCommissionValidUntil(row.commissionValidUntil) || null
		const scStatus = row.scCommissionStatus?.trim() || null

		const { headline, message } = describePublicEnpCommissionStatus({
			commissionRecordStatus,
			scCommissionStatus: scStatus,
			commissionValidUntil,
		})

		return {
			found: true,
			enpName,
			commissionNo: row.npnCommissionNo?.trim() || input.commissionNo.trim(),
			rollNo: row.rollNo?.trim() || input.rollNo.trim(),
			commissionValidUntil,
			scCommissionStatus: scStatus,
			commissionRecordStatus,
			headline,
			message,
		}
	}

	/**
	 * Public letterhead QR target. Returns the ENP photo and notarial credentials only.
	 */
	async lookupEnpPublicProfile(userId: string): Promise<VerifyEnpPublicProfileResult> {
		const id = userId.trim()
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				sealDisplayName: enpProfiles.sealDisplayName,
				image: users.image,
				rollNo: enpProfiles.rollNo,
				rollDate: enpProfiles.rollDate,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				scCommissionStatus: enpProfiles.scCommissionStatus,
				certificateStatus: enpProfiles.certificateStatus,
				ptrNo: enpProfiles.ptrNo,
				ptrDate: enpProfiles.ptrDate,
				ptrLocation: enpProfiles.ptrLocation,
				ibpNo: enpProfiles.ibpNo,
				ibpDate: enpProfiles.ibpDate,
				ibpChapter: enpProfiles.ibpChapter,
				mcleNo: enpProfiles.mcleNo,
				mcleStatus: enpProfiles.mcleStatus,
				mclePeriod: enpProfiles.mclePeriod,
				mcleDate: enpProfiles.mcleDate,
				ulasCompliance: enpProfiles.ulasCompliance,
				ulasNote: enpProfiles.ulasNote,
				ulasDate: enpProfiles.ulasDate,
				notaryAddress: enpProfiles.notaryAddress,
				commissionArea: enpProfiles.cityProvince,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, id))
			.limit(1)

		if (!row) {
			return emptyEnpPublicProfile(
				"Not found",
				"No Electronic Notary Public matches this verification link."
			)
		}

		const commissionRecordStatus = deriveEnpCommissionRecordStatus(row)
		const commissionValidUntil = formatDcRollDate(row.commissionValidUntil) || null
		const scStatus = present(row.scCommissionStatus)
		const { headline, message } = describePublicEnpCommissionStatus({
			commissionRecordStatus,
			scCommissionStatus: scStatus,
			commissionValidUntil,
		})

		return {
			found: true,
			enpName: formatEnpSealName(row),
			avatarUrl: publicProfilePhotoUrl(row.image),
			rollNo: present(row.rollNo),
			rollDate: formatDcRollDate(row.rollDate) || null,
			commissionNo: present(row.npnCommissionNo),
			commissionValidUntil,
			scCommissionStatus: scStatus,
			commissionRecordStatus,
			ptrNo: present(row.ptrNo),
			ptrDate: formatDcRollDate(row.ptrDate) || null,
			ptrLocation: present(row.ptrLocation),
			ibpNo: present(row.ibpNo),
			ibpDate: present(row.ibpDate),
			ibpChapter: present(row.ibpChapter),
			mcleNo: present(row.mcleNo),
			mcleStatus: row.mcleStatus ?? null,
			mclePeriod: present(row.mclePeriod),
			mcleDate: formatDcRollDate(row.mcleDate) || null,
			ulasCompliance: present(row.ulasCompliance),
			ulasNote: present(row.ulasNote),
			ulasDate: formatDcRollDate(row.ulasDate) || null,
			officeAddress: present(row.notaryAddress),
			commissionArea: present(row.commissionArea),
			headline,
			message,
		}
	}
}

function describePublicEnpCommissionStatus(input: {
	commissionRecordStatus: "active" | "expired" | "suspended"
	scCommissionStatus: string | null
	commissionValidUntil: string | null
}): { headline: string; message: string } {
	if (input.commissionRecordStatus === "active") {
		const sc = input.scCommissionStatus?.toLowerCase()
		if (sc && sc !== "active") {
			return {
				headline: "Commission status needs review",
				message: `Supreme Court registry reports: ${input.scCommissionStatus}. Confirm with the ENP before relying on this notarization.`,
			}
		}
		return {
			headline: "Commission active",
			message: input.commissionValidUntil
				? `This ENP's electronic notarial commission is active through ${input.commissionValidUntil}.`
				: "This ENP's electronic notarial commission is active.",
		}
	}

	if (input.commissionRecordStatus === "suspended") {
		return {
			headline: "Commission not active",
			message: input.scCommissionStatus
				? `Supreme Court registry reports: ${input.scCommissionStatus}. This ENP may not perform notarial acts.`
				: "This ENP's commission is suspended or revoked and may not perform notarial acts.",
		}
	}

	return {
		headline: "Commission expired",
		message: input.commissionValidUntil
			? `This ENP's commission validity ended on ${input.commissionValidUntil}.`
			: "This ENP's commission validity has expired.",
	}
}

export type VerifyEnpPublicProfileResult = {
	found: boolean
	enpName: string | null
	avatarUrl: string | null
	rollNo: string | null
	rollDate: string | null
	commissionNo: string | null
	commissionValidUntil: string | null
	scCommissionStatus: string | null
	commissionRecordStatus: "active" | "expired" | "suspended" | null
	ptrNo: string | null
	ptrDate: string | null
	ptrLocation: string | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter: string | null
	mcleNo: string | null
	mcleStatus: "newly_admitted" | "practicing" | null
	mclePeriod: string | null
	mcleDate: string | null
	ulasCompliance: string | null
	ulasNote: string | null
	ulasDate: string | null
	officeAddress: string | null
	commissionArea: string | null
	headline: string | null
	message: string | null
}

function present(value: string | null | undefined): string | null {
	const trimmed = value?.trim()
	return trimmed ? trimmed : null
}

/** Only expose the public profile-photo route or an https URL. */
function publicProfilePhotoUrl(image: string | null): string | null {
	const value = present(image)
	if (!value) return null
	if (value.startsWith("/api/v1/profile-photos/")) return value
	if (value.startsWith("https://")) return value
	return null
}

function emptyEnpPublicProfile(headline: string, message: string): VerifyEnpPublicProfileResult {
	return {
		found: false,
		enpName: null,
		avatarUrl: null,
		rollNo: null,
		rollDate: null,
		commissionNo: null,
		commissionValidUntil: null,
		scCommissionStatus: null,
		commissionRecordStatus: null,
		ptrNo: null,
		ptrDate: null,
		ptrLocation: null,
		ibpNo: null,
		ibpDate: null,
		ibpChapter: null,
		mcleNo: null,
		mcleStatus: null,
		mclePeriod: null,
		mcleDate: null,
		ulasCompliance: null,
		ulasNote: null,
		ulasDate: null,
		officeAddress: null,
		commissionArea: null,
		headline,
		message,
	}
}
