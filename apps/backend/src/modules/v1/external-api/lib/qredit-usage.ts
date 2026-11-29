import {
	TOKEN_PHP_PER_TOKEN,
	type IntegrationEnpQreditUsageSummary,
	type IntegrationQreditService,
	type IntegrationQreditUsageEnp,
	type IntegrationQreditUsageItem,
	type IntegrationQreditUsagePayment,
} from "@repo/contracts"

import { qreditChargeLabel } from "@/modules/v1/tokens/lib/qredit-charge-summary"
import { BILLABLE_APPOINTMENT_STATUS } from "@/modules/v1/tokens/lib/qredit-usage-billable"

export { BILLABLE_APPOINTMENT_STATUS }

/** Ledger entry types that are Qredits an ENP spent on platform services. */
export const QREDIT_USAGE_ENTRY_TYPES = [
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
	"notarial_request_processing",
	"kyc",
	"storage_upgrade",
	"hearing_apply",
] as const

/** Display order for per-service totals. */
const SERVICE_ORDER: IntegrationQreditService[] = [
	"IEN",
	"REN",
	"HYBRID",
	"CONSULTATION",
	"COMMISSION_HEARING",
	"KYC",
	"OTHER",
]

export type QreditServiceSource = {
	entryType: string
	appointmentKind: string | null
	appointmentPurpose: string | null
	sessionMode: string | null
}

export function classifyQreditService(source: QreditServiceSource): IntegrationQreditService {
	if (source.entryType === "hearing_apply" || source.appointmentKind === "commission_hearing") {
		return "COMMISSION_HEARING"
	}
	if (source.entryType === "kyc") return "KYC"
	if (source.appointmentPurpose === "consultation") return "CONSULTATION"
	switch (source.sessionMode) {
		case "in_person":
			return "IEN"
		case "remote":
			return "REN"
		case "hybrid":
			return "HYBRID"
		default:
			return "OTHER"
	}
}

/** Ledger debits are negative; usage reports them as positive Qredits consumed. */
export function qreditsConsumed(amountTokens: number): number {
	return -Math.trunc(Number(amountTokens) || 0)
}

export function qreditsToPhp(qredits: number): number {
	return qredits * TOKEN_PHP_PER_TOKEN
}

export function formatEnpName(parts: {
	prefix: string | null
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
}): string {
	return [parts.prefix, parts.firstName, parts.middleName, parts.lastName, parts.suffix]
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
}

export type QreditChargeGroupRow = QreditServiceSource & {
	enpId: string
	count: number
	amountTokens: number
	postpaidTokens: number
}

export type QreditSessionGroupRow = Omit<QreditServiceSource, "entryType"> & {
	enpId: string
	sessions: number
}

type ServiceTotal = IntegrationEnpQreditUsageSummary["byService"][number]

