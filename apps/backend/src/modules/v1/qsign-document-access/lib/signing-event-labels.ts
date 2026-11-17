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
	signer_email_corrected: "Signer email corrected",
}

type SigningEventMetadata = Record<string, unknown> | null | undefined

function actorRoleOf(metadata: SigningEventMetadata): string | null {
	// `actorRole` is the field-placement spelling; `actor` is the one a signer
	// email correction writes (QUA-711). Both name the same two roles.
	const role = metadata?.actorRole ?? metadata?.actor
	return role === "enp" || role === "secretary" ? role : null
}

function trimmed(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

/** Field-save audit rows say whether the field was added, moved or removed (older rows: placed). */
const FIELD_CHANGE_LABELS: Record<string, string> = {
	moved: "Signature field moved",
	removed: "Signature field removed",
}

/**
 * The History label for one signing event. Field placement says when the ENP's
 * secretary placed it, whether a field was moved or removed, and a save that
 * removed every signer field says so.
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
		const change = typeof metadata?.change === "string" ? metadata.change : null
		const base = (change && FIELD_CHANGE_LABELS[change]) || SIGNING_EVENT_LABELS[event]!
		return bySecretary ? `${base} by the ENP's secretary` : base
	}
	if (event === "signer_email_corrected") return signerEmailCorrectedLabel(metadata)
	return SIGNING_EVENT_LABELS[event] ?? event
}

/**
 * The reader has to be able to tell which address was replaced by which, so the
 * label carries both (QUA-714). Who did it and when are already the Actor and
 * Time columns beside it, and an ASCII arrow is used because the certificate's
 * WinAnsi font would draw "→" as "?".
 *
 * A row written without the addresses still gets the plain label rather than a
 * half-built sentence.
 */
function signerEmailCorrectedLabel(metadata: SigningEventMetadata): string {
	const base = SIGNING_EVENT_LABELS.signer_email_corrected!
	const oldEmail = trimmed(metadata?.oldEmail)
	const newEmail = trimmed(metadata?.newEmail)
	const reason = trimmed(metadata?.reason)
	const change = oldEmail && newEmail ? `${base}: ${oldEmail} -> ${newEmail}` : base
	return reason ? `${change} (reason: ${reason})` : change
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
