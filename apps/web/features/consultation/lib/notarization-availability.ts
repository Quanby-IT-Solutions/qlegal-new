import { orpcClient } from "@/services/orpc/client"

/** The §9 wording (T-007) wherever notarization with a professional is no longer offered. */
export const NOTARIZATION_WITHDRAWN_MESSAGE =
	"Notarization isn't available with this professional right now. Showing consultation times."

/**
 * The backend's refusal for a notarization with someone who may not notarize (revoked, expired or
 * never approved): `ENP_CANNOT_NOTARIZE_MESSAGE` in
 * `apps/backend/src/modules/v1/appointments/lib/assert-enp-can-notarize.ts`. The review create
 * and the `/files/for-notary` notarization upload both send it.
 */
export const ENP_CANNOT_NOTARIZE_SERVER_MESSAGE =
	"This professional offers consultations only and can't be booked for notarization. Choose an ENP, or book a consultation instead."

export function isEnpCannotNotarizeMessage(message: string | null | undefined): boolean {
	return message?.trim() === ENP_CANNOT_NOTARIZE_SERVER_MESSAGE
}

/** Shows the §9 wording in place of the server's refusal; any other message is unchanged. */
export function notarizationRefusalMessage(message: string): string {
	return isEnpCannotNotarizeMessage(message) ? NOTARIZATION_WITHDRAWN_MESSAGE : message
}

export type NotarizationAvailability = "offered" | "withdrawn" | "unknown"

/**
 * Re-reads the professional's public profile (uncached, straight from the backend) right before a
 * notarization booking moves on. `withdrawn` only when the profile loads and no longer offers
 * notarization. A profile with no public page (firm ENP, nothing offered) or a failed read is
 * `unknown`: the booking goes on and the server refuses it with the same message if needed.
 */
export async function readNotarizationAvailability(
	enpId: string
): Promise<NotarizationAvailability> {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC client inference gap vs contract router, as in public-page-card
		const profile = (await (orpcClient as any).publicProfile.get({ id: enpId })) as {
			offers?: { notarization?: boolean }
		}
		if (!profile?.offers) return "unknown"
		return profile.offers.notarization ? "offered" : "withdrawn"
	} catch {
		return "unknown"
	}
}
