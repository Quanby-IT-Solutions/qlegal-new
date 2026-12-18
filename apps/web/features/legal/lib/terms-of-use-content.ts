import { facilityEntitySentence } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

const ENTITY = facilityEntitySentence(brand)

export interface LegalPolicySection {
	title: string
	paragraphs?: string[]
	bullets?: string[]
	subsections?: Array<{
		/** Omit for a plain paragraph block after bullets (no subheading). */
		title?: string
		paragraphs?: string[]
		bullets?: string[]
	}>
}

export interface LegalPolicyDocument {
	title: string
	effectiveDate: string
	intro: string[]
	sections: LegalPolicySection[]
}

export const TERMS_OF_USE: LegalPolicyDocument = {
	title: `${brand.name} Terms of Use`,
	effectiveDate: "August 6, 2026",
	intro: [
		`Welcome! Thank you for choosing ${brand.name}.`,
		`Please read these Terms of Use carefully. They govern your access to and use of ${brand.shortName}. ${ENTITY} These General Terms cover the ${brand.shortName} website, dashboard, mobile applications, APIs, access to electronic notarization and identity verification performed through the ${brand.accreditedFacility} facility, electronic document management, video conferencing features, electronic signatures, audit trails, and related services (collectively, the "Platform").`,
		`These General Terms of Use ("General Terms") constitute a legally binding agreement between Quanby Solutions, Inc. ("${brand.shortName}," "we," "our," or "us") and every person or entity accessing or using the Platform ("you").`,
		`These General Terms govern the use of the Platform, including access to electronic notarization performed by Electronic Notaries Public through ${brand.name}, which is licensed to use the ${brand.accreditedFacility} Supreme Court-accredited facility; electronic signature services; identity verification, Know Your Customer (KYC) procedures, session recordings, electronic notarial books, audit trails, timestamping and digital notarial certificates, which are provided by ${brand.accreditedFacility}, operated by Quanby Solutions, Inc.; document preparation and management; video conferencing for remote notarization; APIs; integrations; dashboards; mobile applications; cloud storage; and all related products and services offered through ${brand.name} (collectively, the "Services").`,
		'By creating an account, clicking "I Agree," electronically signing these General Terms, or otherwise accessing or using the Platform, you acknowledge that you have read, understood, and agree to be legally bound by these General Terms.',
	],
	sections: [
		{
			title: "PART I — APPLICABILITY",
			paragraphs: [
				"These General Terms apply to every individual or entity accessing the Platform in any capacity.",
				'A "User" includes any of the following: Electronic Notary Public (ENP); Lawyer; Client; Signatory; Witness; Corporate representative; Government agency; Account Holder; Organization; Business customer; API user; Third-party participant; or any person invited to participate in an electronic notarization transaction.',
				"Depending on the transaction, a User may simultaneously act in multiple capacities.",
				'Applicability. These General Terms apply to all Users. A "User" is any individual or entity who accesses the Platform in any capacity. By clicking the "I Agree" button or consent tickbox linked to these General Terms or by otherwise using or accessing the Platform in any capacity, User accepts and agrees to be bound by these General Terms. For purposes of a given Transaction, a User may fall into one or more of the following categories:',
			],
			bullets: [
				'(a) An "Account Holder" is any individual or entity who holds Qredits or is billed for Qredits on the Site or App to pay platform fees for Transactions, as set out in Part X (Fees and Payment).',
				`(b) A "Principal" is any individual who uses the Platform to perform one of its core functions, such as signing a document, verifying their identity, receiving a notarization, or creating a Digital Identity.`,
				'(c) A "Witness" is any individual who, at the request of an Account Holder, a Principal, or other party to the Transaction, participates in the Transaction in any capacity other than as a Principal or as an ENP, including as a witness to a Principal\'s signature or identity, or as an attorney, title agent, realtor or other person interested in the Transaction.',
				'(d) An "Electronic Notary Public (ENP)" is any individual who accesses or uses the Platform as an In-House Notary, On-Demand Notary, or Notary Business User.',
				'(e) The "Verification Portal Users" are (i) the Account Holder, (ii) the Principals, (iii) the Witness designated by the Account Holder to receive access to the Verification Portal, (iv) Users with requisite Platform access credentials or permissions, and (v) the Electronic Notary Administrator authorized by the Supreme Court of the Philippines or other Users permitted by law to view Documents and other Transaction information.',
			],
		},
		{
			title: "PART II — SUPPLEMENTAL TERMS",
			paragraphs: ["Certain Services are governed by additional policies, including:"],
			bullets: [
				"Privacy Policy",
				"Electronic Notary Public Supplement",
				"Acceptable Use Supplement",
				"Link Supplement",
				"Individual Digital Certificate Terms",
				"API & Developer Terms",
				"Organization Digital Certificate Supplement",
				"Arbitration and Dispute Resolution Supplement",
				"Affiliate Partner Terms",
				"Referral Partner Terms",
				"Electronic Signature Policy",
				"Identity Verification Policy",
				"Fee Schedule (Qredit platform fees, as set out in Part X)",
				"Service Level Agreement",
				"Electronic Notarial Book Policy",
			],
			subsections: [
				{
					title: "Agreement incorporation",
					paragraphs: [
						"These documents collectively form part of this Agreement.",
						"Where a supplemental policy conflicts with these General Terms, the supplemental policy shall prevail only with respect to the specific Service it governs.",
					],
				},
			],
		},
		{
			title: "PART III — ELIGIBILITY",
			paragraphs: ["To use the Platform, you represent and warrant that you:"],
			bullets: [
				"are at least eighteen (18) years of age;",
				"possess legal capacity under Philippine law;",
				"are authorized to enter legally binding agreements;",
				"are not prohibited by law from using electronic notarization services;",
				"will comply with all applicable Philippine laws.",
			],
			subsections: [
				{
					title: "User roles",
					bullets: [
						`Lawyers may onboard on ${brand.name} and perform online consultations.`,
						"Only Electronic Notaries Public accredited by the Supreme Court of the Philippines may perform online notarizations through the Platform.",
					],
				},
				{
					title: "Electronic Notaries Public",
					paragraphs: ["Electronic Notaries Public must additionally:"],
					bullets: [
						"possess a valid commission issued by the Supreme Court of the Philippines;",
						"maintain good standing with the Integrated Bar of the Philippines (IBP);",
						"satisfy all accreditation requirements under the Rules on Electronic Notarization (A.M. No. 24-10-14-SC);",
						"maintain any digital certificates or credentials required by law;",
						`be onboarded and certified by ${brand.accreditedFacility}, a Supreme Court-accredited facility (ENF).`,
					],
				},
			],
		},
		{
			title: "PART IV — ACCOUNT REGISTRATION",
			paragraphs: ["To access certain Services, Users must create an account.", "You agree that:"],
			bullets: [
				"all information submitted is true, complete, and accurate;",
				"all identification documents are genuine and valid;",
				"you will promptly update inaccurate information;",
				"your account shall not be transferred without our written consent;",
				"you are responsible for maintaining the confidentiality of your login credentials.",
			],
			subsections: [
				{
					title: "Account integrity",
					paragraphs: [
						`${brand.name} may suspend or terminate any account containing false, misleading, incomplete, or fraudulent information.`,
					],
				},
			],
		},
		{
			title: "PART V — IDENTITY VERIFICATION",
			paragraphs: [
				`To comply with Philippine law and the Rules on Electronic Notarization (A.M. No. 24-10-14-SC), ${brand.accreditedFacility}, operated by Quanby Solutions, Inc., performs identity verification through the Platform prior to allowing participation in electronic notarization transactions.`,
				"Verification may include:",
			],
			bullets: [
				"facial recognition;",
				"liveness detection;",
				"government-issued ID validation;",
				"biometric comparison;",
				"mobile verification;",
				"email verification;",
				"one-time passwords (OTP);",
				"document authentication;",
				"video identity verification;",
				"fraud detection;",
				"risk scoring; and",
				"other verification methods permitted by law.",
			],
			subsections: [
				{
					title: "Additional verification",
					paragraphs: [
						`${brand.accreditedFacility} may require additional verification at any time.`,
						"Repeat or additional identity verification is free of charge.",
						"Failure to complete identity verification may result in denial or suspension of Services.",
					],
				},
			],
		},
		{
			title: "PART VI — ELECTRONIC NOTARIZATION",
			paragraphs: [
				`Electronic Notaries Public perform electronic notarial acts through ${brand.name}, which is licensed to use the ${brand.accreditedFacility} Supreme Court-accredited facility, operated by Quanby Solutions, Inc. ${brand.name} provides the professional networking platform; it is not the electronic notarization facility.`,
				`${brand.name}:`,
			],
			bullets: [
				"is not the notary public;",
				"does not perform notarial acts;",
				"does not certify facts;",
				"does not determine a document's legality;",
				"does not provide legal advice.",
			],
			subsections: [
				{
					title: "ENP responsibility",
					paragraphs: [
						"Each Electronic Notary Public remains solely responsible for compliance with:",
					],
					bullets: [
						"the Rules on Electronic Notarization (A.M. No. 24-10-14-SC), which govern electronic notarization;",
						"applicable Supreme Court of the Philippines circulars;",
						"ethical obligations under the Code of Professional Responsibility and Accountability (CPRA);",
						"all applicable Philippine laws.",
					],
				},
			],
		},
		{
			title: "PART VII — ELECTRONIC SIGNATURES",
			paragraphs: [
				"Users consent to transact electronically.",
				"By electronically signing any document through the Platform, Users acknowledge that their electronic signature shall have the legal effect recognized under Republic Act No. 8792 (Electronic Commerce Act), its Implementing Rules and Regulations, and other applicable laws.",
				"Users are solely responsible for ensuring that they have authority to execute any document electronically.",
			],
		},
		{
			title: "PART VIII — VIDEO RECORDINGS AND ELECTRONIC RECORDS",
			paragraphs: [
				`Electronic notarization sessions may be audio and video recorded by ${brand.accreditedFacility}, operated by Quanby Solutions, Inc., as required by law.`,
				`${brand.accreditedFacility} maintains:`,
			],
			bullets: [
				"electronic notarial books;",
				"audit trails;",
				"timestamps;",
				"logs;",
				"certificates;",
				"metadata;",
				"electronic notarial records.",
			],
			subsections: [
				{
					title: "Retention and disclosure",
					paragraphs: [
						`Such records are retained by ${brand.accreditedFacility} for the period prescribed under applicable Supreme Court rules or other applicable laws.`,
						"Where required, records may be submitted to the Supreme Court's Electronic Notarization Registry or other lawful authorities.",
					],
				},
			],
		},
		{
			title: "PART IX — USER RESPONSIBILITIES",
			paragraphs: ["Users agree to:"],
			bullets: [
				"provide truthful information;",
				"participate personally in identity verification;",
				"maintain confidentiality of credentials;",
				"ensure that uploaded documents are lawful;",
				"comply with applicable laws;",
				"cooperate during investigations relating to fraud or misuse.",
			],
			subsections: [
				{
					title: "Prohibited conduct",
					paragraphs: ["Users shall not:"],
					bullets: [
						"impersonate another individual;",
						"submit forged documents;",
						"falsify identities;",
						"interfere with Platform security;",
						"upload malware;",
						"reverse engineer the Platform;",
						"conduct unauthorized penetration testing;",
						"misuse the Services for unlawful purposes.",
					],
				},
			],
		},
		{
			title: "PART X — FEES AND PAYMENT",
			paragraphs: [
				`${brand.name} charges platform fees only. Platform fees are paid in Qredits, where one (1) Qredit is equal to PHP 50.`,
				"Platform fees are as follows:",
			],
			bullets: [
				"one (1) transaction costs two (2) Qredits (PHP 100), covering the Electronic Notary Public (ENP) and the first signer, and may include as many documents as fit within 25 MB;",
				"each additional unique signer costs one (1) Qredit (PHP 50); a signer who appears more than once in the same transaction is not charged again;",
				"each additional 25 MB of documents costs one (1) Qredit (PHP 50);",
				"a consultation costs one (1) Qredit (PHP 50) per 30 minutes;",
				"a session recording, kept available online for ninety (90) days, costs PHP 50;",
				"identity verification (KYC) and liveness onboarding are free, and repeat identity verification is also free;",
				"digital notarial certificates are included in the transaction fee for notarial acts;",
				"there is no fee for API access;",
				"online access to documents is included for ninety (90) days; a client may extend online access to one (1) year of storage for an additional PHP 50. Otherwise, online access to the documents expires after ninety (90) days. There are no other storage charges.",
			],
			subsections: [
				{
					paragraphs: [
						"There are no subscription plans. New accounts are postpaid: platform fees are invoiced monthly and paid through the payment link on each invoice. Accounts already on a prepaid plan keep that plan, and their prepaid Qredits stay as they are.",
					],
				},
				{
					title: "Professional fees",
					paragraphs: [
						`Electronic Notaries Public and lawyers, including lawyers providing online consultations, set their own fee schedules and invoice their clients directly. ${brand.name} does not set, charge, or collect notarial or legal professional fees, and such fees are separate from the platform fees above.`,
					],
				},
				{
					title: "Taxes, refunds and expiry",
					paragraphs: [
						"Qredit prices are exclusive of value-added tax (VAT). Applicable VAT will be added to the price of Qredits.",
						"Qredits consumed in a transaction are non-refundable, except where a refund is required by Philippine law.",
						"Before payment, a client may cancel with no charge. After payment, whether or not the session has started, the platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. That includes the client leaving after an outage in the middle of a session. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between the client and the Electronic Notary Public or lawyer. The Platform does not decide or issue that refund.",
						"When an Electronic Notary Public or lawyer cancels the transaction entirely, 1 Qredit (PHP 50) is charged to their account, either deducted from their prepaid Qredit balance or added to their monthly invoice, and is non-refundable. Their reschedule also debits 1 Qredit (PHP 50), and the client pays nothing. After payment, a client reschedule costs 1 Qredit (PHP 50). The Electronic Notary Public or lawyer is not charged for a client reschedule. Clients do not hold Qredits.",
						"Qredits do not expire.",
						`If an Electronic Notary Public's accreditation or notarial commission expires, their Qredits do not expire and may be transferred to other lawyers or Electronic Notaries Public onboarded on ${brand.name}.`,
					],
				},
				{
					title: "Enterprise arrangements",
					paragraphs: [
						"Enterprise clients may be eligible for a separate written agreement with Quanby Solutions, Inc., for example for a white-labeled portal used under the enterprise's own branding by its franchises or satellite offices. Such arrangements are governed by that separate agreement, which prevails over these General Terms where they conflict.",
					],
				},
			],
		},
		{
			title: "PART XI — PRIVACY AND DATA PROTECTION",
			paragraphs: [`${brand.name} processes personal information in accordance with:`],
			bullets: [
				"Republic Act No. 10173 (Data Privacy Act of 2012);",
				"National Privacy Commission issuances;",
				"Supreme Court rules;",
				"other applicable Philippine laws.",
			],
			subsections: [
				{
					title: "Processing purposes",
					paragraphs: ["Personal information may be processed for:"],
					bullets: [
						"identity verification;",
						"fraud prevention;",
						"account management;",
						"electronic notarization;",
						"legal compliance;",
						"customer support;",
						"cybersecurity;",
						"system improvement;",
						"regulatory reporting;",
						"Sending Service Communications, including informational updates about the Platform, its features and facilities (including improvements built from user requests), the User's account, billing, security, and material changes to these General Terms or the Privacy Policy.",
					],
				},
				{
					title: "Service Communications",
					paragraphs: [
						`We may send you emails and other notices reasonably necessary to operate the Platform and to keep you informed about your account, transactions, security, billing, feature and facility updates (including improvements built from user requests), and material changes to the Platform or its policies ("Service Communications"). Service Communications are informational only. They are not advertising, promotional messages, or direct marketing.`,
						"We may use reputable third-party email service providers to deliver Service Communications, including providers that process or store information outside the Philippines, such as Mailchimp (The Rocket Science Group LLC, an Intuit company, United States). These providers may process your name, email address, and related delivery data only to send messages on our behalf, and they must be bound by data protection terms substantially equivalent to our Privacy Policy.",
						`Every optional informational email will include an unsubscribe link. You may also unsubscribe from optional informational updates by writing to ${brand.supportEmail} or dpo@notario.ph. You cannot opt out of Service Communications that are required to provide the Services, protect the security of your account, or meet a legal obligation.`,
						"We will not use your email address to send promotional or marketing materials under these General Terms. Any future marketing emails would require a further amendment of these General Terms and the Privacy Policy, and a separate, express opt-in consent.",
					],
				},
				{
					title: "Further details",
					paragraphs: [`Further details are contained in the ${brand.name} Privacy Policy.`],
				},
			],
		},
		{
			title: "PART XII — INTELLECTUAL PROPERTY",
			paragraphs: [
				"All intellectual property relating to the Platform remains the exclusive property of Quanby Solutions, Inc.",
				"This includes:",
			],
			bullets: [
				"software;",
				"source code;",
				"trademarks;",
				"logos;",
				"workflows;",
				"databases;",
				"APIs;",
				"documentation;",
				"designs;",
				"user interfaces.",
			],
			subsections: [
				{
					title: "No ownership transfer",
					paragraphs: ["Users acquire no ownership rights by using the Platform."],
				},
			],
		},
		{
			title: "PART XIII — DISCLAIMERS",
			paragraphs: [
				'The Platform is provided on an "AS IS" and "AS AVAILABLE" basis, to the fullest extent permitted by Philippine law.',
				`${brand.name} does not warrant that:`,
			],
			bullets: [
				"the Platform will always be uninterrupted;",
				"errors will never occur;",
				"third parties will accept electronically notarized documents;",
				"every transaction will qualify for electronic notarization;",
				"every document is legally sufficient for its intended purpose.",
			],
			subsections: [
				{
					title: "User responsibility",
					paragraphs: [
						"Users remain responsible for determining whether a document is appropriate for electronic notarization and whether it satisfies applicable legal requirements.",
					],
				},
			],
		},
		{
			title: "PART XIV — LIMITATION OF LIABILITY",
			paragraphs: [
				"To the fullest extent permitted by Philippine law, Quanby Solutions, Inc. shall not be liable for any:",
			],
			bullets: [
				"indirect damages;",
				"incidental damages;",
				"consequential damages;",
				"punitive damages;",
				"loss of profits;",
				"business interruption;",
				"loss of data;",
				"reputational damage.",
			],
			subsections: [
				{
					title: "Aggregate cap",
					paragraphs: [
						"Quanby Solutions, Inc.'s total aggregate liability arising out of any claim relating to the Platform shall not exceed the total Qredit platform fees paid by the User for the specific transaction giving rise to the claim during the twelve (12) months preceding the event, except where liability cannot be limited under Philippine law.",
						"Nothing in these General Terms limits liability for fraud, willful misconduct, gross negligence, or liabilities that cannot be excluded by law.",
					],
				},
			],
		},
		{
			title: "PART XV — SUSPENSION AND TERMINATION",
			paragraphs: [`${brand.name} may suspend or terminate access to the Platform if a User:`],
			bullets: [
				"violates these General Terms;",
				"submits fraudulent information;",
				"compromises Platform security;",
				"violates applicable laws;",
				"misuses electronic notarization services;",
				"engages in fraudulent or abusive conduct.",
			],
			subsections: [
				{
					title: "Surviving obligations",
					paragraphs: [
						"Termination does not affect accrued rights or obligations, including obligations relating to payment, confidentiality, record retention, or compliance with applicable law.",
					],
				},
			],
		},
		{
			title: "PART XVI — GOVERNING LAW AND DISPUTE RESOLUTION",
			paragraphs: [
				"These General Terms shall be governed by the laws of the Republic of the Philippines.",
				"The parties agree to first attempt to resolve disputes through good-faith negotiations.",
				"If the dispute cannot be resolved amicably within thirty (30) days, either party may submit the matter to mediation or arbitration where mutually agreed.",
				"If litigation becomes necessary, the parties agree that the proper courts of Makati City, Metro Manila, shall have exclusive jurisdiction, subject to applicable Philippine procedural law.",
			],
		},
		{
			title: "PART XVII — AMENDMENTS",
			paragraphs: [
				`${brand.name} may amend these General Terms from time to time to reflect changes in law, technology, business operations, or the Services.`,
				"Updated versions will be published on the Platform and take effect upon publication.",
				`Continued use of the Platform after an amendment is published constitutes acceptance of the revised General Terms. If you do not agree to an amendment, you should stop using the Platform, and you may request closure of your account by contacting ${brand.supportEmail}.`,
			],
		},
		{
			title: "PART XVIII — FORCE MAJEURE",
			paragraphs: [
				`${brand.name} shall not be liable for any delay or failure to perform its obligations resulting from causes beyond its reasonable control, including acts of God, natural disasters, pandemics, war, terrorism, cyberattacks, labor disputes, interruptions in telecommunications or internet services, government actions, or failures of third-party infrastructure providers.`,
			],
		},
		{
			title: "PART XIX — SEVERABILITY",
			paragraphs: [
				"If any provision of these General Terms is declared invalid or unenforceable by a court of competent jurisdiction, the remaining provisions shall continue in full force and effect.",
			],
		},
		{
			title: "PART XX — ENTIRE AGREEMENT",
			paragraphs: [
				"These General Terms, together with the Privacy Policy, applicable Supplements, and any separate written enterprise agreement referred to in Part X (Enterprise arrangements), constitute the entire agreement between the parties and supersede all prior discussions, negotiations, representations, or agreements relating to the subject matter.",
			],
		},
		{
			title: "PART XXI — CONTACT INFORMATION",
			paragraphs: [
				`${brand.shortName.toUpperCase()}`,
				ENTITY,
				"Legal entity: Quanby Solutions, Inc.",
				"Registered office address: 4F DOSC Bldg., Landco Business Park, Brgy. 36 Kapantawan, Legazpi City, Albay 4500",
				"SEC Registration No.: 2023030091975-00",
				"TIN: 625-263-719-000",
				"Email: support@notario.ph",
				"Data Protection Officer: dpo@notario.ph",
				"Website: www.notario.ph",
			],
		},
		{
			title: "ACCEPTANCE OF TERMS",
			paragraphs: [
				'By selecting "I Agree," electronically signing these General Terms, creating an account, or otherwise accessing or using the Platform, you acknowledge that:',
			],
			bullets: [
				"you have read and understood these General Terms;",
				"you agree to be legally bound by them;",
				`you consent to the electronic collection, processing, storage, and disclosure of your information in accordance with the ${brand.name} Privacy Policy;`,
				"you understand that electronic notarizations performed through the Platform are governed by the Rules on Electronic Notarization (A.M. No. 24-10-14-SC), the Electronic Commerce Act (Republic Act No. 8792), the Data Privacy Act of 2012 (Republic Act No. 10173), and all other applicable laws of the Republic of the Philippines.",
			],
		},
	],
}
