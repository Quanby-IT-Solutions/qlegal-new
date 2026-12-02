/**
 * The drawing model's own names.
 *
 * These are not Qsign snapshot types. A host reaches them only through
 * {@link NotarialRenderInput}. Qsign's adapter is the one place that reads
 * `NotarySnapshot` and `SignerSnapshot`.
 */

export type NotarizationMode = "REN" | "IEN"

export type EdstStatus = "PAID" | "NOT_PAID" | "EXEMPT"

export const NOTARIZATION_MODE_LABELS = {
	REN: "REN (Remote Electronic Notarization)",
	IEN: "IEN (In-person Electronic Notarization)",
} as const satisfies Record<NotarizationMode, string>

export const EDST_STATUS_LABELS = {
	PAID: "eDST PAID",
	NOT_PAID: "eDST NOT PAID",
	EXEMPT: "eDST EXEMPT",
} as const satisfies Record<EdstStatus, string>

/** Commission block the certificate prints. Field names match the drawn lines. */
export type RenderedNotary = {
	name: string
	rollNumber: string
	commissionNumber: string
	commissionValidUntil: string
	ptrNumber: string
	ptrDate: string
	ptrPlace: string
	ibpNumber: string
	ibpDate: string
	ibpChapter: string
	enpEmail: string
	businessAddress: string
	mcleComplianceNumber: string
	mcleComplianceDate: string
	ulasCompliance: string | null
	defaultMode: NotarizationMode
	sealImagePath: string | null
	signatureDataUrl: string | null
}

/** Profile-shaped commission fields, before a name and ink are attached. */
export type RenderedNotaryProfile = Omit<RenderedNotary, "name" | "signatureDataUrl">

export type RenderedAffiant = {
	name: string
	idType: string
	idNumber: string
	idIssuedOn: string
	idIssuedPlace: string
}
