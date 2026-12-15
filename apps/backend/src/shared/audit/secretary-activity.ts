import { randomUUID } from "node:crypto"
import { and, eq, gte, sql } from "drizzle-orm"
import type { Request } from "express"

import { v1Contract, type SecretaryLogCategory } from "@repo/contracts"
import { auditEvents } from "@repo/db/schema"

import { db } from "../../common/database/database.client"
import { getAuditActingEnp } from "./audit-acting-enp"

/**
 * Secretary activity log (enterprise admin "Secretary logs").
 *
 * Routes that already carry an {@link AuditEvent} decorator keep writing their own specific row
 * (with actorRole and actingEnpUserId, see #1344). Every other successful action a secretary takes
 * is recorded here as one generic row:
 * - every non-GET request (create, send, upload, update, delete), except pure lookups sent as POST;
 * - a small allow-list of reads that matter for compliance, such as opening the ENP's notarial
 *   book, recorded at most once per secretary, ENP and target inside {@link READ_DEDUPE_WINDOW_MS}
 *   so polling and refetches do not flood the log.
 *
 * The payload holds only ids, the route and the method: never request bodies, free text, files
 * or signature data.
 */

export const SECRETARY_ACTIVITY_EVENT_PREFIX = "secretary_activity."
export const READ_DEDUPE_WINDOW_MS = 10 * 60 * 1000

export type SecretaryRoute = {
	method: string
	path: string
	procedure: string
	summary: string
	regex: RegExp
	staticSegments: number
}

/** Reads (GET) that are logged. Everything else that is a GET is not an action. */
const LOGGED_READS = new Set(["registry.list", "registry.get", "registry.exportContext"])

/** Mutating-method procedures that only look something up, plus noise such as read receipts. */
const NON_ACTION_PROCEDURE =
	/^(get|list|lookup|search|resolve|check|preview|match|ping|heartbeat|track|availability|markRead|markAllRead)/
const NON_ACTION_MODULES = new Set(["notificationReadState", "health", "home", "salesEvent"])
const NON_ACTION_PROCEDURES = new Set([
	"session.locationVerification.verifyUploadLocation",
	"googleCalendar.availability",
	"qsignSigning.getSigningDocument",
	"qsignSigning.getNotarialBackdrop",
	"qsignSigning.listSigningFields",
	"qsignSigning.getFieldPlacementStatus",
	"message.markRead",
])

/** Request fields copied into the payload when they hold a short id-like value. */
const ID_KEYS = [
	"id",
	"requestId",
	"documentReviewRequestId",
	"reviewRequestId",
	"appointmentId",
	"clientUserId",
	"clientId",
	"principalUserId",
	"fileObjectId",
	"fileObjectIds",
	"projectId",
	"actId",
	"entryId",
	"conversationId",
	"threadId",
	"accountId",
	"paymentIntentId",
	"month",
	"bookMonth",
	"year",
	"status",
	"decision",
] as const

let routeTable: SecretaryRoute[] | null = null

export function buildRouteTable(contract: unknown): SecretaryRoute[] {
	const out: SecretaryRoute[] = []
	const walk = (node: unknown, keys: string[]) => {
		if (!node || typeof node !== "object") return
		const route = (
			node as { "~orpc"?: { route?: { method?: string; path?: string; summary?: string } } }
		)["~orpc"]?.route
		if (route?.path) {
			const segments = route.path.split("/").filter(Boolean)
			const pattern = segments
				.map(segment =>
					/^\{.+\}$/.test(segment) ? "([^/]+)" : segment.replace(/[.*+?^$()|[\]\\]/g, "\\$&")
				)
				.join("/")
			out.push({
				method: (route.method ?? "POST").toUpperCase(),
				path: route.path,
				procedure: keys.join("."),
				summary: route.summary ?? "",
				regex: new RegExp(`^/${  pattern  }/?$`),
				staticSegments: segments.filter(segment => !segment.startsWith("{")).length,
			})
			return
		}
		for (const [key, value] of Object.entries(node)) walk(value, [...keys, key])
	}
	walk(contract, [])
	// Static paths win over parameterised ones ("/registry/stats" before "/registry/{id}").
	return out.sort((a, b) => b.staticSegments - a.staticSegments)
}

