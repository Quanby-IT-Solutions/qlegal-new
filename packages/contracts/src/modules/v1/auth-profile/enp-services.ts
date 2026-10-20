import { z } from "zod"

/**
 * What an ENP or lawyer offers.
 *
 * Any certified professional can be booked for a consultation. This list is how they
 * say which services they actually offer. An empty list means they have not answered
 * yet and stay listed. Once they tick a box, the directory follows that answer.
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
