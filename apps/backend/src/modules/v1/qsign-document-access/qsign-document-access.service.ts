import {
	ForbiddenException,
	HttpException,
	Injectable,
	Logger,
	NotFoundException,
	Optional,
	UnauthorizedException,
} from "@nestjs/common"
import { createHash } from "node:crypto"
import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm"
import type { Request, Response } from "express"
import { PDFDocument } from "pdf-lib"

import type {
	DocumentAccessHistory,
	DocumentAccessHistoryEntry,
	DocumentAccessIntegrity,
	DocumentAccessLookupResult,
	DocumentAccessSummary,
	DocumentAccessUnlockInput,
	DocumentAccessUnlockResult,
	DocumentAccessUser,
	DocumentAccessUsers,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	auditEvents,
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	meetingSignatureRequests,
	qsignDocumentAccessEvents,
	qsignVerificationCodeRequests,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	signingAuditEvents,
	signingDocumentFields,
	users,
} from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"
import {
	CTC_DOWNLOAD_LOCKED_MESSAGE,
	isNotarizedRecordLockedByOpenCtc,
} from "@/modules/v1/document-review-requests/lib/ctc-download-gate"
import { getClientIp } from "@/common/http/client-ip"
import {
	affiantCompetentIdType,
	chooseAffiantProfile,
	pickAffiantIdentityTxn,
	type KycLogsSource,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { FilesService } from "@/modules/v1/files/files.service"
import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"
import { decryptQsignPdfForViewing } from "@/utils/decrypt-qsign-pdf-for-viewing"

import {
	chooseSignatureInk,
	notarizationModeLabel,
	renderCertificateOfCompletion,
	sessionLocationLine,
	signingCertificateFromPackage,
	signingTimeLine,
	spacedNotarialBookEntry,
	type CertificateSignerRow,
	type SignatureInkRow,
} from "./lib/certificate-of-completion"
import {
	qsignDocumentPasswordMatches,
	revealQsignDocumentPassword,
} from "./lib/document-access-password"
import {
	mintDocumentAccessToken,
	readDocumentAccessToken,
	type DocumentAccessTokenClaims,
	type DocumentAccessVerifierClaims,
} from "./lib/document-access-token"
import { documentRevisionInfo } from "./lib/document-revision-info"
import { compareHistoryNewestFirst } from "./lib/history-order"
import {
	findQsignDocumentAccessByCode,
	projectIdsForQsignDocumentAccess,
	qsignDocumentVerifyUrl,
	type QsignDocumentAccessRow,
} from "./lib/qsign-document-access.lookup"
import {
	recordQsignDocumentAccess,
	type QsignDocumentAccessChannel,
} from "./lib/record-qsign-document-access"
import {
	recordQsignVerificationEvent,
	type QsignVerificationChannel,
	type QsignVerifierIdentity,
} from "./lib/record-qsign-verification-event"
import { indexMeetingSignedAt, resolveSignerSignedAt } from "./lib/signer-signed-at"
import {
	ADMIN_ONLY_SIGNING_EVENTS,
	PLATFORM_ADMINISTRATOR_ACTOR,
	REVISION_SIGNING_EVENTS,
	revisionEventDetailFor,
	signingEventActorRole,
	signingEventLabel,
} from "./lib/signing-event-labels"
import { emailKey, usersByLowerEmail } from "./lib/users-by-email"
import { isVerificationSessionId, mintVerificationSessionId } from "./lib/verification-session-id"
import {
	declaredIdentityFromMetadata,
	declaredVerifierIdentity,
	identityMetadata,
} from "./lib/verifier-identity"
import { assertVerifierPathOpen, verifierViewDisabledError } from "./lib/verifier-view-gate"

/** Wrong-password budget per client IP, across documents. */
const UNLOCK_PER_IP = { limit: 10, windowMs: 15 * 60_000 }
/** Wrong-password budget per document, across IPs (slows a distributed guess). */
const UNLOCK_PER_CODE = { limit: 30, windowMs: 60 * 60_000 }
/** Reads per IP; the page makes ~5 calls per load, so this leaves room for reloads. */
const READS_PER_IP = { limit: 120, windowMs: 60_000 }
/** Verifier PDF views per IP (each may run a qpdf decrypt). */
const VERIFIER_VIEWS_PER_IP = { limit: 20, windowMs: 10 * 60_000 }

const NOT_FOUND = "No notarized document matches this verification code."
const PASSWORD_REQUIRED = "Enter the document password to open this document."
const WRONG_PASSWORD = "That password is not correct for this document."
const PASSWORD_NOT_USED =
	"This document does not use a password. Sign in as a party or use the email one-time code."
const VERIFIER_VIEW_ONLY =
	"Verifiers can view this document here but cannot download it. The parties hold the downloadable copy."
const VERIFIER_VIEW_UNAVAILABLE =
	"This document cannot be shown right now. Try again later or contact the notary."

function verifierViewUnavailable(): HttpException {
	return new HttpException(
		{
			message: VERIFIER_VIEW_UNAVAILABLE,
			error: { code: "VERIFIER_VIEW_UNAVAILABLE", message: VERIFIER_VIEW_UNAVAILABLE },
		},
		503
	)
}

const ACCESS_LABELS: Record<string, string> = {
	password_failed: "Wrong password entered",
	password_verified: "Password verified",
	opened: "Opened the document",
	viewed: "Viewed the verification page",
	downloaded: "Downloaded the document",
	certificate_downloaded: "Downloaded the certificate of completion",
	view_setting_changed: "Changed who can view the document",
}

export type DocumentAccessGrant = {
	access: QsignDocumentAccessRow
	/** Set when the read rode on a password token. */
	sessionId: string | null
	expiresAt: Date | null
	userId: string | null
	/** Tier 2 verifier token (email code): view-only, never a download. */
	verifier?: boolean
	/**
	 * The identity declared on the verify page, when already known (Tier 2 reads carry it
	 * from the code request). Password reads look it up from their unlock event instead.
	 */
	identity?: QsignVerifierIdentity | null
	/** Tier 1 verification session the read belongs to, when known. */
	verificationSessionId?: string | null
}

type DeclaredForRead = {
	identity: QsignVerifierIdentity | null
	verificationSessionId: string | null
}

function metadataText(metadata: Record<string, unknown> | null | undefined, key: string) {
	const value = metadata?.[key]
	return typeof value === "string" && value.trim() ? value.trim() : null
}

type Party = { userId: string | null; email: string | null; role: string }

function personName(parts: Array<string | null | undefined>): string {
	return parts
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
}

function placeOf(row: { city: string | null; region: string | null; country: string | null }) {
	return [row.city, row.region, row.country].filter(Boolean).join(", ") || null
}

function bearerToken(req: Request): string | null {
	const header = req.headers.authorization
	if (typeof header !== "string") return null
	const match = /^Bearer\s+(.+)$/i.exec(header.trim())
	return match?.[1]?.trim() || null
}

/**
 * The in-house document access gate behind `/verify/document/{code}`.
 *
 * A code alone reveals nothing but that the document exists. The per-document password
 * (or a session belonging to the ENP or a signer) yields a 30-minute bearer token; every
 * read checks it, and every unlock attempt, view, open and download is logged.
 */
@Injectable()
export class QsignDocumentAccessService {
	private readonly log = new Logger(QsignDocumentAccessService.name)

	constructor(
		private readonly files: FilesService,
		private readonly rateLimit: SlidingWindowRateLimitService,
		@Optional() private readonly kycLogs?: KycLogsSource
	) {}

	private async limit(key: string, params: { limit: number; windowMs: number }, message: string) {
		try {
			await this.rateLimit.check(key, { ...params, message, failClosed: true })
		} catch (error) {
			rethrowOrpcAsHttpException(error)
		}
	}

	private async requireAccess(code: string): Promise<QsignDocumentAccessRow> {
		const access = await findQsignDocumentAccessByCode(code)
		if (!access) throw new NotFoundException(NOT_FOUND)
		return access
	}

	async lookup(code: string, req: Request): Promise<DocumentAccessLookupResult> {
		await this.limit(
			`document-access-read:${getClientIp(req)}`,
			READS_PER_IP,
			"Too many requests from this address. Try again in a minute."
		)
		const access = await this.requireAccess(code)
		return {
			verificationCode: formatVerificationCode(access.verificationCode),
			exists: true,
			passwordRequired: true,
		}
	}

	/**
	 * Document password on the verify page, behind the same "Verify Your Identity" form as
	 * the email code: the declared identity is stored on the access-log row (History) and
	 * on a `password_valid` / `password_invalid` verification event (the trail), under the
	 * Tier 1 session.
	 */
	async unlock(
		code: string,
		input: DocumentAccessUnlockInput,
		req: Request,
		channel: QsignDocumentAccessChannel
	): Promise<DocumentAccessUnlockResult> {
		const { password } = input
		const ip = getClientIp(req)
		await this.limit(
			`document-access-unlock-ip:${ip}`,
			UNLOCK_PER_IP,
			"Too many password attempts from this address. Try again in 15 minutes."
		)
		const access = await this.requireAccess(code)
		await this.limit(
			`document-access-unlock-code:${access.id}`,
			UNLOCK_PER_CODE,
			"Too many password attempts for this document. Try again later."
		)
		const now = new Date()
		const identity = declaredVerifierIdentity(input.identity, now)
		const verificationSessionId = isVerificationSessionId(input.verificationSessionId)
			? input.verificationSessionId
			: mintVerificationSessionId(now)
		const trailChannel: QsignVerificationChannel =
			input.verificationChannel ?? (channel === "enb" ? "enb" : "qr_link")
		const declaredMetadata = {
			identity: identityMetadata(identity),
			verificationSessionId,
		}
		const trailStep = (event: "password_valid" | "password_invalid", extra: object) =>
			recordQsignVerificationEvent({
				sessionId: verificationSessionId,
				access,
				scannedCode: access.verificationCode,
				event,
				channel: trailChannel,
				req,
				verifier: identity,
				metadata: { ...extra },
				now,
			})

		if (!access.passwordHash?.trim()) {
			await recordQsignDocumentAccess({
				access,
				event: "password_failed",
				channel,
				req,
				metadata: declaredMetadata,
				declared: identity,
				now,
			})
			await trailStep("password_invalid", { reason: "password_not_used" })
			throw new UnauthorizedException(PASSWORD_NOT_USED)
		}

		const matches = await qsignDocumentPasswordMatches(access.passwordHash, password)
		if (!matches) {
			await recordQsignDocumentAccess({
				access,
				event: "password_failed",
				channel,
				req,
				metadata: declaredMetadata,
				declared: identity,
				now,
			})
			await trailStep("password_invalid", { reason: "wrong_password" })
			throw new UnauthorizedException(WRONG_PASSWORD)
		}
		const userId = req.qlegalSessionContext?.userId ?? null
		const { token, claims } = mintDocumentAccessToken({ accessId: access.id, userId })
		await recordQsignDocumentAccess({
			access,
			event: "password_verified",
			channel,
			req,
			accessSessionId: claims.sessionId,
			metadata: declaredMetadata,
			declared: identity,
			now,
		})
		await trailStep("password_valid", { tokenSessionId: claims.sessionId })
		return {
			token,
			expiresAt: claims.expiresAt.toISOString(),
			verificationCode: formatVerificationCode(access.verificationCode),
		}
	}

	/**
	 * Admits a read on a valid token for THIS document, or a session that belongs to the
	 * document's ENP or one of its signers. Anything else must enter the password.
	 *
	 * A Tier 2 verifier token (email code) only counts where `verifierScope` is set (the
	 * sealed PDF) and only while the principal's view setting still allows verifiers;
	 * elsewhere it is ignored, so the read falls back to the party session or 401.
	 */
	async authorize(
		code: string,
		req: Request,
		opts: { verifierScope?: boolean } = {}
	): Promise<DocumentAccessGrant> {
		await this.limit(
			`document-access-read:${getClientIp(req)}`,
			READS_PER_IP,
			"Too many requests from this address. Try again in a minute."
		)
		const access = await this.requireAccess(code)
		const token = readDocumentAccessToken(bearerToken(req))
		const sessionUserId = req.qlegalSessionContext?.userId ?? null
		const claims = token?.verifier && !opts.verifierScope ? null : token
		if (claims) {
			if (claims.accessId !== access.id) {
				throw new ForbiddenException("This access token is for a different document.")
			}
			if (claims.verifier) return this.authorizeVerifier(access, claims, claims.verifier, req)
			return {
				access,
				sessionId: claims.sessionId,
				expiresAt: claims.expiresAt,
				userId: sessionUserId ?? claims.userId,
			}
		}
		if (sessionUserId && (await this.isParty(access, sessionUserId))) {
			return { access, sessionId: null, expiresAt: null, userId: sessionUserId }
		}
		throw new HttpException(
			{
				message: PASSWORD_REQUIRED,
				error: { code: "DOCUMENT_PASSWORD_REQUIRED", message: PASSWORD_REQUIRED },
			},
			401
		)
	}

	/** Tier 2 read: the code request must still exist and the view setting must allow it. */
	private async authorizeVerifier(
		access: QsignDocumentAccessRow,
		claims: DocumentAccessTokenClaims,
		verifier: DocumentAccessVerifierClaims,
		req: Request
	): Promise<DocumentAccessGrant> {
		const [request] = await db
			.select({
				type: qsignVerificationCodeRequests.verifierType,
				name: qsignVerificationCodeRequests.verifierName,
				email: qsignVerificationCodeRequests.verifierEmail,
				details: qsignVerificationCodeRequests.verifierIdentity,
			})
			.from(qsignVerificationCodeRequests)
			.where(
				and(
					eq(qsignVerificationCodeRequests.id, verifier.requestId),
					eq(qsignVerificationCodeRequests.accessId, access.id)
				)
			)
			.limit(1)
		if (!request) throw verifierViewDisabledError()
		await assertVerifierPathOpen({
			access,
			sessionId: verifier.verificationSessionId,
			channel: verifier.channel,
			req,
			verifier: request,
			step: "read",
			requestId: verifier.requestId,
		})
		return {
			access,
			// Reads land in the access log under the PR1 verification session id.
			sessionId: verifier.verificationSessionId,
			expiresAt: claims.expiresAt,
			userId: req.qlegalSessionContext?.userId ?? null,
			verifier: true,
			identity: request,
			verificationSessionId: verifier.verificationSessionId,
		}
	}

	private async isParty(access: QsignDocumentAccessRow, userId: string): Promise<boolean> {
		if (userId === access.enpUserId) return true
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const email = user?.email?.trim().toLowerCase()
		if (!email) return false
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const [signer] = await db
			.select({ id: quicksignSigners.id })
			.from(quicksignSigners)
			.where(
				and(
					inArray(quicksignSigners.projectId, projectIds),
					sql`lower(${quicksignSigners.email}) = ${email}`
				)
			)
			.limit(1)
		return Boolean(signer)
	}

	/**
	 * The identity declared before a password unlock, read back from its
	 * `password_verified` row, so every later view, open and download under that token
	 * carries it too. Party sessions without a token have none (their account is the actor).
	 */
	private async declaredForRead(grant: DocumentAccessGrant): Promise<DeclaredForRead> {
		if (grant.identity !== undefined) {
			return {
				identity: grant.identity,
				verificationSessionId: grant.verificationSessionId ?? null,
			}
		}
		if (!grant.sessionId || grant.verifier) return { identity: null, verificationSessionId: null }
		const [row] = await db
			.select({ metadata: qsignDocumentAccessEvents.metadata })
			.from(qsignDocumentAccessEvents)
			.where(
				and(
					eq(qsignDocumentAccessEvents.accessId, grant.access.id),
					eq(qsignDocumentAccessEvents.accessSessionId, grant.sessionId),
					eq(qsignDocumentAccessEvents.event, "password_verified")
				)
			)
			.orderBy(desc(qsignDocumentAccessEvents.createdAt))
			.limit(1)
		const declared = declaredIdentityFromMetadata(row?.metadata)
		return {
			identity: declared
				? {
						type: declared.type,
						name: declared.fullName,
						email: declared.email,
						details: {
							organizationName: declared.organizationName,
							givenName: declared.givenName,
							middleName: declared.middleName,
							surname: declared.surname,
							confirmedAt: declared.confirmedAt,
						},
					}
				: null,
			verificationSessionId: metadataText(row?.metadata, "verificationSessionId"),
		}
	}

	private async record(
		grant: DocumentAccessGrant,
		event: "viewed" | "opened" | "downloaded" | "certificate_downloaded",
		channel: QsignDocumentAccessChannel,
		req: Request
	) {
		const declared = await this.declaredForRead(grant).catch(
			(): DeclaredForRead => ({ identity: null, verificationSessionId: null })
		)
		return recordQsignDocumentAccess({
			access: grant.access,
			event,
			channel,
			req,
			userId: grant.userId,
			accessSessionId: grant.sessionId,
			metadata: declared.identity
				? {
						identity: identityMetadata(declared.identity),
						verificationSessionId: declared.verificationSessionId,
					}
				: null,
			declared: declared.identity,
		})
	}

	private async primaryProject(access: QsignDocumentAccessRow) {
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				title: quicksignProjects.title,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				appointmentId: quicksignProjects.appointmentId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
			.limit(1)
		if (!project) throw new NotFoundException(NOT_FOUND)
		return project
	}

	private async notary(access: QsignDocumentAccessRow) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				middleName: enpProfiles.middleName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				commissionNo: enpProfiles.npnCommissionNo,
				userName: users.name,
				email: users.email,
			})
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, access.enpUserId))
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
			email: row?.email?.trim() || null,
			rollNumber: row?.rollNo?.trim() || null,
			commissionNumber: row?.commissionNo?.trim() || null,
		}
	}

	private certificateSigner(
		person: DocumentAccessUser,
		idByEmail: Map<string, string>,
		placeByEmail: Map<string, string>,
		atSigningByEmail: Map<string, string>,
		ink: { byEmail: Map<string, string>; enpImage: string | null }
	): CertificateSignerRow {
		const email = emailKey(person.email)
		const enp = person.role === "enp"
		return {
			name: person.name,
			role: person.role,
			email: person.email,
			idVerification: (email && idByEmail.get(email)) || null,
			// Signing-time capture first (QUA-707), then the session check.
			signingPlace: (email && (atSigningByEmail.get(email) ?? placeByEmail.get(email))) || null,
			signedAt: person.signedAt,
			signatureImage: enp ? ink.enpImage : (email && ink.byEmail.get(email)) || null,
			rollNumber: person.rollNumber,
			commissionNumber: person.commissionNumber,
		}
	}

	private async certificateBookEntry(
		access: QsignDocumentAccessRow,
		documentFileObjectId: string
	): Promise<string | null> {
		const [act] = await db
			.select({
				actNumber: registryActs.actNumber,
				pageNo: registryActs.pageNo,
				bookNo: registryActs.bookNo,
				entryNumber: registryActs.entryNumber,
				executedAt: registryActs.executedAt,
			})
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, access.enpUserId),
					like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
				)
			)
			.limit(1)
		const spelled = spacedNotarialBookEntry(act ?? null)
		return spelled === "Not recorded" ? null : spelled
	}

	private async certificateCeremony(
		appointmentId: string | null,
		documentFileObjectId: string
	): Promise<{ mode: string | null; edstPaymentRef: string | null }> {
		if (!appointmentId) return { mode: notarizationModeLabel(null), edstPaymentRef: null }
		const [appointment, document] = await Promise.all([
			db
				.select({ sessionMode: appointments.sessionMode })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1),
			db
				.select({ edstTransactionNo: appointmentDocuments.edstTransactionNo })
				.from(appointmentDocuments)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, documentFileObjectId)
					)
				)
				.limit(1),
		])
		return {
			mode: notarizationModeLabel(appointment[0]?.sessionMode ?? null),
			edstPaymentRef: document[0]?.edstTransactionNo?.trim() || null,
		}
	}

	/**
	 * Page count when the package can be opened, and the ENP signing certificate
	 * from its CMS. `/Contents` is readable even when the file is encrypted, so
	 * the certificate parse does not wait on decryption.
	 */
	private async sealedPackageFacts(access: QsignDocumentAccessRow): Promise<{
		pageCount: number | null
		signingCertificate: { issuer: string; serial: string } | null
	}> {
		try {
			const bytes = await this.readPackage(access)
			const signingCertificate = signingCertificateFromPackage(bytes)
			if (pdfBufferLooksEncrypted(bytes)) return { pageCount: null, signingCertificate }
			try {
				const document = await PDFDocument.load(bytes, { updateMetadata: false })
				return { pageCount: document.getPageCount(), signingCertificate }
			} catch {
				return { pageCount: null, signingCertificate }
			}
		} catch {
			return { pageCount: null, signingCertificate: null }
		}
	}

	private async idVerificationByEmail(people: DocumentAccessUser[]): Promise<Map<string, string>> {
		const emails = people
			.map(person => person.email)
			.filter((email): email is string => Boolean(email))
		const found = new Map<string, string>()
		if (emails.length === 0) return found
		const rows = await db
			.select({
				id: users.id,
				email: users.email,
				clientUserId: clientProfiles.userId,
				clientGovernmentIdType: clientProfiles.governmentIdType,
				clientLatestTxnId: clientProfiles.latestHypervergeTxnId,
				enpUserId: enpProfiles.userId,
				enpGovernmentIdType: enpProfiles.governmentIdType,
				enpLatestTxnId: enpProfiles.latestHypervergeTxnId,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(usersByLowerEmail(emails))
		const userIds = rows.map(row => row.id)
		const transactions =
			userIds.length === 0
				? []
				: await db
						.select({
							id: hypervergeTransactions.id,
							userId: hypervergeTransactions.userId,
							hvTransactionId: hypervergeTransactions.hvTransactionId,
							rawResponseJson: hypervergeTransactions.rawResponseJson,
							ocrJson: hypervergeTransactions.ocrJson,
							updatedAt: hypervergeTransactions.updatedAt,
						})
						.from(hypervergeTransactions)
						.where(inArray(hypervergeTransactions.userId, userIds))
						.orderBy(desc(hypervergeTransactions.updatedAt))
		const txnsByUser = new Map<string, typeof transactions>()
		for (const txn of transactions) {
			const list = txnsByUser.get(txn.userId) ?? []
			list.push(txn)
			txnsByUser.set(txn.userId, list)
		}
		for (const row of rows) {
			const key = emailKey(row.email)
			if (!key || found.has(key)) continue
			const client = row.clientUserId
				? {
						governmentIdType: row.clientGovernmentIdType,
						latestHypervergeTxnId: row.clientLatestTxnId,
					}
				: undefined
			const enp = row.enpUserId
				? {
						governmentIdType: row.enpGovernmentIdType,
						latestHypervergeTxnId: row.enpLatestTxnId,
					}
				: undefined
			const profile = chooseAffiantProfile(client, enp)
			const txn = pickAffiantIdentityTxn(profile, txnsByUser.get(row.id) ?? [])
			const label = await affiantCompetentIdType(profile, txn, this.kycLogs)
			if (label) found.set(key, label)
		}
		return found
	}

	private async sessionPlaceByEmail(
		appointmentId: string | null,
		people: DocumentAccessUser[]
	): Promise<Map<string, string>> {
		const emails = people
			.map(person => person.email)
			.filter((email): email is string => Boolean(email))
		const found = new Map<string, string>()
		if (!appointmentId || emails.length === 0) return found
		const accounts = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(usersByLowerEmail(emails))
		const emailById = new Map(
			accounts.flatMap(account => {
				const key = emailKey(account.email)
				return key ? [[account.id, key] as const] : []
			})
		)
		const ids = [...emailById.keys()]
		if (ids.length === 0) return found
		const rows = await db
			.select({
				actorUserId: auditEvents.actorUserId,
				payload: auditEvents.payload,
			})
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.eventType, "session_location_verify"),
					eq(auditEvents.targetId, appointmentId),
					inArray(auditEvents.actorUserId, ids)
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
		for (const row of rows) {
			const email = row.actorUserId ? emailById.get(row.actorUserId) : undefined
			if (!email || found.has(email)) continue
			const line = sessionLocationLine(row.payload)
			if (line) found.set(email, line)
		}
		return found
	}

	/**
	 * The IP / location captured at the sign click (QUA-707): per signer, the
	 * newest `field_signed` or `completed` row of this ceremony whose metadata
	 * carries a capture. Rows without one are skipped, so a signer whose client
	 * predates the capture falls back to the session check, then "Not recorded".
	 */
	private async signingPlaceByEmail(
		access: QsignDocumentAccessRow,
		people: DocumentAccessUser[]
	): Promise<Map<string, string>> {
		const emails = people
			.map(person => person.email)
			.filter((email): email is string => Boolean(email))
		const found = new Map<string, string>()
		if (emails.length === 0) return found
		const accounts = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(usersByLowerEmail(emails))
		const emailById = new Map(
			accounts.flatMap(account => {
				const key = emailKey(account.email)
				return key ? [[account.id, key] as const] : []
			})
		)
		const ids = [...emailById.keys()]
		if (ids.length === 0) return found
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const scopeFilter =
			access.appointmentId && access.documentFileObjectId
				? or(
						inArray(signingAuditEvents.quicksignProjectId, projectIds),
						and(
							eq(signingAuditEvents.appointmentId, access.appointmentId),
							eq(signingAuditEvents.documentFileObjectId, access.documentFileObjectId)
						)
					)
				: inArray(signingAuditEvents.quicksignProjectId, projectIds)
		const rows = await db
			.select({
				actorUserId: signingAuditEvents.actorUserId,
				metadata: signingAuditEvents.metadata,
			})
			.from(signingAuditEvents)
			.where(
				and(
					scopeFilter,
					inArray(signingAuditEvents.event, ["field_signed", "completed"]),
					inArray(signingAuditEvents.actorUserId, ids)
				)
			)
			.orderBy(desc(signingAuditEvents.createdAt))
		for (const row of rows) {
			const email = row.actorUserId ? emailById.get(row.actorUserId) : undefined
			if (!email || found.has(email)) continue
			const line = signingTimeLine(row.metadata)
			if (line) found.set(email, line)
		}
		return found
	}

	private async signatureInk(
		access: QsignDocumentAccessRow,
		documentFileObjectId: string,
		appointmentId: string | null
	) {
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const quicksignRows: SignatureInkRow[] =
			projectIds.length === 0
				? []
				: await db
						.select({
							email: quicksignSigners.email,
							role: signingDocumentFields.role,
							purpose: signingDocumentFields.purpose,
							signatureValue: signingDocumentFields.signatureValue,
							signatureType: signingDocumentFields.signatureType,
							signedAt: signingDocumentFields.signedAt,
						})
						.from(signingDocumentFields)
						.innerJoin(
							quicksignSigners,
							eq(signingDocumentFields.quicksignSignerId, quicksignSigners.id)
						)
						.where(
							and(
								inArray(signingDocumentFields.quicksignProjectId, projectIds),
								eq(signingDocumentFields.type, "signature")
							)
						)
		const meetingRows: SignatureInkRow[] = appointmentId
			? await db
					.select({
						email: users.email,
						role: signingDocumentFields.role,
						purpose: signingDocumentFields.purpose,
						signatureValue: signingDocumentFields.signatureValue,
						signatureType: signingDocumentFields.signatureType,
						signedAt: signingDocumentFields.signedAt,
					})
					.from(signingDocumentFields)
					.innerJoin(users, eq(users.id, signingDocumentFields.signerUserId))
					.where(
						and(
							eq(signingDocumentFields.appointmentId, appointmentId),
							eq(signingDocumentFields.documentFileObjectId, documentFileObjectId),
							eq(signingDocumentFields.type, "signature")
						)
					)
			: []
		const [ledger] = await db
			.select({
				email: users.email,
				image: enpProfiles.ledgerSignatureImageData,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, access.enpUserId))
			.limit(1)
		return chooseSignatureInk([...quicksignRows, ...meetingRows], ledger ?? null)
	}

	private async enbEntryNumber(
		access: QsignDocumentAccessRow,
		documentFileObjectId: string
	): Promise<string | null> {
		const [act] = await db
			.select({ entryNumber: registryActs.entryNumber })
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, access.enpUserId),
					like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
				)
			)
			.limit(1)
		return act?.entryNumber?.trim() || null
	}

	async summary(
		grant: DocumentAccessGrant,
		req: Request,
		channel: QsignDocumentAccessChannel
	): Promise<DocumentAccessSummary> {
		const { access } = grant
		const project = await this.primaryProject(access)
		const [notary, entry, people, revision] = await Promise.all([
			this.notary(access),
			this.enbEntryNumber(access, project.documentFileObjectId),
			this.listUsers(access),
			documentRevisionInfo(access),
		])
		await this.record(grant, "viewed", channel, req)
		return {
			verificationCode: formatVerificationCode(access.verificationCode),
			title: project.title,
			status: "sealed",
			sealedAt: access.sealedAt.toISOString(),
			sha256: access.sha256,
			notary: {
				name: notary.name,
				rollNumber: notary.rollNumber,
				commissionNumber: notary.commissionNumber,
			},
			enbEntryNumber: entry,
			verifyUrl: qsignDocumentVerifyUrl(access.verificationCode),
			signerCount: people.filter(person => person.role !== "enp").length,
			accessExpiresAt: grant.expiresAt?.toISOString() ?? null,
			...(revision ? { revision } : {}),
		}
	}

	private async readPackage(access: QsignDocumentAccessRow): Promise<Buffer> {
		const bytes = await this.files.readStoredFileBuffer(access.notarizedFileObjectId)
		if (!bytes?.length) throw new NotFoundException("The sealed document file is not available.")
		return bytes
	}

	/** Re-hashes the stored file and compares it with the fingerprint published at seal. */
	async integrity(grant: DocumentAccessGrant): Promise<DocumentAccessIntegrity> {
		const bytes = await this.readPackage(grant.access)
		const sha256 = createHash("sha256").update(bytes).digest("hex")
		return {
			sha256,
			storedSha256: grant.access.sha256,
			matches: sha256.toLowerCase() === grant.access.sha256.toLowerCase(),
			checkedAt: new Date().toISOString(),
			byteLength: bytes.length,
		}
	}

	/**
	 * Streams the sealed bytes exactly as stored: no re-save, so signatures stay valid.
	 * A Tier 2 verifier token gets the view-only path instead.
	 */
	async streamPdf(
		grant: DocumentAccessGrant,
		req: Request,
		res: Response,
		opts: { download: boolean; channel: QsignDocumentAccessChannel }
	): Promise<void> {
		if (grant.verifier) return this.streamVerifierView(grant, req, res, opts)
		// RON-201: a principal with an open Certified True Copy request on this record waits
		// for the certified copy; the original stays locked to them until it is released.
		if (
			await isNotarizedRecordLockedByOpenCtc({
				viewerUserId: grant.userId,
				appointmentId: grant.access.appointmentId,
				documentFileId: grant.access.documentFileObjectId,
			})
		) {
			throw new ForbiddenException(CTC_DOWNLOAD_LOCKED_MESSAGE)
		}
		const bytes = await this.readPackage(grant.access)
		const filename = `${formatVerificationCode(grant.access.verificationCode)}.pdf`
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader("Content-Length", String(bytes.length))
		res.setHeader(
			"Content-Disposition",
			`${opts.download ? "attachment" : "inline"}; filename="${filename}"`
		)
		res.setHeader("Cache-Control", "private, no-store")
		res.setHeader("X-Content-Type-Options", "nosniff")
		res.end(bytes)
		await this.record(grant, opts.download ? "downloaded" : "opened", opts.channel, req)
	}

	/**
	 * View-only bytes for a verifier who passed the email code. Downloads are refused. An
	 * encrypted package (QSIGN_ENCRYPT_NOTARIZED_PDF) is decrypted here with its stored open
	 * password, so the verifier never sees or needs the password; the decrypted copy is sent
	 * inline with no-store and no filename, never stored or offered as an attachment.
	 */
	private async streamVerifierView(
		grant: DocumentAccessGrant,
		req: Request,
		res: Response,
		opts: { download: boolean; channel: QsignDocumentAccessChannel }
	): Promise<void> {
		if (opts.download) {
			throw new ForbiddenException({
				message: VERIFIER_VIEW_ONLY,
				error: { code: "VERIFIER_VIEW_ONLY", message: VERIFIER_VIEW_ONLY },
			})
		}
		await this.limit(
			`document-access-verifier-view:${getClientIp(req)}`,
			VERIFIER_VIEWS_PER_IP,
			"Too many document views from this address. Try again in a few minutes."
		)
		const sealed = await this.readPackage(grant.access)
		let bytes = sealed
		if (pdfBufferLooksEncrypted(sealed)) {
			const password = revealQsignDocumentPassword(grant.access.passwordCiphertext)
			if (!password) throw verifierViewUnavailable()
			try {
				bytes = await decryptQsignPdfForViewing(sealed, password)
			} catch (error) {
				// Never log the password; qpdf's stderr does not echo its arguments.
				this.log.warn(
					`View-only decrypt failed for qsign document access ${grant.access.id}: ${error instanceof Error ? error.message.slice(0, 200) : "unknown"}`
				)
				throw verifierViewUnavailable()
			}
		}
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader("Content-Length", String(bytes.length))
		res.setHeader("Content-Disposition", "inline")
		res.setHeader("Cache-Control", "private, no-store, max-age=0")
		res.setHeader("Pragma", "no-cache")
		res.setHeader("X-Content-Type-Options", "nosniff")
		res.setHeader("X-Robots-Tag", "noindex, nofollow")
		res.end(bytes)
		await this.record(grant, "opened", opts.channel, req)
	}

	private async parties(access: QsignDocumentAccessRow, projectIds: string[]) {
		const signers = await db
			.select({ email: quicksignSigners.email, role: quicksignSigners.role })
			.from(quicksignSigners)
			.where(inArray(quicksignSigners.projectId, projectIds))
		const roleByEmail = new Map<string, string>()
		for (const signer of signers) {
			const email = signer.email?.trim().toLowerCase()
			if (email && !roleByEmail.has(email)) {
				roleByEmail.set(email, signer.role === "notary" ? "enp" : signer.role)
			}
		}
		return (party: Party): string | null => {
			if (party.userId && party.userId === access.enpUserId) return "enp"
			const email = party.email?.trim().toLowerCase()
			return (email && roleByEmail.get(email)) || null
		}
	}

	async history(grant: DocumentAccessGrant): Promise<DocumentAccessHistory> {
		const { access } = grant
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const scopeFilter =
			access.appointmentId && access.documentFileObjectId
				? or(
						inArray(signingAuditEvents.quicksignProjectId, projectIds),
						and(
							eq(signingAuditEvents.appointmentId, access.appointmentId),
							eq(signingAuditEvents.documentFileObjectId, access.documentFileObjectId)
						)
					)
				: inArray(signingAuditEvents.quicksignProjectId, projectIds)
		const [signing, accessRows, roleOf] = await Promise.all([
			db
				.select({
					id: signingAuditEvents.id,
					event: signingAuditEvents.event,
					actorUserId: signingAuditEvents.actorUserId,
					metadata: signingAuditEvents.metadata,
					name: users.name,
					email: users.email,
					createdAt: signingAuditEvents.createdAt,
				})
				.from(signingAuditEvents)
				.leftJoin(users, eq(users.id, signingAuditEvents.actorUserId))
				.where(scopeFilter)
				.orderBy(desc(signingAuditEvents.createdAt))
				.limit(500),
			db
				.select()
				.from(qsignDocumentAccessEvents)
				.where(eq(qsignDocumentAccessEvents.accessId, access.id))
				.orderBy(desc(qsignDocumentAccessEvents.createdAt))
				.limit(1000),
			this.parties(access, projectIds),
		])
		// T-015: a discarded draft correction is admin-only.
		const partySigning = signing.filter(row => !ADMIN_ONLY_SIGNING_EVENTS.has(row.event))
		const entries: DocumentAccessHistoryEntry[] = [
			...partySigning.map(row => ({
				id: `signing:${row.id}`,
				kind: "signing" as const,
				action: row.event,
				label: signingEventLabel(row.event, row.metadata as Record<string, unknown> | null),
				// T-015: a correction names "Platform administrator", never the staff member.
				actor: REVISION_SIGNING_EVENTS.has(row.event)
					? {
							kind: "system" as const,
							name: PLATFORM_ADMINISTRATOR_ACTOR,
							email: null,
							role: null,
						}
					: {
							kind: row.actorUserId ? ("user" as const) : ("system" as const),
							name: row.name?.trim() || null,
							email: row.email?.trim() || null,
							role: signingEventActorRole(
								roleOf({ userId: row.actorUserId, email: row.email, role: "" }),
								row.metadata as Record<string, unknown> | null
							),
						},
				...(row.event === "revision_published"
					? {
							detail: revisionEventDetailFor(grant, row.metadata as Record<string, unknown> | null),
						}
					: {}),
				channel: null,
				ipAddress: null,
				userAgent: null,
				location: null,
				identity: null,
				verificationSessionId: null,
				at: row.createdAt.toISOString(),
			})),
			...accessRows.map(row => ({
				id: `access:${row.id}`,
				kind: "access" as const,
				action: row.event,
				label: ACCESS_LABELS[row.event] ?? row.event,
				actor: {
					kind: row.actorKind,
					name: row.actorName,
					email: row.actorEmail,
					role: row.actorRole,
				},
				channel: row.channel,
				ipAddress: row.ipAddress,
				userAgent: row.userAgent,
				location: placeOf(row),
				identity: declaredIdentityFromMetadata(row.metadata),
				verificationSessionId: metadataText(row.metadata, "verificationSessionId"),
				at: row.createdAt.toISOString(),
			})),
		]
		entries.sort(compareHistoryNewestFirst)
		return { entries }
	}

	private async listUsers(access: QsignDocumentAccessRow): Promise<DocumentAccessUser[]> {
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const [signers, notary, meetingSigned] = await Promise.all([
			db
				.select({
					firstName: quicksignSigners.firstName,
					lastName: quicksignSigners.lastName,
					email: quicksignSigners.email,
					role: quicksignSigners.role,
					signedAt: quicksignSigners.signedAt,
					sequenceOrder: quicksignSigners.sequenceOrder,
				})
				.from(quicksignSigners)
				.where(inArray(quicksignSigners.projectId, projectIds))
				.orderBy(quicksignSigners.sequenceOrder),
			this.notary(access),
			this.meetingSignedRows(access),
		])
		const meeting = indexMeetingSignedAt(meetingSigned)
		const seen = new Set<string>()
		const people: DocumentAccessUser[] = []
		for (const signer of signers) {
			if (signer.role === "notary") continue
			const key = `${signer.role}:${signer.email.trim().toLowerCase()}`
			if (seen.has(key)) continue
			seen.add(key)
			// A live-meeting signer is stamped on meeting_signature_requests, not always here.
			const signedAt = resolveSignerSignedAt(signer, meeting)
			people.push({
				name: personName([signer.firstName, signer.lastName]) || signer.email,
				email: signer.email.trim() || null,
				role: signer.role,
				signed: signedAt instanceof Date,
				signedAt: signedAt?.toISOString() ?? null,
			})
		}
		// The ENP signs last; the seal is that signature, so it is the ENP's signed time.
		people.push({
			name: notary.name,
			email: notary.email,
			role: "enp",
			signed: true,
			signedAt: access.sealedAt.toISOString(),
			rollNumber: notary.rollNumber,
			commissionNumber: notary.commissionNumber,
		})
		return people
	}

	/**
	 * Meeting signature rows for the sealed document's ceremony (appointment + original
	 * document), with each signer's email. Empty for QuickSign with no meeting.
	 */
	private async meetingSignedRows(access: QsignDocumentAccessRow) {
		let target =
			access.appointmentId && access.documentFileObjectId
				? { appointmentId: access.appointmentId, documentFileObjectId: access.documentFileObjectId }
				: null
		if (!target) {
			const [project] = await db
				.select({
					appointmentId: quicksignProjects.appointmentId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
				.limit(1)
			if (project?.appointmentId && project.documentFileObjectId) {
				target = {
					appointmentId: project.appointmentId,
					documentFileObjectId: project.documentFileObjectId,
				}
			}
		}
		if (!target) return []
		return db
			.select({
				email: users.email,
				role: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signedAt: meetingSignatureRequests.signedAt,
			})
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, target.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, target.documentFileObjectId)
				)
			)
	}

	async users(grant: DocumentAccessGrant): Promise<DocumentAccessUsers> {
		return { users: await this.listUsers(grant.access) }
	}

	/** A generated Certificate of Completion: document, signers, activity and fingerprint. */
	async streamCertificate(
		grant: DocumentAccessGrant,
		req: Request,
		res: Response,
		channel: QsignDocumentAccessChannel
	): Promise<void> {
		const { access } = grant
		const project = await this.primaryProject(access)
		const [notary, book, people, ceremony] = await Promise.all([
			this.notary(access),
			this.certificateBookEntry(access, project.documentFileObjectId),
			this.listUsers(access),
			this.certificateCeremony(project.appointmentId, project.documentFileObjectId),
		])
		const [{ pageCount, signingCertificate }, idByEmail, placeByEmail, atSigningByEmail, ink] =
			await Promise.all([
				this.sealedPackageFacts(access),
				this.idVerificationByEmail(people),
				this.sessionPlaceByEmail(project.appointmentId, people),
				this.signingPlaceByEmail(access, people),
				this.signatureInk(access, project.documentFileObjectId, project.appointmentId),
			])
		// Logged before the history is read, so the certificate lists its own download.
		await this.record(grant, "certificate_downloaded", channel, req)
		const { entries } = await this.history(grant)
		const bytes = await renderCertificateOfCompletion({
			title: project.title,
			verificationCode: formatVerificationCode(access.verificationCode),
			verifyUrl: qsignDocumentVerifyUrl(access.verificationCode),
			sha256: access.sha256,
			sealedAt: access.sealedAt,
			enbEntryNumber: book,
			notary,
			signers: people.map(person =>
				this.certificateSigner(person, idByEmail, placeByEmail, atSigningByEmail, ink)
			),
			mode: ceremony.mode,
			pageCount,
			signingCertificate,
			edstPaymentRef: ceremony.edstPaymentRef,
			history: entries,
			generatedAt: new Date(),
		})
		const filename = `certificate-of-completion-${formatVerificationCode(access.verificationCode)}.pdf`
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader("Content-Length", String(bytes.length))
		res.setHeader("Content-Disposition", `attachment; filename="${filename}"`)
		res.setHeader("Cache-Control", "private, no-store")
		res.setHeader("X-Content-Type-Options", "nosniff")
		res.end(Buffer.from(bytes))
		this.log.log(`Certificate of completion generated for qsign access ${access.id}`)
	}
}
