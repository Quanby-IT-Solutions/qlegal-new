import type { SigningScope } from "@repo/contracts"

export type IenEnpCeremonyTarget =
	| { status: "ready"; scope: SigningScope; fieldOwnerId: string }
	| { status: "loading" }

/**
 * T-012: which copy of the document the ENP's "Sign & seal" ceremony opens.
 *
 * Once a live QSign document is linked to its appointment (Prepare), the parties sign the
 * meeting-scope copy and the seal merges ink from the scope it runs in, so the ENP signs and
 * seals there too. The server refuses the quicksign copy at that point, so there is no
 * fallback: until the appointment, document and ENP profile are loaded the action waits.
 * Unlinked and pre-signed documents keep the quicksign copy, owned by the notary signer row.
 */
export function resolveIenEnpCeremonyTarget(args: {
	projectId: string
	liveQsign: boolean
	appointmentId: string | null | undefined
	documentFileId: string | null | undefined
	enpProfileId: string | null | undefined
	notarySignerId: string | null | undefined
}): IenEnpCeremonyTarget {
	if (args.liveQsign && args.appointmentId) {
		if (!args.documentFileId || !args.enpProfileId) return { status: "loading" }
		return {
			status: "ready",
			scope: {
				kind: "meeting",
				appointmentId: args.appointmentId,
				documentFileObjectId: args.documentFileId,
			},
			fieldOwnerId: args.enpProfileId,
		}
	}
	if (!args.notarySignerId) return { status: "loading" }
	return {
		status: "ready",
		scope: { kind: "quicksign", quicksignProjectId: args.projectId },
		fieldOwnerId: args.notarySignerId,
	}
}
