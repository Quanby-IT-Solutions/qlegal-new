import { feeFaqs, policyFaqs } from "@/features/home/lib/faq-fees-policies-content"

export const faqCategories = [
	"Enrollment",
	"Fees",
	"Account",
	"Commission",
	"Policies",
	"Documents",
] as const

export type FaqCategory = (typeof faqCategories)[number]

export type FaqBlock =
	| { type: "p"; text: string; linkLabel?: string; href?: string }
	| { type: "h"; text: string }
	| { type: "ul"; items: string[] }
	| { type: "ol"; items: string[] }
	| { type: "table"; headers: string[]; rows: string[][] }
	| { type: "note"; text: string }
	| { type: "nestedFaq"; question: string }

export type FaqEntry = {
	category: FaqCategory
	question: string
	blocks: FaqBlock[]
	/** When true, show a side section nav and scroll targets in the modal. */
	sectionNav?: boolean
	/** Hide from the category list; still searchable. Opened from a parent FAQ link. */
	nestedUnder?: string
}

export function faqBlocksToPlainText(blocks: FaqBlock[]): string {
	return blocks
		.map(block => {
			switch (block.type) {
				case "p":
				case "h":
				case "note":
					return block.text
				case "ul":
					return block.items.map(item => `• ${item}`).join("\n")
				case "ol":
					return block.items.map((item, index) => `${index + 1}. ${item}`).join("\n")
				case "table":
					return [block.headers.join(" | "), ...block.rows.map(row => row.join(" | "))].join("\n")
				case "nestedFaq":
					return block.question
			}
		})
		.join("\n\n")
}

