import type { SignerAppearanceMode } from "../appointments/session-mode.js"
import type {
	AttestationPrincipalCapacity,
	AttestationSignerCount,
	IenAttestationRole,
} from "./ien-attestation.schema.js"

export type NotarialAttestationSigningMode = "live" | "pre_signed"

export type NotarialAttestationActType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"
	| "inspection_request"
	| "reproduction_request"

export type NotarialAttestationSessionMode = "remote" | "in_person" | "hybrid"

const LOCATION =
	"I likewise confirm that, at the time of the electronic notarial act, I was physically located within the Philippines or, where authorized by applicable rules, within a Philippine Embassy, Consular Office, or the Office of a Philippine Honorary Consul abroad."

/** REN = remote videoconference; IEN = in-person electronic means. Hybrid uses per-signer appearance. */
export function notarialAttestationChannel(
	sessionMode: NotarialAttestationSessionMode,
	appearanceMode?: SignerAppearanceMode | null
): "ien" | "ren" {
	if (sessionMode === "hybrid") {
		return appearanceMode === "in_person" ? "ien" : "ren"
	}
	return sessionMode === "in_person" ? "ien" : "ren"
}

export function requiresNotarialAttestation(args: {
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: NotarialAttestationSessionMode
	/** Hybrid: only in-person appearance uses the IEN attestation gate. */
	appearanceMode?: SignerAppearanceMode | null
}): boolean {
	if (args.kind === "commission_hearing") return false
	if (args.kind === "quicksign") {
		if (args.sessionMode === "in_person") return true
		if (args.sessionMode === "hybrid" && args.appearanceMode === "in_person") return true
		return false
	}
	if (args.kind === "standard") return true
	return false
}

/** Short UI labels for checkbox headings (e.g. "Acknowledgment (Principal)"). */
export const NOTARIAL_ACT_ATTESTATION_LABELS: Record<NotarialAttestationActType, string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / affirmation",
	copy_certification: "Certified true copy",
	signature_witnessing: "Signature witnessing",
	inspection_request: "Inspection request",
	reproduction_request: "Reproduction request",
}

/** Book-entry confirmation, distinct from act-specific pre-sign attestations. */
export const ENB_SIGNATURE_ACK_TEXT =
	"I acknowledge that the foregoing entry in the Electronic Notarial Book is true and correct, and I electronically sign this entry through the Electronic Notarization Facility (ENF)."

/**
 * Keeps attestation copy readable when it comes from a saved ENP template or
 * from a system default. Legal compounds such as "hereunto" must remain one
 * word, while paragraph breaks are intentionally preserved.
 */
export function normalizeNotarialAttestationText(text: string): string {
	return text
		.normalize("NFC")
		.replaceAll("\u00a0", " ")
		.replace(/\r\n?/g, "\n")
		.replace(/\bhere\s+unto\b/gi, match =>
			match[0] === "H" ? "HEREUNTO" : match[0] === "h" ? "hereunto" : "Hereunto"
		)
		.replace(/\bthere\s+of\b/gi, match =>
			match[0] === "T" ? "THEREOF" : match[0] === "t" ? "thereof" : "Thereof"
		)
		.replace(/\bthere\s+in\b/gi, match =>
			match[0] === "T" ? "THEREIN" : match[0] === "t" ? "therein" : "Therein"
		)
		.replace(/\bwhere\s+of\b/gi, match =>
			match[0] === "W" ? "WHEREOF" : match[0] === "w" ? "whereof" : "Whereof"
		)
		.replace(/\bwhere\s+by\b/gi, match =>
			match[0] === "W" ? "WHEREBY" : match[0] === "w" ? "whereby" : "Whereby"
		)
		.replace(/\bhere\s+in\b/gi, match =>
			match[0] === "H" ? "HEREIN" : match[0] === "h" ? "herein" : "Herein"
		)
		.replace(/\bhere\s+by\b/gi, match =>
			match[0] === "H" ? "HEREBY" : match[0] === "h" ? "hereby" : "Hereby"
		)
		.split("\n")
		.map(line =>
			line
				.replace(/[ \t]+/g, " ")
				.replace(/\s+([,.;:!?])/g, "$1")
				.trim()
		)
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim()
}

export function enbSignatureAckTextFor(args: {
	notarizationType: NotarialAttestationActType
	role: Extract<IenAttestationRole, "principal" | "witness">
}): string {
	void args
	return ENB_SIGNATURE_ACK_TEXT
}

