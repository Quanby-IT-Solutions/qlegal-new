/**
 * RON-142 / RON-148 — Inspection (Template A) and Reproduction (Template B) requests about an
 * existing Electronic Notarial Book (ENB) entry. The option keys and labels below are the
 * checkbox wording of Master Ronnie's templates. The web form, the letters (preview, PDF and
 * email) and the backend validation all read them from here, so the wording exists once.
 */

export const NOTARIAL_RECORD_REQUEST_KINDS = ["inspection", "reproduction"] as const
export type NotarialRecordRequestKind = (typeof NOTARIAL_RECORD_REQUEST_KINDS)[number]

export const NOTARIAL_RECORD_REQUEST_KIND_LABELS: Record<NotarialRecordRequestKind, string> = {
	inspection: "Inspection",
	reproduction: "Reproduction",
}

/** Mode of the original electronic notarization. */
export const NOTARIZATION_MODES = ["ien", "ren", "unknown"] as const
export type NotarizationMode = (typeof NOTARIZATION_MODES)[number]

export const NOTARIZATION_MODE_LABELS: Record<NotarizationMode, string> = {
	ien: "In-Person (IEN)",
	ren: "Remote (REN)",
	unknown: "Unknown – For verification",
}

/** Short labels used on the notices (☐ IEN ☐ REN ☐ Unknown). */
export const NOTARIZATION_MODE_SHORT_LABELS: Record<NotarizationMode, string> = {
	ien: "IEN",
	ren: "REN",
	unknown: "Unknown",
}

// ---------------------------------------------------------------------------------------------
// Template A — inspection
// ---------------------------------------------------------------------------------------------

/** Template A, III. NATURE OF REQUEST. */
export const INSPECTION_NATURE_OPTIONS = [
	"physical_inspection",
	"physical_inspection_reproduction",
	"virtual_inspection",
	"virtual_inspection_reproduction",
	"certified_true_copy",
] as const
export type InspectionNature = (typeof INSPECTION_NATURE_OPTIONS)[number]

export const INSPECTION_NATURE_LABELS: Record<InspectionNature, string> = {
	physical_inspection:
		"Physical inspection: personally appear before the ENP to inspect the specified ENB entry",
	physical_inspection_reproduction:
		"Physical inspection and reproduction: appear before the ENP and request a copy of the specified ENB entry",
	virtual_inspection: "Virtual inspection of the specified ENB entry through the ENF",
	virtual_inspection_reproduction:
		"Virtual inspection and reproduction: virtual inspection and a copy of the specified ENB entry through the ENF",
	certified_true_copy:
		"Request for a certified true copy of the relevant notarial record or a part thereof, subject to requirements and fees",
}

/** Template A, IV. Preferred Inspection Arrangement. */
export const INSPECTION_ARRANGEMENTS = ["physical", "virtual"] as const
export type InspectionArrangement = (typeof INSPECTION_ARRANGEMENTS)[number]

export const INSPECTION_ARRANGEMENT_LABELS: Record<InspectionArrangement, string> = {
	physical: "Physical Appearance Before the ENP",
	virtual: "Virtual Appointment Through the ENF",
}

/** Notice wording for the confirmed / scheduled method (☐ Physical ☐ Virtual). */
export const INSPECTION_METHOD_LABELS: Record<InspectionArrangement, string> = {
	physical: "Physical",
	virtual: "Virtual",
}

/** Template A, IV. Preferred Communication Method. */
export const COMMUNICATION_METHODS = ["email", "telephone", "platform", "other"] as const
export type CommunicationMethod = (typeof COMMUNICATION_METHODS)[number]

export const COMMUNICATION_METHOD_LABELS: Record<CommunicationMethod, string> = {
	email: "Email",
	telephone: "Telephone",
	platform: "NotarioPH by QLegal Platform",
	other: "Other",
}

/** Template A, V. PURPOSE AND LAWFUL BASIS. */
export const INSPECTION_PURPOSES = [
	"legal_proceedings",
	"due_diligence",
	"business_transaction",
	"verification",
	"compliance",
	"legitimate_claim",
	"other",
] as const
export type InspectionPurpose = (typeof INSPECTION_PURPOSES)[number]

export const INSPECTION_PURPOSE_LABELS: Record<InspectionPurpose, string> = {
	legal_proceedings: "Legal proceedings/Court submission",
	due_diligence: "Due diligence/Background verification",
	business_transaction: "Business or corporate transaction",
	verification: "Verification of electronic notarization",
	compliance: "Compliance/Regulatory requirements",
	legitimate_claim: "Investigation or documentation of a legitimate claim",
	other: "Other",
}