/** Folds grouped ledger rows into one summary per ENP, ENPs ordered by amount (largest first). */
export function summarizeQreditUsage(
	enps: IntegrationQreditUsageEnp[],
	chargeRows: QreditChargeGroupRow[],
	sessionRows: QreditSessionGroupRow[]
): IntegrationEnpQreditUsageSummary[] {
	const byEnp = new Map<string, Map<IntegrationQreditService, ServiceTotal>>()
	const serviceTotal = (enpId: string, service: IntegrationQreditService): ServiceTotal => {
		let services = byEnp.get(enpId)
		if (!services) {
			services = new Map()
			byEnp.set(enpId, services)
		}
		let total = services.get(service)
		if (!total) {
			total = { service, sessions: 0, qredits: 0, amountPhp: 0, postpaidQredits: 0, charges: [] }
			services.set(service, total)
		}
		return total
	}

	for (const row of chargeRows) {
		const total = serviceTotal(row.enpId, classifyQreditService(row))
		const qredits = qreditsConsumed(row.amountTokens)
		const postpaid = Math.max(0, Math.trunc(Number(row.postpaidTokens) || 0))
		total.qredits += qredits
		total.amountPhp += qreditsToPhp(qredits)
		total.postpaidQredits += postpaid

		let charge = total.charges.find(c => c.chargeType === row.entryType)
		if (!charge) {
			charge = {
				chargeType: row.entryType,
				chargeLabel: qreditChargeLabel(row.entryType),
				count: 0,
				qredits: 0,
				amountPhp: 0,
			}
			total.charges.push(charge)
		}
		charge.count += Number(row.count) || 0
		charge.qredits += qredits
		charge.amountPhp += qreditsToPhp(qredits)
	}

	for (const row of sessionRows) {
		const service = classifyQreditService({ ...row, entryType: "" })
		const services = byEnp.get(row.enpId)
		const total = services?.get(service)
		if (total) total.sessions += Number(row.sessions) || 0
	}

	return enps
		.filter(enp => byEnp.has(enp.id))
		.map(enp => {
			const byService = [...byEnp.get(enp.id)!.values()]
				.map(total => ({
					...total,
					charges: total.charges.toSorted((a, b) => b.qredits - a.qredits),
				}))
				.toSorted((a, b) => SERVICE_ORDER.indexOf(a.service) - SERVICE_ORDER.indexOf(b.service))
			const qredits = byService.reduce((sum, s) => sum + s.qredits, 0)
			const postpaidQredits = byService.reduce((sum, s) => sum + s.postpaidQredits, 0)
			return {
				enp,
				totals: {
					qredits,
					amountPhp: qreditsToPhp(qredits),
					prepaidQredits: qredits - postpaidQredits,
					prepaidAmountPhp: qreditsToPhp(qredits - postpaidQredits),
					postpaidQredits,
					postpaidAmountPhp: qreditsToPhp(postpaidQredits),
				},
				byService,
			}
		})
		.toSorted((a, b) => b.totals.amountPhp - a.totals.amountPhp)
}

const ZERO_ENP_TOTALS: IntegrationEnpQreditUsageSummary["totals"] = {
	qredits: 0,
	amountPhp: 0,
	prepaidQredits: 0,
	prepaidAmountPhp: 0,
	postpaidQredits: 0,
	postpaidAmountPhp: 0,
}

/** Accounting row for an ENP with no Qredit charges in the period. */
export function zeroEnpQreditUsageSummary(
	enp: IntegrationQreditUsageEnp
): IntegrationEnpQreditUsageSummary {
	return { enp, totals: { ...ZERO_ENP_TOTALS }, byService: [] }
}

/**
 * Merge every listed ENP with usage (or a zero stub), sort by amount then name,
 * and return one admin summary page.
 */
export function pageAdminQreditUsageEnps(
	enps: IntegrationQreditUsageEnp[],
	usageByEnpId: Map<string, IntegrationEnpQreditUsageSummary>,
	page: number,
	limit: number
): { items: IntegrationEnpQreditUsageSummary[]; itemsTotal: number } {
	const items = enps
		.map(enp => usageByEnpId.get(enp.id) ?? zeroEnpQreditUsageSummary(enp))
		.toSorted((a, b) => {
			const amountDiff = b.totals.amountPhp - a.totals.amountPhp
			if (amountDiff !== 0) return amountDiff
			return a.enp.name.localeCompare(b.enp.name, undefined, { sensitivity: "base" })
		})
	const start = Math.max(0, page) * Math.max(1, limit)
	return {
		itemsTotal: items.length,
		items: items.slice(start, start + Math.max(1, limit)),
	}
}

