import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	MANUAL_ID_IMAGE_MIMES,
	type AdminManualIdentityRecord,
	type AdminManualIdentitySummary,
	type AdminSaveManualIdentityInput,
} from "@repo/contracts"
import {
	auditEvents,
	clientProfiles,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	users,
} from "@repo/db/schema"

import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import {
	ADMIN_MANUAL_IDENTITY_SOURCE,
	isAdminManualIdentityRaw,
} from "@/modules/v1/onboarding/lib/manual-identity-txn"

import { FilesService } from "../files/files.service"
import { resolveAdminIdentityStatus } from "./lib/admin-identity-status"
import {
	asRecord,
	buildManualIdentityOcrJson,
	buildManualIdentityRawResponse,
	manualIdTypeLabel,
	maskIdNumber,
	readManualIdTypeOption,
	str,
	validUntilDate,
} from "./lib/manual-identity-record"

/** Signed image links in the admin dialog are short-lived. */
const IMAGE_URL_TTL_SECONDS = 300

export const ADMIN_MANUAL_ID_AUDIT_EVENT = "admin_user_manual_id_recorded"

type HvTxnRow = typeof hypervergeTransactions.$inferSelect

@Injectable()
export class AdminManualIdentityService {
	constructor(private readonly files: FilesService) {}

