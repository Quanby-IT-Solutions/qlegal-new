import {
	PAYMONGO_REQUEST_TIMEOUT_MS,
	paymongoApiBaseUrl,
	paymongoAuthorizationHeader,
} from "./paymongo.client"

/** Child accounts can only take QR Ph for now (cards come later). */
export const PAYMONGO_CHILD_PAYMENT_METHOD_TYPES = ["qrph"] as const

export const PAYMONGO_CHILD_ACCOUNT_ID_PATTERN = /^org_[A-Za-z0-9]{6,64}$/

export function isPaymongoChildAccountId(value: string | null | undefined): boolean {
	return typeof value === "string" && PAYMONGO_CHILD_ACCOUNT_ID_PATTERN.test(value.trim())
}

/** Headers for a call made on behalf of a child account (parent key + Account-ID). */
export function paymongoAccountHeaders(childAccountId?: string | null): Record<string, string> {
	const id = childAccountId?.trim()
	return id ? { "Account-ID": id } : {}
}

export type PaymongoChildAccount = {
	id: string
	tradeName: string | null
	activationStatus: string | null
	type: string | null
}

export class PaymongoApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly detail: string,
		/** True when PayMongo refused to act on the child account (Account-ID). */
		readonly childAccountRejected: boolean
	) {
		super(message)
		this.name = "PaymongoApiError"
	}
}

type ChildAccountJson = {
	id?: string
	type?: string
	attributes?: Record<string, unknown> & {
		trade_name?: unknown
		activation_status?: unknown
		status?: unknown
		business?: { trade_name?: unknown } | null
	}
}

function str(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

export function parsePaymongoChildAccount(raw: unknown): PaymongoChildAccount | null {
	if (!raw || typeof raw !== "object") return null
	const item = raw as ChildAccountJson
	const id = str(item.id)
	if (!id) return null
	const attrs = item.attributes ?? {}
	return {
		id,
		tradeName:
			str(attrs.trade_name) ??
			str(attrs.business?.trade_name) ??
			str(attrs.legal_name) ??
			str(attrs.name),
		activationStatus: str(attrs.activation_status) ?? str(attrs.status),
		type: str(item.type),
	}
}

async function paymongoRequest(
	path: string,
	init: { method: "GET" | "POST"; body?: unknown; childAccountId?: string | null },
	label: string
): Promise<{ status: number; json: Record<string, unknown> }> {
	let response: Response
	try {
		response = await fetch(`${paymongoApiBaseUrl()}${path}`, {
			method: init.method,
			headers: {
				Authorization: paymongoAuthorizationHeader(),
				Accept: "application/json",
				...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
				...paymongoAccountHeaders(init.childAccountId),
			},
			...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
			signal: AbortSignal.timeout(PAYMONGO_REQUEST_TIMEOUT_MS),
		})
	} catch (e) {
		if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
			throw new Error(`${label} timed out after ${PAYMONGO_REQUEST_TIMEOUT_MS}ms`)
		}
		throw e
	}
	const text = await response.text()
	let json: Record<string, unknown> = {}
	try {
		json = text ? (JSON.parse(text) as Record<string, unknown>) : {}
	} catch {
		if (response.ok) throw new Error(`${label} error: ${response.status} (invalid JSON)`)
	}
	if (!response.ok) {
		const errors = Array.isArray(json.errors)
			? (json.errors as Array<{ detail?: string; code?: string }>)
			: []
		const detail =
			errors
				.map(err => err.detail || err.code)
				.filter(Boolean)
				.join("; ") || text.slice(0, 300)
		const rejected =
			Boolean(init.childAccountId) &&
			(response.status === 401 ||
				response.status === 403 ||
				response.status === 404 ||
				/account-id|child account|not authori[sz]ed|authori[sz]ation/i.test(detail))
		throw new PaymongoApiError(
			`${label} error: ${response.status} — ${detail}`,
			response.status,
			detail,
			rejected
		)
	}
	return { status: response.status, json }
}

export type ListPaymongoChildAccountsInput = {
	status?: string
	searchTerm?: string
	page?: number
	limit?: number
}