export function notarialActAttestationHeading(args: {
	notarizationType: NotarialAttestationActType
	role: IenAttestationRole
}): string {
	const actLabel = NOTARIAL_ACT_ATTESTATION_LABELS[args.notarizationType]
	const roleLabel =
		args.role === "enp"
			? "Electronic Notary Public (ENP)"
			: args.role === "witness"
				? "Witness"
				: "Principal"
	return `${actLabel} (${roleLabel})`
}

export function witnessAttestationApplies(notarizationType: NotarialAttestationActType): boolean {
	void notarizationType
	// Optional instrument witnesses may be added on any live act (including jurat / oath).
	return true
}

const ACKNOWLEDGMENT_LIVE: Record<"ien" | "ren", Record<IenAttestationRole, string>> = {
	ien: {
		enp: `I certify that the Principal and the Witnesses, if any, personally appeared before me, were properly identified through competent evidence of identity, and voluntarily executed the electronic document with full understanding of its nature and legal consequences. I further certify that the document presented for notarization is the same document acknowledged, sworn to, affirmed, executed, or signed before me, and that all parties concerned were physically located within the Philippines or, where permitted, within a Philippine Embassy, Consular Office, or Office of a Philippine Honorary Consul abroad at the time of the electronic notarial act.`,

		principal: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I voluntarily executed, acknowledged, swore to, affirmed, or signed this document, fully understanding its nature, contents, and legal consequences. I further confirm that the document presented for notarization is the same document that I executed and intended to be notarized, and that all signatures appearing therein that are attributed to me were affixed by me voluntarily and for the purposes stated therein. ${LOCATION}`,

		witness: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I personally witnessed the Principal execute, acknowledge, swear to, affirm, or sign this document, as applicable, and I voluntarily affixed my signature thereto as a witness. I further confirm that the document presented for notarization is the same document that I witnessed being executed, acknowledged, sworn to, affirmed, or signed by the Principal, and that my signature was voluntarily affixed for the purpose of witnessing such an act. ${LOCATION}`,
	},
	ren: {
		enp: `I certify that I verified the identities of the Principal and the Witness(es), if any, through the Electronic Notarization Facility (ENF); personally virtually observed them affix their electronic signatures to the electronic document in my full view; and confirmed that such signatures were voluntarily affixed for the purposes stated therein. The Principal declared that the electronic signature was affixed as his/her free and voluntary act and deed. I further certify that the electronic document presented for notarization is the same electronic document executed, acknowledged, sworn to, affirmed, or signed by the Principal and the Witness(es), if any. ${LOCATION}`,

		principal: `By proceeding, I certify that I have reviewed the electronic document, that the electronic signature affixed by me was voluntarily applied through the Electronic Notarization Facility (ENF), and that it was affixed for the purposes stated in the document. I further confirm that the electronic document presented for notarization is the same document that I executed, acknowledged, or witnessed, as applicable, and that all statements made herein are true and correct. ${LOCATION}`,

		witness: `I confirm that I personally witnessed the Principal electronically sign this document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP). I voluntarily affixed my electronic signature to this document as a witness and affirm that the electronic document presented for notarization is the same document that I witnessed being executed by the Principal. ${LOCATION}`,
	},
}

const ACKNOWLEDGMENT_PRE_SIGNED: Record<
	"ien" | "ren",
	Partial<Record<IenAttestationRole, string>>
> = {
	ien: {
		principal: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it for the purposes stated herein. I further declare that I signed this electronic document as my free and voluntary act and deed and that I understand its nature, contents, and legal consequences. ${LOCATION}`,

		witness: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it as a witness to the execution of this electronic document by the Principal. ${LOCATION}`,
	},
	ren: {
		principal: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it for the purposes stated herein. I further declare that I signed this electronic document as my free and voluntary act and deed and that I understand its nature, contents, and legal consequences. ${LOCATION}`,

		witness: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it as a witness to the execution of this electronic document by the Principal. ${LOCATION}`,
	},
}

