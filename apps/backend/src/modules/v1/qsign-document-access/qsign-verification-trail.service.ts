import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { and, desc, eq, gte, inArray, lt, sql, type Column, type SQL } from "drizzle-orm"
import type { Request } from "express"

import type {
	VerificationTrailActivity,
	VerificationTrailEntry,
	VerificationTrailExport,
	VerificationTrailPage,
	VerificationTrailQuery,
} from "@repo/contracts"
import {
	auditEvents,
	qsignDocumentAccessEvents,
	qsignVerificationEvents,
	users,
} from "@repo/db/schema"

import { currentBrand } from "@/common/brand/brand-context"
import { db } from "@/common/database/database.client"

import { documentAccessRequestFacts } from "./lib/document-access-request"
import {
	findQsignDocumentAccessByCode,
	type QsignDocumentAccessRow,
} from "./lib/qsign-document-access.lookup"
import { qsignDocumentRoleOf } from "./lib/qsign-document-party"
import { summarizeUserAgent } from "./lib/user-agent-summary"
import {
	csvField,
	formatTrailTimePht,
	TRAIL_EXPORTED_EVENT,
	trailEntryFromExport,
	trailEntryFromSettingChange,
	trailEntryFromVerificationEvent,
} from "./lib/verification-trail-entries"
import { QsignDocumentVerificationService } from "./qsign-document-verification.service"

const PAGE_SIZE = 25
/** One export holds at most this many rows; narrow the dates for more. */
const EXPORT_MAX = 5000

const NOT_FOUND = "No notarized document matches this verification code."
const NOT_ALLOWED =
	"Only the principal or the notary of this document can see its verification trail."
const EXPORT_NOT_ALLOWED = "Only the notary of this document can export its verification trail."

const VERIFICATION_EVENTS = [
	"scan_verified",
	"code_sent",
	"code_valid",
	"code_invalid",
	"access_denied",
	"password_valid",
	"password_invalid",
] as const

type Range = { from: Date | null; to: Date | null }

/** PHT calendar day `YYYY-MM-DD` → its first instant; `to` is exclusive (the next day). */
function phtDayStart(day: string | undefined, plusDays = 0): Date | null {
	if (!day) return null
	const date = new Date(`${day}T00:00:00+08:00`)
	if (Number.isNaN(date.getTime())) return null
	return new Date(date.getTime() + plusDays * 24 * 60 * 60 * 1000)
}

function rangeOf(query: VerificationTrailQuery): Range {
	return { from: phtDayStart(query.from), to: phtDayStart(query.to, 1) }
}

function inRange(column: Column, range: Range): SQL[] {
	const parts: SQL[] = []
	if (range.from) parts.push(gte(column, range.from))
	if (range.to) parts.push(lt(column, range.to))
	return parts
}

function wants(activity: VerificationTrailActivity | undefined, kind: VerificationTrailActivity) {
	return !activity || activity === kind
}

/**
 * Verification trail (SC QR Verification V3, PR4): a sealed document's Tier 1 scans, Tier 2
 * email-code steps, view-setting changes and trail exports, newest first. Visible to the
 * document's principal(s) and ENP only (same rule as the view setting); exportable by the
 * ENP as CSV or a print view, each export written to `audit_events`.
 *
 * Not-found scans are not tied to any document, so they cannot appear here.
 */
@Injectable()
export class QsignVerificationTrailService {
	constructor(private readonly verification: QsignDocumentVerificationService) {}

	private async authorize(code: string, userId: string | null | undefined) {
		const access = await findQsignDocumentAccessByCode(code)
		if (!access) throw new NotFoundException(NOT_FOUND)
		const role = await qsignDocumentRoleOf(access, userId)
		if (role !== "principal" && role !== "enp") throw new ForbiddenException(NOT_ALLOWED)
		return { access, role }
	}

	async page(
		code: string,
		query: VerificationTrailQuery,
		req: Request
	): Promise<VerificationTrailPage> {
		const { access, role } = await this.authorize(code, req.qlegalSessionContext?.userId)
		const page = query.page ?? 1
		const offset = (page - 1) * PAGE_SIZE
		const [document, { entries, total }] = await Promise.all([
			this.verification.documentIdentity(access),
			this.entries(access, query, offset + PAGE_SIZE),
		])
		return {
			document,
			viewerRole: role,
			canExport: role === "enp",
			entries: entries.slice(offset, offset + PAGE_SIZE),
			page,
			pageSize: PAGE_SIZE,
			total,
		}
	}