function contractRoutes(): SecretaryRoute[] {
	routeTable ??= buildRouteTable(v1Contract)
	return routeTable
}

/** Normalise "/api/v1/registry?x=1" to "/v1/registry". */
export function normaliseRequestPath(url: string | undefined): string {
	const path = (url ?? "").split("?")[0] ?? ""
	return path.replace(/^\/api(?=\/)/, "").replace(/\/+$/, "") || "/"
}

export function matchContractRoute(
	method: string,
	url: string | undefined,
	routes: SecretaryRoute[] = contractRoutes()
): SecretaryRoute | null {
	const path = normaliseRequestPath(url)
	const upper = method.toUpperCase()
	return routes.find(route => route.method === upper && route.regex.test(path)) ?? null
}

export function findRouteByProcedure(
	procedure: string,
	routes: SecretaryRoute[] = contractRoutes()
): SecretaryRoute | null {
	return routes.find(route => route.procedure === procedure) ?? null
}

/** Whether a matched procedure (or REST route) counts as a secretary action. */
export function isLoggedSecretaryAction(method: string, procedure: string): boolean {
	const upper = method.toUpperCase()
	if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") return LOGGED_READS.has(procedure)
	if (procedure.startsWith("rest:")) return true
	if (NON_ACTION_PROCEDURES.has(procedure)) return false
	const [moduleKey] = procedure.split(".")
	if (moduleKey && NON_ACTION_MODULES.has(moduleKey)) return false
	const name = procedure.split(".").at(-1) ?? ""
	return !NON_ACTION_PROCEDURE.test(name)
}

export function isLoggedRead(procedure: string): boolean {
	return LOGGED_READS.has(procedure)
}

/** Which filter bucket a procedure belongs to. */
export function categoryForProcedure(procedure: string): SecretaryLogCategory {
	const [moduleKey = "", ...rest] = procedure.split(".")
	const name = rest.join(".")
	if (procedure.startsWith("rest:")) return procedure.includes("/files") ? "documents" : "other"
	if (/quote/i.test(name)) return "quotes"
	switch (moduleKey) {
		case "documentReviewRequest":
		case "legalTemplates":
		case "enterprisePrefilledForms":
		case "partnerConnect":
			return "documents"
		case "secretary":
			return name === "createDocumentReview" ? "documents" : "appointments"
		case "registry":
			return /enbaccess/i.test(name) ? "record_requests" : "notarial_book"
		case "enbAccess":
		case "notarialRecordRequests":
		case "notarialRequests":
			return "record_requests"
		case "appointment":
		case "staffConsultations":
		case "googleCalendar":
			return "appointments"
		case "message":
			return "messages"
		case "session":
			return name === "sendSessionChat" ? "messages" : "appointments"
		case "qsignSigning":
		case "quicksign":
		case "ienAttestation":
			return "signing"
		case "clientBilling":
		case "payment":
		case "tokens":
		case "wallet":
		case "paymongoChildAccount":
		case "vouchers":
			return "billing"
		case "authProfile":
		case "accountSessions":
		case "emailMfa":
		case "emailVerification":
		case "onboarding":
			return "account"
		default:
			return "other"
	}
}

