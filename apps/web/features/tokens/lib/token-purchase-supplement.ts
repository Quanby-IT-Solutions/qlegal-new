import { brand } from "@/core/brand/brand"

/** Full text of the QLegal ENP supplement (from qlegal_supplement.pdf). */

export const TOKEN_PURCHASE_SUPPLEMENT_TITLE = `${brand.shortName} Supplement`

export const TOKEN_PURCHASE_SUPPLEMENT_EFFECTIVE_DATE = "Aug 06, 2026"

export const TOKEN_PURCHASE_SUPPLEMENT_INTRO =
	`This Electronic Notary Public Supplement ("Notary Supplement") forms an integral part of and is incorporated into the ${brand.shortName} General Terms of Use ("General Terms"). This Notary Supplement governs all commissioned Electronic Notaries Public ("ENPs") who access or use the ${brand.shortName} Platform to perform electronic notarial acts under the Rules on Electronic Notarization issued by the Supreme Court of the Philippines.`

export type TokenPurchaseSupplementSection = {
	heading: string
	body: string
}

export const TOKEN_PURCHASE_SUPPLEMENT_SECTIONS: TokenPurchaseSupplementSection[] = [
	{
		heading: "Applicability",
		body: "This Notary Supplement applies to every commissioned ENP accessing the Platform independently or through an organization, law firm, corporate entity, or institutional subscriber. By using the Platform, the ENP agrees to be bound by the General Terms, this Notary Supplement, the Rules on Electronic Notarization (A.M. No. 24-10-14-SC), the 2004 Rules on Notarial Practice, the Code of Professional Responsibility and Accountability (CPRA), the Data Privacy Act of 2012 (RA 10173), the Electronic Commerce Act (RA 8792), and all applicable Supreme Court circulars and Philippine laws.",
	},
	{
		heading: "Independent Capacity of the ENP",
		body: `The ENP performs electronic notarial acts solely in the exercise of their official authority granted by the Supreme Court of the Philippines. ${brand.shortName} provides only the technical facility and infrastructure. Nothing in this Agreement creates an employer-employee, agency, partnership, or joint venture relationship between ${brand.shortName} and the ENP. ${brand.shortName} does not practice law, directly or indirectly perform notarial acts, or supervise, interfere with, or influence the ENP's independent professional and legal judgment. The ENP remains solely and independently liable for all electronic notarial acts performed using the Platform.`,
	},
	{
		heading: "Eligibility, Warranties, and Disqualifications",
		body: `The ENP represents and warrants on a continuing basis that they: ● Hold a valid, unexpired notarial commission issued by the proper Executive Judge in the Philippines. ● Possess a valid accreditation and authority from the Supreme Court to perform electronic notarial acts. ● Maintain active good standing with the Integrated Bar of the Philippines (IBP). ● Are not disbarred, suspended, or otherwise disqualified from the practice of law or notarial practice. ● Maintain valid digital certificates and credentials issued by an accredited Electronic Notarial Facility. The expiration, suspension, revocation, or termination of the ENP’s commission or electronic notarial authority immediately disqualifies them from performing electronic notarial acts on the Platform. The ENP must notify ${brand.shortName} in writing immediately upon any change to their eligibility status.`,
	},
	{
		heading: "Professional Duties and Legal Compliance",
		body: "The ENP retains absolute professional responsibility for compliance with all notarial laws. The ENP must independently determine and verify: ● The legality and suitability of the document for electronic notarization. ● The actual personal appearance, legal capacity, competency, and voluntary consent of all principals and required witnesses. ● The validity and certainty of participant identities through the platform's multi-factor and biometric tools. ● The completion of proper oaths, electronic signatures, cryptographic digital signatures, and electronic notarial seals in accordance with A.M. No. 24-10-14-SC. The ENP must immediately refuse to complete a transaction if any legal, identity, or location requirement is not met, or if fraud or duress is suspected.",
	},
	{
		heading: "Identity and Geolocation Verification Tools",
		body: `${brand.shortName} provides identity verification (biometrics, liveness detection, government ID validation) and geolocation technologies (VPN disabling, IP tracking, and location masking controls) to assist the ENP. The ENP acknowledges that these technologies are auxiliary tools. Final verification of identity and physical location remains exclusively with the ENP. For Remote Electronic Notarization (REN), if a principal is abroad, the ENP must verify that the principal is physically inside a Philippine embassy, consular office, or Philippine Honorary Consul's office, as confirmed by a designated officer.`,
	},
	{
		heading: "Electronic Records and Session Recordings",
		body: `● Electronic Notarial Book (ENB): The ENP must maintain an accurate, chronological digital register through the platform, ensuring entries are completed immediately following the transaction without unauthorized subsequent alteration. ● Audiovisual Recordings: ${brand.shortName} provides the videoconferencing technology to record REN sessions. Creation and retention of these recordings are for the benefit and protection of the principals, and must be requested before the notarial act begins. The ENP shall not alter, manipulate, or circumvent mandatory logging or recording protocols. ● Credential Security: The ENP is the sole authorized custodian of their cryptographic keys, digital certificates, and platform login credentials. The ENP shall not permit any third party to access or use their notarial account.`,
	},
	{
		heading: "Record Retention & Platform Standards",
		body: `${brand.shortName} securely stores electronic notarial records, audit trails, and certificates for the duration prescribed under applicable Supreme Court rules or until the expiration of the ENF commissioning period. The ENP's statutory obligation to preserve notarial records survives the termination or suspension of their platform access. The ENP shall not notarize incomplete or blank instruments, execute fraudulent acts, or bypass the platform’s identity verification workflows. Violation of these standards will result in immediate account termination and reporting to the Supreme Court or the IBP.`,
	},
	{
		heading: "Fees and Proprietary Rights",
		body: `Platform transaction fees, subscription packages, and Qredits purchases charged by ${brand.shortName} are separate from, and independent of, the statutory notarial fees authorized by law. The ENP is solely responsible for charging clients in accordance with Supreme Court regulations. ${brand.shortName} retains exclusive ownership over all intellectual property rights, source codes, dashboards, software, and workflows on the Platform.`,
	},
	{
		heading: "Disclaimers and Governing Law",
		body: `${brand.shortName} provides secure technology "AS IS" and "AS AVAILABLE" and does not guarantee third-party acceptance or the legal sufficiency of any document. This Notary Supplement is governed by the laws of the Republic of the Philippines. Any litigation arising out of or relating to this Supplement shall be brought exclusively in the proper courts of Legazpi City, Albay, or the City of Manila, subject to applicable procedural law.`,
	},
]
