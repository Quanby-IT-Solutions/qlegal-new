import { notarialBookFeePhp } from "@repo/contracts"

import { mergeRegistryActFeePhpForUpdate, positiveFeePhp } from "./registry-act-canonical"
import {
	parseRegistryActDoconchainProjectUuid,
	parseRegistryActFileObjectId,
} from "./registry-act-dedupe-key"

export type AppointmentDocumentFeeRow = {
	fileObjectId: string
	feePhp: number | null
	edstCount: number
	enpDocumentTypeId: string | null
}

export type RegistryActFeeSourceMaps = {
	defaultFeePhp: number
	appointmentDocByKey: Map<string, AppointmentDocumentFeeRow>
	appointmentDocsByAppointmentId: Map<string, AppointmentDocumentFeeRow[]>
	/** `appointmentId:enpDocumentTypeId` → booked price snapshot at booking/quote time. */
	bookedTypePriceByKey: Map<string, number>
	/** IEN / document-review quote appointments without staged attachment fees. */
	documentReviewFeePhpByAppointmentId: Map<string, number>
	/** Meeting / quote checkout notarial subtotal when per-document `fee_php` was never persisted. */
	meetingPaymentNotarialFeePhpByAppointmentId: Map<string, number>
	projectDescriptionByAptFile: Map<string, string>
	projectDescriptionByFile: Map<string, string>
	projectDescriptionByDcUuid: Map<string, string>
}

/** Read `metadata.feeBreakdown.notarialFeePhp` from a meeting-session payment intent. */
export function parseMeetingPaymentNotarialFeePhp(metadata: unknown): number | null {
	if (!metadata || typeof metadata !== "object") return null
	const breakdown = (metadata as Record<string, unknown>).feeBreakdown
	if (!breakdown || typeof breakdown !== "object") return null
	const raw = (breakdown as Record<string, unknown>).notarialFeePhp
	if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.floor(raw)
	if (typeof raw === "string") {
		const parsed = Number.parseInt(raw, 10)
		if (Number.isFinite(parsed) && parsed > 0) return parsed
	}
	return null
}

function appointmentDocsLackQuotedFees(docs: AppointmentDocumentFeeRow[]): boolean {
	if (docs.length === 0) return true
	return docs.every(doc => positiveFeePhp(doc.feePhp) === null)
}

function allocateMeetingPaymentNotarialFeePhp(
	totalPhp: number,
	docs: AppointmentDocumentFeeRow[]
): number {
	const total = positiveFeePhp(totalPhp)
	if (total === null) return 0
	const count = Math.max(1, docs.length)
	return Math.floor(total / count)
}

function effectiveQuotedFeePhp(
	doc: AppointmentDocumentFeeRow | undefined,
	bookedTypePriceByKey: Map<string, number>,
	appointmentId: string
): { feePhp: number | null; edstCount: number } {
	if (!doc) return { feePhp: null, edstCount: 0 }
	const direct = positiveFeePhp(doc.feePhp)
	if (direct !== null) return { feePhp: direct, edstCount: doc.edstCount }
	const typeId = doc.enpDocumentTypeId?.trim()
	if (typeId) {
		const snap = bookedTypePriceByKey.get(`${appointmentId}:${typeId}`)
		if (positiveFeePhp(snap) !== null) return { feePhp: snap!, edstCount: doc.edstCount }
	}
	return { feePhp: null, edstCount: doc.edstCount }
}

function singleBookedTypePricePhp(
	appointmentId: string,
	bookedTypePriceByKey: Map<string, number>
): number | null {
	const prefix = `${appointmentId}:`
	const prices: number[] = []
	for (const [key, price] of bookedTypePriceByKey) {
		if (!key.startsWith(prefix)) continue
		const fee = positiveFeePhp(price)
		if (fee !== null) prices.push(fee)
	}
	if (prices.length !== 1) return null
	return prices[0]!
}

export function resolveRegistryActAppointmentFeeSources(
	row: {
		appointmentId: string | null
		description: string | null
	},
	maps: RegistryActFeeSourceMaps
): {
	appointmentDocumentFeePhp: number | null
	appointmentDocumentEdstCount: number
	projectDescription: string | null
} {
	const appointmentId = row.appointmentId?.trim() || null
	const fileObjectId = parseRegistryActFileObjectId(row.description)
	const dcUuid = parseRegistryActDoconchainProjectUuid(row.description)

	let projectDescription: string | null = null
	if (dcUuid) projectDescription = maps.projectDescriptionByDcUuid.get(dcUuid) ?? null
	if (appointmentId && fileObjectId) {
		projectDescription =
			projectDescription ??
			maps.projectDescriptionByAptFile.get(`${appointmentId}:${fileObjectId}`) ??
			maps.projectDescriptionByFile.get(fileObjectId) ??
			null
	} else if (fileObjectId) {
		projectDescription = projectDescription ?? maps.projectDescriptionByFile.get(fileObjectId) ?? null
	}

	let appointmentFee: number | null = null
	let appointmentEdstCount = 0

	if (appointmentId && fileObjectId) {
		const doc = maps.appointmentDocByKey.get(`${appointmentId}:${fileObjectId}`)
		const effective = effectiveQuotedFeePhp(doc, maps.bookedTypePriceByKey, appointmentId)
		appointmentFee = effective.feePhp
		appointmentEdstCount = effective.edstCount
	}

	if (appointmentId) {
		const docs = maps.appointmentDocsByAppointmentId.get(appointmentId) ?? []

		if (appointmentFee === null && docs.length === 1) {
			const effective = effectiveQuotedFeePhp(docs[0], maps.bookedTypePriceByKey, appointmentId)
			appointmentFee = effective.feePhp
			appointmentEdstCount = effective.edstCount
		}

		if (appointmentFee === null) {
			const bookedOnly = singleBookedTypePricePhp(appointmentId, maps.bookedTypePriceByKey)
			if (bookedOnly !== null && docs.length <= 1) appointmentFee = bookedOnly
		}

		if (appointmentFee === null && docs.length <= 1) {
			const reviewFee = maps.documentReviewFeePhpByAppointmentId.get(appointmentId)
			if (positiveFeePhp(reviewFee) !== null) appointmentFee = reviewFee!
		}

		if (appointmentFee === null && appointmentDocsLackQuotedFees(docs)) {
			const paidTotal = maps.meetingPaymentNotarialFeePhpByAppointmentId.get(appointmentId)
			if (positiveFeePhp(paidTotal) !== null) {
				appointmentFee = allocateMeetingPaymentNotarialFeePhp(paidTotal!, docs)
			}
		}
	}

	return {
		appointmentDocumentFeePhp: appointmentFee,
		appointmentDocumentEdstCount: appointmentEdstCount,
		projectDescription,
	}
}