	async export(
		code: string,
		query: VerificationTrailQuery,
		req: Request,
		format: "csv" | "print"
	): Promise<{ data: VerificationTrailExport; csv: string | null }> {
		const userId = req.qlegalSessionContext?.userId ?? null
		const { access, role } = await this.authorize(code, userId)
		if (role !== "enp") throw new ForbiddenException(EXPORT_NOT_ALLOWED)
		const exportedAt = new Date()
		const [document, { entries, total }, exporter] = await Promise.all([
			this.verification.documentIdentity(access),
			this.entries(access, query, EXPORT_MAX),
			this.userLabel(userId),
		])
		const rows = entries.slice(0, EXPORT_MAX)
		const data: VerificationTrailExport = {
			document,
			exportedAt: exportedAt.toISOString(),
			exportedBy: exporter,
			filters: {
				activity: query.activity ?? null,
				from: query.from ?? null,
				to: query.to ?? null,
			},
			entries: rows,
			truncated: total > rows.length,
		}
		await this.logExport(access, userId, req, format, data, exportedAt)
		return { data, csv: format === "csv" ? this.toCsv(data) : null }
	}

	private async userLabel(userId: string | null): Promise<string> {
		if (!userId) return "Unknown user"
		const [user] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const name = user?.name?.trim()
		const email = user?.email?.trim()
		if (name && email) return `${name} <${email}>`
		return name || email || "Unknown user"
	}

	/** Audit row for the export (who, when, from where, what was exported). Never server-logged. */
	private async logExport(
		access: QsignDocumentAccessRow,
		userId: string | null,
		req: Request,
		format: "csv" | "print",
		data: VerificationTrailExport,
		at: Date
	) {
		const facts = documentAccessRequestFacts(req)
		const agent = summarizeUserAgent(facts.userAgent)
		await db.insert(auditEvents).values({
			actorUserId: userId,
			eventType: TRAIL_EXPORTED_EVENT,
			targetTable: "qsign_document_access",
			targetId: access.id,
			payload: {
				format,
				verificationCode: data.document.verificationCode,
				entryCount: data.entries.length,
				truncated: data.truncated,
				filters: data.filters,
				exportedByRole: "enp",
				ipAddress: facts.ipAddress,
				deviceType: agent.deviceType,
				browser: agent.browser,
				os: agent.os,
				location: [facts.city, facts.region, facts.country].filter(Boolean).join(", ") || null,
			},
			occurredAt: at,
		})
	}

	/**
	 * The newest `limit` entries across the three sources (merged by time) and the total
	 * that match. Each source returns at most `limit` rows, so a page costs O(page × size).
	 */
	private async entries(
		access: QsignDocumentAccessRow,
		query: VerificationTrailQuery,
		limit: number
	): Promise<{ entries: VerificationTrailEntry[]; total: number }> {
		const range = rangeOf(query)
		const activity = query.activity
		const verificationKinds = VERIFICATION_EVENTS.filter(kind => wants(activity, kind))
		const [verificationRows, settingRows, exportRows] = await Promise.all([
			verificationKinds.length
				? this.verificationRows(access, verificationKinds, range, limit)
				: null,
			wants(activity, "view_setting_changed") ? this.settingRows(access, range, limit) : null,
			wants(activity, "trail_exported") ? this.exportRows(access, range, limit) : null,
		])
		const merged = [
			...(verificationRows?.rows ?? []),
			...(settingRows?.rows ?? []),
			...(exportRows?.rows ?? []),
		].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
		return {
			entries: merged.slice(0, limit),
			total: (verificationRows?.total ?? 0) + (settingRows?.total ?? 0) + (exportRows?.total ?? 0),
		}
	}

	private async verificationRows(
		access: QsignDocumentAccessRow,
		kinds: Array<(typeof VERIFICATION_EVENTS)[number]>,
		range: Range,
		limit: number
	) {
		const where = and(
			eq(qsignVerificationEvents.accessId, access.id),
			inArray(qsignVerificationEvents.event, kinds),
			...inRange(qsignVerificationEvents.createdAt, range)
		)
		const [rows, [counted]] = await Promise.all([
			db
				.select({
					id: qsignVerificationEvents.id,
					event: qsignVerificationEvents.event,
					sessionId: qsignVerificationEvents.sessionId,
					channel: qsignVerificationEvents.channel,
					verifierType: qsignVerificationEvents.verifierType,
					verifierName: qsignVerificationEvents.verifierName,
					verifierEmail: qsignVerificationEvents.verifierEmail,
					ipAddress: qsignVerificationEvents.ipAddress,
					deviceType: qsignVerificationEvents.deviceType,
					browser: qsignVerificationEvents.browser,
					os: qsignVerificationEvents.os,
					country: qsignVerificationEvents.country,
					region: qsignVerificationEvents.region,
					city: qsignVerificationEvents.city,
					metadata: qsignVerificationEvents.metadata,
					createdAt: qsignVerificationEvents.createdAt,
				})
				.from(qsignVerificationEvents)
				.where(where)
				.orderBy(desc(qsignVerificationEvents.createdAt))
				.limit(limit),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(qsignVerificationEvents)
				.where(where),
		])
		return {
			rows: rows.map(row => trailEntryFromVerificationEvent(row)),
			total: Number(counted?.n ?? 0),
		}
	}

