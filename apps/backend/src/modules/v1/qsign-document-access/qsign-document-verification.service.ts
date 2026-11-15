import { Injectable } from "@nestjs/common"
import { and, desc, eq, inArray, like } from "drizzle-orm"
import type { Request } from "express"

import type { DocumentVerificationParty, DocumentVerificationResult } from "@repo/contracts"
import {
	enpProfiles,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	users,
} from "@repo/db/schema"
import { formatVerificationCode, normalizeVerificationCode } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"
import { getClientIp } from "@/common/http/client-ip"
import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import {
	actTypeLabel,
	liveNotarialRegistryId,
	publicPartiesFromAct,
	scannedCodeForTrail,
} from "./lib/public-verification-record"
import {
	findQsignDocumentAccessByCode,
	projectIdsForQsignDocumentAccess,
	type QsignDocumentAccessRow,
} from "./lib/qsign-document-access.lookup"
import { qsignDocumentRoleOf } from "./lib/qsign-document-party"
import {
	recordQsignVerificationEvent,
	type QsignVerificationChannel,
} from "./lib/record-qsign-verification-event"
import { mintVerificationSessionId } from "./lib/verification-session-id"
import { effectiveVerifierView } from "./lib/verifier-view-setting"

/** Scans per client IP. A page load makes one call, so this is generous for people. */
const SCANS_PER_IP = { limit: 60, windowMs: 60_000 }
/**
 * Unknown-code scans per client IP. Codes carry 50 random bits, so guessing is hopeless
 * anyway; this just stops a script from flooding the trail with misses.
 */
const MISSES_PER_IP = { limit: 20, windowMs: 15 * 60_000 }

function personName(parts: Array<string | null | undefined>): string {
	return parts
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
}

/**
 * Tier 1 of the SC "Uniform Verification - Electronically Notarized Document" flow
 * (QR Verification V3): anyone with the QR or code sees VERIFIED and the public notarial
 * metadata, with no password. Every scan, found or not, is one verification session in
 * `qsign_verification_events`.
 *
 * The full document stays gated (parties' password today, the Tier 2 email code later).
 */
@Injectable()
export class QsignDocumentVerificationService {
	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	private async limit(key: string, params: { limit: number; windowMs: number }, message: string) {
		try {
			// Fail open on a Redis outage (memory fallback): verification must stay available.
			await this.rateLimit.check(key, { ...params, message })
		} catch (error) {
			rethrowOrpcAsHttpException(error)
		}
	}

	async verify(
		rawCode: string,
		req: Request,
		channel: QsignVerificationChannel
	): Promise<DocumentVerificationResult> {
		const ip = getClientIp(req)
		await this.limit(
			`document-verification-ip:${ip}`,
			SCANS_PER_IP,
			"Too many verification requests from this address. Try again in a minute."
		)
		const checkedAt = new Date()
		const sessionId = mintVerificationSessionId(checkedAt)
		const access = await findQsignDocumentAccessByCode(rawCode)
		if (!access) {
			await this.limit(
				`document-verification-miss-ip:${ip}`,
				MISSES_PER_IP,
				"Too many unknown codes from this address. Check the code and try again in 15 minutes."
			)
			const scannedCode = scannedCodeForTrail(rawCode)
			await recordQsignVerificationEvent({
				sessionId,
				access: null,
				scannedCode: normalizeVerificationCode(scannedCode) ?? scannedCode,
				event: "scan_not_found",
				channel,
				req,
				now: checkedAt,
			})
			return {
				status: "not_found",
				verificationSessionId: sessionId,
				checkedAt: checkedAt.toISOString(),
				scannedCode,
			}
		}

		const result = await this.publicRecord(
			access,
			sessionId,
			checkedAt,
			req.qlegalSessionContext?.userId ?? null
		)
		await recordQsignVerificationEvent({
			sessionId,
			access,
			scannedCode: access.verificationCode,
			event: "scan_verified",
			channel,
			req,
			// A voided ENB entry stays `scan_verified` (no new event value, so no migration);
			// the trail reads the outcome from metadata.
			metadata: result.status === "verified" && result.entryVoided ? { result: "voided" } : null,
			now: checkedAt,
		})
		return result
	}

