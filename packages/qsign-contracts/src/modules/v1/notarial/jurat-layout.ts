/**
 * The notarial-format registry, Zod-free.
 *
 * Kept free of Zod and oRPC so the backend can import this subpath without
 * pulling the contracts barrel into Jest. The file keeps its historical name
 * (`@repo/qsign-contracts/jurat-layout`) because three toolchains map that subpath;
 * it now carries every notarial act, not only the jurat.
 *
 * Three layers, each keyed by the one below it:
 *
 *  - a LAYOUT (`documents.notarial_layout`) is what the uploader picks: the
 *    act plus the kind of instrument, e.g. "Deed of Sale – Acknowledgment";
 *  - an ACT (`document_notarizations.act`) is the notarial act performed;
 *  - a CLAUSE is the certificate wording printed above the identity table.
 *    Most acts have one; the acknowledgment has a second for instruments
 *    affecting land, which also counts parcels.
 */

// ------------------------------------------------------------------ acts ----

export const NOTARIAL_ACTS = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const

export type NotarialAct = (typeof NOTARIAL_ACTS)[number]

/**
 * The acts a NEW upload may choose, in picker order.
 *
 * COPY_CERTIFICATION is deliberately absent. It stays in {@link NOTARIAL_ACTS}
 * and in every table keyed by it because documents, templates and
 * notarizations already stored with it must keep rendering and notarizing;
 * it is only withdrawn from new selections (the upload picker, the template
 * editor, and the upload request schema).
 */
export const SELECTABLE_NOTARIAL_ACTS = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
] as const satisfies readonly NotarialAct[]

export type SelectableNotarialAct = (typeof SELECTABLE_NOTARIAL_ACTS)[number]

/** Whether `act` may still be chosen for a new document. */
export function isSelectableNotarialAct(
	act: string | null | undefined
): act is SelectableNotarialAct {
	return typeof act === "string" && (SELECTABLE_NOTARIAL_ACTS as readonly string[]).includes(act)
}

export type NotarialActInfo = {
	/** Card title in the picker. */
	label: string
	/** One line telling the attorney when this act is the right one. */
	hint: string
	/** Typical instruments, shown under the hint. */
	examples: string
	/**
	 * Whether the instrument normally carries a documentary stamp.
	 *
	 * Jurats and acknowledgments do (qlegal requires at least one stamp for
	 * both), so the upload dialog leaves the eDST status for the attorney to
	 * declare and says a paid stamp is expected. The other acts are preselected
	 * EXEMPT. Every status stays selectable: this guides, it does not refuse.
	 */
	edstExpected: boolean
}

export const NOTARIAL_ACT_INFO = {
	JURAT: {
		label: "Jurat",
		hint: "The signer swears the contents of the document are true.",
		examples: "Affidavits, sworn statements, verifications",
		edstExpected: true,
	},
	ACKNOWLEDGMENT: {
		label: "Acknowledgment",
		hint: "The signer confirms they signed the document freely and voluntarily.",
		examples: "Deeds of sale, powers of attorney, contracts",
		edstExpected: true,
	},
	OATH_AFFIRMATION: {
		label: "Oath / Affirmation",
		hint: "The signer declares under oath or affirmation that a statement is true.",
		examples: "Oaths of office, declarations, certifications",
		edstExpected: false,
	},
	SIGNATURE_WITNESSING: {
		label: "Signature Witnessing",
		hint: "You witness the signer sign; the contents are not sworn to.",
		examples: "Letters, forms, consents",
		edstExpected: false,
	},
	COPY_CERTIFICATION: {
		label: "Certified True Copy",
		hint: "You certify the uploaded file is a true copy of an original shown to you.",
		examples: "Copies of IDs, diplomas, records",
		edstExpected: false,
	},
} as const satisfies Record<NotarialAct, NotarialActInfo>

// --------------------------------------------------------------- layouts ----

export type NotarialLayoutEntry = {
	/** Full name: instrument and act. Shown on badges and the verify page. */
	label: string
	/** The instrument alone, for the second step of the picker. */
	documentLabel: string
	act: NotarialAct
	/** The human class of the instrument; the eDST "document type" default. */
	category: string
	clause: CertificateClauseKey
}