const faqCoreEntries: FaqEntry[] = [
	{
		category: "Enrollment",
		question: "Choose the QLegal Account That Fits Your Needs",
		blocks: [
			{
				type: "p",
				text: "Whether you need a document notarized, manage notarization services for your organization, or are a lawyer planning to become a Commissioned Electronic Notary Public (ENP), QLegal provides an account designed for you.",
			},
			{
				type: "h",
				text: "Individual Account",
			},
			{
				type: "p",
				text: "Create a Free Account to access QLegal's notarization services, manage your documents, book appointments, and connect with an Electronic Notary Public.",
				linkLabel: "Free Account",
				href: "/register",
			},
			{
				type: "h",
				text: "Business Account",
			},
			{
				type: "p",
				text: "Designed for law firms, ENPs, IBP Chapters, private enterprises, and government agencies that need team-based, scalable, and enterprise notarization solutions. Talk to Sales — our team reviews your inquiry and documents, prepares your enterprise application, and sends your organization a secure application link.",
				linkLabel: "Talk to Sales",
				href: "/talk-to-sales",
			},
			{
				type: "h",
				text: "Applicant-ENP Account",
			},
			{
				type: "p",
				text: "Apply as an ENP subject to QLegal's verification and onboarding requirements.",
				linkLabel: "Apply as an ENP",
				href: "/enp-commission-application",
			},
		],
	},
	{
		category: "Enrollment",
		question: "How long does it take to obtain the Electronic Facility Provider Certification?",
		blocks: [
			{
				type: "p",
				text: "QLegal's Electronic Facility Provider Certification is intended to confirm that the applicant has completed the applicable QLegal enrollment/orientation requirements and is enrolled with QLegal as an ENP user.",
			},
			{
				type: "h",
				text: "Expected QLegal processing time",
			},
			{
				type: "note",
				text: "[INSERT QLEGAL APPROVED PROCESSING TIME]",
			},
			{
				type: "p",
				text: "For example:",
			},
			{
				type: "ul",
				items: [
					"Standard processing: Within [X] business days after QLegal receives the applicant's complete requirements.",
					"Applications with incomplete, inconsistent, or unverifiable information may require additional processing time.",
				],
			},
			{
				type: "h",
				text: "Important distinction",
			},
			{
				type: "p",
				text: "The QLegal certification timeline is separate from the Supreme Court's ENP commissioning timeline.",
			},
			{
				type: "p",
				text: "QLegal cannot guarantee the time required by the Supreme Court to review, hear, approve, or issue an Electronic Notarial Commission.",
			},
			{
				type: "p",
				text: "The Supreme Court's published ENP process includes account registration, submission of the eNotary application and documents, processing, posting of notice, virtual summary hearing/opposition, action on the application, and issuance of the commission if approved.",
			},
		],
	},
	{
		category: "Account",
		question: "What is included in the QLegal ENP account?",
		blocks: [
			{
				type: "p",
				text: "A QLegal ENP account is designed to provide the technology and administrative tools necessary to conduct electronic notarization through an accredited ENF.",
			},
			{
				type: "p",
				text: "Depending on the selected plan, features may include:",
			},
			{
				type: "h",
				text: "ENP Dashboard",
			},
			{
				type: "ul",
				items: [
					"Active and completed transactions",
					"Pending notarizations",
					"Scheduled appointments",
					"Client/principal management",
					"Notifications",
					"Transaction history",
				],
			},
			{
				type: "h",
				text: "Electronic Notarial Book",
			},
			{
				type: "p",
				text: "QLegal provides functionality for maintaining the ENP's Electronic Notarial Book, subject to the applicable Supreme Court requirements.",
			},
			{
				type: "p",
				text: "The Supreme Court requires ENPs to maintain a duplicate copy of the Electronic Notarial Book until expiration of the commission.",
			},
			{
				type: "h",
				text: "Scheduling",
			},
			{
				type: "p",
				text: "ENPs can manage:",
			},
			{
				type: "ul",
				items: [
					"Appointment schedules",
					"Client invitations",
					"Notarization sessions",
					"IEN appointments",
					"REN appointments",
				],
			},
			{
				type: "h",
				text: "Secure Videoconferencing",
			},
			{
				type: "p",
				text: "QLegal supports the applicable electronic notarization workflow, including remote electronic notarization where permitted.",
			},
			{
				type: "p",
				text: "The Supreme Court recognizes both In-Person Electronic Notarization (IEN) and Remote Electronic Notarization (REN).",
			},
			{
				type: "h",
				text: "Electronic Identity Verification",
			},
			{
				type: "p",
				text: "QLegal may provide:",
			},
			{
				type: "ul",
				items: [
					"e-KYC",
					"Identity document verification",
					"Multi-factor authentication",
					"Facial verification",
					"Liveness detection",
					"Other required security controls",
				],
			},
			{
				type: "p",
				text: "These are particularly important because the Supreme Court's ENF requirements include e-KYC, MFA, and liveness/anti-spoofing capabilities.",
			},
			{
				type: "h",
				text: "Electronic Signatures and Notarial Seal",
			},
			{
				type: "p",
				text: "The platform supports the applicable electronic signature and electronic notarial seal processes required for electronic notarization.",
			},
			{
				type: "h",
				text: "Audit Trail",
			},
			{
				type: "p",
				text: "QLegal maintains transaction-related records necessary to establish the sequence and integrity of the electronic notarization process.",
			},
			{
				type: "h",
				text: "Document Storage",
			},
			{
				type: "p",
				text: "QLegal provides secure storage of electronic notarization records according to the applicable service plan and retention requirements.",
			},
			{
				type: "h",
				text: "Reporting and Compliance",
			},
			{
				type: "p",
				text: "QLegal is designed to support ENP compliance and applicable reporting requirements.",
			},
			{
				type: "p",
				text: "The Supreme Court's current FAQ states that, before the Supreme Court Central Notarial Database becomes operational, ENPs have monthly reporting obligations involving certified electronic copies of the Electronic Notarial Book and corresponding notarized documents. Once the Central Notarial Database becomes operational, transmission from the ENF is expected to become automatic.",
			},
		],
	},
	{
		category: "Account",
		question: "What happens if I want to leave QLegal and transfer my records to another ENF?",
		blocks: [
			{
				type: "p",
				text: "An ENP may discontinue use of QLegal subject to the applicable QLegal Terms and Conditions.",
			},
			{
				type: "p",
				text: "QLegal's record-transfer process should provide for the secure export or transfer of records that the ENP is legally entitled or required to retain.",
			},
			{
				type: "h",
				text: "Recommended QLegal exit process",
			},
			{
				type: "ol",
				items: [
					"ENP submits a record-transfer request.",
					"QLegal verifies the ENP's identity and authority.",
					"QLegal identifies the records covered by the request.",
					"Records are exported in an appropriate electronic format.",
					"QLegal provides the records securely to the ENP or authorized recipient.",
				],
			},
			{
				type: "p",
				text: "QLegal maintains records only for the period required by law, regulation, contractual obligations, or its applicable retention policy.",
			},
			{
				type: "p",
				text: "QLegal should not represent that all records can simply be deleted upon cancellation, because ENPs have continuing record-retention obligations.",
			},
			{
				type: "p",
				text: "The Supreme Court states that ENPs must retain copies of electronically notarized documents for the duration of their commission unless a court orders a longer retention period, and must retain a duplicate copy of the Electronic Notarial Book until expiration of the commission.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "What are QLegal's Terms and Conditions and Privacy Policy?",
		blocks: [
			{
				type: "p",
				text: "Before completing enrollment, applicant-ENPs should be provided with access to:",
			},
			{
				type: "ul",
				items: [
					"QLegal Terms and Conditions;",
					"ENP Enrollment Agreement;",
					"Privacy Policy;",
					"Data Processing/Privacy Notice;",
					"Subscription Agreement, if applicable;",
					"Schedule of Fees;",
					"Record Retention Policy;",
					"Cancellation and Refund Policy;",
					"Service-Level Agreement, if applicable;",
					"Business Continuity/Disaster Recovery Policy, where applicable; and",
					"Record Export/Transfer Procedure.",
				],
			},
			{
				type: "p",
				text: "QLegal should ensure that these documents are readily accessible from the ENP dashboard and website.",
			},
		],
	},
	{
		category: "Account",
		question: "What is QLegal's service-level commitment?",
		blocks: [
			{
				type: "p",
				text: "QLegal's applicable service-level commitments are stated in its Service-Level Agreement (SLA) or Terms and Conditions.",
			},
			{
				type: "p",
				text: "The SLA should specify:",
			},
			{
				type: "ul",
				items: [
					"Platform availability;",
					"Scheduled maintenance;",
					"System maintenance notifications;",
					"Incident response;",
					"Technical support;",
					"Security incident procedures;",
					"Service interruptions;",
					"Disaster recovery;",
					"Business continuity; and",
					"Escalation procedures.",
				],
			},
			{
				type: "h",
				text: "Current QLegal SLA",
			},
			{
				type: "ul",
				items: [
					"Platform Availability Target: [99.X%]",
					"Support Hours: [INSERT]",
					"Critical Incident Response: [INSERT]",
					"Standard Support: [INSERT]",
				],
			},
		],
	},
	{
		category: "Enrollment",
		question: "Does QLegal provide an orientation or demonstration for applicant-ENPs?",
		blocks: [
			{
				type: "p",
				text: "Yes.",
			},
			{
				type: "p",
				text: "QLegal should offer applicant-ENPs an orientation covering:",
			},
			{
				type: "h",
				text: "1. QLegal Platform",
			},
			{
				type: "ul",
				items: ["ENP dashboard", "Account management", "Scheduling", "Transactions"],
			},
			{
				type: "h",
				text: "2. Electronic Notarization Workflow",
			},
			{
				type: "ul",
				items: [
					"IEN",
					"REN",
					"Principal onboarding",
					"Witness onboarding",
					"Identity verification",
					"Electronic signing",
					"Electronic notarial seal",
				],
			},
			{
				type: "h",
				text: "3. Compliance",
			},
			{
				type: "ul",
				items: [
					"Electronic Notarial Book",
					"Audit trails",
					"Document retention",
					"Reporting",
					"Data privacy",
				],
			},
			{
				type: "h",
				text: "4. Security",
			},
			{
				type: "ul",
				items: ["Authentication", "e-KYC", "MFA", "Liveness detection", "Transaction security"],
			},
			{
				type: "h",
				text: "5. Fees",
			},
			{
				type: "ul",
				items: [
					"Subscription",
					"Transaction charges",
					"Client payment",
					"ENP payment",
					"Third-party fees",
				],
			},
		],
	},
	{
		category: "Enrollment",
		question: "Can I request a QLegal trial account?",
		blocks: [
			{
				type: "h",
				text: "Recommended policy",
			},
			{
				type: "p",
				text: "Yes. QLegal may provide applicant-ENPs with a demo, sandbox, or limited trial account, subject to availability and the applicable terms.",
			},
			{
				type: "p",
				text: "A trial account may allow the applicant to experience:",
			},
			{
				type: "ul",
				items: [
					"ENP dashboard;",
					"Client onboarding;",
					"Document upload;",
					"Scheduling;",
					"Videoconferencing;",
					"Identity verification;",
					"Electronic signing;",
					"Transaction workflow; and",
					"Reporting features.",
				],
			},
			{
				type: "p",
				text: "Trial accounts are for demonstration/testing purposes and should not be represented as authorization to perform actual electronic notarial acts unless the lawyer has been duly commissioned and the applicable QLegal account has been activated for production use.",
			},
		],
	},
	{
		category: "Commission",
		question: "Do I need an existing traditional Notarial Commission before applying as an ENP?",
		blocks: [
			{
				type: "p",
				text: "No.",
			},
			{
				type: "p",
				text: "The Supreme Court expressly states that an existing commission under the 2004 Rules on Notarial Practice is not a prerequisite for applying for an Electronic Notarial Commission. However, a traditional notarial commission does not automatically authorize electronic notarization.",
			},
		],
	},
	{
		category: "Commission",
		question: "Can I use QLegal if I am already commissioned as a traditional Notary Public?",
		blocks: [
			{
				type: "p",
				text: "Yes, provided that you separately obtain an Electronic Notarial Commission from the Supreme Court.",
			},
			{
				type: "p",
				text: "A traditional notarial commission and an Electronic Notarial Commission are separate authorities.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "Can I use another ENF while I am enrolled with QLegal?",
		blocks: [
			{
				type: "p",
				text: "The Supreme Court's FAQ states that ENPs can use different ENFs.",
			},
			{
				type: "p",
				text: "QLegal's applicable Terms and Conditions should govern any QLegal-specific subscription, exclusivity, pricing, or account restrictions.",
			},
			{
				type: "p",
				text: "QLegal does not claim to restrict an ENP's use of other Supreme Court-accredited ENFs except where an applicable contractual arrangement expressly provides otherwise.",
			},
		],
	},
	{
		category: "Commission",
		question: "Can QLegal guarantee that my ENP application will be approved?",
		blocks: [
			{
				type: "p",
				text: "No.",
			},
			{
				type: "p",
				text: "QLegal can assist an applicant in completing the applicable QLegal onboarding and obtaining the Electronic Facility Provider Certification required for the ENP application.",
			},
			{
				type: "p",
				text: "However, the Supreme Court, rather than QLegal, determines whether an applicant is granted an Electronic Notarial Commission.",
			},
			{
				type: "p",
				text: "QLegal therefore cannot guarantee:",
			},
			{
				type: "ul",
				items: [
					"Approval of an ENP application;",
					"The date of approval;",
					"The duration of Supreme Court processing; or",
					"The issuance of an Electronic Notarial Commission.",
				],
			},
		],
	},
	{
		category: "Commission",
		question: "What documents do I need to submit to the Supreme Court?",
		blocks: [
			{
				type: "p",
				text: "The Supreme Court currently identifies the following ENP documentary requirements:",
			},
			{
				type: "ul",
				items: [
					"Passport-sized photograph taken within 30 days before filing;",
					"JePS payment receipt;",
					"Certificate of Good Standing issued by the Office of the Bar Confidant;",
					"Certificate of No Pending Case issued by the IBP;",
					"Affidavit of Undertaking to execute notarial acts according to the eNotarization Rules;",
					"Affidavit of Undertaking to comply with the eNotarization Data Sharing Guidelines;",
					"Digital copy of the Electronic Notarial Seal; and",
					"Electronic Facility Provider Certification.",
				],
			},
			{
				type: "p",
				text: "QLegal may assist the applicant with the QLegal-related portion of this checklist but does not replace the Supreme Court's application process.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "What documents will QLegal provide to me?",
		blocks: [
			{
				type: "p",
				text: "Upon successful enrollment, QLegal should provide or make available, as applicable:",
			},
			{
				type: "h",
				text: "ENP Enrollment Documents",
			},
			{
				type: "ul",
				items: [
					"QLegal ENP Enrollment Agreement",
					"Electronic Facility Provider Certification",
					"QLegal Terms and Conditions",
					"Privacy Policy",
					"Schedule of Fees",
					"ENP User Guide",
					"ENP Training/Orientation Materials",
					"Platform instructional materials",
					"Support/contact information",
					"Record export/transfer procedures",
					"Cancellation procedures",
				],
			},
			{
				type: "p",
				text: "Where applicable, QLegal may also provide certificates confirming completion of required platform orientation or training.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "Where can I get the current QLegal enrollment agreement and fee schedule?",
		blocks: [
			{
				type: "p",
				text: "Applicant-ENPs may request the latest versions of the following:",
			},
			{
				type: "ol",
				items: [
					"QLegal ENP Enrollment Agreement",
					"QLegal Schedule of Fees",
					"QLegal Terms and Conditions",
					"QLegal Privacy Policy",
					"ENP User Guide",
					"ENP Orientation/Training Materials",
					"Electronic Facility Provider Certification template/process",
					"Record Retention and Transfer Policy",
					"Cancellation and Refund Policy",
					"Service-Level Agreement, where applicable",
				],
			},
			{
				type: "p",
				text: "Request these documents from: inquiries@quanbyit.com",
			},
		],
	},
]

const documentFaq: FaqEntry = {
	category: "Documents",
	question: "Can My Document Be E-Notarized?",
	blocks: [
		{
			type: "p",
			text: "Most electronic documents can be subject to the Supreme Court Rules and the requirements of the organization receiving your document.",
		},
		{
			type: "table",
			headers: ["Document", "E-Notarization", "Simple Explanation"],
			rows: [
				[
					"Contracts & Agreements",
					"✅ Generally eligible",
					"Supply, service, business, lease, NDA and similar agreements may be e-notarized when notarization is required.",
				],
				[
					"Affidavits & Sworn Statements",
					"✅ Generally eligible",
					"Can be notarized electronically through an electronic oath or jurat, subject to the receiving agency or institution's requirements.",
				],
				[
					"Powers of Attorney",
					"✅ Generally eligible",
					"General or special powers of attorney may be electronically notarized, subject to any additional requirements of the organization or government office receiving them.",
				],
				[
					"Corporate Documents",
					"✅ Generally eligible",
					"Board resolutions, secretary's certificates and similar documents may be e-notarized when notarization is required.",
				],
				[
					"Deeds & Property Documents",
					"⚠️ Check First",
					"The document may qualify for e-notarization, but check the requirements of the Registry of Deeds, government agency, bank, or other receiving party before proceeding.",
				],
				[
					"Loan & Mortgage Documents",
					"⚠️ Check First",
					"May be eligible for e-notarization, but separate registration or filing requirements may apply.",
				],
				[
					"Court Documents",
					"⚠️ Check First",
					"Electronic notarization may be possible, but the court's filing and document requirements must also be followed.",
				],
				[
					"Government Forms & Submissions",
					"⚠️ Check First",
					"Acceptance depends on the specific government agency and its filing requirements.",
				],
				[
					"Notarial Wills",
					"❌ Not covered",
					"Notarial wills are specifically excluded from the Rules on Electronic Notarization.",
				],
				[
					"Depositions",
					"❌ Not covered",
					"Depositions are specifically excluded from electronic notarization under the Rules.",
				],
			],
		},
	],
}

export const faqs: FaqEntry[] = [
	...faqCoreEntries.slice(0, 2),
	...feeFaqs,
	...faqCoreEntries.slice(2),
	...policyFaqs,
	documentFaq,
]