/**
 * GET /v1/merchants/child_accounts — children of the parent (Quanby) account. Needs the live key.
 * @see https://developers.paymongo.com/reference/list-child-accounts
 */
export async function listPaymongoChildAccounts(
	input: ListPaymongoChildAccountsInput = {}
): Promise<PaymongoChildAccount[]> {
	const params = new URLSearchParams()
	if (input.status) params.set("status", input.status)
	if (input.searchTerm) params.set("search_term", input.searchTerm)
	params.set("page", String(input.page ?? 1))
	params.set("limit", String(input.limit ?? 50))
	const { json } = await paymongoRequest(
		`/v1/merchants/child_accounts?${params.toString()}`,
		{ method: "GET" },
		"PayMongo list child accounts"
	)
	const data = Array.isArray(json.data) ? json.data : []
	return data
		.map(parsePaymongoChildAccount)
		.filter((c): c is PaymongoChildAccount => c !== null)
}

/** All activated children (paged, capped) for the admin picker. */
export async function listAllActivatedPaymongoChildAccounts(
	searchTerm?: string
): Promise<PaymongoChildAccount[]> {
	const out: PaymongoChildAccount[] = []
	const limit = 100
	for (let page = 1; page <= 10; page++) {
		const batch = await listPaymongoChildAccounts({
			status: "activated",
			searchTerm,
			page,
			limit,
		})
		out.push(...batch)
		if (batch.length < limit) break
	}
	return out.filter(c => (c.activationStatus ?? "activated").toLowerCase() === "activated")
}

export type PaymongoChildLookup =
	| { ok: true; account: PaymongoChildAccount }
	| { ok: false; reason: "not_found" | "not_activated"; account: PaymongoChildAccount | null }

/** Find the child with exactly this org id among the parent's children. */
export async function findPaymongoChildAccount(
	childAccountId: string
): Promise<PaymongoChildLookup> {
	const id = childAccountId.trim()
	const matches = await listPaymongoChildAccounts({ searchTerm: id, limit: 50 })
	const exact = matches.find(c => c.id === id) ?? null
	if (!exact) return { ok: false, reason: "not_found", account: null }
	if ((exact.activationStatus ?? "").toLowerCase() !== "activated") {
		return { ok: false, reason: "not_activated", account: exact }
	}
	return { ok: true, account: exact }
}

export type PaymongoWebhookEndpoint = {
	id: string
	url: string | null
	status: string | null
	events: string[]
	secretKey: string | null
}

function parseWebhook(raw: unknown): PaymongoWebhookEndpoint | null {
	if (!raw || typeof raw !== "object") return null
	const item = raw as { id?: unknown; attributes?: Record<string, unknown> }
	const id = str(item.id)
	if (!id) return null
	const attrs = item.attributes ?? {}
	return {
		id,
		url: str(attrs.url),
		status: str(attrs.status),
		events: Array.isArray(attrs.events)
			? attrs.events.filter((e): e is string => typeof e === "string")
			: [],
		secretKey: str(attrs.secret_key),
	}
}

/** GET /v1/webhooks on the child account. */
export async function listPaymongoWebhooks(
	childAccountId: string
): Promise<PaymongoWebhookEndpoint[]> {
	const { json } = await paymongoRequest(
		"/v1/webhooks",
		{ method: "GET", childAccountId },
		"PayMongo list webhooks"
	)
	const data = Array.isArray(json.data) ? json.data : []
	return data.map(parseWebhook).filter((w): w is PaymongoWebhookEndpoint => w !== null)
}

/** POST /v1/webhooks on the child account (parent key + Account-ID). */
export async function createPaymongoWebhook(
	childAccountId: string,
	input: { url: string; events: string[] }
): Promise<PaymongoWebhookEndpoint> {
	const { json } = await paymongoRequest(
		"/v1/webhooks",
		{
			method: "POST",
			childAccountId,
			body: { data: { attributes: { url: input.url, events: input.events } } },
		},
		"PayMongo create webhook"
	)
	const parsed = parseWebhook(json.data)
	if (!parsed) throw new Error("PayMongo create webhook response missing id")
	return parsed
}