export const NOTARIAL_LAYOUT_KEYS = [
	"AFFIDAVIT_OF_LOSS_JURAT",
	"AFFIDAVIT_JURAT",
	"DEED_OF_SALE_ACKNOWLEDGMENT",
	"POWER_OF_ATTORNEY_ACKNOWLEDGMENT",
	"CONTRACT_ACKNOWLEDGMENT",
	"LAND_CONTRACT_ACKNOWLEDGMENT",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const

export type NotarialLayoutKey = (typeof NOTARIAL_LAYOUT_KEYS)[number]

export const NOTARIAL_LAYOUTS = {
	AFFIDAVIT_OF_LOSS_JURAT: {
		label: "Affidavit of Loss – Jurat",
		documentLabel: "Affidavit of Loss",
		act: "JURAT",
		category: "Affidavit",
		clause: "JURAT",
	},
	AFFIDAVIT_JURAT: {
		label: "Affidavit – Jurat",
		documentLabel: "Other affidavit or sworn statement",
		act: "JURAT",
		category: "Affidavit",
		clause: "JURAT",
	},
	DEED_OF_SALE_ACKNOWLEDGMENT: {
		label: "Deed of Sale – Acknowledgment",
		documentLabel: "Deed of Sale",
		act: "ACKNOWLEDGMENT",
		category: "Deed of Sale",
		clause: "ACKNOWLEDGMENT",
	},
	POWER_OF_ATTORNEY_ACKNOWLEDGMENT: {
		label: "Power of Attorney – Acknowledgment",
		documentLabel: "Special / General Power of Attorney",
		act: "ACKNOWLEDGMENT",
		category: "Power of Attorney",
		clause: "ACKNOWLEDGMENT",
	},
	CONTRACT_ACKNOWLEDGMENT: {
		label: "Contract – Acknowledgment",
		documentLabel: "Contract or agreement",
		act: "ACKNOWLEDGMENT",
		category: "Contract",
		clause: "ACKNOWLEDGMENT",
	},
	LAND_CONTRACT_ACKNOWLEDGMENT: {
		label: "Contract Affecting Land – Acknowledgment",
		documentLabel: "Contract affecting land",
		act: "ACKNOWLEDGMENT",
		category: "Contract affecting land",
		clause: "ACKNOWLEDGMENT_LAND",
	},
	OATH_AFFIRMATION: {
		label: "Oath / Affirmation",
		documentLabel: "Oath or affirmation",
		act: "OATH_AFFIRMATION",
		category: "Oath",
		clause: "OATH_AFFIRMATION",
	},
	SIGNATURE_WITNESSING: {
		label: "Signature Witnessing",
		documentLabel: "Any signed document",
		act: "SIGNATURE_WITNESSING",
		category: "Document",
		clause: "SIGNATURE_WITNESSING",
	},
	COPY_CERTIFICATION: {
		label: "Certified True Copy",
		documentLabel: "Copy of an original document",
		act: "COPY_CERTIFICATION",
		category: "Certified True Copy",
		clause: "COPY_CERTIFICATION",
	},
} as const satisfies Record<NotarialLayoutKey, NotarialLayoutEntry>

/** Whether `layout` is a registered notarial format, i.e. carries a certificate. */
export function hasNotarialCertificate(
	layout: string | null | undefined
): layout is NotarialLayoutKey {
	return typeof layout === "string" && (NOTARIAL_LAYOUT_KEYS as readonly string[]).includes(layout)
}

/** The act a layout performs, or null for an ordinary document. */
export function notarialActOf(layout: string | null | undefined): NotarialAct | null {
	return hasNotarialCertificate(layout) ? NOTARIAL_LAYOUTS[layout].act : null
}

/** The layouts the picker offers for one act, in registry order. */
export function notarialLayoutsForAct(act: NotarialAct): NotarialLayoutKey[] {
	return NOTARIAL_LAYOUT_KEYS.filter(key => NOTARIAL_LAYOUTS[key].act === act)
}

/** Whether `layout` may be chosen for a NEW document. See {@link SELECTABLE_NOTARIAL_ACTS}. */
export function isSelectableNotarialLayout(
	layout: string | null | undefined
): layout is NotarialLayoutKey {
	return hasNotarialCertificate(layout) && isSelectableNotarialAct(NOTARIAL_LAYOUTS[layout].act)
}

/** The layout keys a new document may use, in registry order. */
export const SELECTABLE_NOTARIAL_LAYOUT_KEYS: NotarialLayoutKey[] = NOTARIAL_LAYOUT_KEYS.filter(
	key => isSelectableNotarialAct(NOTARIAL_LAYOUTS[key].act)
)

/** Whether the layout's certificate counts parcels of land. */
export function layoutNeedsParcelCount(layout: string | null | undefined): boolean {
	return hasNotarialCertificate(layout) && NOTARIAL_LAYOUTS[layout].clause === "ACKNOWLEDGMENT_LAND"
}

/** Largest parcel count the certificate prints. */
export const MAX_PARCEL_COUNT = 999

// ------------------------------------------------------------ instruments ----

/**
 * Instruments whose certificate is not their act's default one.
 *
 * QLegal host patch. A host that knows the instrument (not only the act)
 * passes it with the render input, and the certificate takes the instrument's
 * clause and template. The next contract type goes here: its act, its clause,
 * the layout key it shares with {@link NOTARIAL_LAYOUTS}, and whether the
 * ENP plots fields on its certificate page (which keeps a wide, empty left
 * margin for rotated signatures).
 */
export const NOTARIAL_INSTRUMENTS = ["CONTRACT_AFFECTING_LAND"] as const

export type NotarialInstrument = (typeof NOTARIAL_INSTRUMENTS)[number]

export type NotarialInstrumentInfo = {
	/** The document type's name, as the upload and quote pickers show it. */
	label: string
	/** The act the instrument is notarized with. Any other act keeps its own certificate. */
	act: NotarialAct
	clause: CertificateClauseKey
	layout: NotarialLayoutKey
	/**
	 * The ENP plots fields (signatures, text and the rest) on the certificate
	 * page itself, as on any document page. Nothing is pre-placed for the
	 * parties: no slots, no captions.
	 */
	certificateFields: boolean
	/**
	 * The certificate body is drawn smaller to leave a wide left margin, empty
	 * and unmarked, where the ENP plots the parties' rotated signatures.
	 */
	wideLeftMargin: boolean
	/**
	 * Text fields the ENP must plot on the certificate page and fill before the
	 * act is sealed: one for each blank the clause leaves empty.
	 */
	certificateTextFields: number
}

export const NOTARIAL_INSTRUMENT_INFO = {
	CONTRACT_AFFECTING_LAND: {
		label: "Contract Affecting Land",
		act: "ACKNOWLEDGMENT",
		clause: "ACKNOWLEDGMENT_LAND",
		layout: "LAND_CONTRACT_ACKNOWLEDGMENT",
		certificateFields: true,
		wideLeftMargin: true,
		// Pages and parcels, each "______ (__)": the text on the line and the number inside the
		// parentheses are separate fields, so four. The printed parentheses are kept; the ENP types
		// "three" and "3", never "(3)".
		certificateTextFields: 4,
	},
} as const satisfies Record<NotarialInstrument, NotarialInstrumentInfo>

export function isNotarialInstrument(
	value: string | null | undefined
): value is NotarialInstrument {
	return typeof value === "string" && (NOTARIAL_INSTRUMENTS as readonly string[]).includes(value)
}

/** The instrument whose clause this is, if any. */
function instrumentForClause(clause: CertificateClauseKey | null | undefined) {
	const key = NOTARIAL_INSTRUMENTS.find(item => NOTARIAL_INSTRUMENT_INFO[item].clause === clause)
	return key ? NOTARIAL_INSTRUMENT_INFO[key] : null
}

/** Whether this clause's certificate page keeps the wide, empty left margin. */
export function clauseHasWideLeftMargin(clause: CertificateClauseKey | null | undefined): boolean {
	return instrumentForClause(clause)?.wideLeftMargin ?? false
}

/** Whether the ENP plots fields on this clause's certificate page. */
export function clauseAcceptsCertificateFields(
	clause: CertificateClauseKey | null | undefined
): boolean {
	return instrumentForClause(clause)?.certificateFields ?? false
}

/** Text fields the ENP must plot and fill on this clause's certificate page (0 for most). */
export function certificateTextFieldsRequired(
	clause: CertificateClauseKey | null | undefined
): number {
	return instrumentForClause(clause)?.certificateTextFields ?? 0
}

// ------------------------------------------------------------ jurat only ----

/** Layout keys whose act is JURAT. `notarial-layouts.test.ts` checks the list. */
export const JURAT_LAYOUT_KEYS = ["AFFIDAVIT_OF_LOSS_JURAT", "AFFIDAVIT_JURAT"] as const

export type JuratLayoutKey = (typeof JURAT_LAYOUT_KEYS)[number]

export function isJuratLayout(layout: string | null | undefined): layout is JuratLayoutKey {
	return typeof layout === "string" && (JURAT_LAYOUT_KEYS as readonly string[]).includes(layout)
}

// ---------------------------------------------------------------- clauses ----

export const CERTIFICATE_CLAUSE_KEYS = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"ACKNOWLEDGMENT_LAND",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const

export type CertificateClauseKey = (typeof CERTIFICATE_CLAUSE_KEYS)[number]

/** A run of clause text. `underline` marks a filled-in blank. */
export type ClauseSegment = { text: string; bold?: boolean; underline?: boolean }

/** What a clause's blanks are filled with. */
export type ClauseFacts = {
	/** "6th day of November, 2026". */
	date: string
	/** Pages of the whole document, the certificate page included. */
	totalPages: number
	/** Parcels of land. Read only by ACKNOWLEDGMENT_LAND. */
	parcels: number
	/**
	 * Persons in the identity table (the affiants). Exactly 1 prints the
	 * singular, gender-neutral wording ("the person named below", "the same
	 * person"); 2 or more, 0 or unknown print the plural text unchanged.
	 */
	signerCount?: number
}

export type CertificateClause = {
	title: string
	paragraphs: ClauseSegment[][]
}

/**
 * A clause split around the signer table: what is printed ABOVE it and what
 * is printed BELOW it. Layout v8 and later.
 */
export type CertificateClauseSections = {
	title: string
	/** Before the identity table: who appeared, when, and with what ID. */
	opening: ClauseSegment[][]
	/** After the identity table, before the notary card. Empty for the jurat. */
	closing: ClauseSegment[][]
}

const ONES = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
]
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