const JURAT_LIVE: Record<"ien" | "ren", Partial<Record<IenAttestationRole, string>>> = {
	ien: {
		enp: `I certify that the Principal personally appeared before me through the Electronic Notarization Facility (ENF) and, in my full view, affixed his/her electronic signature to the electronic document. I further certify that the Principal took an oath (or affirmation) before me and declared that the contents of the electronic document are true and correct based on his/her personal knowledge and/or authentic records. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP). I further solemnly swear (or affirm) that I have read and understood the contents of this electronic document and that the statements, representations, and allegations contained herein are true and correct based on my personal knowledge and/or authentic records. ${LOCATION}`,

		witness: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I personally witnessed the Principal affix his/her electronic signature to this electronic document through the Electronic Notarization Facility (ENF) and take an oath (or affirmation) before the Electronic Notary Public declaring that the contents thereof are true and correct. I voluntarily affixed my electronic signature thereto as a witness. ${LOCATION}`,
	},
	ren: {
		enp: `I certify that the Principal appeared virtually before me through the Electronic Notarization Facility (ENF) and, in my full virtual view, affixed his/her electronic signature to the electronic document. I further certify that the Principal took an oath (or affirmation) before me and declared that the contents of the electronic document are true and correct based on his/her personal knowledge and/or authentic records. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP). I further solemnly swear (or affirm) that I have read and understood the contents of this electronic document and that the statements, representations, and allegations contained herein are true and correct based on my personal knowledge and/or authentic records. ${LOCATION}`,

		witness: `I confirm that I personally witnessed the Principal electronically sign this document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP), and that the Principal took an oath (or affirmation) declaring that the contents thereof are true and correct. I voluntarily affixed my electronic signature to this document as a witness. ${LOCATION}`,
	},
}

const OATH_AFFIRMATION_LIVE: Record<"ien" | "ren", Partial<Record<IenAttestationRole, string>>> = {
	ien: {
		enp: `I certify that the Principal personally appeared before me through the Electronic Notarization Facility (ENF), and in my full view, affixed his/her electronic signature to the electronic document. I further certify that the Principal declared under oath and under penalty of law that he/she had read and understood the contents of the electronic document and that the statements contained therein are true and correct based on his/her personal knowledge and/or authentic records. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the ENF in the presence of the ENP, and I declare under oath and under penalty of law that the contents of this electronic document are true and correct. ${LOCATION}`,

		witness: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I personally witnessed the Principal affix his/her electronic signature to this electronic document through the Electronic Notarization Facility (ENF) and declare under oath and under penalty of law that the contents thereof are true and correct. I voluntarily affixed my electronic signature thereto as a witness. ${LOCATION}`,
	},
	ren: {
		enp: `I certify that the Principal appeared virtually before me through the Electronic Notarization Facility (ENF), and in my full virtual view, affixed his/her electronic signature to the electronic document. I further certify that the Principal declared under oath and under penalty of law that he/she had read and understood the contents of the electronic document and that the statements contained therein are true and correct based on his/her personal knowledge and/or authentic records. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the ENF in the presence of the ENP, and I declare under oath and under penalty of law that the contents of this electronic document are true and correct. ${LOCATION}`,

		witness: `I confirm that I personally witnessed the Principal electronically sign this document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP), and that the Principal declared under oath and under penalty of law that the contents thereof are true and correct. I voluntarily affixed my electronic signature to this document as a witness. ${LOCATION}`,
	},
}

const OATH_AFFIRMATION_PRE_SIGNED: Record<
	"ien" | "ren",
	Partial<Record<IenAttestationRole, string>>
