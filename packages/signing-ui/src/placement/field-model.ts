import type { FieldRotation } from "../field-rotation.js"

/**
 * The shape of a placed field and of the people fields are placed for.
 *
 * Local to the editor so a host does not have to import the web app. The
 * layout maths itself lives in `@repo/qsign-contracts/field-geometry`.
 */

export type RecipientStatus =
	| "PENDING"
	| "ACCESS_REQUESTED"
	| "CLEARED_TO_SIGN"
	| "DECLINED"
	| "COMPLETED"

export type FieldType =
	| "SIGNATURE"
	| "INITIAL"
	| "NAME"
	| "DATE"
	| "TEXT"
	| "EMAIL"
	| "CHECKBOX"
	| "RADIO"

/** Every known field type, including legacy Radio and Checkbox. */
export const FIELD_TYPE_VALUES: readonly FieldType[] = [
	"SIGNATURE",
	"INITIAL",
	"NAME",
	"DATE",
	"TEXT",
	"EMAIL",
	"CHECKBOX",
	"RADIO",
]

/**
 * Field types the plotting picker may offer.
 *
 * Radio and Checkbox stay in {@link FieldType} so a legacy layout or draft can
 * still be labelled and rendered, but they are not placeable: the API only
 * persists signature, initials, date, and text (Name and Email save as text).
 */
export const PLACEABLE_FIELD_TYPE_VALUES = [
	"SIGNATURE",
	"INITIAL",
	"NAME",
	"DATE",
	"TEXT",
	"EMAIL",
] as const satisfies readonly FieldType[]

export type PlaceableFieldType = (typeof PLACEABLE_FIELD_TYPE_VALUES)[number]

/** Whether this type can be offered in the picker and sent on save. */
export function isPlaceableFieldType(type: string): type is PlaceableFieldType {
	return (PLACEABLE_FIELD_TYPE_VALUES as readonly string[]).includes(type)
}

/**
 * Shown when a working copy still has Radio or Checkbox fields. Those fields
 * are left on the canvas — never silently deleted — but they are omitted from
 * the save payload because the API rejects them.
 */
export const UNSAVABLE_FIELD_TYPES_NOTICE =
	"Radio and Checkbox fields cannot be saved. Use signature, initials, date, or text. They are still shown and have not been deleted — remove them yourself if you don't need them. They are left out when saving."

/** Skip wording when a saved layout still carries Radio or Checkbox fields. */
export function unsavableLayoutSkipMessage(count: number): string {
	const noun = count === 1 ? "field was" : "fields were"
	return `${count} Radio/Checkbox ${noun} skipped because those types cannot be saved. The saved layout was not changed.`
}

/**
 * Server-owned field roles. Mirrors `DocumentFieldPurposeSchema`.
 *
 * Hand-written like the rest of this file. A field carrying a purpose was
 * created by the server from a layout rather than by somebody dragging it, and
 * every server write path refuses to move, resize, reassign or delete it —
 * so the editor must render it fixed, withhold its handles, and leave it out
 * of the whole-set save. See {@link isServerOwnedField}.
 */
export type FieldPurpose = "notary_certificate_signature"

/**
 * What the editor calls the notary's locked slot on a composed certificate
 * when nobody's name is known yet. With a name it reads
 * "Notary Jane Doe — Certificate"; see {@link signerFieldLabel}.
 */
export const NOTARY_CERTIFICATE_FIELD_LABEL = "Notary signature — certificate"

/** The word a label uses for each field type: "Jane Doe — Signature". */
const FIELD_TYPE_LABEL_WORDS: Record<FieldType, string> = {
	SIGNATURE: "Signature",
	INITIAL: "Initials",
	NAME: "Name",
	DATE: "Date",
	TEXT: "Text",
	EMAIL: "Email",
	CHECKBOX: "Checkbox",
	RADIO: "Radio",
}

/** "Signature", "Initials", … for a field type; the raw value for an unknown one. */
export function fieldTypeLabel(type: string): string {
	return FIELD_TYPE_LABEL_WORDS[type as FieldType] ?? type
}

/**
 * The label a person sees on a field: whose it is and what it is for.
 *
 * - A hand-placed field reads "Jane Doe — Signature".
 * - The notary's locked certificate slot reads "Notary Jane Doe — Certificate".
 *
 * Worked out when shown rather than stored, so a field reassigned to somebody
 * else, or a signer whose name is filled in later, never shows a stale name.
 * Without a usable name it falls back to the stored label, then to the type
 * word ("Signature") — or, for the certificate slot, to
 * {@link NOTARY_CERTIFICATE_FIELD_LABEL}.
 */
export function signerFieldLabel(input: {
	type: string
	signerName?: string | null
	purpose?: string | null
	/** The stored label, used only when there is no name to show. */
	fallbackLabel?: string | null
}): string {
	const name = input.signerName?.trim()
	if (input.purpose === "notary_certificate_signature") {
		return name ? `Notary ${name} — Certificate` : NOTARY_CERTIFICATE_FIELD_LABEL
	}
	const typeWord = fieldTypeLabel(input.type)
	if (name) return `${name} — ${typeWord}`
	return input.fallbackLabel?.trim() || typeWord
}

/**
 * Number labels that would otherwise repeat, in order: two signature fields
 * for Jane read "Jane Doe — Signature 1" and "Jane Doe — Signature 2", so each
 * row and each "Sign …" button stays distinguishable. Unique labels are left
 * exactly as they are.
 */
