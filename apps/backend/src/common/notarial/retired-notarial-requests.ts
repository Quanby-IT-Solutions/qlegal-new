import { ORPCError } from "@orpc/server"

/**
 * RON-143: inspection and reproduction requests start from the notarized record on Notarized,
 * like a Certified True Copy. New work (a review request, a quote line or a meeting) may not be
 * typed as one. The enum values stay so existing records still load and can finish.
 */
export const RETIRED_NOTARIAL_REQUEST_TYPES = ["inspection_request", "reproduction_request"] as const

export const NOTARIAL_REQUEST_FROM_NOTARIZED_MESSAGE =
	"Inspection and reproduction requests start from the notarized document: open Notarized and choose Request inspection or Request reproduction."

export function isRetiredNotarialRequestType(type: string | null | undefined): boolean {
	return (RETIRED_NOTARIAL_REQUEST_TYPES as readonly string[]).includes(type ?? "")
}

/**
 * Refuses new work typed as a retired notarial request. `existing` lists the types already on the
 * record, so an in-flight legacy request may finish on its old flow.
 */
export function assertNotarialActForNewWork(
	types: ReadonlyArray<string | null | undefined>,
	existing: ReadonlyArray<string | null | undefined> = []
): void {
	const kept = new Set(existing.filter(isRetiredNotarialRequestType))
	if (types.some(type => isRetiredNotarialRequestType(type) && !kept.has(type))) {
		throw new ORPCError("BAD_REQUEST", { message: NOTARIAL_REQUEST_FROM_NOTARIZED_MESSAGE })
	}
}
