import { facilityEntitySentence } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import type { LegalPolicyDocument } from "@/features/legal/lib/terms-of-use-content"

/** Legal operator named in the Terms. Not the product lockup, and not Innovatech. */
const OPERATING_COMPANY = "Quanby Solutions, Inc."

const PLATFORM_INTRO = facilityEntitySentence(brand)

export const PRIVACY_POLICY: LegalPolicyDocument = {
	title: "Privacy Policy",
	effectiveDate: "August 6, 2026",
	intro: [
		PLATFORM_INTRO,
		`At ${brand.shortName}, protecting your privacy and safeguarding your personal information are fundamental to the trust you place in us. We are committed to processing your personal data responsibly, securely, and transparently in accordance with Republic Act No. 10173 (Data Privacy Act of 2012); the Implementing Rules and Regulations of the Data Privacy Act; National Privacy Commission (NPC) Circulars; the Rules on Electronic Notarization issued by the Supreme Court of the Philippines; Republic Act No. 8792 (Electronic Commerce Act); and other applicable Philippine laws and regulations.`,
		`This Data Processing Addendum ("DPA") forms an integral part of the ${brand.shortName} General Terms of Use, Privacy Policy, Service Agreement, or any other agreement governing the use of the ${brand.shortName} Network Platform (collectively, the "Agreement").`,
		`This DPA governs the processing of Personal Information by ${OPERATING_COMPANY} ("${brand.shortName}," "we," "our," or "Provider"), whenever ${brand.shortName} processes Personal Information on behalf of a customer, account holder, law firm, Electronic Notary Public, organization, or other entity ("Business" or "Controller").`,
		`This document has two parts. Part A is the Privacy Notice for individual Users (clients, lawyers, Electronic Notaries Public, and other natural persons who use the Platform). Part B is the Data Processing Addendum that applies when ${brand.name} processes Personal Information on behalf of a Business customer.`,
	],
	sections: [
		{
			title: "PART A — PRIVACY NOTICE FOR INDIVIDUAL USERS",
			paragraphs: [
				`This Privacy Notice explains how ${OPERATING_COMPANY}, operating ${brand.name} ("we," "our," or "us"), collects, uses, shares, and protects your personal information, and what rights you have under Republic Act No. 10173 (the Data Privacy Act of 2012), its Implementing Rules and Regulations (IRR), and applicable National Privacy Commission (NPC) issuances.`,
			],
			subsections: [
				{
					title: "A.1 What we use your email address for",
					paragraphs: [
						"We use the email address on your account to operate the Platform and to send Service Communications. These include messages about your account, transactions, security, billing, feature and facility updates (including improvements built from user requests), and material changes to the Terms of Use or this Privacy Policy.",
						"Service Communications are informational only. They are not advertising, promotional messages, or direct marketing, and we will not use your email address for promotional or marketing purposes under this Privacy Policy.",
					],
				},
				{
					title: "A.2 Email service providers and transfers outside the Philippines",
					paragraphs: [
						"To deliver Service Communications at the volume the Platform requires, we use Mailchimp (The Rocket Science Group LLC, an Intuit company) as a personal information processor. Mailchimp may process your name, email address, and related delivery data in the United States, solely to send the messages we instruct it to send on our behalf.",
						"We remain responsible for the personal information we transfer. We apply the contractual, organizational, and technical safeguards required by the Data Privacy Act, its IRR, and applicable NPC issuances, including a data processing agreement with the provider. We will not sell your email address.",
					],
				},
				{
					title: "A.3 Unsubscribing and essential notices",
					paragraphs: [
						`Every optional informational email will include an unsubscribe link. You may also write to ${brand.supportEmail} or dpo@notario.ph to unsubscribe from optional informational updates.`,
						"You cannot unsubscribe from Service Communications that are required to provide the Services, protect the security of your account, or meet a legal obligation (for example, security alerts, billing receipts, identity verification codes, or notices required by law, the Terms of Use, or this Privacy Policy).",
					],
				},
				{
					title: "A.4 Your rights and how to contact us",
					paragraphs: [
						"You may request access to your personal information, correction of inaccuracies, objection to processing, erasure or blocking where allowed, and data portability. You may also withdraw consent where processing is based on consent, subject to legal and notarial record-retention requirements. You may file a complaint with the NPC (privacy.gov.ph).",
						`Contact our Data Protection Officer at dpo@notario.ph or our support team at ${brand.supportEmail}.`,
					],
				},
			],
		},
		{
			title: "PART B — DATA PROCESSING ADDENDUM (BUSINESS CUSTOMERS)",
			paragraphs: [
				`The following sections form the Data Processing Addendum that applies whenever ${brand.name} processes Personal Information on behalf of a Business customer. They also describe the subprocessors and cross-border safeguards that support the Privacy Notice in Part A.`,
			],
		},
		{
			title: "1. APPLICABILITY",
			paragraphs: [
				`This DPA applies whenever ${brand.name} processes Personal Information on behalf of a Business through the Platform.`,
				"The DPA governs all electronic notarization transactions, identity verification, electronic signatures, electronic journals, audit trails, document storage, APIs, integrations, and related Services involving Personal Information.",
			],
		},
		{
			title: "2. DEFINITIONS",
			paragraphs: ["For purposes of this DPA:"],
			subsections: [
				{
					title: "2.1 Personal Information",
					paragraphs: [
						'"Personal Information" shall have the meaning assigned under the Data Privacy Act of 2012 and includes any information from which the identity of an individual is apparent or can reasonably and directly be ascertained.',
					],
				},
				{
					title: "2.2 Sensitive Personal Information",
					paragraphs: [
						"Sensitive Personal Information refers to information defined under Section 3 of the Data Privacy Act, including but not limited to:",
					],
					bullets: [
						"government-issued identification numbers;",
						"biometric information;",
						"financial information;",
						"health information;",
						"marital status;",
						"age;",
						"ethnicity;",
						"criminal records;",
						"other information classified by law as sensitive.",
					],
				},
				{
					title: "2.3 Processing",
					paragraphs: [
						'"Processing" refers to any operation performed upon Personal Information including:',
					],
					bullets: [
						"collection;",
						"recording;",
						"organization;",
						"storage;",
						"updating;",
						"retrieval;",
						"consultation;",
						"use;",
						"disclosure;",
						"transmission;",
						"sharing;",
						"blocking;",
						"deletion;",
						"destruction;",
						"whether performed manually or electronically.",
					],
				},
				{
					title: "2.4 Data Subject",
					paragraphs: ["A natural person whose Personal Information is processed."],
				},
				{
					title: "2.5 Business",
					paragraphs: [
						"The organization, law firm, Electronic Notary Public, government agency, corporation, or account holder determining the purposes and means of Processing Personal Information.",
					],
				},
				{
					title: "2.6 Provider",
					paragraphs: [
						`${OPERATING_COMPANY}, acting as a Personal Information Processor under Philippine law.`,
					],
				},
				{
					title: "2.7 Business Purpose",
					paragraphs: [
						"The lawful purpose for which Personal Information is processed, including:",
					],
					bullets: [
						"electronic notarization;",
						"electronic signatures;",
						"identity verification;",
						"fraud prevention;",
						"compliance;",
						"document authentication;",
						"recordkeeping;",
						"customer support;",
						"cybersecurity;",
						"system administration;",
						"Sending Service Communications and optional informational updates about the Platform, its features and facilities, as described in the Privacy Notice for Individual Users.",
					],
				},
				{
					title: "2.8 De-identified Information",
					paragraphs: [
						"Information that has been anonymized or aggregated such that no Data Subject can reasonably be identified.",
					],
				},
				{
					title: "2.9 Authorized Personnel",
					paragraphs: [
						"Employees, contractors, consultants, or service providers authorized by either Party to Process Personal Information.",
					],
				},
			],
		},
		{
			title: "3. ROLES OF THE PARTIES",
			paragraphs: ["Except where otherwise required by law:"],
			bullets: [
				"the Business acts as the Personal Information Controller (PIC);",
				`${brand.shortName} acts as the Personal Information Processor (PIP).`,
			],
			subsections: [
				{
					title: "Independent controller activities",
					paragraphs: [
						`Where ${brand.name} independently determines the purposes and means of Processing, it shall act as a Personal Information Controller to the extent required by law.`,
					],
				},
			],
		},
		{
			title: "4. BUSINESS RESPONSIBILITIES",
			paragraphs: ["The Business represents and warrants that:"],
			bullets: [
				"it has lawful authority to collect Personal Information;",
				"all required privacy notices have been provided;",
				"all necessary consents or lawful bases have been obtained;",
				`Personal Information submitted to ${OPERATING_COMPANY} is accurate;`,
				"Processing instructions comply with Philippine law.",
			],
			subsections: [
				{
					title: "Purpose determination",
					paragraphs: [
						"The Business remains responsible for determining the purposes for Processing.",
					],
				},
			],
		},
		{
			title: `5. ${brand.shortName.toUpperCase()} RESPONSIBILITIES`,
			paragraphs: [`${brand.shortName} shall:`],
			subsections: [
				{
					title: "5.1 Process only documented instructions",
					paragraphs: ["Process Personal Information solely in accordance with:"],
					bullets: [
						"the Agreement;",
						"documented instructions from the Business;",
						"applicable Philippine law.",
					],
				},
				{
					title: "5.2 Confidentiality",
					paragraphs: [
						"Ensure that all personnel with access to Personal Information are bound by confidentiality obligations.",
					],
				},
				{
					title: "5.3 Security Measures",
					paragraphs: [
						"Maintain appropriate organizational, administrative, technical, and physical safeguards, including:",
					],
					bullets: [
						"encryption;",
						"access controls;",
						"role-based permissions;",
						"multi-factor authentication;",
						"secure audit logging;",
						"intrusion detection;",
						"vulnerability management;",
						"malware protection;",
						"secure cloud infrastructure;",
						"disaster recovery procedures;",
						"regular security testing.",
					],
				},
				{
					title: "5.4 Legal Compliance",
					paragraphs: ["Assist the Business in complying with obligations under:"],
					bullets: [
						"Data Privacy Act;",
						"NPC Circulars;",
						"Supreme Court Rules on Electronic Notarization;",
						"applicable court orders;",
						"lawful government requests.",
					],
				},
				{
					title: "5.5 Notification",
					paragraphs: ["Notify the Business without unreasonable delay if:"],
					bullets: [
						"an instruction violates applicable law;",
						"unauthorized Processing is detected;",
						"a Personal Data Breach occurs;",
						"a regulatory investigation materially affects the Business.",
					],
				},
			],
		},
		{
			title: "6. DATA SECURITY",
			paragraphs: [
				`${brand.name} shall implement reasonable and appropriate safeguards consistent with:`,
			],
			bullets: [
				"NPC Circular No. 16-01;",
				"ISO/IEC 27001 principles (where applicable);",
				"industry best practices.",
			],
			subsections: [
				{
					title: "Security measures may include",
					bullets: [
						"encryption at rest and in transit;",
						"audit trails;",
						"security monitoring;",
						"penetration testing;",
						"endpoint protection;",
						"network segmentation;",
						"secure backups;",
						"logging and monitoring.",
					],
				},
			],
		},
		{
			title: "7. SUBPROCESSORS",
			paragraphs: [
				`${brand.name} may engage third-party subprocessors necessary for providing the Services.`,
				"These may include providers of:",
			],
			bullets: [
				"cloud hosting;",
				"identity verification;",
				"video conferencing;",
				"electronic signatures;",
				"email delivery;",
				"cybersecurity;",
				"customer support;",
				"analytics.",
			],
			subsections: [
				{
					title: "Subprocessor obligations",
					paragraphs: [
						`${brand.name} shall ensure that every subprocessor is contractually required to maintain data protection obligations substantially equivalent to this DPA.`,
						`${brand.name} remains responsible for the acts and omissions of its subprocessors to the extent required by law.`,
					],
				},
				{
					title: "Email delivery provider",
					paragraphs: [
						"Email delivery providers currently include Mailchimp (The Rocket Science Group LLC, an Intuit company), which may process names, email addresses, and related delivery data in the United States solely to send the Service Communications we instruct it to send. A current list of subprocessors is available on request at dpo@notario.ph.",
					],
				},
			],
		},
		{
			title: "8. CROSS-BORDER DATA TRANSFERS",
			paragraphs: [
				`Where Personal Information is transferred outside the Philippines, ${brand.name} shall ensure compliance with:`,
			],
			bullets: [
				"the Data Privacy Act;",
				"NPC Circulars governing cross-border Processing;",
				"contractual safeguards;",
				"organizational safeguards;",
				"technical safeguards.",
			],
			subsections: [
				{
					title: "Transparency",
					paragraphs: [
						`Personal Information used for email delivery may be transferred to and processed in the United States by Mailchimp (The Rocket Science Group LLC, an Intuit company). We apply the contractual, organizational, and technical safeguards required by the Data Privacy Act, its IRR, and applicable NPC issuances, including a data processing agreement with the provider. Upon request, ${OPERATING_COMPANY} will also provide information about other countries where Personal Information may be processed.`,
					],
				},
			],
		},
		{
			title: "9. DATA SUBJECT RIGHTS",
			paragraphs: [
				`${brand.name} shall reasonably assist the Business in responding to lawful requests involving:`,
			],
			bullets: [
				"access;",
				"correction;",
				"objection;",
				"erasure or blocking;",
				"portability;",
				"withdrawal of consent;",
				"complaints before the National Privacy Commission.",
			],
			subsections: [
				{
					title: "Retention exceptions",
					paragraphs: [
						"Nothing in this DPA requires deletion of records that must be retained under:",
					],
					bullets: [
						"Rules on Electronic Notarization;",
						"Rules on Notarial Practice;",
						"court orders;",
						"applicable laws.",
					],
				},
			],
		},
		{
			title: "9A. SERVICE COMMUNICATIONS",
			paragraphs: [
				`Where ${brand.name} acts as a Personal Information Controller in sending Service Communications to Users, the Privacy Notice for Individual Users in Part A applies. Optional informational emails will include an unsubscribe link. Required service, security, billing, and legally mandated notices may still be sent. Promotional or marketing emails are not sent under this Privacy Policy.`,
			],
		},
		{
			title: "10. PERSONAL DATA BREACHES",
			paragraphs: [
				`${brand.name} shall maintain an incident response program.`,
				`Where required by law, ${OPERATING_COMPANY} shall:`,
			],
			bullets: [
				"investigate incidents;",
				"mitigate harm;",
				"preserve evidence;",
				"cooperate with regulators;",
				"notify affected Business customers without unreasonable delay.",
			],
			subsections: [
				{
					title: "Regulatory cooperation",
					paragraphs: [
						"Where notification to the National Privacy Commission or affected Data Subjects is legally required, the Parties shall cooperate in fulfilling applicable obligations.",
					],
				},
			],
		},
		{
			title: "11. RECORD RETENTION",
			paragraphs: [`${brand.name} shall retain Personal Information only for:`],
			bullets: [
				"the duration necessary to provide Services;",
				"compliance with applicable laws;",
				"compliance with Supreme Court record retention requirements;",
				"dispute resolution;",
				"enforcement of legal rights.",
			],
			subsections: [
				{
					title: "Electronic notarial records",
					paragraphs: [
						"Electronic Notarial Records shall be retained for the period prescribed under applicable Supreme Court rules.",
					],
				},
			],
		},
		{
			title: "12. RETURN OR DELETION OF DATA",
			paragraphs: [
				`Upon termination of the Agreement and subject to applicable law, ${OPERATING_COMPANY} shall, upon written request:`,
			],
			bullets: [
				"return Personal Information to the Business;",
				"securely delete Personal Information;",
				"anonymize Personal Information.",
			],
			subsections: [
				{
					title: "Exceptions",
					paragraphs: ["These obligations do not apply where retention is required by:"],
					bullets: [
						"law;",
						"court order;",
						"regulatory requirement;",
						"legitimate legal claims;",
						"electronic notarial record retention obligations.",
					],
				},
			],
		},
		{
			title: "13. AUDITS",
			paragraphs: [
				`Upon reasonable written request, ${OPERATING_COMPANY} may provide documentation demonstrating compliance with this DPA, including:`,
			],
			bullets: [
				"security certifications;",
				"audit reports;",
				"privacy compliance documentation;",
				"security questionnaires.",
			],
			subsections: [
				{
					title: "Security carve-out",
					paragraphs: [
						"Any disclosure is subject to the condition that it does not compromise platform security or confidential information.",
					],
				},
			],
		},
		{
			title: "14. DE-IDENTIFIED DATA",
			paragraphs: [
				`Nothing in this DPA prevents ${OPERATING_COMPANY} from creating and using anonymized or aggregated information for:`,
			],
			bullets: [
				"analytics;",
				"service improvement;",
				"cybersecurity;",
				"fraud prevention;",
				"statistical reporting;",
				"machine learning.",
			],
			subsections: [
				{
					title: "Condition",
					paragraphs: ["Such information must not reasonably identify any individual."],
				},
			],
		},
		{
			title: "15. WARRANTIES",
			paragraphs: [`${OPERATING_COMPANY} represents that:`],
			bullets: [
				"it maintains appropriate privacy and security programs;",
				"personnel receive privacy training;",
				"Processing complies with Philippine law;",
				"Personal Information shall not be sold except where expressly authorized by law;",
				"Personal Information shall not be used for purposes incompatible with the Agreement.",
			],
			subsections: [
				{
					title: "Business warranty",
					paragraphs: [
						`The Business warrants that all Personal Information supplied to ${OPERATING_COMPANY} has been lawfully collected and may lawfully be processed.`,
					],
				},
			],
		},
		{
			title: "16. INDEMNIFICATION",
			paragraphs: [
				"Each Party shall indemnify and hold the other harmless from losses, damages, liabilities, penalties, reasonable legal fees, and costs arising from its own breach of this DPA or applicable data privacy laws, subject to any limitations of liability set forth in the Agreement and to the extent permitted by Philippine law.",
			],
		},
		{
			title: "17. TERM AND TERMINATION",
			paragraphs: ["This DPA remains effective:"],
			bullets: [
				"throughout the duration of the Agreement; and",
				`for so long as ${OPERATING_COMPANY} continues to Process or retain Personal Information pursuant to legal, regulatory, or contractual obligations.`,
			],
			subsections: [
				{
					title: "Survival",
					paragraphs: [
						"Termination of the Agreement shall not relieve either Party from obligations relating to confidentiality, security, lawful retention, or compliance with applicable data protection laws.",
					],
				},
			],
		},
		{
			title: "18. GOVERNING LAW",
			paragraphs: [
				"This DPA shall be governed by and construed in accordance with the laws of the Republic of the Philippines.",
				"Any dispute arising from this DPA shall be resolved in accordance with the dispute resolution provisions contained in the General Terms of Use.",
			],
		},
	],
}
