export const faqCategories = ["Enrollment", "Fees", "Account", "Commission", "Policies"] as const

export type FaqCategory = (typeof faqCategories)[number]

export type FaqBlock =
	| { type: "p"; text: string; linkLabel?: string; href?: string }
	| { type: "h"; text: string }
	| { type: "ul"; items: string[] }
	| { type: "ol"; items: string[] }
	| { type: "table"; headers: string[]; rows: string[][] }
	| { type: "note"; text: string }

export type FaqEntry = {
	category: FaqCategory
	question: string
	blocks: FaqBlock[]
	/** When true, FAQ document modal shows an on-page section nav from heading blocks. */
	sectionNav?: boolean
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
			}
		})
		.join("\n\n")
}

export const faqs: FaqEntry[] = [
	{
		category: "Enrollment",
		question: "How do I enroll with NotarioPH as an applicant-ENP?",
		blocks: [
			{
				type: "h",
				text: "Who may enroll?",
			},
			{
				type: "p",
				text: "A lawyer who intends to apply for an Electronic Notarial Commission may enroll with NotarioPH as an applicant-ENP, subject to NotarioPH's verification and onboarding requirements.",
			},
			{
				type: "p",
				text: "The Supreme Court's current requirements for an ENP include:",
			},
			{
				type: "ul",
				items: [
					"Membership in the Philippine Bar in good standing;",
					"Compliance with MCLE requirements;",
					"Compliance with Unified Legal Aid Service (ULAS);",
					"Philippine residency of at least one year;",
					"A regular place of work or business anywhere in the Philippines; and",
					"No final conviction for a crime involving moral turpitude.",
				],
			},
			{
				type: "h",
				text: "What is the NotarioPH enrollment process?",
			},
			{
				type: "h",
				text: "Step 1 — Create a NotarioPH account",
			},
			{
				type: "p",
				text: "Complete the NotarioPH ENP registration form and provide the required professional information.",
			},
			{
				type: "h",
				text: "Step 2 — Complete identity and professional verification",
			},
			{
				type: "p",
				text: "NotarioPH will verify the information submitted and may request supporting documents.",
			},
			{
				type: "h",
				text: "Step 3 — Complete ENP orientation/onboarding",
			},
			{
				type: "p",
				text: "The applicant receives an orientation on the NotarioPH platform, its electronic notarization workflow, security features, compliance requirements, and applicable policies.",
			},
			{
				type: "h",
				text: "Step 4 — Obtain the NotarioPH Electronic Facility Provider Certification",
			},
			{
				type: "p",
				text: "Upon satisfying the applicable NotarioPH requirements, NotarioPH issues the Electronic Facility Provider Certification required for the applicant's ENP application, subject to NotarioPH's current procedures.",
			},
			{
				type: "h",
				text: "Step 5 — Apply for an Electronic Notarial Commission",
			},
			{
				type: "p",
				text: "The lawyer submits the required application through the Philippine Judiciary Platform/eNotary Portal and completes the Supreme Court's commissioning process. The Supreme Court currently lists the Electronic Facility Provider Certification among the documentary requirements for an ENP application.",
			},
			{
				type: "h",
				text: "Step 6 — Submit proof of commission to NotarioPH",
			},
			{
				type: "p",
				text: "Once the Electronic Notarial Commission has been issued, the lawyer submits the applicable commission information to NotarioPH for verification.",
			},
			{
				type: "h",
				text: "Step 7 — Activate the ENP account",
			},
			{
				type: "p",
				text: "Upon successful verification, the applicant's NotarioPH account may be upgraded to an Active ENP Account, allowing the lawyer to use the applicable NotarioPH electronic notarization functions.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "How long does it take to obtain the Electronic Facility Provider Certification?",
		blocks: [
			{
				type: "p",
				text: "NotarioPH's Electronic Facility Provider Certification is intended to confirm that the applicant has completed the applicable NotarioPH enrollment/orientation requirements and is enrolled with NotarioPH as an ENP user.",
			},
			{
				type: "h",
				text: "Expected NotarioPH processing time",
			},
			{
				type: "note",
				text: "[INSERT NOTARIOPH APPROVED PROCESSING TIME]",
			},
			{
				type: "p",
				text: "For example:",
			},
			{
				type: "ul",
				items: [
					"Standard processing: Within [X] business days after NotarioPH receives the applicant's complete requirements.",
					"Applications with incomplete, inconsistent, or unverifiable information may require additional processing time.",
				],
			},
			{
				type: "h",
				text: "Important distinction",
			},
			{
				type: "p",
				text: "The NotarioPH certification timeline is separate from the Supreme Court's ENP commissioning timeline.",
			},
			{
				type: "p",
				text: "NotarioPH cannot guarantee the time required by the Supreme Court to review, hear, approve, or issue an Electronic Notarial Commission.",
			},
			{
				type: "p",
				text: "The Supreme Court's published ENP process includes account registration, submission of the eNotary application and documents, processing, posting of notice, virtual summary hearing/opposition, action on the application, and issuance of the commission if approved.",
			},
		],
	},
	{
		category: "Fees",
		question:
			"What are the NotarioPH enrollment, onboarding, subscription, certification, and other fees?",
		blocks: [
			{
				type: "p",
				text: "NotarioPH's fees depend on the applicable ENP subscription and service package.",
			},
			{
				type: "h",
				text: "Current NotarioPH ENP Fees",
			},
			{
				type: "table",
				headers: ["Fee", "Current Charge"],
				rows: [
					["NotarioPH ENP Enrollment", "[₱____]"],
					["ENP Onboarding/Orientation", "[₱____]"],
					["Electronic Facility Provider Certification", "[₱____]"],
					["Monthly Subscription", "[₱____]"],
					["Annual Subscription", "[₱____]"],
					["ENP Account Activation", "[₱____]"],
					["Training/Certification", "[₱____]"],
					["Other applicable fees", "See current Schedule of Fees"],
				],
			},
			{
				type: "note",
				text: "NotarioPH should publish one authoritative Schedule of Fees and indicate whether each amount is VAT-inclusive or VAT-exclusive.",
			},
		],
	},
	{
		category: "Fees",
		question: "Is NotarioPH's advertised FREE onboarding offer still available?",
		blocks: [
			{
				type: "p",
				text: "Yes, subject to the current promotional terms.",
			},
			{
				type: "p",
				text: "NotarioPH currently offers FREE ENP onboarding for qualified applicant-ENPs during the applicable promotional period.",
			},
			{
				type: "p",
				text: "The free onboarding offer covers:",
			},
			{
				type: "ul",
				items: [
					"NotarioPH account registration;",
					"Initial ENP profile setup;",
					"Platform orientation;",
					"Basic system demonstration;",
					"Initial onboarding assistance; and",
					"Electronic Facility Provider Certification, subject to completion of NotarioPH's applicable requirements.",
				],
			},
			{
				type: "p",
				text: "The free offer does not automatically include third-party services, Supreme Court fees, digital certificates, transaction fees, payment-processing charges, or other services specifically identified as chargeable under NotarioPH's Schedule of Fees.",
			},
			{
				type: "ul",
				items: ["Promotion period: [INSERT DATE]", "Eligibility: [INSERT ELIGIBILITY CONDITIONS]"],
			},
			{
				type: "note",
				text: 'NotarioPH should not leave "FREE onboarding" on the website unless the offer is actually still valid. If the free offer has expired, use: The previously advertised free onboarding offer has concluded. Current enrollment and onboarding fees are provided in NotarioPH\'s current Schedule of Fees.',
			},
		],
	},
	{
		category: "Fees",
		question: "How much does NotarioPH charge per electronic notarial transaction?",
		blocks: [
			{
				type: "p",
				text: "NotarioPH may apply a transaction fee depending on the ENP's subscription package and the services used.",
			},
			{
				type: "h",
				text: "Current Transaction Fee Schedule",
			},
			{
				type: "table",
				headers: ["Service", "NotarioPH Fee"],
				rows: [
					["Electronic notarization transaction", "[₱____]"],
					["Electronic identity verification / e-KYC", "[₱____]"],
					["Digital signature", "[₱____]"],
					["Electronic notarial seal", "[₱____]"],
					["Videoconferencing", "[₱____]"],
					["Audiovisual recording", "[₱____]"],
					["Payment processing", "[₱____ / %]"],
					["Document storage", "[₱____]"],
					["Additional storage", "[₱____]"],
					["Additional participants/witnesses", "[₱____]"],
					["Document retrieval/export", "[₱____]"],
					["Other platform services", "See Schedule of Fees"],
				],
			},
			{
				type: "h",
				text: "Recommended NotarioPH pricing principle",
			},
			{
				type: "p",
				text: "For transparency, the user should see the complete transaction cost before proceeding with notarization.",
			},
			{
				type: "p",
				text: "For example:",
			},
			{
				type: "note",
				text: "Estimated Total: ₱XXX.XX — Includes electronic identity verification, secure videoconference, electronic notarization, electronic signature/seal and applicable platform services.",
			},
			{
				type: "p",
				text: "This will significantly reduce disputes between ENPs, principals and NotarioPH.",
			},
		],
	},
	{
		category: "Fees",
		question: "Who pays the NotarioPH fees—the ENP or the client?",
		blocks: [
			{
				type: "p",
				text: "NotarioPH can support either an ENP-paid or client-paid model, depending on the applicable subscription and transaction configuration.",
			},
			{
				type: "h",
				text: "ENP-paid model",
			},
			{
				type: "p",
				text: "The ENP maintains a NotarioPH subscription or account balance and the applicable platform fees are charged to the ENP.",
			},
			{
				type: "h",
				text: "Client-paid model",
			},
			{
				type: "p",
				text: "The principal/client pays the applicable NotarioPH platform and transaction charges directly through NotarioPH.",
			},
			{
				type: "h",
				text: "Recommended NotarioPH approach",
			},
			{
				type: "p",
				text: "NotarioPH should clearly distinguish:",
			},
			{
				type: "ol",
				items: [
					"NotarioPH Platform Fees — Fees charged for use of the electronic notarization platform and related technology services.",
					"ENP Professional/Notarial Fees — Fees determined by the ENP for the professional notarial service.",
					"Third-Party Fees — Any fees associated with external payment gateways, identity verification services, digital certificates, or other third-party services.",
				],
			},
			{
				type: "p",
				text: "The checkout page should clearly identify which party receives each fee.",
			},
		],
	},
	{
		category: "Fees",
		question:
			"Does NotarioPH require a minimum subscription period or minimum number of transactions?",
		blocks: [
			{
				type: "h",
				text: "Recommended NotarioPH policy",
			},
			{
				type: "p",
				text: "No minimum transaction commitment.",
			},
			{
				type: "p",
				text: "Applicant-ENPs and commissioned ENPs may use NotarioPH based on the subscription plan they select, subject to the applicable terms and conditions.",
			},
			{
				type: "ul",
				items: [
					"Minimum subscription period: [None / INSERT PERIOD]",
					"Minimum transactions: [None / INSERT NUMBER]",
					"Early cancellation fee: [None / INSERT AMOUNT]",
				],
			},
			{
				type: "p",
				text: "If NotarioPH offers monthly and annual plans, the terms should clearly state whether annual subscriptions are refundable or cancellable.",
			},
		],
	},
	{
		category: "Account",
		question: "What is included in the NotarioPH ENP account?",
		blocks: [
			{
				type: "p",
				text: "A NotarioPH ENP account is designed to provide the technology and administrative tools necessary to conduct electronic notarization through an accredited ENF.",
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
				text: "NotarioPH provides functionality for maintaining the ENP's Electronic Notarial Book, subject to the applicable Supreme Court requirements.",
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
				text: "NotarioPH supports the applicable electronic notarization workflow, including remote electronic notarization where permitted.",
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
				text: "NotarioPH may provide:",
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
				text: "NotarioPH maintains transaction-related records necessary to establish the sequence and integrity of the electronic notarization process.",
			},
			{
				type: "h",
				text: "Document Storage",
			},
			{
				type: "p",
				text: "NotarioPH provides secure storage of electronic notarization records according to the applicable service plan and retention requirements.",
			},
			{
				type: "h",
				text: "Reporting and Compliance",
			},
			{
				type: "p",
				text: "NotarioPH is designed to support ENP compliance and applicable reporting requirements.",
			},
			{
				type: "p",
				text: "The Supreme Court's current FAQ states that, before the Supreme Court Central Notarial Database becomes operational, ENPs have monthly reporting obligations involving certified electronic copies of the Electronic Notarial Book and corresponding notarized documents. Once the Central Notarial Database becomes operational, transmission from the ENF is expected to become automatic.",
			},
		],
	},
	{
		category: "Account",
		question: "What happens if I want to leave NotarioPH and transfer my records to another ENF?",
		blocks: [
			{
				type: "p",
				text: "An ENP may discontinue use of NotarioPH subject to the applicable NotarioPH Terms and Conditions.",
			},
			{
				type: "p",
				text: "NotarioPH's record-transfer process should provide for the secure export or transfer of records that the ENP is legally entitled or required to retain.",
			},
			{
				type: "h",
				text: "Recommended NotarioPH exit process",
			},
			{
				type: "ol",
				items: [
					"ENP submits a record-transfer request.",
					"NotarioPH verifies the ENP's identity and authority.",
					"NotarioPH identifies the records covered by the request.",
					"Records are exported in an appropriate electronic format.",
					"NotarioPH provides the records securely to the ENP or authorized recipient.",
				],
			},
			{
				type: "p",
				text: "NotarioPH maintains records only for the period required by law, regulation, contractual obligations, or its applicable retention policy.",
			},
			{
				type: "p",
				text: "NotarioPH should not represent that all records can simply be deleted upon cancellation, because ENPs have continuing record-retention obligations.",
			},
			{
				type: "p",
				text: "The Supreme Court states that ENPs must retain copies of electronically notarized documents for the duration of their commission unless a court orders a longer retention period, and must retain a duplicate copy of the Electronic Notarial Book until expiration of the commission.",
			},
		],
	},
	{
		category: "Policies",
		question: "What are NotarioPH's Terms and Conditions and Privacy Policy?",
		blocks: [
			{
				type: "p",
				text: "Before completing enrollment, applicant-ENPs should be provided with access to:",
			},
			{
				type: "ul",
				items: [
					"NotarioPH Terms and Conditions;",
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
				text: "NotarioPH should ensure that these documents are readily accessible from the ENP dashboard and website.",
			},
		],
	},
	{
		category: "Account",
		question: "What is NotarioPH's service-level commitment?",
		blocks: [
			{
				type: "p",
				text: "NotarioPH's applicable service-level commitments are stated in its Service-Level Agreement (SLA) or Terms and Conditions.",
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
				text: "Current NotarioPH SLA",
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
		question: "Does NotarioPH provide an orientation or demonstration for applicant-ENPs?",
		blocks: [
			{
				type: "p",
				text: "Yes.",
			},
			{
				type: "p",
				text: "NotarioPH should offer applicant-ENPs an orientation covering:",
			},
			{
				type: "h",
				text: "1. NotarioPH Platform",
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
		question: "Can I request a NotarioPH trial account?",
		blocks: [
			{
				type: "h",
				text: "Recommended policy",
			},
			{
				type: "p",
				text: "Yes. NotarioPH may provide applicant-ENPs with a demo, sandbox, or limited trial account, subject to availability and the applicable terms.",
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
				text: "Trial accounts are for demonstration/testing purposes and should not be represented as authorization to perform actual electronic notarial acts unless the lawyer has been duly commissioned and the applicable NotarioPH account has been activated for production use.",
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
		question: "Can I use NotarioPH if I am already commissioned as a traditional Notary Public?",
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
		category: "Policies",
		question: "Can I use another ENF while I am enrolled with NotarioPH?",
		blocks: [
			{
				type: "p",
				text: "The Supreme Court's FAQ states that ENPs can use different ENFs.",
			},
			{
				type: "p",
				text: "NotarioPH's applicable Terms and Conditions should govern any NotarioPH-specific subscription, exclusivity, pricing, or account restrictions.",
			},
			{
				type: "p",
				text: "NotarioPH does not claim to restrict an ENP's use of other Supreme Court-accredited ENFs except where an applicable contractual arrangement expressly provides otherwise.",
			},
		],
	},
	{
		category: "Commission",
		question: "Can NotarioPH guarantee that my ENP application will be approved?",
		blocks: [
			{
				type: "p",
				text: "No.",
			},
			{
				type: "p",
				text: "NotarioPH can assist an applicant in completing the applicable NotarioPH onboarding and obtaining the Electronic Facility Provider Certification required for the ENP application.",
			},
			{
				type: "p",
				text: "However, the Supreme Court—not NotarioPH—determines whether an applicant is granted an Electronic Notarial Commission.",
			},
			{
				type: "p",
				text: "NotarioPH therefore cannot guarantee:",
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
				text: "NotarioPH may assist the applicant with the NotarioPH-related portion of this checklist but does not replace the Supreme Court's application process.",
			},
		],
	},
	{
		category: "Enrollment",
		question: "What documents will NotarioPH provide to me?",
		blocks: [
			{
				type: "p",
				text: "Upon successful enrollment, NotarioPH should provide or make available, as applicable:",
			},
			{
				type: "h",
				text: "ENP Enrollment Documents",
			},
			{
				type: "ul",
				items: [
					"NotarioPH ENP Enrollment Agreement",
					"Electronic Facility Provider Certification",
					"NotarioPH Terms and Conditions",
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
				text: "Where applicable, NotarioPH may also provide certificates confirming completion of required platform orientation or training.",
			},
		],
	},
	{
		category: "Policies",
		question: "Where can I get the current NotarioPH enrollment agreement and fee schedule?",
		blocks: [
			{
				type: "p",
				text: "Applicant-ENPs may request the latest versions of the following:",
			},
			{
				type: "ol",
				items: [
					"NotarioPH ENP Enrollment Agreement",
					"NotarioPH Schedule of Fees",
					"NotarioPH Terms and Conditions",
					"NotarioPH Privacy Policy",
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
