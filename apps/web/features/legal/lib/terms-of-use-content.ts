export interface LegalPolicySection {
	title: string
	paragraphs?: string[]
	bullets?: string[]
	subsections?: Array<{
		title: string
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
	title: "NotarioPH by QLegal Terms of Use",
	effectiveDate: "August 6, 2026",
	intro: [
		"Welcome! Thank you for choosing NotarioPH by QLegal.",
		'Please read these Terms of Use carefully. They govern your access to and use of the NotarioPH by QLegal electronic notarization network which uses QLegal Electronic Notarization Facility of Quanby Solutions Inc operated by INNOVATECH SOLUTIONS CORPORATION, including the NotarioPH by QLegal website, dashboard, mobile applications, APIs, electronic notarization services, identity verification services, electronic document management, video conferencing features, electronic signatures, audit trails, and related services (collectively, the "Platform").',
		'These General Terms of Use ("General Terms") constitute a legally binding agreement between INNOVATECH SOLUTIONS CORPORATION, doing business as NotarioPH by  QLegal ("NotarioPH," "NotarioPH by QLegal" "we," "our," or "us") and every person or entity accessing or using the NotarioPH by QLegal electronic notarization network platform (the "Platform").',
		'These General Terms govern the use of the Platform, including electronic notarization services; electronic signature services; identity verification services; Know Your Customer (KYC) procedures; document preparation and management; video conferencing for remote notarization; electronic notarial books; audit trails; timestamping; Digital notarial certificates; APIs; integrations; dashboards; mobile applications; cloud storage; and all related products and services offered by NotarioPH by QLegal (collectively, the "Services").',
		'By creating an account, clicking "I Agree," electronically signing these General Terms, or otherwise accessing or using the Platform, you acknowledge that you have read, understood, and agree to be legally bound by these General Terms.',
	],
	sections: [
		{
			title: "PART I — APPLICABILITY",
			paragraphs: [
				"These General Terms apply to every individual or entity accessing the Platform in any capacity.",
				'A "User" includes any of the following: Electronic Notary Public (ENP); Lawyer; Client; Signatory; Witness; Corporate representative; Government agency; Subscriber; Organization; Business customer; API user; Third-party participant; or any person invited to participate in an electronic notarization transaction.',
				"Depending on the transaction, a User may simultaneously act in multiple capacities.",
				'Applicability. These General Terms apply to all Users. A "User" is any individual or entity who accesses the Platform in any capacity. By clicking the "I Agree" button or consent tickbox linked to these General Terms or by otherwise using or accessing the Platform in any capacity, User accepts and agrees to be bound by these General Terms. For purposes of a given Transaction, a User may fall into one or more of the following categories:',
			],
			bullets: [
				'(a) A "Subscriber" is any individual or entity who purchases Services by signing an Order Form or by paying Fees on the Site or App for a periodic or per-Transaction subscription (both a "Subscription Plan").',
				'(b) A "Principal" is any individual who uses the QLegal Platform to perform one of its core functions, such as signing a document, verifying their identity, receiving a notarization, or creating a Digital Identity.',
				'(c) A "Witness" is any individual who, at the request of a Subscriber, an End User, or other party to the Transaction, participates in the Transaction in any capacity other than as an End User or as a Notary, including as a witness to an End User\'s signature or identity, or as an attorney, title agent, realtor or other person interested in the Transaction.',
				'(d) An "Electronic Notary Public (ENP)" is any individual who accesses or uses the Platform as an In-House Notary, On-Demand Notary, or Notary Business User.',
				'(e) The "Verification Portal Users" are (a) the Subscriber, (b) the Principals, (c) Witness designated by the Subscriber to receive access to the Verification Portal, (d) Users with requisite Platform access credentials or permissions, and (e) Electronic Notary Administrator authorized by the Supreme Court of the Philippines or other users permitted by law to view Documents and other Transaction information.',
			],
		},
		{
			title: "PART II — SUPPLEMENTAL TERMS",
			paragraphs: ["Certain Services are governed by additional policies, including:"],
			bullets: [
				"Privacy Policy",
				"Electronic Notary Public Supplement",
				"Subscriber Supplement",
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
				"Fee Schedule",
				"Service Level Agreement",
				"Electronic Notarial Book Policy",
				"Subscriber Agreement",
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
					title: "Electronic Notaries Public",
					paragraphs: ["Electronic Notaries Public must additionally:"],
					bullets: [
						"possess a valid commission issued by the Supreme Court of the Philippines;",
						"maintain good standing with the Integrated Bar of the Philippines (IBP);",
						"satisfy all accreditation requirements under the Rules on Electronic Notarization;",
						"maintain any digital certificates or credentials required by law;",
						"be certified by the accredited Electronic Notarial Facility accredited by the Supreme Court of the Philippines.",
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
						"NotarioPH by QLegal may suspend or terminate any account containing false, misleading, incomplete, or fraudulent information.",
					],
				},
			],
		},
		{
			title: "PART V — IDENTITY VERIFICATION",
			paragraphs: [
				"To comply with Philippine law and the Rules on Electronic Notarization, NotarioPH by QLegal performs identity verification prior to allowing participation in electronic notarization transactions.",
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
				"risk scoring;",
				"and other verification methods permitted by law.",
			],
			subsections: [
				{
					title: "Additional verification",
					paragraphs: [
						"NotarioPH by QLegal may require additional verification at any time.",
						"Failure to complete identity verification may result in denial or suspension of Services.",
					],
				},
			],
		},
		{
			title: "PART VI — ELECTRONIC NOTARIZATION",
			paragraphs: [
				"NotarioPH by QLegal provides a technology platform that enables commissioned Electronic Notaries Public to perform electronic notarial acts.",
				"NotarioPH by QLegal:",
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
						"the Rules on Electronic Notarization;",
						"the 2004 Rules on Notarial Practice, where applicable;",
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
				"Electronic notarization sessions may be audio and video recorded as required by law.",
				"NotarioPH by QLegal maintains:",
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
						"Such records may be retained for the period prescribed under applicable Supreme Court rules or other applicable laws.",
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
			paragraphs: ["Certain Services require payment.", "Applicable fees may include:"],
			bullets: [
				"subscription fees;",
				"transaction fees;",
				"notarization facilitation fees;",
				"identity verification fees;",
				"storage fees;",
				"certification fees;",
				"API fees.",
			],
			subsections: [
				{
					title: "Taxes and refunds",
					paragraphs: [
						"Unless otherwise stated, fees are exclusive of applicable taxes.",
						"Payments are generally non-refundable except where required by Philippine law or expressly provided by Quanby Legal.",
					],
				},
			],
		},
		{
			title: "PART XI — PRIVACY AND DATA PROTECTION",
			paragraphs: ["NotarioPH by QLegal processes personal information in accordance with:"],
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
						"regulatory reporting.",
					],
				},
				{
					title: "Further details",
					paragraphs: ["Further details are contained in the Quanby Legal Privacy Notice."],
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
				"NotarioPH by QLegal does not warrant that:",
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
				"To the fullest extent permitted by Philippine law, Quanby Legal shall not be liable for any:",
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
						"NotarioPH by QLegal's total aggregate liability arising out of any claim relating to the Platform shall not exceed the total fees paid by the User for the specific transaction giving rise to the claim during the twelve (12) months preceding the event, except where liability cannot be limited under Philippine law.",
						"Nothing in these General Terms limits liability for fraud, willful misconduct, gross negligence, or liabilities that cannot be excluded by law.",
					],
				},
			],
		},
		{
			title: "PART XV — SUSPENSION AND TERMINATION",
			paragraphs: [
				"NotarioPH by QLegal may suspend or terminate access to the Platform if a User:",
			],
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
				"If litigation becomes necessary, the parties agree that the proper courts of Taguig City, Metro Manila, or, if designated by NotarioPH by QLegal in the applicable service agreement, the proper courts of City of Taguig, shall have exclusive jurisdiction, subject to applicable Philippine procedural law.",
			],
		},
		{
			title: "PART XVII — AMENDMENTS",
			paragraphs: [
				"NotarioPH by QLegal may amend these General Terms from time to time to reflect changes in law, technology, business operations, or the Services.",
				"Updated versions will be published on the Platform.",
				"Continued use of the Platform after the effective date of any amendment constitutes acceptance of the revised General Terms.",
			],
		},
		{
			title: "PART XVIII — FORCE MAJEURE",
			paragraphs: [
				"NotarioPH by QLegal shall not be liable for any delay or failure to perform its obligations resulting from causes beyond its reasonable control, including acts of God, natural disasters, pandemics, war, terrorism, cyberattacks, labor disputes, interruptions in telecommunications or internet services, government actions, or failures of third-party infrastructure providers.",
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
				"These General Terms, together with the Privacy Notice, Data Sharing Policy, Acceptable Use Policy, Subscriber Agreement, applicable Supplements, and any executed Service Order or Subscription Agreement, constitute the entire agreement between the parties and supersede all prior discussions, negotiations, representations, or agreements relating to the subject matter.",
			],
		},
		{
			title: "PART XXI — CONTACT INFORMATION",
			paragraphs: [
				"NOTARIOPH BY QLEGAL (INNOVATECH SOLUTIONS CORPORATION)",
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
				"you consent to the electronic collection, processing, storage, and disclosure of your information in accordance with the NotarioPH by QLegal Privacy Notice;",
				"you understand that electronic notarizations performed through the Platform are governed by the Rules on Electronic Notarization (A.M. No. 24-10-14-SC), the Electronic Commerce Act (Republic Act No. 8792), the Data Privacy Act of 2012 (Republic Act No. 10173), and all other applicable laws of the Republic of the Philippines.",
			],
		},
	],
}