/** Platform-wide totals across every ENP in a summary response. */
export function overallQreditUsage(items: IntegrationEnpQreditUsageSummary[]): {
	enpCount: number
	qredits: number
	amountPhp: number
	prepaidQredits: number
	prepaidAmountPhp: number
	postpaidQredits: number
	postpaidAmountPhp: number
	byService: IntegrationEnpQreditUsageSummary["byService"]
} {
	const byService = new Map<IntegrationQreditService, ServiceTotal>()

	let qredits = 0
	let prepaidQredits = 0
	let postpaidQredits = 0

	for (const item of items) {
		qredits += item.totals.qredits
		prepaidQredits += item.totals.prepaidQredits
		postpaidQredits += item.totals.postpaidQredits

		for (const service of item.byService) {
			let total = byService.get(service.service)
			if (!total) {
				total = {
					service: service.service,
					sessions: 0,
					qredits: 0,
					amountPhp: 0,
					postpaidQredits: 0,
					charges: [],
				}
				byService.set(service.service, total)
			}
			total.sessions += service.sessions
			total.qredits += service.qredits
			total.amountPhp += service.amountPhp
			total.postpaidQredits += service.postpaidQredits

			for (const charge of service.charges) {
				let existing = total.charges.find(c => c.chargeType === charge.chargeType)
				if (!existing) {
					existing = {
						chargeType: charge.chargeType,
						chargeLabel: charge.chargeLabel,
						count: 0,
						qredits: 0,
						amountPhp: 0,
					}
					total.charges.push(existing)
				}
				existing.count += charge.count
				existing.qredits += charge.qredits
				existing.amountPhp += charge.amountPhp
			}
		}
	}

	return {
		enpCount: items.length,
		qredits,
		amountPhp: qreditsToPhp(qredits),
		prepaidQredits,
		prepaidAmountPhp: qreditsToPhp(prepaidQredits),
		postpaidQredits,
		postpaidAmountPhp: qreditsToPhp(postpaidQredits),
		byService: [...byService.values()]
			.map(total => ({
				...total,
				charges: total.charges.toSorted((a, b) => b.qredits - a.qredits),
			}))
			.toSorted((a, b) => SERVICE_ORDER.indexOf(a.service) - SERVICE_ORDER.indexOf(b.service)),
	}
}

export type QreditUsageItemRow = {
	id: string
	createdAt: Date
	entryType: string
	amountTokens: number
	postpaidTokens: number
	enpId: string
	enpEmail: string
	enpPrefix: string | null
	enpFirstName: string
	enpMiddleName: string
	enpLastName: string
	enpSuffix: string | null
	enpRollNo: string | null
	workspaceId: string | null
	workspaceName: string | null
	workspaceKind: "personal" | "firm" | null
	appointmentId: string | null
	appointmentScheduledAt: Date | null
	appointmentKind: string | null
	appointmentPurpose: "notarization" | "consultation" | null
	sessionMode: "remote" | "in_person" | "hybrid" | null
	notarizationType: string | null
	appointmentTitle: string | null
	appointmentStatus: string | null
	appointmentCancelledBy: "client" | "enp" | null
	appointmentCancelReasonCode: string | null
	appointmentDeclineReason: string | null
	appointmentDurationMinutes: number | null
	appointmentCompletedAt: Date | null
	appointmentSignerCount: number | null
	clientId: string | null
	clientName: string | null
	clientEmail: string | null
}

export type QreditUsageEnpRow = Pick<
	QreditUsageItemRow,
	| "enpId"
	| "enpEmail"
	| "enpPrefix"
	| "enpFirstName"
	| "enpMiddleName"
	| "enpLastName"
	| "enpSuffix"
	| "enpRollNo"
>

export function toQreditUsageEnp(row: QreditUsageEnpRow): IntegrationQreditUsageEnp {
	return {
		id: row.enpId,
		name: formatEnpName({
			prefix: row.enpPrefix,
			firstName: row.enpFirstName,
			middleName: row.enpMiddleName,
			lastName: row.enpLastName,
			suffix: row.enpSuffix,
		}),
		email: row.enpEmail,
		rollNo: row.enpRollNo,
	}
}

/** A status filter asks for those sessions, so it must not be cancelled out by the ended-only rule. */
export function includesUnfinishedSessions(input: {
	includeUnfinished: boolean
	appointmentStatus?: string
}): boolean {
	return input.includeUnfinished || input.appointmentStatus !== undefined
}

export type SessionPaymentIntentRow = {
	id: string
	amount: number
	status: "succeeded" | "refunded"
	refundedAt: Date | null
	refundReason: string | null
}

export type SessionRefundAttemptRow = {
	paymentIntentId: string
	amountPhp: number
	reason: string
	createdAt: Date
}

export type SessionRefundRequestRow = {
	paymentIntentId: string
	status: "pending_approval" | "processing"
}