/** `21` → "twenty-one". Whole numbers 0-999; larger values print as digits. */
export function countWord(value: number): string {
	const n = Math.trunc(value)
	if (n < 0 || n > 999) return String(n)
	if (n < 20) return ONES[n] ?? String(n)
	if (n < 100) {
		const tens = TENS[Math.trunc(n / 10)] ?? ""
		return n % 10 === 0 ? tens : `${tens}-${ONES[n % 10]}`
	}
	const hundreds = `${ONES[Math.trunc(n / 100)]} hundred`
	return n % 100 === 0 ? hundreds : `${hundreds} ${countWord(n % 100)}`
}

const plain = (text: string): ClauseSegment => ({ text })
const bold = (text: string): ClauseSegment => ({ text, bold: true })
const blank = (text: string): ClauseSegment => ({ text, bold: true, underline: true })

const PAGE_NOUN = (n: number) => (n === 1 ? "page" : "pages")

/**
 * The land template's empty count blank, "______ (__)": a line for the text and two underscores
 * inside the printed parentheses for the number (short enough that a single digit leaves little
 * leftover line, wide enough that two- and three-digit counts still fit in the plotted field).
 * Nothing is printed in either; the ENP plots a required text field over each, so a filled blank
 * reads "three (3)" with the parentheses printed once (QLegal host patch).
 */
