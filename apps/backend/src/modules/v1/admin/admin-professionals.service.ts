import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import {
	roleLabel as platformRoleLabel,
	type AdminListProfessionalsResult,
	type AdminProfessionalDocumentAccessResult,
	type ProfessionalCertificateStatus,
	type ProfessionalDocumentSlot,
	type ProfessionalDossier,
	type ProfessionalListItem,
} from "@repo/contracts"
import {
	auditEvents,
	enpCommissionApplicationDocuments,
	enpCommissionApplications,
	enpCommissions,
	enpProfiles,
	fileObjects,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "../files/file-storage.adapter"
import {
	commissionValidity,
	credentialCompleteness,
	documentResponseHeaders,
	EXPIRING_WINDOW_DAYS,
	looksLikeCredentialNumber,
	normaliseCredentialNumber,
	notarizationFor,
	PROFESSIONAL_ROLE_LABEL,
	professionalRole,
	safeDocumentFileName,
} from "./lib/professionals"

type Actor = { userId: string; role: string | null }

type ListInput = {
	search?: string
	role?: "enp" | "lawyer" | "applicant"
	certificateStatus?: ProfessionalCertificateStatus
	scStatus?: "active" | "blocked" | "unknown" | "never"
	expiringSoon?: boolean
	missingCredential?: boolean
	page: number
	pageSize: number
}

/** Signed document links live 60 s (plan §5, Q9). */
export const DOCUMENT_LINK_TTL_SECONDS = 60

const SC_BLOCKED = ["inactive", "cancelled", "canceled", "revoked", "disqualified", "suspended"]
const CERTIFICATE_EVENTS = [
	"admin_enp_commission_certificate_approved",
	"admin_enp_commission_certificate_rejected",
	"admin_enp_commission_certificate_revoked",
	"admin_enp_commission_certificate_uploaded_for_user",
] as const

/** Drizzle stores `timestamp` as UTC wall time; compare against the same representation. */
function utcWall(at: Date): SQL {
	return sql`${at.toISOString().replace("Z", "")}::timestamp`
}

function startOfManilaToday(now: Date): Date {
	const offset = 8 * 3600_000
	const day = Math.floor((now.getTime() + offset) / 86_400_000)
	return new Date(day * 86_400_000 - offset)
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)
const blank = (v: string | null | undefined) => String(v ?? "").trim().length === 0

function displayName(p: {
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
}) {
	return [p.firstName, p.middleName, p.lastName, p.suffix]
		.map(v => String(v ?? "").trim())
		.filter(Boolean)
		.join(" ")
}

/**
 * T-008 §3.5 / plan §5: professionals dossier for Super Admin and Operations Admin. The list never
 * returns credential numbers; the detail and document links are audited (awaited) before anything
 * is returned, and fail closed when the audit can't be written. Logs carry ids only.
 */
@Injectable()
export class AdminProfessionalsService {
	private readonly log = new Logger(AdminProfessionalsService.name)

	constructor(@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter) {}

	async list(input: ListInput, now: Date = new Date()): Promise<AdminListProfessionalsResult> {
		const firm = alias(subOrgs, "firm")
		const certStatus = enpProfiles.commissionCertificateStatus
		const sc = sql`lower(trim(coalesce(${enpProfiles.scCommissionStatus}, '')))`
		const conditions: SQL[] = [isNull(users.deletedAt)]

		const search = input.search?.trim() ?? ""
		if (search.length >= 2) {
			if (looksLikeCredentialNumber(search)) {
				const n = normaliseCredentialNumber(search)
				conditions.push(
					sql`(regexp_replace(lower(coalesce(${enpProfiles.rollNo}, '')), '[^a-z0-9]', '', 'g') = ${n}
					 or regexp_replace(lower(coalesce(${enpProfiles.npnCommissionNo}, '')), '[^a-z0-9]', '', 'g') = ${n})`
				)
			} else {
				const like = `%${search.replace(/[\\%_]/g, m => `\\${m}`)}%`
				conditions.push(
					sql`(${users.email} ilike ${like} or ${users.name} ilike ${like}
					 or concat_ws(' ', ${enpProfiles.firstName}, ${enpProfiles.middleName}, ${enpProfiles.lastName}) ilike ${like})`
				)
			}
		}
		if (input.role === "enp") conditions.push(eq(certStatus, "approved"))
		if (input.role === "applicant") conditions.push(inArray(certStatus, ["pending", "rejected"]))
		if (input.role === "lawyer") conditions.push(inArray(certStatus, ["none", "revoked"]))
		if (input.certificateStatus) conditions.push(eq(certStatus, input.certificateStatus))
		if (input.scStatus === "never") conditions.push(isNull(enpProfiles.scCommissionStatusSyncedAt))
		if (input.scStatus === "active") {
			conditions.push(
				sql`${enpProfiles.scCommissionStatusSyncedAt} is not null and ${sc} = 'active'`
			)
		}
		if (input.scStatus === "blocked") {
			conditions.push(
				sql`${enpProfiles.scCommissionStatusSyncedAt} is not null and ${sc} in (${sql.join(
					SC_BLOCKED.map(s => sql`${s}`),
					sql`, `
				)})`
			)
		}
		if (input.scStatus === "unknown") {
			conditions.push(
				sql`${enpProfiles.scCommissionStatusSyncedAt} is not null and ${sc} <> 'active' and ${sc} not in (${sql.join(
					SC_BLOCKED.map(s => sql`${s}`),
					sql`, `
				)})`
			)
		}
		if (input.expiringSoon) {
			const start = startOfManilaToday(now)
			const end = new Date(start.getTime() + (EXPIRING_WINDOW_DAYS + 1) * 86_400_000)
			conditions.push(
				sql`${enpProfiles.commissionValidUntil} >= ${utcWall(start)} and ${enpProfiles.commissionValidUntil} < ${utcWall(end)}`
			)
		}
		if (input.missingCredential) {
			const empty = (col: unknown) => sql`coalesce(trim(${col}), '') = ''`
			conditions.push(
				sql`(${empty(enpProfiles.rollNo)} or ${empty(enpProfiles.npnCommissionNo)} or ${empty(enpProfiles.ptrNo)}
				 or ${empty(enpProfiles.ibpNo)} or (${empty(enpProfiles.mcleNo)} and coalesce(${enpProfiles.mcleStatus}, '') <> 'newly_admitted')
				 or ${empty(enpProfiles.ulasCompliance)})`
			)
		}

		const where = and(...conditions)
		const [{ total }] = (await db
			.select({ total: sql<number>`count(*)::int` })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(where)) as [{ total: number }]

		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				middleName: enpProfiles.middleName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				email: users.email,
				image: users.image,
				phoneE164: enpProfiles.phoneE164,
				certificateStatus: certStatus,
				scStatus: enpProfiles.scCommissionStatus,
				scSyncedAt: enpProfiles.scCommissionStatusSyncedAt,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				ptrNo: enpProfiles.ptrNo,
				ibpNo: enpProfiles.ibpNo,
				mcleNo: enpProfiles.mcleNo,
				mcleStatus: enpProfiles.mcleStatus,
				ulasCompliance: enpProfiles.ulasCompliance,
				submittedAt: enpProfiles.commissionCertificateSubmittedAt,
				reviewedAt: enpProfiles.commissionCertificateReviewedAt,
				firmName: firm.name,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.leftJoin(firm, eq(firm.id, enpProfiles.firmSubOrgId))
			.where(where)
			.orderBy(asc(enpProfiles.lastName), asc(enpProfiles.firstName), asc(enpProfiles.userId))
			.limit(input.pageSize)
			.offset((input.page - 1) * input.pageSize)

		const items: ProfessionalListItem[] = rows.map(row => {
			const role = professionalRole(row.certificateStatus)
			const { validity, daysLeft } = commissionValidity(row.commissionValidUntil, now)
			return {
				userId: row.userId,
				displayName: displayName(row),
				photoUrl: row.image ?? null,
				email: row.email,
				phoneE164: row.phoneE164 ?? null,
				role,
				roleLabel: PROFESSIONAL_ROLE_LABEL[role],
				certificateStatus: row.certificateStatus,
				notarization: notarizationFor({
					certificateStatus: row.certificateStatus,
					rollNo: row.rollNo,
					npnCommissionNo: row.npnCommissionNo,
					commissionValidUntil: row.commissionValidUntil,
					scCommissionStatus: row.scStatus,
				}),
				sc: { status: row.scStatus ?? null, syncedAt: iso(row.scSyncedAt) },
				commissionValidUntil: iso(row.commissionValidUntil),
				validity,
				daysLeft,
				credentials: credentialCompleteness(row),
				subOrgName: row.firmName ?? null,
				submittedAt: iso(row.submittedAt),
				reviewedAt: iso(row.reviewedAt),
			}
		})
		return { items, total }
	}

	private async loadProfile(userId: string) {
		const firm = alias(subOrgs, "firm")
		const [row] = await db
			.select({ profile: enpProfiles, email: users.email, image: users.image, firmName: firm.name })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.leftJoin(firm, eq(firm.id, enpProfiles.firmSubOrgId))
			.where(and(eq(enpProfiles.userId, userId), isNull(users.deletedAt)))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "This professional wasn't found." })
		return row
	}

	/** Every document slot with its files, in a stable order (index = position in the slot). */
	private async loadDocuments(profile: typeof enpProfiles.$inferSelect) {
		const single: [ProfessionalDocumentSlot, string | null][] = [
			["commission_certificate", profile.commissionCertificateFileObjectId],
			["ibp_card", profile.ibpCardFileObjectId],
			["mcle_card", profile.mcleCardFileObjectId],
			["ptr_receipt", profile.ptrReceiptFileObjectId],
			["course_certificate", profile.certificateFileObjectId],
		]
		const commissions = await db
			.select({ fileObjectId: enpCommissions.certificateFileObjectId })
			.from(enpCommissions)
			.where(eq(enpCommissions.enpUserId, profile.userId))
			.orderBy(desc(enpCommissions.commissionDate), asc(enpCommissions.id))
		const applicationDocs = await db
			.select({
				fileObjectId: enpCommissionApplicationDocuments.fileObjectId,
				requirementKey: enpCommissionApplicationDocuments.requirementKey,
			})
			.from(enpCommissionApplicationDocuments)
			.innerJoin(
				enpCommissionApplications,
				eq(enpCommissionApplications.id, enpCommissionApplicationDocuments.applicationId)
			)
			.where(eq(enpCommissionApplications.applicantUserId, profile.userId))
			.orderBy(
				desc(enpCommissionApplicationDocuments.createdAt),
				asc(enpCommissionApplicationDocuments.requirementKey)
			)

		const slots: {
			slot: ProfessionalDocumentSlot
			ids: { id: string; detail: string | null }[]
		}[] = [
			...single.map(([slot, id]) => ({ slot, ids: id ? [{ id, detail: null }] : [] })),
			{
				slot: "commission_records" as const,
				ids: commissions.flatMap(c =>
					c.fileObjectId ? [{ id: c.fileObjectId, detail: null }] : []
				),
			},
			{
				slot: "application_documents" as const,
				ids: applicationDocs.map(d => ({ id: d.fileObjectId, detail: d.requirementKey })),
			},
		]
		const allIds = slots.flatMap(s => s.ids.map(i => i.id))
		const objects = allIds.length
			? await db
					.select({
						id: fileObjects.id,
						bucket: fileObjects.bucket,
						s3Key: fileObjects.s3Key,
						mime: fileObjects.mime,
						createdAt: fileObjects.createdAt,
						deletedAt: fileObjects.deletedAt,
					})
					.from(fileObjects)
					.where(inArray(fileObjects.id, allIds))
			: []
		const byId = new Map(objects.map(o => [o.id, o]))
		return slots.map(({ slot, ids }) => ({
			slot,
			files: ids.map(({ id, detail }, index) => {
				const obj = byId.get(id) ?? null
				return {
					index,
					fileObjectId: id,
					object: obj,
					fileName: safeDocumentFileName(slot, index, obj?.mime ?? "", detail),
					mime: obj?.mime ?? "application/octet-stream",
					uploadedAt: iso(obj?.createdAt) ?? new Date(0).toISOString(),
					available: Boolean(obj && !obj.deletedAt),
				}
			}),
		}))
	}

	private async loadHistory(profile: typeof enpProfiles.$inferSelect) {
		const actor = alias(users, "actor")
		const events = await db
			.select({
				eventType: auditEvents.eventType,
				at: auditEvents.occurredAt,
				actorUserId: auditEvents.actorUserId,
				actorName: actor.name,
				actorRole: actor.platformRole,
				payload: auditEvents.payload,
			})
			.from(auditEvents)
			.leftJoin(actor, eq(actor.id, auditEvents.actorUserId))
			.where(
				and(
					eq(auditEvents.targetTable, "enp_profiles"),
					eq(auditEvents.targetId, profile.userId),
					inArray(auditEvents.eventType, [...CERTIFICATE_EVENTS])
				)
			)
			.orderBy(desc(auditEvents.occurredAt), desc(auditEvents.id))

		type Entry = ProfessionalDossier["history"][number]
		const history: Entry[] = events.map(e => {
			const payload = (e.payload ?? {}) as Record<string, unknown>
			const action: Entry["action"] =
				e.eventType === "admin_enp_commission_certificate_rejected"
					? "rejected"
					: e.eventType === "admin_enp_commission_certificate_revoked"
						? "revoked"
						: payload.revocationCleared === true
							? "reapproved"
							: "approved"
			const actorEntry: Entry["actor"] =
				e.actorUserId && e.actorUserId === profile.userId
					? { kind: "professional" }
					: e.actorUserId && e.actorName
						? {
								kind: "staff",
								name: e.actorName,
								roleLabel:
									typeof payload.actorRole === "string"
										? platformRoleLabel(payload.actorRole)
										: platformRoleLabel(e.actorRole ?? "none"),
							}
						: { kind: "unknown" }
			const reason = typeof payload.reason === "string" ? payload.reason : null
			return { action, at: e.at.toISOString(), actor: actorEntry, reason }
		})
		// The latest rejection reason lives on the profile; older rejections didn't record one.
		const latestReject = history.find(h => h.action === "rejected")
		if (
			latestReject &&
			!latestReject.reason &&
			profile.commissionCertificateStatus === "rejected"
		) {
			latestReject.reason = profile.commissionCertificateRejectionReason ?? null
		}
		if (profile.commissionCertificateSubmittedAt) {
			history.push({
				action: "submitted",
				at: profile.commissionCertificateSubmittedAt.toISOString(),
				actor: { kind: "professional" },
				reason: null,
			})
		}
		history.sort((a, b) => b.at.localeCompare(a.at))
		const oldest = history.at(-1)
		return { history, historyComplete: !oldest || oldest.action === "submitted" }
	}

	async get(actor: Actor, userId: string, now: Date = new Date()): Promise<ProfessionalDossier> {
		const { profile, email, image, firmName } = await this.loadProfile(userId)
		const certificateStatus = profile.commissionCertificateStatus
		const role = professionalRole(certificateStatus)
		const npnValidity = commissionValidity(profile.commissionValidUntil, now)
		const documents = await this.loadDocuments(profile)
		const { history, historyComplete } = await this.loadHistory(profile)

		const dossier: ProfessionalDossier = {
			identity: {
				userId,
				firstName: profile.firstName,
				middleName: profile.middleName,
				lastName: profile.lastName,
				suffix: profile.suffix ?? null,
				sealDisplayName: profile.sealDisplayName ?? null,
				photoUrl: image ?? null,
				email,
				phoneE164: profile.phoneE164 ?? null,
				subOrgName: firmName ?? null,
				role,
				roleLabel: PROFESSIONAL_ROLE_LABEL[role],
				certificateStatus,
				notarization: notarizationFor({
					certificateStatus,
					rollNo: profile.rollNo,
					npnCommissionNo: profile.npnCommissionNo,
					commissionValidUntil: profile.commissionValidUntil,
					scCommissionStatus: profile.scCommissionStatus,
				}),
				sc: {
					status: profile.scCommissionStatus ?? null,
					syncedAt: iso(profile.scCommissionStatusSyncedAt),
					adminOverride: profile.scCommissionStatusAdminOverride,
				},
			},
			credentials: {
				roll: blank(profile.rollNo) ? null : { no: profile.rollNo!, date: iso(profile.rollDate) },
				npn: blank(profile.npnCommissionNo)
					? null
					: {
							no: profile.npnCommissionNo!,
							validUntil: iso(profile.commissionValidUntil),
							validity: npnValidity.validity,
						},
				ptr: blank(profile.ptrNo)
					? null
					: {
							no: profile.ptrNo!,
							location: profile.ptrLocation ?? null,
							date: iso(profile.ptrDate),
						},
				ibp: blank(profile.ibpNo)
					? null
					: {
							no: profile.ibpNo!,
							date: profile.ibpDate ?? null,
							chapter: profile.ibpChapter ?? null,
						},
				mcle:
					blank(profile.mcleNo) && !profile.mcleStatus
						? null
						: {
								status: profile.mcleStatus ?? null,
								no: profile.mcleNo ?? null,
								period: profile.mclePeriod ?? null,
								date: iso(profile.mcleDate),
							},
				ulas:
					blank(profile.ulasCompliance) && blank(profile.ulasNote)
						? null
						: {
								compliance: profile.ulasCompliance ?? null,
								note: profile.ulasNote ?? null,
								date: iso(profile.ulasDate),
							},
				courseCompletedAt: iso(profile.courseCompletedAt),
				servicesProvided: Array.isArray(profile.servicesProvided) ? profile.servicesProvided : [],
			},
			history,
			historyComplete,
			documents: documents.map(({ slot, files }) => ({
				slot,
				files: files.map(f => ({
					index: f.index,
					fileName: f.fileName,
					mime: f.mime,
					uploadedAt: f.uploadedAt,
					available: f.available,
				})),
			})),
		}

		// Plan §5 (Q8): awaited audit before the DTO leaves; fail closed (AC-10).
		try {
			await db.insert(auditEvents).values({
				actorUserId: actor.userId,
				subOrgId: null,
				eventType: "professional_dossier.credentials_viewed",
				targetTable: "users",
				targetId: userId,
				payload: {
					actorRole: actor.role,
					targetUserId: userId,
					fields: ["identity", "credentials", "history", "documents"],
				},
			})
		} catch (error) {
			this.log.error(
				`Dossier view audit failed (actor ${actor.userId}, target ${userId}): ${
					error instanceof Error ? error.name : "error"
				}`
			)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "We couldn't record this view, so the details aren't shown. Try again.",
				data: { reason: "audit_failed" },
			})
		}
		return dossier
	}

	async getDocumentAccess(
		actor: Actor,
		input: {
			userId: string
			slot: ProfessionalDocumentSlot
			index: number
			disposition: "inline" | "attachment"
		},
		now: Date = new Date()
	): Promise<AdminProfessionalDocumentAccessResult> {
		const { profile } = await this.loadProfile(input.userId)
		const slots = await this.loadDocuments(profile)
		const file = slots.find(s => s.slot === input.slot)?.files[input.index]
		if (!file) throw new ORPCError("NOT_FOUND", { message: "Not on file." })
		if (!file.object || file.object.deletedAt) {
			throw new ORPCError("GONE", {
				status: 410,
				message: "File unavailable. It was removed or can't be found in storage.",
			})
		}

		// Issuance is the audit point (plan §5, Q9): written before the link exists.
		await db.insert(auditEvents).values({
			actorUserId: actor.userId,
			subOrgId: null,
			eventType: "professional_dossier.document_link_issued",
			targetTable: "file_objects",
			targetId: file.fileObjectId,
			payload: {
				actorRole: actor.role,
				targetUserId: input.userId,
				slot: input.slot,
				index: input.index,
				fileObjectId: file.fileObjectId,
				action: input.disposition,
			},
		})

		const url = await this.storage.getSignedGetUrl({
			bucket: file.object.bucket,
			key: file.object.s3Key,
			expiresSeconds: DOCUMENT_LINK_TTL_SECONDS,
			// T-008 review: html/svg/unknown types are never inline and never their own type.
			...documentResponseHeaders({
				mime: file.object.mime,
				fileName: file.fileName,
				disposition: input.disposition,
			}),
			responseCacheControl: "no-store",
		})
		return {
			url,
			expiresAt: new Date(now.getTime() + DOCUMENT_LINK_TTL_SECONDS * 1000).toISOString(),
		}
	}
}