	private async settingRows(access: QsignDocumentAccessRow, range: Range, limit: number) {
		const where = and(
			eq(qsignDocumentAccessEvents.accessId, access.id),
			eq(qsignDocumentAccessEvents.event, "view_setting_changed"),
			...inRange(qsignDocumentAccessEvents.createdAt, range)
		)
		const [rows, [counted]] = await Promise.all([
			db
				.select({
					id: qsignDocumentAccessEvents.id,
					channel: qsignDocumentAccessEvents.channel,
					actorRole: qsignDocumentAccessEvents.actorRole,
					actorName: qsignDocumentAccessEvents.actorName,
					actorEmail: qsignDocumentAccessEvents.actorEmail,
					ipAddress: qsignDocumentAccessEvents.ipAddress,
					userAgent: qsignDocumentAccessEvents.userAgent,
					country: qsignDocumentAccessEvents.country,
					region: qsignDocumentAccessEvents.region,
					city: qsignDocumentAccessEvents.city,
					metadata: qsignDocumentAccessEvents.metadata,
					createdAt: qsignDocumentAccessEvents.createdAt,
				})
				.from(qsignDocumentAccessEvents)
				.where(where)
				.orderBy(desc(qsignDocumentAccessEvents.createdAt))
				.limit(limit),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(qsignDocumentAccessEvents)
				.where(where),
		])
		return {
			rows: rows.map(row => trailEntryFromSettingChange(row)),
			total: Number(counted?.n ?? 0),
		}
	}

	private async exportRows(access: QsignDocumentAccessRow, range: Range, limit: number) {
		const where = and(
			eq(auditEvents.eventType, TRAIL_EXPORTED_EVENT),
			eq(auditEvents.targetTable, "qsign_document_access"),
			eq(auditEvents.targetId, access.id),
			...inRange(auditEvents.occurredAt, range)
		)
		const [rows, [counted]] = await Promise.all([
			db
				.select({
					id: auditEvents.id,
					payload: auditEvents.payload,
					occurredAt: auditEvents.occurredAt,
					actorName: users.name,
					actorEmail: users.email,
				})
				.from(auditEvents)
				.leftJoin(users, eq(users.id, auditEvents.actorUserId))
				.where(where)
				.orderBy(desc(auditEvents.occurredAt))
				.limit(limit),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(auditEvents)
				.where(where),
		])
		return {
			rows: rows.map(row => trailEntryFromExport(row)),
			total: Number(counted?.n ?? 0),
		}
	}

	private toCsv(data: VerificationTrailExport): string {
		const doc = data.document
		const lines: string[] = []
		const meta = (label: string, value: string) =>
			lines.push([csvField(label), csvField(value)].join(","))
		meta("Verification trail", `Electronically notarized document · ${currentBrand().name}`)
		meta("Document code", doc.verificationCode)
		meta("Title", doc.title)
		meta("ENB entry no.", doc.enbEntryNumber ?? "—")
		meta("Notarial Registry ID (NRID)", doc.notarialRegistryId ?? "Pending SC sync")
		meta("Notarial Book status", doc.entryVoided ? "VOIDED" : "Active")
		meta("Exported at", formatTrailTimePht(data.exportedAt))
		meta("Exported by", data.exportedBy)
		meta(
			"Filters",
			[
				data.filters.activity ? `activity=${data.filters.activity}` : "all activity",
				data.filters.from ? `from ${data.filters.from}` : null,
				data.filters.to ? `to ${data.filters.to}` : null,
			]
				.filter(Boolean)
				.join(", ")
		)
		meta("Rows", `${data.entries.length}${data.truncated ? " (truncated; narrow the dates)" : ""}`)
		meta(
			"Note",
			"Scans of codes that matched no document are not tied to any document and are not included."
		)
		lines.push("")
		lines.push(
			[
				"Time (PHT)",
				"Activity",
				"Result",
				"Verification session ID",
				"Verifier name",
				"Verifier email",
				"Verifier type",
				"Organization / agency",
				"Identity confirmed at (PHT)",
				"Changed / exported by",
				"Channel",
				"IP address",
				"Device",
				"Browser",
				"OS",
				"Location",
			]
				.map(csvField)
				.join(",")
		)
		for (const entry of data.entries) {
			lines.push(
				[
					formatTrailTimePht(entry.at),
					entry.activityLabel,
					entry.result,
					entry.verificationSessionId,
					entry.verifierName,
					entry.verifierEmail,
					entry.verifierType,
					entry.verifierOrganization,
					entry.identityConfirmedAt ? formatTrailTimePht(entry.identityConfirmedAt) : null,
					entry.actor,
					entry.channel,
					entry.ipAddress,
					entry.deviceType,
					entry.browser,
					entry.os,
					entry.location,
				]
					.map(csvField)
					.join(",")
			)
		}
		// BOM so Excel opens UTF-8 (names with ñ, the → arrow) correctly.
		return `\uFEFF${lines.join("\r\n")}\r\n`
	}
}