export const LAND_COUNT_BLANK = "______________ (__)"

/** One person in the identity table: the clause speaks of "the person", not "the persons". */
export function clauseIsSingular(facts: Pick<ClauseFacts, "signerCount">): boolean {
	return facts.signerCount === 1
}

/**
 * The certificate wording for one clause, with its blanks filled.
 *
 * JURAT and the two ACKNOWLEDGMENT clauses follow qlegal's certificate text;
 * the acknowledgment's "the following persons appeared…:" points DOWN at the
 * identity table, because on this certificate the table sits below the
 * clause. OATH_AFFIRMATION, SIGNATURE_WITNESSING and COPY_CERTIFICATION are
 * drafted from qlegal's attestation statements for the same acts and should
 * be reviewed by counsel before production use.
 */
export function certificateClause(
	key: CertificateClauseKey,
	facts: ClauseFacts
): CertificateClause {
	const date = blank(facts.date)
	const pages = facts.totalPages
	const contentPages = Math.max(1, pages - 1)
	const one = clauseIsSingular(facts)
	switch (key) {
		case "JURAT":
			return {
				title: "JURAT",
				paragraphs: [
					[
						bold("SUBSCRIBED AND SWORN"),
						plain(" to before me through electronic means this "),
						date,
						plain(
							", in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity."
						),
					],
				],
			}
		case "ACKNOWLEDGMENT":
		case "ACKNOWLEDGMENT_LAND": {
			const land = key === "ACKNOWLEDGMENT_LAND"
			return {
				title: "ACKNOWLEDGMENT",
				paragraphs: [
					[
						bold("BEFORE ME,"),
						plain(
							one
								? " an Electronic Notary Public in the Philippines, the person named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this "
								: " an Electronic Notary Public in the Philippines, the persons named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this "
						),
						date,
						plain(
							one
								? ", showing the competent evidence of identity stated beside the name."
								: ", showing the competent evidence of identity stated beside their names."
						),
					],
					[
						plain(
							one
								? "The affiant is known to me to be the same person who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed. This instrument, consisting of "
								: "They are known to me to be the same persons who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed. This instrument, consisting of "
						),
						// The land template leaves its blanks empty (QLegal host patch).
						land ? plain(LAND_COUNT_BLANK) : blank(`${countWord(pages)} (${pages})`),
						plain(
							` ${land ? "pages" : PAGE_NOUN(pages)}, including this page where the acknowledgment is written, has been signed by the parties and their instrumental witnesses${land ? ", and sealed with my notarial seal" : ""}.`
						),
						...(land
							? [
									plain(" The instrument involves "),
									plain(LAND_COUNT_BLANK),
									plain(" parcel(s) of land."),
								]
							: []),
					],
					[
						plain(
							"IN WITNESS of the foregoing, I have set my signature and seal on this instrument on this "
						),
						date,
						plain("."),
					],
				],
			}
		}
		case "OATH_AFFIRMATION":
			return {
				title: "OATH / AFFIRMATION",
				paragraphs: [
					[
						bold("SWORN TO / AFFIRMED"),
						plain(" before me through electronic means this "),
						date,
						plain(
							", in accordance with the Rules on Electronic Notarization, by the affiant, who declared under oath (or affirmation) and under penalty of law that the statements in the foregoing electronic document are true and correct based on personal knowledge and/or authentic records, the affiant showing the following competent evidence of identity."
						),
					],
				],
			}
		case "SIGNATURE_WITNESSING":
			return {
				title: "SIGNATURE WITNESSING",
				paragraphs: [
					[
						bold("BEFORE ME,"),
						plain(" an Electronic Notary Public in the Philippines, this "),
						date,
						plain(
							one
								? ", the person named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, presented the competent evidence of identity stated beside the name, and signed the foregoing electronic document in my full view."
								: ", the persons named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, presented the competent evidence of identity stated beside their names, and signed the foregoing electronic document in my full view."
						),
					],
					[
						plain(
							"I further certify that the electronic document presented for notarization is the same document signed before me."
						),
					],
				],
			}
		case "COPY_CERTIFICATION":
			return {
				title: "CERTIFICATION OF TRUE COPY",
				paragraphs: [
					[
						bold("I HEREBY CERTIFY"),
						plain(" that the foregoing electronic document, consisting of "),
						blank(`${countWord(contentPages)} (${contentPages})`),
						plain(
							` ${PAGE_NOUN(contentPages)}, excluding this page, is a true, exact, complete and unaltered copy of the original document presented to me through electronic means this `
						),
						date,
						plain(
							", in accordance with the Rules on Electronic Notarization, by the person named below, who showed the following competent evidence of identity."
						),
					],
				],
			}
	}
}

