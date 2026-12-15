import { ForbiddenException } from "@nestjs/common"
import { and, count, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm"

import type {
	AdminListSecretaryLogsInput,
	AdminListSecretaryLogsResult,
	SecretaryLogCategory,
	SecretaryLogDetail,
	SecretaryLogItem,
	SecretaryLogPerson,
} from "@repo/contracts"
import { auditEvents, enpProfiles, secretarySubOrgMemberships, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	categoryForProcedure,
	labelForProcedure,
	SECRETARY_ACTIVITY_EVENT_PREFIX,
} from "@/shared/audit/secretary-activity"

import { enpInFirm } from "../../sub-orgs/lib/firm-scope"

/**
 * Enterprise admin "Secretary logs" reader.
 *
 * Scoping rule: an enterprise (sub-org) admin sees audit rows whose actor is a secretary with a
 * membership in the admin's own sub-org. A secretary who also belongs to another sub-org only
 * shows rows recorded for this sub-org or for an ENP of this sub-org, so another enterprise's
 * work never leaks across.
 */

type AuditRow = typeof auditEvents.$inferSelect

export type SecretaryLogScope = {
	subOrgId: string
	/** Secretaries whose only membership is this sub-org: every row they wrote is in scope. */
	exclusiveSecretaryIds: string[]
	/** Secretaries also in another sub-org: only rows tied to this sub-org or its ENPs. */
	sharedSecretaryIds: string[]
	firmEnpIds: string[]
}

export type SecretaryLogStore = {
	loadSecretaries(subOrgId: string): Promise<SecretaryLogPerson[]>
	loadMembershipCounts(secretaryIds: string[]): Promise<Map<string, number>>
	loadFirmEnps(subOrgId: string): Promise<SecretaryLogPerson[]>
	countEvents(where: SQL): Promise<number>
	loadEvents(where: SQL, limit: number, offset: number): Promise<AuditRow[]>
	loadUsers(ids: string[]): Promise<SecretaryLogPerson[]>
}

/** Specific (decorated or service-written) event types and their filter bucket. */
const LEGACY_EXACT: Record<string, SecretaryLogCategory> = {
	"registry.enb_access_request_created": "record_requests",
	"registry.enb_access_request_decided": "record_requests",
	"registry.ctc_quote_sent": "quotes",
	"files.soft_deleted": "documents",
}
const LEGACY_PREFIX: Array<[string, SecretaryLogCategory]> = [
	["registry.", "notarial_book"],
	["enb.", "record_requests"],
	["enterprise_prepared_form.", "documents"],
	["contract_ai.", "documents"],
	["contract_copilot.", "documents"],
	["payment", "billing"],
	["postpaid_", "billing"],
	["account_", "account"],
	["session_", "appointments"],
]

const LEGACY_LABELS: Record<string, string> = {
	"registry.act_created": "Added an entry to the notarial book",
	"registry.act_voided": "Voided a notarial book entry",
	"registry.ctc_quote_sent": "Sent a certified true copy quote",
	"registry.enb_access_request_created": "Created an ENB access request",
	"registry.enb_access_request_decided": "Decided an ENB access request",
	"registry.finalize_session_draft": "Finalized a session draft into the notarial book",
	"registry.incomplete_act_recorded": "Recorded an incomplete notarial act",
	"registry.ledger_signature_changed": "Changed the register signature",
	"registry.monthly_book_emailed": "Emailed the monthly notarial book",
	"registry.monthly_book_submit_requested": "Submitted the monthly notarial book",
	"registry.notarized_document_refreshed": "Refreshed a notarized document",
	"registry.protest_proceedings_saved": "Saved protest proceedings",
	"registry.sc_bulk_sync": "Synced notarial book entries to the Supreme Court",
	"registry.storage_upgraded": "Upgraded a document's storage",
	"enb.granted_entry_viewed": "Viewed a granted ENB entry",
	"enb.virtual_access_request_created": "Created a virtual ENB access request",
	"files.soft_deleted": "Deleted a file",
	"payment.intent_created": "Started a payment",
	"account_password_changed": "Changed their password",
	"account_session_revoked": "Signed out a session",
	"account_sessions_revoked_others": "Signed out their other sessions",
}

export function categoryForEvent(
	eventType: string,
	payload: Record<string, unknown>
): SecretaryLogCategory {
	if (eventType.startsWith(SECRETARY_ACTIVITY_EVENT_PREFIX)) {
		const procedure = typeof payload.procedure === "string" ? payload.procedure : ""
		return procedure
			? categoryForProcedure(procedure)
			: (eventType.slice(SECRETARY_ACTIVITY_EVENT_PREFIX.length) as SecretaryLogCategory)
	}
	const exact = LEGACY_EXACT[eventType]
	if (exact) return exact
	return LEGACY_PREFIX.find(([prefix]) => eventType.startsWith(prefix))?.[1] ?? "other"
}

export function labelForEvent(eventType: string, payload: Record<string, unknown>): string {
	if (
		eventType.startsWith(SECRETARY_ACTIVITY_EVENT_PREFIX) &&
		typeof payload.procedure === "string"
	) {
		return labelForProcedure(payload.procedure)
	}
	const known = LEGACY_LABELS[eventType]
	if (known) return known
	const tail = eventType.split(".").at(-1) ?? eventType
	const words = tail.replace(/[_-]+/g, " ").trim()
	return words ? words.charAt(0).toUpperCase() + words.slice(1) : eventType
}

function startsWith(prefix: string): SQL {
	return sql`left(${auditEvents.eventType}, ${prefix.length}) = ${prefix}`
}

/** SQL for one filter bucket; mirrors {@link categoryForEvent}. */
export function categoryCondition(category: SecretaryLogCategory): SQL {
	const exactKeys = Object.keys(LEGACY_EXACT)
	const notExact = exactKeys.length
		? sql`${auditEvents.eventType} not in (${sql.join(
				exactKeys.map(k => sql`${k}`),
				sql`, `
			)})`
		: undefined
	const parts: SQL[] = [eq(auditEvents.eventType, SECRETARY_ACTIVITY_EVENT_PREFIX + category)]
	const exactForCategory = exactKeys.filter(key => LEGACY_EXACT[key] === category)
	if (exactForCategory.length) parts.push(inArray(auditEvents.eventType, exactForCategory))
	if (category === "other") {
		const anyKnown = [
			startsWith(SECRETARY_ACTIVITY_EVENT_PREFIX),
			...LEGACY_PREFIX.map(([prefix]) => startsWith(prefix)),
			...(exactKeys.length ? [inArray(auditEvents.eventType, exactKeys)] : []),
		]
		parts.push(sql`not (${or(...anyKnown)})`)
	} else {
		for (const [prefix, cat] of LEGACY_PREFIX) {
			if (cat === category) parts.push(and(startsWith(prefix), notExact)!)
		}
	}
	return or(...parts)!
}

const ENP_EXPR = sql`coalesce(${auditEvents.payload}->>'actingEnpUserId', ${auditEvents.payload}->>'requestedEnpUserId')`

function manilaDayStart(ymd: string): Date {
	return new Date(`${ymd  }T00:00:00.000+08:00`)
}

function manilaDayEnd(ymd: string): Date {
	return new Date(`${ymd  }T23:59:59.999+08:00`)
}

/** Rows in scope for this sub-org, narrowed by the admin's filters. */
export function buildSecretaryLogWhere(
	scope: SecretaryLogScope,
	input: Pick<
		AdminListSecretaryLogsInput,
		"secretaryUserId" | "category" | "enpUserId" | "from" | "to"
	>
): SQL {
	const actorParts: SQL[] = []
	if (scope.exclusiveSecretaryIds.length) {
		actorParts.push(inArray(auditEvents.actorUserId, scope.exclusiveSecretaryIds))
	}
	if (scope.sharedSecretaryIds.length) {
		const tied: SQL[] = [eq(auditEvents.subOrgId, scope.subOrgId)]
		if (scope.firmEnpIds.length) tied.push(inArray(ENP_EXPR, scope.firmEnpIds))
		actorParts.push(and(inArray(auditEvents.actorUserId, scope.sharedSecretaryIds), or(...tied))!)
	}
	const filters: Array<SQL | undefined> = [actorParts.length ? or(...actorParts) : sql`false`]
	if (input.secretaryUserId) filters.push(eq(auditEvents.actorUserId, input.secretaryUserId))
	if (input.category) filters.push(categoryCondition(input.category))
	if (input.enpUserId) filters.push(eq(ENP_EXPR, input.enpUserId))
	if (input.from) filters.push(gte(auditEvents.occurredAt, manilaDayStart(input.from)))
	if (input.to) filters.push(lte(auditEvents.occurredAt, manilaDayEnd(input.to)))
	return and(...filters)!
}

const ID_LABELS: Record<string, string> = {
	id: "Record",
	requestId: "Request",
	documentReviewRequestId: "Request",
	reviewRequestId: "Request",
	appointmentId: "Appointment",
	clientUserId: "Client",
	clientId: "Client",
	principalUserId: "Principal",
	fileObjectId: "Document",
	fileObjectIds: "Documents",
	projectId: "Project",
	actId: "Book entry",
	entryId: "Book entry",
	conversationId: "Conversation",
	threadId: "Conversation",
	accountId: "Billing account",
	paymentIntentId: "Payment",
	month: "Book month",
	bookMonth: "Book month",
	year: "Year",
	status: "Status",
	decision: "Decision",
	responseId: "Created record",
	formId: "Form",
	uploadId: "Upload",
	token: "Link",
}

const ROUTE_NOUNS: Array<[RegExp, string]> = [
	[/^\/v1\/document-review-requests/, "Request"],
	[/^\/v1\/secretary\/document-reviews/, "Request"],
	[/^\/v1\/appointments/, "Appointment"],
	[/^\/v1\/secretary\/appointments/, "Appointment"],
	[/^\/v1\/registry\/enb-access-requests/, "ENB access request"],
	[/^\/v1\/registry/, "Book entry"],
	[/^\/v1\/notarial-record-requests/, "Record request"],
	[/^\/v1\/notarial-requests/, "CTC request"],
	[/^\/v1\/enb-access/, "ENB access request"],
	[/^\/v1\/messages/, "Conversation"],
	[/^\/v1\/quicksign/, "QuickSign document"],
	[/^\/v1\/files/, "Document"],
	[/^\/v1\/client-billing/, "Billing account"],
]

const TABLE_NOUNS: Record<string, string> = {
	registry_acts: "Book entry",
	file_objects: "Document",
	document_review_requests: "Request",
	appointments: "Appointment",
	enb_access_requests: "ENB access request",
	payment_intents: "Payment",
}

function shortId(id: string): string {
	return id.length > 12 ? `${id.slice(0, 8)  }…` : id
}

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {}
}

