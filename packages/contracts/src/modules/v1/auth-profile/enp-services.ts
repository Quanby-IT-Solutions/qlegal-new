import { z } from "zod"

/**
 * What an ENP or lawyer offers.
 *
 * Two services share one account type, and until now the platform inferred which: an
 * account with a commission was assumed to notarize, an enterprise-tier lawyer to take
 * consultations. A commissioned notary who does not want consultations had no way to say
 * so, and a lawyer who does had no way to say that either.
 */
export const ENP_SERVICES = [
	{ value: "notarization", label: "Electronic Notarization" },
	{ value: "consultation", label: "Online Consultation" },
] as const

export type EnpService = (typeof ENP_SERVICES)[number]["value"]

export const EnpServiceEnum = z.enum(["notarization", "consultation"])

export const EnpServicesSchema = z.array(EnpServiceEnum).max(ENP_SERVICES.length)

/** Trim to known services, drop duplicates, and keep the order `ENP_SERVICES` declares. */
export function normalizeEnpServices(values: readonly string[]): EnpService[] {
	const chosen = new Set(values)
	return ENP_SERVICES.map(service => service.value).filter(value => chosen.has(value))
}

export function enpServiceLabel(value: string): string {
	return ENP_SERVICES.find(service => service.value === value)?.label ?? value
}