	private async loadTarget(userId: string) {
		const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!user) throw new NotFoundException("User not found.")
		const [[enp], [client]] = await Promise.all([
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
		])
		return { user, enp: enp ?? null, client: client ?? null }
	}

	private async signImage(fileId: string | null, ownerUserId: string) {
		if (!fileId) return null
		const [file] = await db
			.select({
				id: fileObjects.id,
				mime: fileObjects.mime,
				sizeBytes: fileObjects.sizeBytes,
				purpose: fileObjects.purpose,
				ownerUserId: fileObjects.ownerUserId,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!file || file.purpose !== "kyc_id" || file.ownerUserId !== ownerUserId) return null
		try {
			const signed = await this.files.getSignedDownloadUrlById(file.id, IMAGE_URL_TTL_SECONDS)
			return {
				fileObjectId: file.id,
				url: signed.url,
				mime: file.mime?.trim() || "image/jpeg",
				sizeBytes: Number(file.sizeBytes ?? 0),
			}
		} catch {
			return null
		}
	}

	private async toRecord(txn: HvTxnRow): Promise<AdminManualIdentityRecord> {
		const raw = asRecord(txn.rawResponseJson)
		const merged = asRecord(asRecord(txn.ocrJson).mergedFields)
		const label = str(merged.idType) ?? str(raw.documentType) ?? "Government ID"
		const option = readManualIdTypeOption(raw, label)
		const meta = asRecord(raw.manualIdentity)
		const validUntil = str(merged.expiryDate)
		const verifiedBy = txn.verifiedByUserId
			? (
					await db
						.select({ name: users.name })
						.from(users)
						.where(eq(users.id, txn.verifiedByUserId))
						.limit(1)
				)[0]
			: undefined
		const [front, back] = await Promise.all([
			this.signImage(txn.idImageFileId, txn.userId),
			this.signImage(txn.idImageBackFileId, txn.userId),
		])
		return {
			txnId: txn.id,
			idTypeLabel: label,
			idType: option.idType,
			idTypeOther: option.idTypeOther,
			idNumber: str(merged.idNumber) ?? "",
			dateOfIssue: str(merged.dateOfIssue) ?? "",
			placeOfIssue: str(merged.placeOfIssue) ?? "",
			expiryKind: meta.expiryKind === "dated" || validUntil ? "dated" : "none",
			validUntil,
			dateOfBirth: str(merged.dateOfBirth),
			reason: str(raw.reason) ?? "",
			notes: txn.adminNotes ?? null,
			verifiedAt: (txn.verifiedAt ?? txn.createdAt).toISOString(),
			verifiedByName: verifiedBy?.name?.trim() || null,
			front,
			back,
		}
	}

	async getSummary(userId: string): Promise<AdminManualIdentitySummary> {
		const { user, enp, client } = await this.loadTarget(userId)
		const linkedIds = [
			...new Set(
				[client?.latestHypervergeTxnId, enp?.latestHypervergeTxnId].filter((id): id is string =>
					Boolean(id?.trim())
				)
			),
		]
		const [linked, recent] = await Promise.all([
			linkedIds.length
				? db
						.select()
						.from(hypervergeTransactions)
						.where(
							and(
								inArray(hypervergeTransactions.id, linkedIds),
								eq(hypervergeTransactions.userId, userId),
								isNull(hypervergeTransactions.deletedAt)
							)
						)
						.orderBy(desc(hypervergeTransactions.createdAt))
				: Promise.resolve([] as HvTxnRow[]),
			db
				.select({
					status: hypervergeTransactions.status,
					rawResponseJson: hypervergeTransactions.rawResponseJson,
					createdAt: hypervergeTransactions.createdAt,
					updatedAt: hypervergeTransactions.updatedAt,
				})
				.from(hypervergeTransactions)
				.where(
					and(
						eq(hypervergeTransactions.userId, userId),
						eq(hypervergeTransactions.source, "hyperverge"),
						isNull(hypervergeTransactions.deletedAt)
					)
				)
				.orderBy(desc(hypervergeTransactions.createdAt))
				.limit(25),
		])
		const manualTxn = linked.find(
			txn =>
				txn.source === ADMIN_MANUAL_IDENTITY_SOURCE || isAdminManualIdentityRaw(txn.rawResponseJson)
		)
		const lastHv = recent.find(
			txn =>
				!isAdminManualIdentityRaw(txn.rawResponseJson) &&
				!isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))
		)
		return {
			userId: user.id,
			userName: user.name,
			userEmail: user.email,
			identityStatus: resolveAdminIdentityStatus(enp, client),
			kycBypass: user.kycBypass,
			latestHyperverge: lastHv
				? { status: lastHv.status, at: (lastHv.updatedAt ?? lastHv.createdAt).toISOString() }
				: null,
			manual: manualTxn ? await this.toRecord(manualTxn) : null,
		}
	}

	private async assertImages(userId: string, fileIds: string[]): Promise<void> {
		const rows = await db
			.select({
				id: fileObjects.id,
				bucket: fileObjects.bucket,
				purpose: fileObjects.purpose,
				ownerUserId: fileObjects.ownerUserId,
				mime: fileObjects.mime,
			})
			.from(fileObjects)
			.where(and(inArray(fileObjects.id, fileIds), isNull(fileObjects.deletedAt)))
		for (const id of fileIds) {
			const row = rows.find(r => r.id === id)
			if (
				!row ||
				row.bucket !== "qlegal-kyc" ||
				row.purpose !== "kyc_id" ||
				row.ownerUserId !== userId ||
				!(MANUAL_ID_IMAGE_MIMES as readonly string[]).includes(row.mime ?? "")
			) {
				throw new BadRequestException(
					"Upload the ID images again. Each must be a JPEG, PNG or WebP uploaded for this user."
				)
			}
		}
	}

	async save(
		input: AdminSaveManualIdentityInput,
		actorUserId: string
	): Promise<AdminManualIdentitySummary> {
		const { user, enp, client } = await this.loadTarget(input.userId)
		if (user.deletedAt) {
			throw new BadRequestException("This account is deactivated. Reactivate it first.")
		}
		if (!enp && !client) {
			throw new BadRequestException("This user has no client or ENP profile to verify yet.")
		}
		const label = manualIdTypeLabel(input)
		if (!label) throw new BadRequestException("Enter the ID type name.")

		const fileIds = [input.frontFileObjectId, input.backFileObjectId].filter((id): id is string =>
			Boolean(id)
		)
		await this.assertImages(user.id, fileIds)

		const now = new Date()
		const previousTxnId = client?.latestHypervergeTxnId ?? enp?.latestHypervergeTxnId ?? null
		const validUntil = validUntilDate(input)

		await db.transaction(async tx => {
			const [txn] = await tx
				.insert(hypervergeTransactions)
				.values({
					userId: user.id,
					hvTransactionId: null,
					status: "success",
					source: ADMIN_MANUAL_IDENTITY_SOURCE,
					rawResponseJson: buildManualIdentityRawResponse(input, actorUserId, now),
					ocrJson: buildManualIdentityOcrJson(input, now),
					idImageFileId: input.frontFileObjectId,
					idImageBackFileId: input.backFileObjectId ?? null,
					kycArtifactsSyncedAt: now,
					verifiedByUserId: actorUserId,
					verifiedAt: now,
					adminNotes: input.notes?.trim() || null,
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: hypervergeTransactions.id })
			if (!txn) throw new Error("Could not record the manual ID")

			const identity = {
				identityStatus: "verified" as const,
				identityVerifiedAt: now,
				identityLastExpiredAt: null,
				identityReviewReason: null,
				latestHypervergeTxnId: txn.id,
				governmentIdType: label,
				governmentIdValidUntil: validUntil,
				governmentIdExpiryKind: input.expiryKind,
				governmentIdExpiryNoticeDismissals: [] as string[],
				governmentIdExpiryNoticeSnoozeUntil: null,
				updatedAt: now,
			}
			if (enp) {
				await tx
					.update(enpProfiles)
					.set({ ...identity, identityReverifyReason: null })
					.where(eq(enpProfiles.userId, user.id))
			}
			if (client) {
				await tx.update(clientProfiles).set(identity).where(eq(clientProfiles.userId, user.id))
			}
			const bypassTurnedOn = input.skipLiveness && !user.kycBypass
			if (bypassTurnedOn) {
				await tx.update(users).set({ kycBypass: true, updatedAt: now }).where(eq(users.id, user.id))
			}

			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: null,
				eventType: ADMIN_MANUAL_ID_AUDIT_EVENT,
				targetTable: "users",
				targetId: user.id,
				payload: {
					actorId: actorUserId,
					txnId: txn.id,
					previousTxnId,
					idType: label,
					idNumberMasked: maskIdNumber(input.idNumber),
					dateOfIssue: input.dateOfIssue,
					placeOfIssue: input.placeOfIssue.trim(),
					expiryKind: input.expiryKind,
					validUntil: input.validUntil ?? null,
					reason: input.reason.trim(),
					frontFileObjectId: input.frontFileObjectId,
					backFileObjectId: input.backFileObjectId ?? null,
					skipLiveness: input.skipLiveness,
					kycBypassTurnedOn: bypassTurnedOn,
				},
			})
		})

		return this.getSummary(user.id)
	}
}
