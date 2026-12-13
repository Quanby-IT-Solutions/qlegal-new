import type { NotarizationLogRow } from "@repo/contracts"

import { presetForRange, type NotarizationLogPreset } from "./notarization-log-range"

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const COMPLETION = new Set(["completed", "incomplete", "void"])

export type NotarizationLogsSearchParams = {
	enpUserId?: string | string[]
	enpName?: string | string[]
	from?: string | string[]
	to?: string | string[]
	completionStatus?: string | string[]
}

export type NotarizationLogsDrillIn = {
	enpUserId?: string
	enpName?: string
	from?: string
	to?: string
	completionStatus?: NotarizationLogRow["completionStatus"]
	preset: NotarizationLogPreset
}

function firstString(value: string | string[] | undefined): string | undefined {
	const raw = Array.isArray(value) ? value[0] : value
	const trimmed = raw?.trim()
	return trimmed ? trimmed : undefined
}

function isoDate(value: string | undefined): string | undefined {
	if (!value || !ISO_DATE.test(value)) return undefined
	return value
}

export function parseNotarizationLogsSearchParams(
	params: NotarizationLogsSearchParams,
	now = new Date()
): NotarizationLogsDrillIn {
	const enpUserId = firstString(params.enpUserId)?.slice(0, 128)
	const enpName = firstString(params.enpName)?.slice(0, 200)
	const fromRaw = isoDate(firstString(params.from))
	const toRaw = isoDate(firstString(params.to))
	const rangeOk = fromRaw && toRaw && fromRaw <= toRaw
	const from = rangeOk ? fromRaw : undefined
	const to = rangeOk ? toRaw : undefined
	const completionRaw = firstString(params.completionStatus)
	const completionStatus = completionRaw && COMPLETION.has(completionRaw)
		? (completionRaw as NotarizationLogRow["completionStatus"])
		: undefined

	return {
		enpUserId,
		enpName,
		from,
		to,
		completionStatus,
		preset: from && to ? presetForRange(from, to, now) : "today",
	}
}