> = {
	ien: {
		enp: `I certify that the Principal personally appeared before me through the Electronic Notarization Facility (ENF) and confirmed that the electronic signature appearing on the electronic document is his/her own. I further certify that the Principal, under oath (or affirmation) and under penalty of law, avowed the truthfulness of the contents of the electronic document. ${LOCATION}`,

		principal: `I confirm that the electronic signature appearing on this electronic document is my own and was affixed by me. I further declare, under oath (or affirmation) and under penalty of law, that I have reviewed and understand the contents of this electronic document and that the statements, representations, and allegations contained therein are true and correct to the best of my knowledge and belief. ${LOCATION}`,

		witness: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it as a witness. I further confirm that I witnessed the Principal declare under oath (or affirmation) and under penalty of law that the contents of this electronic document are true and correct. ${LOCATION}`,
	},
	ren: {
		enp: `I certify that the Principal appeared virtually before me through the Electronic Notarization Facility (ENF) and confirmed that the electronic signature appearing on the electronic document is his/her own. I further certify that the Principal, under oath (or affirmation) and under penalty of law, avowed the truthfulness of the contents of the electronic document. ${LOCATION}`,

		principal: `I confirm that the electronic signature appearing on this electronic document is my own and was affixed by me. I further declare, under oath (or affirmation) and under penalty of law, that I have reviewed and understand the contents of this electronic document and that the statements, representations, and allegations contained therein are true and correct to the best of my knowledge and belief. ${LOCATION}`,

		witness: `I confirm that the signature appearing on this electronic document is my own and that I voluntarily affixed it as a witness. I further confirm that I witnessed the Principal declare under oath (or affirmation) and under penalty of law that the contents of this electronic document are true and correct. ${LOCATION}`,
	},
}

/** Signature witnessing — principal signs in full view of the ENP (Rule IV). */
const SIGNATURE_WITNESSING_LIVE: Record<
	"ien" | "ren",
	Partial<Record<IenAttestationRole, string>>
> = {
	ien: {
		enp: `I certify that the Principal personally appeared before me through the Electronic Notarization Facility (ENF) and, in my full view, electronically signed the electronic document. I further certify that the electronic document presented for notarization is the same document signed before me. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP), and that I signed for the purposes stated therein. ${LOCATION}`,

		witness: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I personally witnessed the Principal electronically sign this document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP), and I voluntarily affixed my electronic signature thereto as a witness. ${LOCATION}`,
	},
	ren: {
		enp: `I certify that the Principal appeared virtually before me through the Electronic Notarization Facility (ENF) and, in my full virtual view, electronically signed the electronic document. I further certify that the electronic document presented for notarization is the same document signed before me. ${LOCATION}`,

		principal: `I confirm that I personally affixed my electronic signature to this electronic document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP), and that I signed for the purposes stated therein. ${LOCATION}`,

		witness: `I confirm that I personally witnessed the Principal electronically sign this document through the Electronic Notarization Facility (ENF) in the full view of the Electronic Notary Public (ENP). I voluntarily affixed my electronic signature to this document as a witness. ${LOCATION}`,
	},
}

function resolveActType(
	notarizationType: NotarialAttestationActType
): "acknowledgment" | "jurat" | "oath_affirmation" | "signature_witnessing" {
	if (notarizationType === "jurat") return "jurat"
	if (notarizationType === "oath_affirmation") return "oath_affirmation"
	if (notarizationType === "signature_witnessing") return "signature_witnessing"
	// Notarial requests use acknowledgment-style party statements until SC supplies distinct text.
	return "acknowledgment"
}

function acknowledgmentCertificateTextFor(args: {
	channel: "ien" | "ren"
	signingMode: NotarialAttestationSigningMode
	signerCount: "individual" | "multiple"
	principalCapacity: "individual" | "representative"
}): string {
	const individualOpening =
		"BEFORE ME, a duly commissioned Electronic Notary Public, this {{NOTARIZATION_DATE}}, personally appeared {{PRINCIPAL_NAME}}, who was identified by me through {{ID_USED_FOR_VERIFICATION}}."
	const multipleOpening =
		"BEFORE ME, a duly commissioned Electronic Notary Public, this {{NOTARIZATION_DATE}}, personally appeared: Name; Competent Evidence of Identity; Date and Place of Issuance."
	const appearance =
		args.channel === "ien"
			? args.signingMode === "live"
				? "The Principal appeared in person, electronically signed the foregoing electronic instrument/document using the Electronic Notarization Facility in my full view, confirmed that the electronic signature was voluntarily affixed for the purposes stated therein, and acknowledged that the same is the Principal’s free and voluntary act and deed."
				: "The Principal appeared in person, confirmed that the electronic signature appearing on the foregoing electronic instrument/document is the Principal’s own and was voluntarily affixed for the purposes stated therein, and acknowledged that the same is the Principal’s free and voluntary act and deed."
			: args.signingMode === "live"
				? "The Principal appeared virtually before me by videoconference through the electronic notarization facility using the principal’s ENF account, electronically signed the foregoing electronic instrument/document using the Electronic Notarization Facility in my full view, confirmed that the electronic signature was voluntarily affixed for the purposes stated therein, and acknowledged that the same is the Principal’s free and voluntary act and deed."
				: "The Principal appeared virtually before me by videoconference through the electronic notarization facility using the principal’s ENF account, confirmed that the electronic signature appearing on the foregoing electronic instrument/document is the Principal’s own and was voluntarily affixed for the purposes stated therein, and acknowledged that the same is the Principal’s free and voluntary act and deed."
	const multipleAppearance =
		args.channel === "ien"
			? args.signingMode === "live"
				? "Each Principal was identified by me through the competent evidence of identity stated above. Each Principal appeared in person, electronically signed the foregoing electronic instrument/document using the Electronic Notarization Facility in my full view, confirmed that their respective electronic signature was voluntarily affixed for the purposes stated therein, and acknowledged that the same is their respective free and voluntary act and deed."
				: "Each Principal was identified by me through the competent evidence of identity stated above. Each Principal appeared in person, confirmed that the electronic signature appearing on the foregoing electronic instrument/document in their respective name is theirs and was voluntarily affixed for the purposes stated therein, and acknowledged that the same is their respective free and voluntary act and deed."
			: args.signingMode === "live"
				? "Each Principal was identified by me through the competent evidence of identity stated above. Each Principal appeared virtually before me by videoconference through the electronic notarization facility using their respective ENF accounts, electronically signed the foregoing electronic instrument/document using the Electronic Notarization Facility in my full view, confirmed that their respective electronic signature was voluntarily affixed for the purposes stated therein, and acknowledged that the same is their respective free and voluntary act and deed."
				: "Each Principal was identified by me through the competent evidence of identity stated above. Each Principal appeared virtually before me by videoconference through the electronic notarization facility using their respective ENF accounts, confirmed that the electronic signature appearing on the foregoing electronic instrument/document in their respective name is theirs and was voluntarily affixed for the purposes stated therein, and acknowledged that the same is their respective free and voluntary act and deed."
	const representative =
		args.principalCapacity === "representative"
			? args.signerCount === "multiple"
				? "Each such Principal further represented that they have authority to sign in the capacity stated above for and on behalf of the person or entity identified above."
				: "The Principal further represented that the Principal has authority to sign in the capacity of {{CAPACITY}} for and on behalf of {{PERSON_OR_ENTITY_REPRESENTED}}."
			: ""

	return [
		args.signerCount === "multiple" ? multipleOpening : individualOpening,
		"",
		args.signerCount === "multiple" ? multipleAppearance : appearance,
		representative,
		"",
		"IN WITNESS WHEREOF, I have hereunto set my electronic signature and affixed my official electronic notarial seal this {{ENP_SIGNING_DATE}}.",
	]
		.filter(Boolean)
		.join("\n\n")
}