/** Template A, VII. SUPPORTING DOCUMENTS. */
export const INSPECTION_SUPPORTING_DOCS = [
	"government_id",
	"authorization_letter",
	"spa",
	"proof_of_interest",
	"entry_identification",
	"other",
] as const
export type InspectionSupportingDoc = (typeof INSPECTION_SUPPORTING_DOCS)[number]

export const INSPECTION_SUPPORTING_DOC_LABELS: Record<InspectionSupportingDoc, string> = {
	government_id: "Valid government-issued ID",
	authorization_letter: "Authorization letter from the concerned party",
	spa: "Special Power of Attorney (SPA), if applicable",
	proof_of_interest: "Proof of legitimate interest or legal authority",
	entry_identification: "Supporting document identifying the ENB entry sought",
	other: "Other",
}

/** Notice of Denial, 2. Reason for Denial. */
export const INSPECTION_DENIAL_REASONS = [
	"insufficient_identity",
	"insufficient_authority",
	"lawful_purpose_not_established",
	"entries_not_identified",
	"overly_broad",
	"access_restricted",
	"improper_purpose",
	"supporting_docs_missing",
	"other",
] as const
export type InspectionDenialReason = (typeof INSPECTION_DENIAL_REASONS)[number]

export const INSPECTION_DENIAL_REASON_LABELS: Record<InspectionDenialReason, string> = {
	insufficient_identity: "Insufficient proof of identity",
	insufficient_authority: "Insufficient proof of authority",
	lawful_purpose_not_established: "Lawful purpose not established",
	entries_not_identified: "Requested entries not sufficiently identified",
	overly_broad: "Request is overly broad",
	access_restricted: "Access is restricted under the applicable rules or data privacy laws",
	improper_purpose:
		"Reasonable grounds to believe the request is for an unlawful or improper purpose",
	supporting_docs_missing: "Required supporting documents were not submitted",
	other: "Other",
}

/** ENP-use-only block: Identity Verification. */
export const IDENTITY_VERIFICATION_OPTIONS = ["verified", "pending", "insufficient"] as const
export type IdentityVerification = (typeof IDENTITY_VERIFICATION_OPTIONS)[number]

export const IDENTITY_VERIFICATION_LABELS: Record<IdentityVerification, string> = {
	verified: "Verified",
	pending: "Pending",
	insufficient: "Insufficient",
}

/** ENP-use-only block: Request Assessment. */
export const REQUEST_ASSESSMENT_OPTIONS = ["approved", "pending_requirements", "declined"] as const
export type RequestAssessment = (typeof REQUEST_ASSESSMENT_OPTIONS)[number]

export const REQUEST_ASSESSMENT_LABELS: Record<RequestAssessment, string> = {
	approved: "Approved",
	pending_requirements: "Pending Additional Requirements",
	declined: "Declined",
}

/** ENP-use-only block: Confirmed Inspection Arrangement. */
export const CONFIRMED_ARRANGEMENT_LABELS: Record<InspectionArrangement, string> = {
	physical: "Physical Before ENP",
	virtual: "Virtual Through ENF",
}

/** ENP-use-only block: Inspection Outcome. */
export const INSPECTION_OUTCOMES = [
	"completed",
	"copy_provided",
	"ctc_issued",
	"declined",
	"rescheduled",
] as const
export type InspectionOutcome = (typeof INSPECTION_OUTCOMES)[number]

export const INSPECTION_OUTCOME_LABELS: Record<InspectionOutcome, string> = {
	completed: "Inspection Completed",
	copy_provided: "Copy Provided",
	ctc_issued: "CTC Issued if authorized",
	declined: "Inspection Declined",
	rescheduled: "Rescheduled",
}

// ---------------------------------------------------------------------------------------------
// Template B — reproduction
// ---------------------------------------------------------------------------------------------

/** Template B, II. TYPE OF REQUEST. */
export const REPRODUCTION_REQUEST_TYPES = [
	"notarized_document_copy",
	"enb_entry_copy",
	"certificate_copy",
	"commission_verification",
	"notarization_verification",
	"certified_true_copy",
	"other",
] as const
export type ReproductionRequestType = (typeof REPRODUCTION_REQUEST_TYPES)[number]

