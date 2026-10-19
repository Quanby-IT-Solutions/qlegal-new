import { z } from "zod"

import { AppointmentNotarizationTypeEnum } from "../appointments/appointments.schema.js"

export const NOTARIAL_ACT_RATE_MAX_PHP = 1_000_000

type NotarialAct = z.infer<typeof AppointmentNotarizationTypeEnum>

/** ENP default fee per notarial act in whole PHP; acts without a rate are omitted. */
export const NotarialActRatesSchema = z.partialRecord(
	AppointmentNotarizationTypeEnum,
	z.number().int().min(0).max(NOTARIAL_ACT_RATE_MAX_PHP)
)

export type NotarialActRates = z.infer<typeof NotarialActRatesSchema>

/** Keep only known acts with valid whole-peso amounts (tolerates stale JSON from the DB). */
export function normalizeNotarialActRates(raw: unknown): NotarialActRates {
	if (!raw || typeof raw !== "object") return {}
	const out: NotarialActRates = {}
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		const act = AppointmentNotarizationTypeEnum.safeParse(key)
		if (!act.success) continue
		if (typeof value !== "number" || !Number.isInteger(value)) continue
		if (value < 0 || value > NOTARIAL_ACT_RATE_MAX_PHP) continue
		out[act.data] = value
	}
	return out
}

export function notarialActRateFor(
	rates: NotarialActRates | null | undefined,
	act: NotarialAct
): number | null {
	const value = rates?.[act]
	return typeof value === "number" ? value : null
}
