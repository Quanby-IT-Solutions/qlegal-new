/** Standard principal instrument titles (legal template catalog + common extras). */
export const STANDARD_DOCUMENT_INSTRUMENT_TITLES = new Set(
	[
		"Affidavit of Loss",
		"Affidavit of Discrepancy",
		"Affidavit of Name Discrepancy (Stocks)",
		"Judicial Affidavit (Affirmation or Oath)",
		"Affidavit of Undertaking (LUC Form No. 2)",
		"Affidavit of Undertaking with Minor",
		"Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate",
		"Omnibus Sworn Statement",
		"Copy Certification",
		"Verification and Certification Against Forum Shopping",
		"Petition for Voluntary Confinement for Treatment",
		"GSIS Board of Trustees Petition",
		"Sworn Statement of Assets, Liabilities and Net Worth",
		"Affidavit of Desistance",
		"Deed of Absolute Sale",
		"Special Power of Attorney",
		"Deed of Donation",
		"Contract of Lease",
		"Real Estate Mortgage",
		"Contract of Services",
		"General Power of Attorney",
	].map(title => title.toLowerCase())
)

/** Legacy test / placeholder values that must never appear on the dashboard chart. */
export const JUNK_INSTRUMENT_LABELS = new Set(
	["sample", "asd", "modo", "sadasd", "test", "document", "untitled", "other", "n/a", "na"].map(
		s => s.toLowerCase()
	)
)

const NOTARIZATION_ACT_LABELS = new Set([
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"oath / affirmation",
	"copy_certification",
	"signature_witnessing",
	"affirmation",
])

export function isNotarizationActInstrumentLabel(label: string): boolean {
	return NOTARIZATION_ACT_LABELS.has(label.trim().toLowerCase())
}

/**
 * True when a label is a real principal document instrument (catalog, ENP custom, or substantive free text).
 */
export function isRecognizedInstrumentTitle(
	label: string,
	enpCustomNames: ReadonlySet<string> = new Set()
): boolean {
	const trimmed = label.trim()
	if (!trimmed) return false

	const lower = trimmed.toLowerCase()
	if (JUNK_INSTRUMENT_LABELS.has(lower)) return false
	if (isNotarizationActInstrumentLabel(trimmed)) return false
	if (STANDARD_DOCUMENT_INSTRUMENT_TITLES.has(lower)) return true
	if (enpCustomNames.has(lower)) return true

	// Principal "Other" custom titles and ENP-added instruments — require substantive text.
	return trimmed.length >= 12 && /\s/.test(trimmed)
}