export function numberRepeatedLabels(labels: readonly string[]): string[] {
	const totals = new Map<string, number>()
	for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1)
	const seen = new Map<string, number>()
	return labels.map(label => {
		if ((totals.get(label) ?? 0) < 2) return label
		const index = (seen.get(label) ?? 0) + 1
		seen.set(label, index)
		return `${label} ${index}`
	})
}

export interface DocumentField {
	id: string
	type: FieldType
	label: string
	placeholder?: string
	required: boolean
	options?: string[]
	/** Coordinates are in PDF points, measured from the page's top-left. */
	position: {
		x: number
		y: number
		pageNumber: number
	}
	/** Also in PDF points, so it survives a zoom change unchanged. */
	size: {
		width: number
		height: number
	}
	/**
	 * Clockwise rotation of the field's content in 90° steps (AD4). The box
	 * above stays axis-aligned; absent means upright.
	 */
	rotation?: FieldRotation
	recipientId: string
	/**
	 * Null or absent for a hand-placed field, set for a server-owned one.
	 *
	 * Optional rather than required because every field the editor itself
	 * creates is hand-placed, and making the common case spell out `purpose:
	 * null` would be noise at nine call sites to describe one exception.
	 */
	purpose?: FieldPurpose | null
}

/**
 * Whether the server owns this field, and the editor may therefore only look
 * at it.
 *
 * Asked as "has a purpose" rather than "is the notary's certificate slot" on
 * purpose: the exception the UI has to honour is server ownership, and a
 * second purposed role added later should inherit the same treatment without
 * anybody having to remember to widen a comparison.
 */
export function isServerOwnedField(field: Pick<DocumentField, "purpose">): boolean {
	return Boolean(field.purpose)
}

export interface Recipient {
	id: string
	email: string
	name: string
	role: "SIGNER" | "APPROVER" | "CC"
	color: string
	/**
	 * Set once the person has an account linked to this slot.
	 *
	 * The invite and remove actions used to key off whether the address
	 * contained "placeholder.com", which stops being true the moment real
	 * signers are added — and would have silently removed the only way to
	 * delete one. Whether the slot has been claimed is the actual question.
	 */
	userId?: string | null
	/**
	 * Where this slot is in the acceptance handshake; the plotting gate waits
	 * on it. See `RecipientStatus` for what each value means — the shared type
	 * rather than a copy, because the copy that used to live here drifted out
	 * of step with the backend the moment the states were renamed.
	 */
	status?: RecipientStatus
	/**
	 * This slot is the NOTARY's, on a composed jurat.
	 *
	 * DERIVED rather than served, unlike the same flag on the envelope's
	 * document rows: `RecipientSchema` — what the editor's recipient query
	 * returns — carries no `isNotary`, but the editor already holds the
	 * document's fields and the notary is *defined* as whoever owns the locked
	 * certificate-signature field. Reading it off that field keeps the one
	 * definition the server uses instead of guessing at
	 * `userId === initiatorId`, which is false the moment a shared document is
	 * claimed by somebody other than its uploader.
	 *
	 * The row is still counted as a signer. It is marked so it reads as the
	 * person who signs the certificate last, and so the canvas refuses to make
	 * it the target of a new field — their only field is the server's.
	 */
	isNotary?: boolean
}

/**
 * The palette each recipient's swatch is drawn from, by position in the list.
 *
 * Position rather than identity, so the same document always colours its first
 * signer the same way regardless of who that turns out to be.
 */
export const RECIPIENT_COLORS = [
	"#3B82F6", // Blue
	"#EF4444", // Red
	"#10B981", // Green
	"#F59E0B", // Orange
	"#8B5CF6", // Purple
	"#EC4899", // Pink
	"#06B6D4", // Cyan
	"#84CC16", // Lime
] as const

/** The colour for the recipient at `index`, wrapping once the palette runs out. */
export function recipientColorAt(index: number): string {
	return RECIPIENT_COLORS[index % RECIPIENT_COLORS.length] as string
}

/**
 * A client-side id for a freshly placed field.
 *
 * The server assigns real ids on save; this only has to be unique within the
 * working copy long enough for React keys and the drag handlers to track it.
 */
export function createLocalFieldId(): string {
	return `field_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
}

/**
 * The domain synthesised for a signer slot that has no real person yet.
 *
 * `.invalid` is reserved by RFC 2606 and can never resolve, so a slot created
 * from a saved layout cannot accidentally mail a stranger. The old app used
 * `placeholder.com` — a real, registrable domain — which could.
 */
export const PLACEHOLDER_EMAIL_DOMAIN = "placeholder.invalid"

/**
 * Whether a recipient's address is a synthesised stand-in rather than a real
 * one.
 *
 * Needed because a slot's address is shown to the owner, and showing
 * `lawyer@placeholder.invalid` as though it were real invites them to think an
 * invite is on its way. `userId` alone cannot answer this: a genuinely invited
 * recipient has a real address and no `userId` until they sign up, and their
 * address *should* be displayed.
 *
 * Matches the reserved TLDs from RFC 2606 plus the legacy `placeholder.com`,
 * so rows written by the previous app still read correctly.
 */
export function isPlaceholderEmail(email: string): boolean {
	const normalised = email.trim().toLowerCase()
	return (
		normalised.endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`) ||
		normalised.endsWith("@placeholder.com") ||
		/\.(invalid|test|example|localhost)$/.test(normalised)
	)
}