export const REPRODUCTION_REQUEST_TYPE_LABELS: Record<ReproductionRequestType, string> = {
	notarized_document_copy: "Copy of electronically notarized document",
	enb_entry_copy: "Copy of electronic notarial record / ENB entry",
	certificate_copy: "Copy of the electronic notarization certificate",
	commission_verification: "Verification of ENP's notarial commission",
	notarization_verification: "Verification/authenticity of electronic notarization",
	certified_true_copy: "Certified true copy / equivalent official certification",
	other: "Other",
}

/** Template B, III. PURPOSE OF REQUEST. */
export const REPRODUCTION_PURPOSES = [
	"legal_proceedings",
	"due_diligence",
	"regulatory_compliance",
	"business_transaction",
	"personal_records",
	"other",
] as const
export type ReproductionPurpose = (typeof REPRODUCTION_PURPOSES)[number]

export const REPRODUCTION_PURPOSE_LABELS: Record<ReproductionPurpose, string> = {
	legal_proceedings: "Legal proceedings/Court submission",
	due_diligence: "Due diligence/Verification",
	regulatory_compliance: "Government or regulatory compliance",
	business_transaction: "Business or corporate transaction",
	personal_records: "Personal records/Documentation",
	other: "Other",
}

/** Template B, V. SUPPORTING DOCUMENTS. */
export const REPRODUCTION_SUPPORTING_DOCS = [
	"document_copy",
	"government_id",
	"authorization_letter",
	"proof_of_interest",
	"other",
] as const
export type ReproductionSupportingDoc = (typeof REPRODUCTION_SUPPORTING_DOCS)[number]

export const REPRODUCTION_SUPPORTING_DOC_LABELS: Record<ReproductionSupportingDoc, string> = {
	document_copy: "Copy of the document subject to verification",
	government_id: "Valid government IDs",
	authorization_letter: "Authorization letter/SPA",
	proof_of_interest: "Proof of legitimate interest or legal authority",
	other: "Other",
}

/** Reproduction Notice of Approval: Approved Request. */
export const REPRODUCTION_APPROVED_ITEMS = [
	"enb_entry_reproduction",
	"notarial_record_copy",
	"notarization_verification",
] as const
export type ReproductionApprovedItem = (typeof REPRODUCTION_APPROVED_ITEMS)[number]

export const REPRODUCTION_APPROVED_ITEM_LABELS: Record<ReproductionApprovedItem, string> = {
	enb_entry_reproduction: "Reproduction of the ENB entry",
	notarial_record_copy: "Copy of the electronic notarial record",
	notarization_verification: "Verification of the notarization",
}

/** Reproduction Notice of Approval: Release Instructions. */
export const REPRODUCTION_RELEASE_MODES = ["electronic", "inspection", "other"] as const
export type ReproductionReleaseMode = (typeof REPRODUCTION_RELEASE_MODES)[number]

export const REPRODUCTION_RELEASE_MODE_LABELS: Record<ReproductionReleaseMode, string> = {
	electronic: "Delivered electronically",
	inspection: "Made available for inspection",
	other: "Other arrangement",
}

/** Notice of Unable to Verify: Reason for Inability to Verify. */
export const UNABLE_TO_VERIFY_REASONS = [
	"no_matching_entry",
	"incomplete_details",
	"missing_entry_or_date",
	"records_unavailable",
	"additional_documents_required",
	"commission_confirmation_required",
	"other",
] as const
export type UnableToVerifyReason = (typeof UNABLE_TO_VERIFY_REASONS)[number]

export const UNABLE_TO_VERIFY_REASON_LABELS: Record<UnableToVerifyReason, string> = {
	no_matching_entry: "No matching ENB entry was found",
	incomplete_details: "The details provided are incomplete or inaccurate",
	missing_entry_or_date: "The ENB entry number or date of notarization is missing",
	records_unavailable: "The records are unavailable or inaccessible",
	additional_documents_required: "Additional supporting documents are required",
	commission_confirmation_required:
		"The commission details need confirmation from the appropriate authority",
	other: "Other",
}

/** Quanby Legal, as named in the "THROUGH" line and the signature blocks. */
export const NOTARIAL_RECORD_ENF_NAME = "Quanby Legal – Quanby Solutions, Inc."
export const NOTARIAL_RECORD_PLATFORM_NAME = "NotarioPH by QLegal"
export const NOTARIAL_RECORD_ENF_PLATFORM_LINE = "Quanby Legal – NotarioPH by QLegal"

/**
 * Template B "THROUGH" mailbox, printed on the reproduction letter only. Requests are never
 * routed to it (RON-145 default). The backend may override it with `NOTARIAL_REQUEST_THROUGH_EMAIL`.
 */
export const DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL = "chrisma@quanbyit.com"
