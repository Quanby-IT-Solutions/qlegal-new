import { BadRequestException, Injectable } from "@nestjs/common"
import { and, desc, eq, inArray, like } from "drizzle-orm"
import type { Request } from "express"

import type {
	DocumentHashLegacyVerified,
	DocumentHashLookupResult,
	DocumentVerificationParty,
	DocumentVerificationResult,
} from "@repo/contracts"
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

import { documentRevisionInfo } from "./lib/document-revision-info"
import {
	actTypeLabel,
	liveNotarialRegistryId,
	publicPartiesFromAct,
	scannedCodeForTrail,
} from "./lib/public-verification-record"
import {
	findArchivedNotarizedProjectBySha256,
	findQsignDocumentAccessByCode,
	findQsignDocumentAccessBySha256,
	findSealedQsignProjectBySha256,
	normalizeSha256Hex,
	projectIdsForQsignDocumentAccess,
	type ArchivedNotarizedProjectRow,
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

/** How the scan was made, kept in the event metadata (no channel change, no migration). */
export type QsignVerificationMethod = "upload"

/** Trail form of an uploaded file's fingerprint: `sha256:` plus the first 12 hex digits. */
function hashForTrail(sha256: string): string {
	return `sha256:${sha256.slice(0, 12)}`
}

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
		channel: QsignVerificationChannel,
		method?: QsignVerificationMethod
	): Promise<DocumentVerificationResult> {
		// `?via=upload`: the page opened after a PDF upload matched this code. The single
		// scan event for that verification is logged here, marked as an upload.
		const methodMeta = method ? { method } : null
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
				metadata: methodMeta,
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
			// the trail reads the outcome (and an upload's method) from metadata.
			metadata:
				result.status === "verified" && result.entryVoided
					? { result: "voided", ...methodMeta }
					: methodMeta,
			now: checkedAt,
		})
		return result
	}

	/**
	 * Upload verification by the SHA-256 of the file's exact bytes (hashed in the browser,
	 * or by `POST /verify/document/upload`). Nothing is parsed, so password-protected PDFs
	 * work. A match on an access row returns its QS code only: the verify page then loads
	 * `/verify/document/{code}?via=upload`, which logs the one `scan_verified` event. A
	 * pre-code seal (no access row) is answered and logged here; a miss logs
	 * `scan_not_found`. All logged as `manual_entry` with `metadata.method = "upload"`.
	 */
	async lookupByHash(rawSha256: string, req: Request): Promise<DocumentHashLookupResult> {
		const sha256 = normalizeSha256Hex(rawSha256)
		if (!sha256) {
			throw new BadRequestException("Expected the file's SHA-256 as 64 hexadecimal characters.")
		}
		const ip = getClientIp(req)
		await this.limit(
			`document-verification-ip:${ip}`,
			SCANS_PER_IP,
			"Too many verification requests from this address. Try again in a minute."
		)

		const access = await findQsignDocumentAccessBySha256(sha256)
		if (access) {
			return {
				status: "matched",
				verificationCode: formatVerificationCode(access.verificationCode),
			}
		}

		const checkedAt = new Date()
		const sessionId = mintVerificationSessionId(checkedAt)
		const legacy =
			(await findSealedQsignProjectBySha256(sha256)) ??
			(await findArchivedNotarizedProjectBySha256(sha256))
		if (legacy) {
			const result = await this.legacyRecord(legacy, sessionId, checkedAt)
			await recordQsignVerificationEvent({
				sessionId,
				access: null,
				scannedCode: hashForTrail(sha256),
				event: "scan_verified",
				channel: "manual_entry",
				req,
				metadata: {
					method: "upload",
					legacy: true,
					quicksignProjectId: legacy.id,
					...(result.entryVoided ? { result: "voided" } : {}),
				},
				now: checkedAt,
			})
			return result
		}

		await this.limit(
			`document-verification-miss-ip:${ip}`,
			MISSES_PER_IP,
			"Too many unmatched files from this address. Try again in 15 minutes."
		)
		await recordQsignVerificationEvent({
			sessionId,
			access: null,
			scannedCode: hashForTrail(sha256),
			event: "scan_not_found",
			channel: "manual_entry",
			req,
			metadata: { method: "upload" },
			now: checkedAt,
		})
		return {
			status: "not_found",
			verificationSessionId: sessionId,
			checkedAt: checkedAt.toISOString(),
		}
	}

	/**
	 * The public record of a seal that predates QS codes: no more than Tier 1 shows (less:
	 * no parties and no document view), read from the same ENB entry key.
	 */
	private async legacyRecord(
		project: ArchivedNotarizedProjectRow,
		sessionId: string,
		checkedAt: Date
	): Promise<DocumentHashLegacyVerified> {
		const [act, notary] = await Promise.all([
			project.documentFileObjectId
				? this.enbAct(project.enpUserId, project.documentFileObjectId)
				: null,
			this.notary(project.enpUserId),
		])
		const sealedAt = project.sealedAt ?? checkedAt
		const nrid = liveNotarialRegistryId(act?.scExternalRef, act?.scEnvironment)
		return {
			status: "legacy_verified",
			verificationSessionId: sessionId,
			checkedAt: checkedAt.toISOString(),
			document: {
				title: project.title?.trim() || act?.title?.trim() || "Notarized document",
				documentType: actTypeLabel(act?.actType),
				notarizedAt: (act?.executedAt ?? sealedAt).toISOString(),
				sealedAt: sealedAt.toISOString(),
			},
			notary,
			enbEntryNumber: act?.entryNumber?.trim() || null,
			notarialRegistryId: nrid,
			scSyncStatus: nrid ? "synced" : "pending",
			entryVoided: act?.completionStatus === "void",
		}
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
		const [act, notary, viewerRole, revision] = await Promise.all([
			documentFileObjectId ? this.enbAct(access.enpUserId, documentFileObjectId) : null,
			this.notary(access.enpUserId),
			qsignDocumentRoleOf(access, viewerUserId),
			documentRevisionInfo(access),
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
			hasDocumentPassword: Boolean(access.passwordHash?.trim()),
			// T-015: corrected-copy chain (codes and dates only; never the reason or the actor).
			...(revision ? { revision } : {}),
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
