import type { TlpeCustomerInput } from "./tlpe-customer-mapper"
import { resolveTlpeSigningAlgorithm, signTlpeJwt } from "./tlpe-jwt"
import { buildTlpeRouterJwtPayload } from "./tlpe-payload"
import { tlpeApiBaseUrl, tlpeRequest, tlpeSecret } from "./tlpe.client"

export interface TlpeScheduleFields {
	second: string
	minute: string
	hour: string
	day_of_week: string
	day_of_month: string
	month: string
}

export interface CreateSchedulePaymentInput {
	/** AltPayNet card registration reference. */
	cardReference: string
	amountPhp: number
	/** Our payment_intents.id (merchant_reference_id). */
	transactionId: string
	description: string
	customer: TlpeCustomerInput
	callbackUrl?: string
	/** Exact one-shot schedule in +08:00 wall clock. */
	schedule: TlpeScheduleFields
}

export interface SchedulePaymentResult {
	scheduleReference: string
	statusCode: string | null
}

interface SchedulePaymentApiResponse {
	data?: {
		reference?: string
		status_code?: string
		status_description?: string
	}
	path?: string
}

function formatTlpeAmount(amountPhp: number): number {
	return Math.round(Math.max(1, amountPhp) * 100) / 100
}

function splitName(full: string): { firstName: string; lastName: string } {
	const trimmed = full.trim()
	if (!trimmed) return { firstName: "Client", lastName: "User" }
	const parts = trimmed.split(/\s+/)
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	const lastName = parts.pop()!
	return { firstName: parts.join(" "), lastName }
}

/**
 * Build a one-shot schedule for ~2 minutes from now in Asia/Manila (+08:00).
 * Uses exact fields (no `*` wildcards) so the charge is not open-ended recurring.
 * Manila has no DST — shift UTC by +8h then read UTC getters as wall-clock parts.
 */
export function buildNearTermOneShotSchedule(now = new Date()): TlpeScheduleFields {
	const fire = new Date(now.getTime() + 2 * 60_000)
	const manila = new Date(fire.getTime() + 8 * 60 * 60 * 1000)
	return {
		second: String(manila.getUTCSeconds()),
		minute: String(manila.getUTCMinutes()),
		hour: String(manila.getUTCHours()),
		day_of_week: "?",
		day_of_month: String(manila.getUTCDate()),
		month: String(manila.getUTCMonth() + 1),
	}
}

/**
 * Schedule Payment — POST /schedule with tokenized card reference.
 * ([docs](https://developers.tlpe.io/post-schedule-payment/))
 */
export async function createSchedulePayment(
	input: CreateSchedulePaymentInput
): Promise<SchedulePaymentResult> {
	const cardReference = input.cardReference.trim()
	if (!cardReference) throw new Error("Saved card reference is required")

	const email =
		typeof input.customer.email === "string" && input.customer.email.includes("@")
			? input.customer.email.trim()
			: "client@qlegal.local"
	const { firstName, lastName } = splitName(input.customer.name ?? "Client User")
	const mobile =
		typeof input.customer.phone === "string" && input.customer.phone.trim().length >= 10
			? input.customer.phone.trim().startsWith("+")
				? input.customer.phone.trim()
				: `+63${input.customer.phone.trim().replace(/^0/, "")}`
			: "+639000000000"

	const data = {
		credit_card: {
			reference: cardReference,
		},
		schedule: input.schedule,
		payment: {
			description: input.description.slice(0, 200),
			amount: formatTlpeAmount(input.amountPhp),
			currency: "PHP",
			merchant_reference_id: input.transactionId,
		},
		route: {
			...(input.callbackUrl?.trim() ? { callback_url: input.callbackUrl.trim() } : {}),
			notify_user: false,
		},
		time_offset: "+08:00",
		customer_ip_address: "0.0.0.0",
		customer: {
			first_name: firstName,
			last_name: lastName,
			contact: { email, mobile },
		},
	}

	const secret = tlpeSecret()
	const apiUrl = tlpeApiBaseUrl()
	const jwtPayload = buildTlpeRouterJwtPayload("/schedule", data)
	const payload = signTlpeJwt(jwtPayload, secret, {
		algorithm: resolveTlpeSigningAlgorithm(secret, apiUrl),
	})

	const res = await tlpeRequest<SchedulePaymentApiResponse>("/schedule", {
		method: "POST",
		body: JSON.stringify({ payload }),
	})

	const scheduleReference =
		typeof res.data?.reference === "string" ? res.data.reference.trim() : ""
	if (!scheduleReference) {
		const code = res.data?.status_code ?? "unknown"
		const desc = res.data?.status_description ?? "missing schedule reference"
		throw new Error(`TLPE schedule payment failed (${code}): ${desc}`)
	}

	return {
		scheduleReference,
		statusCode: typeof res.data?.status_code === "string" ? res.data.status_code : null,
	}
}

/**
 * Cancel Schedule — DELETE /schedule
 * ([docs](https://developers.tlpe.io/post-schedule-payment/))
 */
export async function cancelSchedulePayment(scheduleReference: string): Promise<void> {
	const ref = scheduleReference.trim()
	if (!ref) throw new Error("Schedule reference is required")
	await tlpeRequest<unknown>("/schedule", {
		method: "DELETE",
		body: JSON.stringify({ reference: ref }),
	})
}