export function notarialAttestationTextFor(args: {
	notarizationType: NotarialAttestationActType
	sessionMode: NotarialAttestationSessionMode
	role: IenAttestationRole
	signingMode?: NotarialAttestationSigningMode
	appearanceMode?: SignerAppearanceMode | null
	signerCount?: AttestationSignerCount
	principalCapacity?: AttestationPrincipalCapacity
}): string | null {
	const channel = notarialAttestationChannel(args.sessionMode, args.appearanceMode)
	const signingMode = args.signingMode ?? "live"
	const act = resolveActType(args.notarizationType)
	const signerCount = args.signerCount ?? "individual"
	const principalCapacity =
		channel === "ien" ? (args.principalCapacity ?? "individual") : "individual"

	if (act === "acknowledgment" && args.role === "enp") {
		return normalizeNotarialAttestationText(
			acknowledgmentCertificateTextFor({
				channel,
				signingMode,
				signerCount,
				principalCapacity,
			})
		)
	}

	if (signingMode === "pre_signed") {
		if (
			args.notarizationType !== "acknowledgment" &&
			args.notarizationType !== "oath_affirmation"
		) {
			return null
		}
		let preSigned: string | null | undefined
		if (act === "acknowledgment") {
			preSigned = ACKNOWLEDGMENT_PRE_SIGNED[channel][args.role]
		} else if (act === "oath_affirmation") {
			preSigned = OATH_AFFIRMATION_PRE_SIGNED[channel][args.role]
		}
		if (preSigned) return normalizeNotarialAttestationText(preSigned)
		// Role may lack a pre-signed-specific statement — fall through to live below.
	}

	if (act === "acknowledgment") {
		const text = ACKNOWLEDGMENT_LIVE[channel][args.role]
		return text ? normalizeNotarialAttestationText(text) : null
	}
	if (act === "jurat") {
		const text = JURAT_LIVE[channel][args.role]
		return text ? normalizeNotarialAttestationText(text) : null
	}
	if (act === "signature_witnessing") {
		const text = SIGNATURE_WITNESSING_LIVE[channel][args.role]
		return text ? normalizeNotarialAttestationText(text) : null
	}
	const text = OATH_AFFIRMATION_LIVE[channel][args.role]
	return text ? normalizeNotarialAttestationText(text) : null
}