const PROCEDURE_LABELS: Record<string, string> = {
	"secretary.createDocumentReview": "Uploaded documents for a client",
	"secretary.createReassignmentProposal": "Proposed a replacement ENP for a cancelled appointment",
	"secretary.finalizeCancellation": "Closed a cancelled appointment without reassignment",
	"secretary.updateEnpAvailability": "Updated the ENP's available hours",
	"documentReviewRequest.sendQuote": "Sent a quote to the client",
	"documentReviewRequest.createByEnpWithQuote":
		"Uploaded documents for a client and sent the quote",
	"documentReviewRequest.sendCtcQuote": "Sent a certified true copy quote",
	"documentReviewRequest.approve": "Approved a document review",
	"documentReviewRequest.reject": "Declined a review or cancelled a sent quote",
	"documentReviewRequest.claim": "Claimed an open client upload",
	"documentReviewRequest.uploadFileVersion": "Uploaded a new version of a document",
	"documentReviewRequest.removeFile": "Removed a document from a request",
	"documentReviewRequest.replaceFile": "Replaced a document on a request",
	"documentReviewRequest.updateDocumentEdst": "Recorded BIR eDST receipt details",
	"documentReviewRequest.saveHybridParticipants": "Saved additional principals and witnesses",
	"documentReviewRequest.prepareQuicksignSigning": "Prepared documents for QuickSign signing",
	"documentReviewRequest.advanceQuicksign": "Started the next QuickSign document",
	"documentReviewRequest.approveCtc": "Approved a certified true copy request",
	"documentReviewRequest.denyCtc": "Denied a certified true copy request",
	"documentReviewRequest.startCtcCertification": "Started certification of a certified true copy",
	"documentReviewRequest.ensureQuoteAppointment": "Prepared the quote appointment for payment",
	"appointment.sendBookingQuote": "Sent a booking quote to the client",
	"appointment.setQuotePaymentDeadline": "Set the quote payment deadline",
	"appointment.confirmExternalQuotePayment": "Confirmed the client's direct quote payment",
	"appointment.rejectExternalQuotePayment": "Rejected the client's quote payment proof",
	"appointment.create": "Created an appointment",
	"appointment.updateStatus": "Changed an appointment's status",
	"appointment.cancelAppointment": "Cancelled an appointment",
	"appointment.rescheduleIenSignerSlots": "Rescheduled IEN signing windows",
	"appointment.rescheduleRenSignerSlots": "Rescheduled meeting times",
	"appointment.rescheduleConsultation": "Rescheduled a consultation",
	"appointment.updateDocumentEdst": "Recorded BIR eDST receipt details",
	"appointment.linkMeetingDocument": "Added a document to a session",
	"appointment.deleteMeetingDocument": "Removed a document from a session",
	"appointment.updateMeetingDocumentFee": "Changed a session document's fee",
	"appointment.publishIenToNotarialBook":
		"Published a finished IEN appointment to the notarial book",
	"registry.list": "Viewed the notarial book",
	"registry.get": "Viewed a notarial book entry",
	"registry.exportContext": "Opened the notarial book export",
	"message.send": "Sent a QChat message",
	"message.openConversation": "Opened a QChat conversation",
	"session.sendSessionChat": "Sent an in-session chat message",
	"qsignSigning.replaceSigningFields": "Placed signature fields on a document",
	"qsignSigning.completeFieldPlacement": "Finished placing fields and opened signing",
	"qsignSigning.reassignSignerEmail": "Corrected a signer's email",
	"quicksign.create": "Created a QuickSign document",
	"quicksign.addSigner": "Added a signer to a QuickSign document",
	"quicksign.setWitnesses": "Set the witnesses on a QuickSign document",
	"quicksign.finalize": "Created a QuickSign session",
	"quicksign.cancelInPersonSession": "Cancelled an in-person QuickSign session",
}

const REST_LABELS: Array<[RegExp, string]> = [
	[/\/files\/for-notary-on-behalf$/, "Uploaded a document for a client"],
	[/\/files\/for-client$/, "Uploaded a document for a client"],
	[/\/files\/dm-attachment$/, "Sent a QChat attachment"],
	[/\/files\/quote-payment-proof-upload$/, "Uploaded a quote payment proof"],
	[/\/files\/[^/]*upload[^/]*$/, "Uploaded a file"],
	[/\/files(\/[^/]+)?$/, "Uploaded a file"],
]

