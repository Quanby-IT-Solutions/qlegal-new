import type { IenAttestationRole } from "./ien-attestation.schema.js"

export const IEN_ATTESTATION_ROLE_LABELS: Record<IenAttestationRole, string> = {
	enp: "Electronic Notary Public (ENP)",
	principal: "Principal",
	witness: "Witness",
}

export const IEN_ATTESTATION_TEXTS: Record<IenAttestationRole, string> = {
	enp: `I certify that the Principal and the Witnesses, if any, personally appeared before me, were properly identified through competent evidence of identity, and voluntarily executed the electronic document with full understanding of its nature and legal consequences. I further certify that the document presented for notarization is the same document acknowledged, sworn to, affirmed, executed, or signed before me, and that all parties concerned were physically located within the Philippines or, where permitted, within a Philippine Embassy, Consular Office, or Office of a Philippine Honorary Consul abroad at the time of the electronic notarial act.`,

	principal: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I voluntarily executed, acknowledged, swore to, affirmed, or signed this document, fully understanding its nature, contents, and legal consequences. I further confirm that the document presented for notarization is the same document that I executed and intended to be notarized, and that all signatures appearing therein that are attributed to me were affixed by me voluntarily and for the purposes stated therein. I likewise confirm that, at the time of the notarial act, I was physically present within the Philippines or, where permitted by applicable rules, within a Philippine Embassy, Consular Office, or the Office of a Philippine Honorary Consul abroad.`,

	witness: `I confirm that I personally appeared before the Notary Public and presented competent evidence of my identity. I personally witnessed the Principal execute, acknowledge, swear to, affirm, or sign this document, as applicable, and I voluntarily affixed my signature thereto as a witness. I further confirm that the document presented for notarization is the same document that I witnessed being executed, acknowledged, sworn to, affirmed, or signed by the Principal, and that my signature was voluntarily affixed for the purpose of witnessing such an act. I likewise confirm that, at the time of the electronic notarial act, I was physically located within the Philippines or, where authorized by applicable rules, within a Philippine Embassy, Consular Office, or the Office of a Philippine Honorary Consul abroad.`,
}

export const IEN_ATTESTATION_CHECKBOX_LABEL =
	"I have read and acknowledge the foregoing statement."

export function ienAttestationTextForRole(role: IenAttestationRole): string {
	return IEN_ATTESTATION_TEXTS[role]
}
