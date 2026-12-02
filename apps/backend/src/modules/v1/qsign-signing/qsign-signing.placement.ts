import type { SigningFieldInput, SigningScope } from "@repo/contracts"
import { buildLayout, type PageSize } from "@repo/qsign-contracts/field-geometry"

type SignerRef = {
	id: string
	role: SigningFieldInput["role"]
	email: string | null
	userId: string | null
}

const PAGE_EDGE_EPSILON = 0.01

export const PLOTTING_INCOMPLETE_MESSAGE =
	"Finish plotting signature fields for every client who still needs to sign."
export const PLOTTING_SENT_MESSAGE =
	"Signature fields have been sent for signing and can no longer be edited."

export function signatureFieldsComplete(
	signers: readonly { id: string; userId: string | null; role: string }[],
	fields: readonly {
		type: string
		signerUserId: string | null
		quicksignSignerId: string | null
		role: string
		/** Locked notary certificate slot — never counts as a hand-placed signature. */
		purpose?: string | null
	}[],
	preSignedSignerIds: ReadonlySet<string>,
	scope: SigningScope
): boolean {
	if (signers.length === 0) return false
	// ENP body signature is optional — the locked certificate slot covers notarization.
	// Non-notary parties who still sign each need a hand-placed signature.
	const required = signers.filter(
		signer => !preSignedSignerIds.has(signer.id) && signer.role !== "notary"
	)
	const handPlaced = fields.filter(field => !field.purpose)
	return required.every(signer =>
		handPlaced.some(
			field =>
				field.type === "signature" &&
				field.role === signer.role &&
				(scope.kind === "meeting"
					? field.signerUserId === signer.userId
					: field.quicksignSignerId === signer.id)
		)
	)
}

/**
 * Who may place signer fields on a document.
 * - `ok`: the document's ENP.
 * - `secretary`: an ENP Secretary assigned to that ENP, on a meeting document only.
 *   A secretary who is also a signer on the document is treated as a signer.
 * - `signer` / `forbidden`: everyone else is refused.
 */
export function placementAccess(input: {
	userId: string
	email: string | null
	enpUserId: string
	signers: SignerRef[]
	/** `secretaryCanActForEnp(userId, enpUserId)`, resolved by the caller. */
	isAssignedSecretary?: boolean
	scopeKind?: SigningScope["kind"]
}): "ok" | "secretary" | "signer" | "forbidden" {
	if (input.userId === input.enpUserId) return "ok"
	if (input.signers.some(signer => signer.userId === input.userId)) return "signer"
	const email = input.email?.trim().toLowerCase()
	if (email && input.signers.some(signer => signer.email?.trim().toLowerCase() === email)) {
		return "signer"
	}
	if (input.isAssignedSecretary && input.scopeKind === "meeting") return "secretary"
	return "forbidden"
}

/** Appointment statuses in which meeting fields can be placed or changed. */
export const PLACEMENT_OPEN_APPOINTMENT_STATUSES: readonly string[] = ["confirmed", "in_session"]

/**
 * Null when a meeting document's fields can change in this appointment status:
 * `confirmed` (pre-session prep) or `in_session`. Never once the appointment
 * has ended, been declined or cancelled, nor before it is confirmed.
 */
export function placementWindowMessage(status: string | null | undefined): string | null {
	if (status && PLACEMENT_OPEN_APPOINTMENT_STATUSES.includes(status)) return null
	switch (status) {
		case "ended":
			return "This appointment is completed, so its signature fields can no longer change."
		case "declined":
		case "cancelled":
			return "This appointment was declined or cancelled, so its signature fields can no longer change."
		default:
			return "Signature fields can be placed once the booking is confirmed."
	}
}

/**
 * The ENP must confirm fields an assigned secretary placed or changed before
 * signing opens. Any secretary edit after the last confirmation needs a new one.
 * Fields the ENP placed never need it.
 */
export function fieldsConfirmationRequired(input: {
	secretaryEditedAt: Date | null | undefined
	confirmedAt: Date | null | undefined
}): boolean {
	if (!input.secretaryEditedAt) return false
	if (!input.confirmedAt) return true
	return input.confirmedAt.getTime() < input.secretaryEditedAt.getTime()
}

export const FIELDS_CONFIRMATION_REQUIRED_MESSAGE =
	"The ENP must confirm the signature fields before signing opens."

export const FIELDS_LOCKED_MESSAGE =
	"A field on this document is already signed, so the set cannot be replaced."

export const PRE_SIGNED_PARTY_FIELD_MESSAGE =
	"This party already signed the uploaded document, so they take no signature fields."

/**
 * `preSignedSignerIds`: signer ids (QuickSign signer or meeting request) of parties who
 * already signed the uploaded PDF on a QSign pre-signed document. Fields bound to them are
 * refused, matching the placement list that leaves them out.
 */
export function signerBindingMessage(
	scope: SigningScope,
	field: SigningFieldInput,
	signers: SignerRef[],
	preSignedSignerIds?: ReadonlySet<string>
): string | null {
	if (scope.kind === "quicksign") {
		if (!field.quicksignSignerId || field.signerUserId) {
			return "Each field must name one QuickSign signer."
		}
		const signer = signers.find(candidate => candidate.id === field.quicksignSignerId)
		if (!signer || signer.role !== field.role) {
			return "A field refers to a role with no signer on this document."
		}
		if (preSignedSignerIds?.has(signer.id)) return PRE_SIGNED_PARTY_FIELD_MESSAGE
		return null
	}
	if (!field.signerUserId || field.quicksignSignerId) {
		return "Each field must name one meeting signer."
	}
	const signer = signers.find(
		candidate => candidate.userId === field.signerUserId && candidate.role === field.role
	)
	if (!signer) return "A field refers to a role with no signer on this document."
	if (preSignedSignerIds?.has(signer.id)) return PRE_SIGNED_PARTY_FIELD_MESSAGE
	return null
}

/** Page boxes come from the PDF. The geometry helper carries the field onto that page. */
export function offPageMessage(fields: SigningFieldInput[], pages: PageSize[]): string | null {
	for (const field of fields) {
		const page = pages[field.page - 1]
		if (!page) return `A field is outside the page (page ${field.page}).`
		const layout = buildLayout({
			fields: [
				{
					type: field.type,
					label: field.label?.trim() || field.type,
					required: true,
					options: [],
					position: { x: field.x, y: field.y, pageNumber: field.page },
					size: { width: field.width, height: field.height },
					rotation: field.rotation,
					recipientId: "signer",
				},
			],
			recipients: [{ id: "signer", name: field.role }],
			pageSize: page,
		})
		const placed = layout.fields[0]
		if (!placed) return "A field refers to a role with no signer on this document."
		const right = placed.x + placed.width
		const top = placed.y + placed.height
		if (
			placed.pageNumber < 1 ||
			placed.pageNumber > pages.length ||
			placed.x < -PAGE_EDGE_EPSILON ||
			placed.y < -PAGE_EDGE_EPSILON ||
			right > page.width + PAGE_EDGE_EPSILON ||
			top > page.height + PAGE_EDGE_EPSILON
		) {
			return "A field is outside the page."
		}
	}
	return null
}