function asString(value: unknown): string | null {
	if (typeof value === "string" && value.trim()) return value.trim()
	if (typeof value === "number" && Number.isFinite(value)) return String(value)
	return null
}

function eventIds(row: AuditRow): Record<string, string> {
	const payload = asRecord(row.payload)
	const out: Record<string, string> = {}
	for (const [key, value] of Object.entries(asRecord(payload.ids))) {
		const text = asString(value)
		if (text) out[key] = text
	}
	// Decorated rows keep their payload fields at the top level.
	for (const [key, value] of Object.entries(payload)) {
		if (key in out || !(key in ID_LABELS)) continue
		const text = asString(value)
		if (text && text.length <= 128) out[key] = text
	}
	return out
}

function enpOf(row: AuditRow): string | null {
	const payload = asRecord(row.payload)
	return asString(payload.actingEnpUserId) ?? asString(payload.requestedEnpUserId)
}

export function describeTarget(
	row: AuditRow,
	people: Map<string, SecretaryLogPerson>
): string | null {
	const payload = asRecord(row.payload)
	const ids = eventIds(row)
	const parts: string[] = []
	const month = ids.month ?? ids.bookMonth
	if (month)
		parts.push(
			`Book month ${ 
				ids.year && !month.includes("-") ? `${ids.year  }-${  month.padStart(2, "0")}` : month}`
		)
	const client = ids.clientUserId ?? ids.clientId ?? ids.principalUserId
	if (client) {
		const person = people.get(client)
		parts.push(`Client ${  person?.name || person?.email || shortId(client)}`)
	}
	const route = asString(payload.route) ?? asString(payload.path) ?? ""
	const noun =
		(row.targetTable ? TABLE_NOUNS[row.targetTable] : undefined) ??
		ROUTE_NOUNS.find(([pattern]) => pattern.test(route))?.[1] ??
		"Record"
	const primary =
		ids.id ?? ids.requestId ?? ids.documentReviewRequestId ?? ids.appointmentId ?? ids.actId
	const target = primary ?? (row.targetId && row.targetId !== month ? row.targetId : null)
	if (target) parts.push(`${noun  } ${  shortId(target)}`)
	else if (ids.fileObjectId) parts.push(`Document ${  shortId(ids.fileObjectId)}`)
	else if (ids.responseId) parts.push(`${noun  } ${  shortId(ids.responseId)}`)
	return parts.length ? parts.join(" · ") : null
}