/** "ENP validates the review and sends a quote (originating ENP) (RON-146)" to a short sentence. */
export function summaryToPlainWords(summary: string): string {
	const cleaned = summary
		.replace(/\s*\((?:[^()]*\bENP\b[^()]*|RON-\d+|[^()]*admin[^()]*|[^()]*only[^()]*)\)/gi, "")
		.replace(/^(ENP|Firm admin|Admin|Client|IEN|Inspection|Reproduction)\s*:\s*/i, "")
		.split(/\s+[—–]\s+|;\s+|\.\s+/)[0]!
		.trim()
	if (!cleaned) return "Did an action"
	return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export function labelForProcedure(procedure: string, summary?: string): string {
	const curated = PROCEDURE_LABELS[procedure]
	if (curated) return curated
	if (procedure.startsWith("rest:")) {
		const path = procedure.replace(/^rest:[A-Z]+\s+/, "")
		const method = procedure.replace(/^rest:([A-Z]+).*$/, "$1")
		if (method === "DELETE" && path.includes("/files")) return "Deleted a file"
		for (const [pattern, label] of REST_LABELS) if (pattern.test(path)) return label
		return `Did an action (${  path  })`
	}
	const fromSummary = summary ?? findRouteByProcedure(procedure)?.summary
	if (fromSummary) return summaryToPlainWords(fromSummary)
	return procedure
}

function shortScalar(value: unknown): string | null {
	if (typeof value === "string") {
		const trimmed = value.trim()
		return trimmed && trimmed.length <= 128 ? trimmed : null
	}
	if (typeof value === "number" && Number.isFinite(value)) return String(value)
	return null
}

/** Short id-like request facts (never free text). */
export function collectActivityIds(req: Request, response: unknown): Record<string, string> {
	const out: Record<string, string> = {}
	const sources: unknown[] = [req.params, req.query, req.body]
	for (const [key, value] of Object.entries((req.params ?? {}) as Record<string, unknown>)) {
		const scalar = shortScalar(value)
		if (scalar && /^[\w:.-]+$/.test(scalar)) out[key] = scalar
	}
	for (const key of ID_KEYS) {
		if (out[key]) continue
		for (const source of sources) {
			if (!source || typeof source !== "object") continue
			const raw = (source as Record<string, unknown>)[key]
			const value = Array.isArray(raw)
				? raw.map(shortScalar).filter(Boolean).slice(0, 20).join(",") || null
				: shortScalar(raw)
			if (value && value.length <= 512 && /^[\w:.,-]+$/.test(value)) {
				out[key] = value
				break
			}
		}
	}
	if (!out.id && response && typeof response === "object" && !Array.isArray(response)) {
		const id = shortScalar((response as Record<string, unknown>).id)
		if (id && /^[\w:.-]+$/.test(id)) out.responseId = id
	}
	return out
}

/** The ENP acted for: the server-resolved id first, else the id the (successful) request named. */
function enpIds(req: Request): { actingEnpUserId?: string; requestedEnpUserId?: string } {
	const acting = getAuditActingEnp(req)
	if (acting) return { actingEnpUserId: acting }
	for (const source of [req.query, req.body, req.params] as unknown[]) {
		if (!source || typeof source !== "object") continue
		for (const key of ["actingEnpUserId", "enpUserId"]) {
			const value = shortScalar((source as Record<string, unknown>)[key])
			if (value && /^[\w:.-]+$/.test(value)) return { requestedEnpUserId: value }
		}
	}
	return {}
}

export type SecretaryActivity = {
	eventType: string
	targetTable: string | null
	targetId: string | null
	payload: Record<string, unknown>
	procedure: string
}

/**
 * Build the row for a successful secretary request, or null when it is not an action we log
 * (not a secretary, failed, or a lookup). Callers skip routes with an AuditEvent decorator.
 */
export function buildSecretaryActivity(
	req: Request,
	status: number,
	response: unknown,
	opts: { restRoutePath?: string | null; routes?: SecretaryRoute[] } = {}
): SecretaryActivity | null {
	const q = req.qlegalSessionContext
	if (q?.role !== "secretary" || !q.userId) return null
	if (status >= 400) return null

	const method = (req.method ?? "GET").toUpperCase()
	let procedure: string
	let route: string
	if (opts.restRoutePath) {
		route = normaliseRequestPath(opts.restRoutePath)
		procedure = `rest:${  method  } ${  route}`
	} else {
		const matched = matchContractRoute(method, req.originalUrl ?? req.url, opts.routes)
		if (!matched) return null
		procedure = matched.procedure
		route = matched.path
	}
	if (!isLoggedSecretaryAction(method, procedure)) return null

	const ids = collectActivityIds(req, response)
	const category = categoryForProcedure(procedure)
	const targetId =
		ids.id ??
		ids.requestId ??
		ids.documentReviewRequestId ??
		ids.appointmentId ??
		ids.fileObjectId ??
		ids.responseId ??
		ids.month ??
		null
	return {
		eventType: SECRETARY_ACTIVITY_EVENT_PREFIX + category,
		targetTable: null,
		targetId,
		procedure,
		payload: {
			path: normaliseRequestPath(req.originalUrl ?? req.url),
			actorRole: "secretary",
			method,
			procedure,
			route,
			...enpIds(req),
			...(Object.keys(ids).length ? { ids } : {}),
			...(isLoggedRead(procedure) ? { read: true } : {}),
		},
	}
}

const recentReads = new Map<string, number>()

function activityEnp(activity: SecretaryActivity): string {
	const p = activity.payload
	return String(p.actingEnpUserId ?? p.requestedEnpUserId ?? "")
}

/** True when this read was already logged inside the window (this process or another one). */
export async function isDuplicateRead(
	userId: string,
	activity: SecretaryActivity,
	now = Date.now(),
	lookup: (since: Date) => Promise<boolean> = since => recentReadInDb(userId, activity, since)
): Promise<boolean> {
	const key = [userId, activity.procedure, activityEnp(activity), activity.targetId ?? ""].join("|")
	const last = recentReads.get(key)
	if (last !== undefined && now - last < READ_DEDUPE_WINDOW_MS) return true
	recentReads.set(key, now)
	if (recentReads.size > 5000) {
		for (const [k, at] of recentReads) if (now - at >= READ_DEDUPE_WINDOW_MS) recentReads.delete(k)
	}
	return lookup(new Date(now - READ_DEDUPE_WINDOW_MS))
}

async function recentReadInDb(
	userId: string,
	activity: SecretaryActivity,
	since: Date
): Promise<boolean> {
	const [row] = await db
		.select({ id: auditEvents.id })
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.actorUserId, userId),
				eq(auditEvents.eventType, activity.eventType),
				gte(auditEvents.occurredAt, since),
				sql`${auditEvents.payload}->>'procedure' = ${activity.procedure}`,
				sql`coalesce(${auditEvents.payload}->>'actingEnpUserId', ${auditEvents.payload}->>'requestedEnpUserId', '') = ${activityEnp(activity)}`,
				sql`coalesce(${auditEvents.targetId}, '') = ${activity.targetId ?? ""}`
			)
		)
		.limit(1)
	return Boolean(row)
}

/** Clears the in-process read dedupe (tests). */
export function resetSecretaryReadDedupe(): void {
	recentReads.clear()
}

/** Persist one secretary activity row for this request, when it is one we log. */
export async function recordSecretaryActivity(
	req: Request,
	status: number,
	response: unknown,
	opts: { restRoutePath?: string | null } = {}
): Promise<boolean> {
	const activity = buildSecretaryActivity(req, status, response, opts)
	const q = req.qlegalSessionContext
	if (!activity || !q?.userId) return false
	if (activity.payload.read && (await isDuplicateRead(q.userId, activity))) return false
	await db.insert(auditEvents).values({
		id: randomUUID(),
		actorUserId: q.userId,
		subOrgId: q.subOrgIds[0] ?? null,
		eventType: activity.eventType,
		targetTable: activity.targetTable,
		targetId: activity.targetId,
		payload: activity.payload,
	})
	return true
}