/**
 * The certificate wording split around the signer table. Layout v8 and later.
 *
 * {@link certificateClause} is the v7 wording, printed as one block above the
 * table, and it stays exactly as it is: v7 documents redraw their clause at the
 * act and must keep printing what their signers were shown. v8 frames the
 * whole certificate as one box — title, opening, table, closing, notary card —
 * so the wording is split: the opening introduces the persons "named below",
 * the closing follows the table and ends with the notary's "IN WITNESS"
 * attestation and its date.
 *
 * The jurat has no closing; it is not composed at v8. ACKNOWLEDGMENT keeps
 * the acknowledgment closing. OATH_AFFIRMATION and SIGNATURE_WITNESSING use
 * the same opening (the persons appeared, then the identity table) and their
 * own closing, from the v7 oath and signature-witnessing sentences. They do
 * not recite the acknowledgment. COPY_CERTIFICATION is legacy and keeps its
 * own drafted text.
 */
export function certificateClauseSections(
	key: CertificateClauseKey,
	facts: ClauseFacts
): CertificateClauseSections {
	const { title, paragraphs } = certificateClause(key, facts)
	const inWitness: ClauseSegment[] = [
		plain(
			"IN WITNESS of the foregoing, I have set my signature and seal on this instrument on this "
		),
		blank(facts.date),
		plain("."),
	]
	// The v8 opening every non-jurat act shares: it introduces the table that
	// follows it, so it ends with a colon rather than a sentence of its own.
	const beforeMe: ClauseSegment[] = [
		bold("BEFORE ME,"),
		plain(
			clauseIsSingular(facts)
				? " an Electronic Notary Public in the Philippines, the following person appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this "
				: " an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this "
		),
		blank(facts.date),
		plain(":"),
	]
	// The acknowledgment's closing ("They are known to me…" and its own
	// "IN WITNESS"), land parcels included when the clause carries them.
	const acknowledgmentClosing = (land: boolean) =>
		certificateClause(land ? "ACKNOWLEDGMENT_LAND" : "ACKNOWLEDGMENT", facts).paragraphs.slice(1)
	switch (key) {
		case "JURAT":
			return { title, opening: paragraphs, closing: [] }
		case "ACKNOWLEDGMENT":
		case "ACKNOWLEDGMENT_LAND":
			return {
				title: "ACKNOWLEDGMENT",
				opening: [beforeMe],
				closing: acknowledgmentClosing(key === "ACKNOWLEDGMENT_LAND"),
			}
		// 2004 Rules on Notarial Practice, oath: the person appears, is identified
		// through competent evidence of identity, and avows under penalty of law
		// to the truth of the contents. The appearance and the electronic-means
		// sentence are the shared opening. The closing is the v7 oath, which
		// already says "declared under oath (or affirmation) and under penalty
		// of law" that the statements are true and correct.
		case "OATH_AFFIRMATION":
			return {
				title: "AFFIRMATION OR OATH",
				opening: [beforeMe],
				closing: [
					[
						plain(
							"The affiant was identified through competent evidence of identity and declared under oath (or affirmation) and under penalty of law that the statements in the foregoing electronic document are true and correct based on personal knowledge and/or authentic records."
						),
					],
					inWitness,
				],
			}
		// 2004 Rules, signature witnessing: the person appears, is identified
		// through competent evidence of identity, and signs in the notary's
		// presence. v7 already says that signing was "in my full view".
		case "SIGNATURE_WITNESSING":
			return {
				title: "SIGNATURE WITNESSING",
				opening: [beforeMe],
				closing: [
					[
						plain(
							"The affiant was identified through competent evidence of identity and signed the foregoing electronic document in my full view."
						),
					],
					inWitness,
				],
			}
		case "COPY_CERTIFICATION": {
			// Legacy only (no longer offered for new uploads): keeps its own text.
			const [first = []] = paragraphs
			return { title, opening: [first], closing: [inWitness] }
		}
	}
}