export function describeDetails(row: AuditRow): SecretaryLogDetail[] {
	const payload = asRecord(row.payload)
	const details: SecretaryLogDetail[] = [{ label: "Event", value: row.eventType }]
	const method = asString(payload.method)
	const path = asString(payload.path)
	if (method || path)
		details.push({ label: "Request", value: [method, path].filter(Boolean).join(" ") })
	const procedure = asString(payload.procedure)
	if (procedure) details.push({ label: "Operation", value: procedure })
	const enp = enpOf(row)
	if (enp) {
		details.push({
			label: asString(payload.actingEnpUserId)
				? "Acting for ENP (verified)"
				: "ENP named in request",
			value: enp,
		})
	}
	for (const [key, value] of Object.entries(eventIds(row))) {
		details.push({ label: ID_LABELS[key] ?? key, value: value.slice(0, 256) })
	}
	if (row.targetTable || row.targetId) {
		details.push({
			label: "Target",
			value: [row.targetTable, row.targetId].filter(Boolean).join(" ").slice(0, 256),
		})
	}
	const role = asString(payload.actorRole)
	if (role) details.push({ label: "Role", value: role })
	details.push({ label: "Log id", value: row.id })
	return details
}

export const dbSecretaryLogStore: SecretaryLogStore = {
	async loadSecretaries(subOrgId) {
		return db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(secretarySubOrgMemberships)
			.innerJoin(users, eq(users.id, secretarySubOrgMemberships.secretaryUserId))
			.where(eq(secretarySubOrgMemberships.subOrgId, subOrgId))
			.orderBy(users.name)
	},
	async loadMembershipCounts(secretaryIds) {
		if (!secretaryIds.length) return new Map()
		const rows = await db
			.select({ id: secretarySubOrgMemberships.secretaryUserId, n: count() })
			.from(secretarySubOrgMemberships)
			.where(inArray(secretarySubOrgMemberships.secretaryUserId, secretaryIds))
			.groupBy(secretarySubOrgMemberships.secretaryUserId)
		return new Map(rows.map(row => [row.id, Number(row.n)]))
	},
	async loadFirmEnps(subOrgId) {
		return db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(and(enpInFirm(subOrgId), isNull(users.deletedAt)))
			.orderBy(users.name)
	},
	async countEvents(where) {
		const [row] = await db.select({ n: count() }).from(auditEvents).where(where)
		return Number(row?.n ?? 0)
	},
	async loadEvents(where, limit, offset) {
		return db
			.select()
			.from(auditEvents)
			.where(where)
			.orderBy(desc(auditEvents.occurredAt), desc(auditEvents.id))
			.limit(limit)
			.offset(offset)
	},
	async loadUsers(ids) {
		if (!ids.length) return []
		return db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(inArray(users.id, ids))
	},
}