/** Folds a session's client payments and refunds into one figure for the billing system. */
export function summarizeSessionPayment(
	intents: SessionPaymentIntentRow[],
	attempts: SessionRefundAttemptRow[],
	requests: SessionRefundRequestRow[]
): IntegrationQreditUsagePayment | null {
	if (intents.length === 0) return null

	const refundedOn = (intent: SessionPaymentIntentRow) => {
		if (intent.status === "refunded") return intent.amount
		const attempted = attempts
			.filter(attempt => attempt.paymentIntentId === intent.id)
			.reduce((sum, attempt) => sum + attempt.amountPhp, 0)
		return Math.min(intent.amount, attempted)
	}
	const amountPhp = intents.reduce((sum, intent) => sum + intent.amount, 0)
	const refundedPhp = intents.reduce((sum, intent) => sum + refundedOn(intent), 0)

	const refunds = [
		...attempts.map(attempt => ({ at: attempt.createdAt, reason: attempt.reason })),
		...intents.flatMap(intent =>
			intent.refundedAt ? [{ at: intent.refundedAt, reason: intent.refundReason }] : []
		),
	]
	const latestRefund = refunds.toSorted((a, b) => b.at.getTime() - a.at.getTime())[0]

	return {
		status:
			refundedPhp === 0 ? "paid" : refundedPhp < amountPhp ? "partially_refunded" : "refunded",
		amountPhp,
		refundedPhp,
		refundedAt: latestRefund?.at.toISOString() ?? null,
		refundReason: latestRefund?.reason ?? null,
		openRefundRequestStatus: requests[0]?.status ?? null,
	}
}

function mapQreditUsageBilling(row: QreditUsageItemRow): IntegrationQreditUsageItem["billing"] {
	const billable = !row.appointmentId || row.appointmentStatus === BILLABLE_APPOINTMENT_STATUS
	return { billable, excludedReason: billable ? null : row.appointmentStatus }
}

function mapQreditUsageCancellation(
	row: QreditUsageItemRow
): IntegrationQreditUsageItem["cancellation"] {
	if (row.appointmentStatus !== "cancelled" && row.appointmentStatus !== "declined") return null
	return {
		cancelledBy: row.appointmentCancelledBy,
		reasonCode: row.appointmentCancelReasonCode,
		reason: row.appointmentDeclineReason,
	}
}

export function mapQreditUsageItem(
	row: QreditUsageItemRow,
	payment: IntegrationQreditUsagePayment | null = null
): IntegrationQreditUsageItem {
	const qredits = qreditsConsumed(row.amountTokens)
	const hasAppointment =
		row.appointmentId && row.appointmentScheduledAt && row.sessionMode && row.appointmentPurpose
	return {
		id: row.id,
		chargedAt: row.createdAt.toISOString(),
		billableAt: (row.appointmentScheduledAt ?? row.createdAt).toISOString(),
		enp: toQreditUsageEnp(row),
		workspace:
			row.workspaceId && row.workspaceName && row.workspaceKind
				? { id: row.workspaceId, name: row.workspaceName, kind: row.workspaceKind }
				: null,
		service: classifyQreditService(row),
		chargeType: row.entryType,
		chargeLabel: qreditChargeLabel(row.entryType),
		qredits,
		amountPhp: qreditsToPhp(qredits),
		postpaidQredits: Math.max(0, Math.trunc(Number(row.postpaidTokens) || 0)),
		appointment: hasAppointment
			? {
					id: row.appointmentId!,
					title: row.appointmentTitle,
					status: row.appointmentStatus ?? "",
					scheduledAt: row.appointmentScheduledAt!.toISOString(),
					durationMinutes: row.appointmentDurationMinutes,
					completedAt: row.appointmentCompletedAt?.toISOString() ?? null,
					sessionMode: row.sessionMode!,
					purpose: row.appointmentPurpose!,
					notarizationType: row.notarizationType ?? "",
					signerCount: row.appointmentSignerCount,
					client: row.clientId
						? { id: row.clientId, name: row.clientName ?? "", email: row.clientEmail ?? "" }
						: null,
				}
			: null,
		billing: mapQreditUsageBilling(row),
		cancellation: mapQreditUsageCancellation(row),
		payment,
	}
}