export function resolveRegistryActFeeFromMaps(
	row: {
		feePhp: number | null
		appointmentId: string | null
		description: string | null
	},
	maps: RegistryActFeeSourceMaps
): number {
	const sources = resolveRegistryActAppointmentFeeSources(row, maps)
	return mergeRegistryActFeePhp({
		existingFeePhp: row.feePhp,
		appointmentDocumentFeePhp: sources.appointmentDocumentFeePhp,
		appointmentDocumentEdstCount: sources.appointmentDocumentEdstCount,
		projectDescription: sources.projectDescription,
		defaultFeePhp: maps.defaultFeePhp,
	})
}

/** Parse `Fees: PHP 123` from a QuickSign project or meeting description. */
export function parseFeesFromDescription(description: string | null | undefined): number | null {
	if (!description) return null
	const m = description.match(/Fees:\s*PHP\s*(\d+)/i)
	if (!m?.[1]) return null
	const n = Number.parseInt(m[1], 10)
	return Number.isFinite(n) ? n : null
}

export function resolveRegistryFeePhp(args: {
	appointmentDocumentFeePhp?: number | null
	appointmentDocumentEdstCount?: number | null
	projectDescription?: string | null
	defaultFeePhp: number
}): number {
	const base =
		positiveFeePhp(args.appointmentDocumentFeePhp) ??
		positiveFeePhp(parseFeesFromDescription(args.projectDescription ?? null)) ??
		args.defaultFeePhp
	return notarialBookFeePhp(base, args.appointmentDocumentEdstCount ?? 0)
}

export function mergeRegistryActFeePhp(args: {
	existingFeePhp: number | null | undefined
	appointmentDocumentFeePhp?: number | null
	appointmentDocumentEdstCount?: number | null
	projectDescription?: string | null
	defaultFeePhp: number
}): number {
	const resolved = resolveRegistryFeePhp({
		appointmentDocumentFeePhp: args.appointmentDocumentFeePhp,
		appointmentDocumentEdstCount: args.appointmentDocumentEdstCount,
		projectDescription: args.projectDescription,
		defaultFeePhp: args.defaultFeePhp,
	})
	return mergeRegistryActFeePhpForUpdate({
		existingFeePhp: args.existingFeePhp,
		resolvedFeePhp: resolved,
		defaultFeePhp: args.defaultFeePhp,
	})
}

/** Skip backfill when the stored fee is already authoritative and sources cannot improve it. */
export function shouldSkipRegistryActFeeBackfill(args: {
	rowFeePhp: number | null | undefined
	appointmentDocumentFeePhp: number | null
	appointmentDocumentEdstCount: number
	projectDescription: string | null
	defaultFeePhp: number
}): boolean {
	const existing = positiveFeePhp(args.rowFeePhp)
	if (existing === null) return false
	if (existing !== args.defaultFeePhp) {
		const hasAppointmentFee = positiveFeePhp(args.appointmentDocumentFeePhp) !== null
		const hasProjectFee = positiveFeePhp(parseFeesFromDescription(args.projectDescription)) !== null
		if (!hasAppointmentFee && !hasProjectFee && args.appointmentDocumentEdstCount <= 0) {
			return true
		}
	}
	return false
}

export function hasAuthoritativeRegistryActFeeSource(
	sources: ReturnType<typeof resolveRegistryActAppointmentFeeSources>,
	maps?: Pick<RegistryActFeeSourceMaps, "meetingPaymentNotarialFeePhpByAppointmentId">,
	appointmentId?: string | null
): boolean {
	if (positiveFeePhp(sources.appointmentDocumentFeePhp) !== null) return true
	if (positiveFeePhp(parseFeesFromDescription(sources.projectDescription)) !== null) return true
	const aptId = appointmentId?.trim()
	if (aptId && maps) {
		return positiveFeePhp(maps.meetingPaymentNotarialFeePhpByAppointmentId.get(aptId)) !== null
	}
	return false
}