	private async publicRecord(
		access: QsignDocumentAccessRow,
		sessionId: string,
		checkedAt: Date,
		viewerUserId: string | null
	): Promise<DocumentVerificationResult> {
		const [project] = await db
			.select({
				title: quicksignProjects.title,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
			.limit(1)
		const documentFileObjectId = access.documentFileObjectId ?? project?.documentFileObjectId
		const [act, notary, viewerRole] = await Promise.all([
			documentFileObjectId ? this.enbAct(access.enpUserId, documentFileObjectId) : null,
			this.notary(access.enpUserId),
			qsignDocumentRoleOf(access, viewerUserId),
		])
		let parties: DocumentVerificationParty[] = publicPartiesFromAct(act?.parties)
		if (!parties.length) parties = await this.signerParties(access)
		const nrid = liveNotarialRegistryId(act?.scExternalRef, act?.scEnvironment)
		return {
			status: "verified",
			verificationSessionId: sessionId,
			checkedAt: checkedAt.toISOString(),
			verificationCode: formatVerificationCode(access.verificationCode),
			document: {
				title: project?.title?.trim() || act?.title?.trim() || "Notarized document",
				documentType: actTypeLabel(act?.actType),
				notarizedAt: (act?.executedAt ?? access.sealedAt).toISOString(),
				sealedAt: access.sealedAt.toISOString(),
			},
			parties,
			notary,
			enbEntryNumber: act?.entryNumber?.trim() || null,
			notarialRegistryId: nrid,
			scSyncStatus: nrid ? "synced" : "pending",
			entryVoided: act?.completionStatus === "void",
			fullDocumentView: {
				...effectiveVerifierView(access, checkedAt),
				viewerIsParty: viewerRole !== null,
			},
		}
	}

	/**
	 * Identifiers for exports and the trail header: title, ENB entry number and the NRID
	 * (null while not synced, shown as "Pending SC sync").
	 */
	async documentIdentity(access: QsignDocumentAccessRow): Promise<{
		verificationCode: string
		title: string
		enbEntryNumber: string | null
		notarialRegistryId: string | null
		scSyncStatus: "synced" | "pending"
		entryVoided: boolean
	}> {
		const [project] = await db
			.select({
				title: quicksignProjects.title,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
			.limit(1)
		const documentFileObjectId = access.documentFileObjectId ?? project?.documentFileObjectId
		const act = documentFileObjectId
			? await this.enbAct(access.enpUserId, documentFileObjectId)
			: null
		const nrid = liveNotarialRegistryId(act?.scExternalRef, act?.scEnvironment)
		return {
			verificationCode: formatVerificationCode(access.verificationCode),
			title: project?.title?.trim() || act?.title?.trim() || "Notarized document",
			enbEntryNumber: act?.entryNumber?.trim() || null,
			notarialRegistryId: nrid,
			scSyncStatus: nrid ? "synced" : "pending",
			entryVoided: act?.completionStatus === "void",
		}
	}

	/** The ENB act for the sealed document (same key the verification page already uses). */
	private async enbAct(enpUserId: string, documentFileObjectId: string) {
		const [act] = await db
			.select({
				title: registryActs.title,
				actType: registryActs.actType,
				executedAt: registryActs.executedAt,
				parties: registryActs.parties,
				entryNumber: registryActs.entryNumber,
				scExternalRef: registryActs.scExternalRef,
				scEnvironment: registryActs.scEnvironment,
				completionStatus: registryActs.completionStatus,
			})
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, enpUserId),
					like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
				)
			)
			.orderBy(desc(registryActs.updatedAt))
			.limit(1)
		return act ?? null
	}

	/** Public notary identity: name and roll number only (no email, no commission detail). */
	private async notary(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				middleName: enpProfiles.middleName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				userName: users.name,
			})
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, enpUserId))
			.limit(1)
		const profileName = personName([
			row?.prefix,
			row?.firstName,
			row?.middleName,
			row?.lastName,
			row?.suffix,
		])
		return {
			name: profileName || row?.userName?.trim() || "Electronic Notary Public",
			rollNumber: row?.rollNo?.trim() || null,
		}
	}

	/** Fallback when no ENB entry is linked: the sealed project's signers (names only). */
	private async signerParties(
		access: QsignDocumentAccessRow
	): Promise<DocumentVerificationParty[]> {
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const signers = await db
			.select({
				firstName: quicksignSigners.firstName,
				lastName: quicksignSigners.lastName,
				role: quicksignSigners.role,
			})
			.from(quicksignSigners)
			.where(inArray(quicksignSigners.projectId, projectIds))
			.orderBy(quicksignSigners.sequenceOrder)
		const seen = new Set<string>()
		const parties: DocumentVerificationParty[] = []
		for (const signer of signers) {
			if (signer.role === "notary") continue
			const name = personName([signer.firstName, signer.lastName])
			if (!name) continue
			const key = `${signer.role}:${name.toLowerCase()}`
			if (seen.has(key)) continue
			seen.add(key)
			parties.push({ name, role: signer.role })
		}
		return parties
	}
}
