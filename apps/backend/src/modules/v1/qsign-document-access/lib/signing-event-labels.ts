/** Readable History labels for every signing_audit_events event. */
export const SIGNING_EVENT_LABELS: Record<string, string> = {
	field_placed: "Signature field placed",
	field_signed: "Signed",
	field_cleared: "Signature cleared for redo",
	fields_batch_signed: "Signed multiple fields",
	fields_confirmed: "ENP confirmed the signature fields",
	assent_accepted: "Accepted electronic signing consent",
	declined: "Declined to sign",
	completed: "Completed signing",
	notarized: "Notarized by the ENP",
	sealed: "Sealed",
}

type SigningEventMetadata = Record<string, unknown> | null | undefined

function actorRoleOf(metadata: SigningEventMetadata): string | null {
	const role = metadata?.actorRole
	return role === "enp" || role === "secretary" ? role : null
}

/**
 * The History label for one signing event. Field placement says when the ENP's
 * secretary placed it, and a save that removed every signer field says so.
 */
export function signingEventLabel(event: string, metadata?: SigningEventMetadata): string {
	if (event === "field_placed") {
		const cleared = metadata?.cleared === true
		const bySecretary = actorRoleOf(metadata) === "secretary"
		if (cleared) {
			return bySecretary
				? "Signature fields removed by the ENP's secretary"
				: "Signature fields removed"
		}
		return bySecretary
			? "Signature field placed by the ENP's secretary"
			: SIGNING_EVENT_LABELS[event]!
	}
	return SIGNING_EVENT_LABELS[event] ?? event
}

/**
 * The role shown for a signing event's actor when the document's parties do not
 * name one (the ENP's secretary is never a signer on the document).
 */
export function signingEventActorRole(
	partyRole: string | null,
	metadata?: SigningEventMetadata
): string | null {
	return partyRole ?? actorRoleOf(metadata)
}
