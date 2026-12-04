import type { NotarialInstrument } from "@repo/qsign-contracts/jurat-layout"

import type { PhNotarialDocumentType } from "./ph-notarial-document-type.js"

/**
 * One catalog entry. `certificateInstrument` names a document type whose
 * notarial certificate is its own template rather than its act's default
 * (QSign `NOTARIAL_INSTRUMENTS`); the next contract type is added the same way.
 */
export type SharedDocumentType = {
	name: string
	phDocumentType: PhNotarialDocumentType
	certificateInstrument?: NotarialInstrument
}

/**
 * One Document Type catalog for the client Upload Document details step and the
 * ENP Send quote modal. Both pickers show these names, in this order, plus Others.
 * Each name maps to the PH notarial category stored in `ph_document_type`.
 * Names with no listed category are stored as Other with the name as free text.
 */
export const SHARED_DOCUMENT_TYPES = [
	{ name: "Powers of Attorney (POAs)", phDocumentType: "power_of_attorney" },
	{ name: "Sworn Statements", phDocumentType: "certification_sworn_declaration" },
	{ name: "Real Estate Deeds", phDocumentType: "deed" },
	{
		name: "Contract Affecting Land",
		phDocumentType: "deed",
		certificateInstrument: "CONTRACT_AFFECTING_LAND",
	},
	{ name: "Mortgage Documents", phDocumentType: "mortgage_security" },
	{ name: "Bid Security", phDocumentType: "mortgage_security" },
	{ name: "Lien Releases", phDocumentType: "waiver_release_quitclaim" },
	{ name: "Business Contracts", phDocumentType: "contract_agreement" },
	{ name: "Agreements & Waivers", phDocumentType: "waiver_release_quitclaim" },
	{ name: "Life & Annuity Claims", phDocumentType: "other" },
	{ name: "Consent Forms", phDocumentType: "consent_authorization" },
	{ name: "Affidavits", phDocumentType: "affidavit" },
	{ name: "Lease Agreements", phDocumentType: "contract_agreement" },
	{ name: "Loan Documents", phDocumentType: "contract_agreement" },
	{ name: "Medical Documents", phDocumentType: "other" },
] as const satisfies ReadonlyArray<SharedDocumentType>

export type SharedDocumentTypeName = (typeof SHARED_DOCUMENT_TYPES)[number]["name"]

export const SHARED_DOCUMENT_TYPE_NAMES: readonly string[] = SHARED_DOCUMENT_TYPES.map(t => t.name)

/** Pre-update catalog names kept for drafts and historical rows. */
const LEGACY_SHARED_DOCUMENT_TYPES = [
	{ name: "Affidavit of Loss", phDocumentType: "affidavit" },
	{ name: "Affidavit of Discrepancy", phDocumentType: "affidavit" },
	{ name: "Affidavit of Name Discrepancy (Stocks)", phDocumentType: "affidavit" },
	{ name: "Judicial Affidavit (Affirmation or Oath)", phDocumentType: "affidavit" },
	{ name: "Affidavit of Undertaking (LUC Form No. 2)", phDocumentType: "affidavit" },
	{ name: "Affidavit of Undertaking with Minor", phDocumentType: "affidavit" },
	{
		name: "Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate",
		phDocumentType: "affidavit",
	},
	{ name: "Omnibus Sworn Statement", phDocumentType: "certification_sworn_declaration" },
	{ name: "Copy Certification", phDocumentType: "other" },
	{ name: "Copy Request", phDocumentType: "other" },
	{
		name: "Verification and Certification Against Forum Shopping",
		phDocumentType: "certification_sworn_declaration",
	},
	{
		name: "Petition for Voluntary Confinement for Treatment",
		phDocumentType: "certification_sworn_declaration",
	},
	{ name: "GSIS Board of Trustees Petition", phDocumentType: "certification_sworn_declaration" },
	{
		name: "Sworn Statement of Assets, Liabilities and Net Worth",
		phDocumentType: "certification_sworn_declaration",
	},
	{ name: "Affidavit of Desistance", phDocumentType: "affidavit" },
	{ name: "Deed of Absolute Sale", phDocumentType: "deed" },
	{
		name: "Deed of Absolute Sale (Contract Affecting Land)",
		phDocumentType: "deed",
		certificateInstrument: "CONTRACT_AFFECTING_LAND",
	},
	{ name: "Deed of Absolute Sale of Motor Vehicle", phDocumentType: "deed" },
	{ name: "Special Power of Attorney", phDocumentType: "power_of_attorney" },
	{ name: "Deed of Donation", phDocumentType: "deed" },
	{ name: "Contract of Lease", phDocumentType: "contract_agreement" },
	{ name: "Real Estate Mortgage", phDocumentType: "mortgage_security" },
	{ name: "Contract of Services", phDocumentType: "contract_agreement" },
	{ name: "General Power of Attorney", phDocumentType: "power_of_attorney" },
] as const satisfies ReadonlyArray<SharedDocumentType>

const BY_LOWER_NAME = new Map<string, SharedDocumentType>([
	...SHARED_DOCUMENT_TYPES.map(t => [t.name.toLowerCase(), t] as const),
	...LEGACY_SHARED_DOCUMENT_TYPES.map(t => [t.name.toLowerCase(), t] as const),
])

/** Catalog entry for a name (case and surrounding space ignored), or null. */
export function findSharedDocumentType(name: string | null | undefined): SharedDocumentType | null {
	const key = name?.trim().toLowerCase() ?? ""
	if (!key) return null
	return BY_LOWER_NAME.get(key) ?? null
}

/**
 * The certificate template a stored document type selects, e.g. a Contract
 * Affecting Land acknowledgment prints the land certificate with the parties'
 * signatures on the left margin. Null for every type that keeps its act's own
 * certificate, and for free text.
 */
export function certificateInstrumentForDocumentType(
	name: string | null | undefined
): NotarialInstrument | null {
	return findSharedDocumentType(name)?.certificateInstrument ?? null
}

/** Columns persisted for a catalog name. Other-mapped names keep the name as free text. */
export function persistedFieldsForSharedDocumentType(name: string): {
	phDocumentType: PhNotarialDocumentType
	documentType: string
	documentTypeOther?: string
} | null {
	const entry = findSharedDocumentType(name)
	if (!entry) return null
	if (entry.phDocumentType === "other") {
		return { phDocumentType: "other", documentType: entry.name, documentTypeOther: entry.name }
	}
	return { phDocumentType: entry.phDocumentType, documentType: entry.name }
}
