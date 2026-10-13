/**
 * What the admission control is called, and what its two modes are called.
 *
 * Nobody signs anything in a consultation — there is a client and a lawyer in a video call
 * — so "Signer admission" and "all signers together" describe the other service. The modes
 * themselves are identical; only the words for who is being admitted change.
 */
export function admissionModeLabels(isConsultation: boolean): {
	heading: string
	sharedRoom: string
	queued: string
} {
	return isConsultation
		? {
				heading: "Client Admission",
				sharedRoom: "Shared room (all parties together)",
				queued: "Queued one-at-a-time (admitted by the ENP / lawyer)",
			}
		: {
				heading: "Signer admission (REN)",
				sharedRoom: "Shared room (all signers together)",
				queued: "Queued one-at-a-time (one ENP, many signers)",
			}
}