export async function resolveSecretaryLogScope(
	subOrgId: string,
	store: SecretaryLogStore = dbSecretaryLogStore
): Promise<{
	scope: SecretaryLogScope
	secretaries: SecretaryLogPerson[]
	enps: SecretaryLogPerson[]
}> {
	const [secretaries, enps] = await Promise.all([
		store.loadSecretaries(subOrgId),
		store.loadFirmEnps(subOrgId),
	])
	const counts = await store.loadMembershipCounts(secretaries.map(s => s.id))
	const exclusiveSecretaryIds: string[] = []
	const sharedSecretaryIds: string[] = []
	for (const secretary of secretaries) {
		if ((counts.get(secretary.id) ?? 1) > 1) sharedSecretaryIds.push(secretary.id)
		else exclusiveSecretaryIds.push(secretary.id)
	}
	return {
		scope: { subOrgId, exclusiveSecretaryIds, sharedSecretaryIds, firmEnpIds: enps.map(e => e.id) },
		secretaries,
		enps,
	}
}

export async function listSecretaryLogsForSubOrg(
	subOrgId: string,
	input: AdminListSecretaryLogsInput,
	store: SecretaryLogStore = dbSecretaryLogStore
): Promise<AdminListSecretaryLogsResult> {
	const page = input.page ?? 1
	const limit = Math.min(input.limit ?? 25, 100)
	const { scope, secretaries, enps } = await resolveSecretaryLogScope(subOrgId, store)

	if (input.secretaryUserId && !secretaries.some(s => s.id === input.secretaryUserId)) {
		throw new ForbiddenException("That secretary is not in your sub-organization")
	}
	if (!secretaries.length) return { items: [], total: 0, page, limit, secretaries, enps }

	const where = buildSecretaryLogWhere(scope, input)
	const [total, rows] = await Promise.all([
		store.countEvents(where),
		store.loadEvents(where, limit, (page - 1) * limit),
	])

	const people = new Map<string, SecretaryLogPerson>()
	for (const person of [...secretaries, ...enps]) people.set(person.id, person)
	const unknown = new Set<string>()
	for (const row of rows) {
		const ids = eventIds(row)
		for (const id of [
			enpOf(row),
			ids.clientUserId,
			ids.clientId,
			ids.principalUserId,
			row.actorUserId,
		]) {
			if (id && !people.has(id)) unknown.add(id)
		}
	}
	if (unknown.size) {
		for (const person of await store.loadUsers([...unknown].slice(0, 500)))
			people.set(person.id, person)
	}

	const items: SecretaryLogItem[] = rows.map(row => {
		const payload = asRecord(row.payload)
		const enpId = enpOf(row)
		return {
			id: row.id,
			occurredAt: new Date(row.occurredAt).toISOString(),
			secretary: row.actorUserId
				? (people.get(row.actorUserId) ?? { id: row.actorUserId, name: null, email: null })
				: null,
			action: labelForEvent(row.eventType, payload),
			category: categoryForEvent(row.eventType, payload),
			eventType: row.eventType,
			enp: enpId ? (people.get(enpId) ?? { id: enpId, name: null, email: null }) : null,
			target: describeTarget(row, people),
			details: describeDetails(row),
		}
	})
	return { items, total, page, limit, secretaries, enps }
}
