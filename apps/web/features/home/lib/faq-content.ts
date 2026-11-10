import { brand, isNotarioPh } from "@/core/brand/brand"

export const faqCategories = [
	"General Information",
	"Electronic Notarization",
	"Legal Compliance",
	"Pricing",
	"For Electronic Notaries Public (ENPs)",
	"For Enterprises",
] as const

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
	// General Information
	{
		category: "General Information",
		question: `What is ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: `${brand.name} is a digital trust network connecting consumers, businesses, institutions, and commissioned Electronic Notaries Public through ${brand.shortName}’s secure Electronic Notarization Facility. We combine trusted professionals and secure technology to enable simple, accessible, and verifiable notarization.`,
			},
		],
	},
	{
		category: "General Information",
		question: `Who can use ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: `${brand.name} is designed for individuals, businesses, organizations, and participating Electronic Notaries Public (ENPs), providing a secure and convenient network for trusted electronic notarization.`,
			},
		],
	},
	{
		category: "General Information",
		question: `Do I need an account to use ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: "Yes. Creating an account is required to submit notarization requests, securely upload documents, manage appointments, complete identity verification, and access your notarized documents anytime.",
			},
		],
	},
	{
		category: "General Information",
		question: `Is creating a ${brand.name} account free?`,
		blocks: [
			{
				type: "p",
				text: `Yes. Creating and activating your ${brand.name} account is free. You only pay when you use paid notarial services, with fees clearly quoted by the Electronic Notaries Public (ENP) before you proceed.`,
			},
		],
	},
	{
		category: "General Information",
		question: "How do I create and verify my account?",
		blocks: [
			{
				type: "p",
				text: `Create your ${brand.name} account using your basic information. Verify your email or contact details, then complete the required identity verification (KYC) to securely access electronic notarization services.`,
			},
		],
	},
	{
		category: "General Information",
		question: `What devices can I use to access ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: `Access ${brand.name} anytime, anywhere from your desktop, laptop, tablet, or smartphone. Enjoy a seamless and secure notarization experience across all your devices.`,
			},
		],
	},
	{
		category: "General Information",
		question: `Is ${brand.name} available 24/7?`,
		blocks: [
			{
				type: "p",
				text: isNotarioPh
					? `Yes. ${brand.shortName} is available 24×7×365 for private and retail clients, so you can start a notarization request whenever it is convenient. A live session is then scheduled with an available participating ENP.`
					: `Yes. ${brand.name} is available anytime, anywhere, so you can start your notarization request whenever it’s convenient for you. Your notarization session will then be scheduled with an available participating ENP.`,
			},
		],
	},

	// Electronic Notarization
	{
		category: "Electronic Notarization",
		question: "What is electronic notarization or eNotarization?",
		blocks: [
			{
				type: "p",
				text: "Electronic notarization is the performance of a notarial act such as an acknowledgment, affirmation or oath, jurat, or signature witnessing by a commissioned Electronic Notary Public (ENP) using an accredited Electronic Notarization Facility (ENF) and electronic documents.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "How does eNotarization work?",
		blocks: [
			{
				type: "ol",
				items: [
					"Click Book an ENP and select the schedule you would like to have the notarization done",
					"Create a Free account if you are new to the platform. You can message the ENP directly regarding your document needing notarization.",
					"Upload a document. Fill out the required information and choose remote or in-person electronic notarization. Make sure you are in the Philippines for notarization.",
					"Pay and join the notarization session you scheduled. Sign and get your document notarized.",
				],
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "What types of electronic notarial acts are covered by the Rules on eNotarization?",
		blocks: [
			{
				type: "p",
				text: "The Rules on eNotarization cover four types of electronic notarial acts:",
			},
			{
				type: "ol",
				items: [
					"Acknowledgment by Electronic Means",
					"Affirmation or Oath by Electronic Means",
					"Jurat by Electronic Means",
					"Signature Witnessing by Electronic Means",
				],
			},
			{
				type: "note",
				text: "Notarial wills and deposition-taking are excluded from the scope of eNotarization.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "What is the difference between IEN and REN?",
		blocks: [
			{
				type: "p",
				text: "IEN (In-Person Electronic Notarization) is performed when all required participants are physically present before the Electronic Notary Public (ENP), while the documents, signatures, and notarial act are completed electronically through the Electronic Notarization Facility (ENF).",
			},
			{
				type: "p",
				text: "REN (Remote Electronic Notarization) allows eligible notarization sessions to be conducted remotely through a secure ENF, enabling participants to connect with an ENP from anywhere within the Philippines, subject to the requirements of the Rules on eNotarization. International use may be supported where permitted by applicable laws and regulations.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: `How do I get a document notarized through ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: `Create or log in to your ${brand.name} account, upload your document, and choose In-Person Electronic Notarization (IEN) or Remote Electronic Notarization (REN). Submit your request, complete the required identity verification and payment, and your selected or assigned Electronic Notary Public (ENP) will review your documents and guide you through the notarization process.`,
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "What documents can be electronically notarized?",
		blocks: [
			{
				type: "p",
				text: "The Rules on eNotarization recognize electronic documents in Portable Document Format (PDF) or Portable Document Format for Archival (PDF/A). These may include documents created electronically or scanned copies of paper documents, provided they meet the applicable requirements for electronic notarization.",
			},
			{
				type: "p",
				text: "However, notarial wills and depositions are expressly excluded from eNotarization. Even if they are submitted in PDF or PDF/A format, they cannot be the subject of electronic notarial acts under the Rules on eNotarization.",
			},
			{
				type: "p",
				text: "Notarial wills, depositions, and paper documents or instruments continue to be governed by A.M. No. 02-8-13, or the 2004 Rules on Notarial Practice.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "Do I need to be physically present for eNotarization?",
		blocks: [
			{
				type: "p",
				text: "Not necessarily. eNotarization may be completed through either In-Person Electronic Notarization (IEN), Remote Electronic Notarization (REN), or a combination of both, depending on the applicable requirements.",
			},
			{
				type: "p",
				text: "IEN is performed when the principal and any required witnesses are physically present before the Electronic Notary Public (ENP), while the electronic documents, signatures, and notarial act are processed through the Electronic Notarization Facility (ENF).",
			},
			{
				type: "p",
				text: "REN allows the principal and any required witnesses to appear before the ENP through secure videoconferencing using the ENF, subject to the requirements of the Rules on eNotarization.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "When is IEN, REN, or a combination of both appropriate?",
		blocks: [
			{
				type: "p",
				text: "REN (Remote Electronic Notarization) is appropriate when the principal and any required witnesses cannot physically appear before the ENP. They appear remotely through the ENF’s secure videoconferencing facility and may participate in the same notarial transaction, subject to the requirements of the Rules on eNotarization.",
			},
			{
				type: "p",
				text: "IEN (In-Person Electronic Notarization) is appropriate when the principal and any required witnesses can physically appear before the ENP. The participants appear in person, while the electronic document, signatures, and notarial act are completed through the ENF.",
			},
			{
				type: "p",
				text: "A combination of REN and IEN may be used when some participants can appear physically before the ENP while others participate remotely, subject to the applicable requirements.",
			},
			{
				type: "h",
				text: "In simple terms",
			},
			{
				type: "ul",
				items: [
					"REN = appear remotely",
					"IEN = appear in person",
					"REN + IEN = participants may appear through a combination of remote and in-person participation",
				],
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "Can witnesses join the notarization session remotely?",
		blocks: [
			{
				type: "p",
				text: "Yes. Witnesses may participate remotely in an REN session, complete the required identity verification, and electronically sign the document, subject to the Rules on eNotarization and the ENP’s requirements.",
			},
			{
				type: "p",
				text: `Each witness must have their own ${brand.name} account. Witnesses cannot use the principal’s account or share the principal’s device for the same videoconference session. This is because the ENF must independently verify the identity and credentials of every participant before the notarial act is performed.`,
			},
			{
				type: "p",
				text: "This separate-account requirement helps protect the identity of each participant and maintain the integrity, security, and auditability of the electronic notarial transaction.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: `Can a witness use the principal’s ${brand.name} account or device?`,
		blocks: [
			{
				type: "p",
				text: "No. Witnesses must also create and use their own accounts because the identity and credentials of each participant are verified by the ENF prior to the performance of the notarial act. This procedure ensures the integrity of the notarial transaction.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "How long does eNotarization take?",
		blocks: [
			{
				type: "p",
				text: "Processing time depends on the type of document, completeness of your submission, required verification, and ENP availability. Once all requirements are complete, many straightforward notarization transactions can be completed in as little as five (5) minutes.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "Can I reschedule my notarization session?",
		blocks: [
			{
				type: "p",
				text: `Yes. You may request to reschedule your notarization session through ${brand.name}, subject to the availability of your selected ENP and applicable scheduling or rescheduling policies.`,
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: "Can I notarize documents from outside the Philippines?",
		blocks: [
			{
				type: "p",
				text: "Yes. Electronic Notaries Public (ENPs) may perform Remote Electronic Notarization (REN) for principals located outside the Philippines, but only under specific conditions. At the time of the electronic notarial act:",
			},
			{
				type: "ul",
				items: [
					"The principal must be physically present within a Philippine embassy, consular office, or the office of a Philippine Honorary Consul; and",
					"A designated officer of the Philippine foreign service post must confirm the principal’s presence.",
				],
			},
			{
				type: "note",
				text: "Important: This limited cross-border REN arrangement is subject to the laws, regulations, and practical restrictions of the country where the principal is located and may not be available in all jurisdictions.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question:
			"Do I have to be in the same locality as the ENP to have my documents electronically notarized?",
		blocks: [
			{
				type: "p",
				text: "No. You do not need to be in the same locality as the ENP. Under the Rules on eNotarization, an ENP may perform Remote Electronic Notarization (REN) for eligible principals located anywhere in the Philippines, subject to the applicable requirements of the Rules.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question:
			"Can I scan a paper document with wet signatures and upload it to the ENF in PDF format for electronic notarization?",
		blocks: [
			{
				type: "p",
				text: "Yes. Scanned copies of paper documents bearing wet-ink signatures may be treated as electronic documents for purposes of the Rules on eNotarization.",
			},
			{
				type: "p",
				text: "However, pre-signed electronic documents are permitted only for certain notarial acts, such as acknowledgment, affirmation, or oath, and remain subject to the applicable requirements of the Rules and the ENP.",
			},
		],
	},
	{
		category: "Electronic Notarization",
		question: `Can I upload multiple documents or use batch eNotarization with ${brand.name}?`,
		blocks: [
			{
				type: "p",
				text: "Yes. You can upload multiple eligible documents and process them in a single Remote (REN) or In-Person Electronic Notarization (IEN) session, with a combined upload limit of 25 MB.",
			},
			{
				type: "p",
				text: "Need more capacity? You can add another 25 MB for an additional fee, allowing you to process larger document sets efficiently in one notarization session.",
			},
		],
	},

	// Legal Compliance
	{
		category: "Legal Compliance",
		question: "Are electronically notarized documents legally acceptable and recognized?",
		blocks: [
			{
				type: "p",
				text: "Yes. Under the Supreme Court Rules on eNotarization, a notarial act performed in accordance with the Rules has the same validity, force, and effect as a notarial act performed under the 2004 Rules on Notarial Practice.",
			},
			{
				type: "p",
				text: "Accordingly, an electronically notarized document may be relied upon to the same extent as a traditionally notarized document, provided that all applicable legal requirements are satisfied and the notarial act is properly performed by a duly commissioned Electronic Notary Public (ENP).",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: `How does ${brand.name} verify my identity?`,
		blocks: [
			{
				type: "p",
				text: `${brand.name} uses KYC, document verification, liveness detection, and other security controls to support the identity-verification process. However, technology is not the final authority. The ENP is.`,
			},
			{
				type: "p",
				text: "At the heart of every IEN and REN transaction is a duly commissioned Electronic Notary Public (ENP) who remains responsible for the proper performance of the notarial act. AI and automated verification tools assist the ENP by helping validate identity, documents, and transaction integrity, while professional human judgment remains essential.",
			},
			{
				type: "p",
				text: `${brand.name} combines trusted professionals with secure technology to create a scalable model of decentralized digital trust enabling people and organizations to verify, transact, and notarize securely and confidently in the digital economy.`,
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "What is KYC and liveness verification?",
		blocks: [
			{
				type: "p",
				text: "KYC (Know Your Customer) verifies your identity by collecting required personal information and valid identification documents.",
			},
			{
				type: "p",
				text: "Liveness verification helps confirm that you are a real, live person and that you match the identity being verified, helping protect against impersonation, fraud, and spoofing attempts.",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "How are my documents and personal information protected?",
		blocks: [
			{
				type: "p",
				text: `${brand.name} uses encryption, secure access controls, identity verification, audit trails, and other security safeguards designed to protect your documents and personal information throughout the notarization process.`,
			},
			{
				type: "p",
				text: "Our security measures are designed to support compliance with applicable data privacy, information security, and electronic notarization requirements, helping keep your information secure, confidential, and traceable.",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "Are notarized documents tamper-evident?",
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} uses digital notarial seals and tamper-evident records, including blockchain-based security controls, to help protect the integrity, authenticity, and traceability of electronically notarized documents.`,
			},
			{
				type: "p",
				text: "These technologies provide an additional layer of trust and help make unauthorized alteration or tampering detectable and auditable throughout the document lifecycle.",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "Can I verify the authenticity of a notarized document?",
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} provides secure mechanisms to verify electronically notarized documents and their associated notarial records, subject to the applicable verification process.`,
			},
			{
				type: "p",
				text: `To verify a ${brand.name}–notarized document, simply scan its QR code to access the available verification information and confirm its authenticity and integrity.`,
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "How long are documents and session recordings stored?",
		blocks: [
			{
				type: "p",
				text: `Completed notarized documents and live session recordings are securely stored and accessible through your ${brand.name} account for up to 90 days under the standard retention period.`,
			},
			{
				type: "p",
				text: `Extended storage may be available for an additional fee, subject to ${brand.shortName}’s applicable policies, legal requirements, and retention rules.`,
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "Is the performance of an electronic notarial act required to be recorded?",
		blocks: [
			{
				type: "p",
				text: "No. AV recording is not automatic. The creation and retention of an audiovisual (AV) recording is at the discretion and for the benefit of the principal. If you want your REN session recorded, you must request the recording before the electronic notarial act begins.",
			},
			{
				type: "p",
				text: "If requested, the AV recording may be created and made available for download, subject to applicable retention policies, fees, and legal requirements. The process is similar to recording and downloading a session using a standard videoconferencing platform.",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: "How will the ENP know the location of the parties to REN?",
		blocks: [
			{
				type: "p",
				text: `${brand.name} uses geolocation and other security controls to verify a participant’s location during an electronic notarization session. The platform is designed to detect and restrict the use of VPNs or similar technologies intended to mask or alter the user’s actual location, in accordance with the Rules on eNotarization.`,
			},
			{
				type: "p",
				text: "The ENP may also require participants to pan or move their camera during the session to help visually confirm their physical surroundings and location.",
			},
			{
				type: "p",
				text: "These measures work together to strengthen location verification, transaction integrity, and compliance with the applicable eNotarization requirements.",
			},
		],
	},

	// Pricing
	{
		category: "Pricing",
		question: "How much does Electronic Notarization cost?",
		blocks: [
			{
				type: "p",
				text: "The starting platform fee is PHP 100 (2 Qredits) for the live session and the first signer. 1 Qredit = PHP 50, and Qredit prices are exclusive of VAT, which is added on top. Each additional new signer costs 1 Qredit. Consultations cost 1 Qredit per 30 minutes. The ENP’s or lawyer’s professional fee is separate and varies.",
			},
			{
				type: "p",
				text: "The total applicable cost will be clearly displayed for your review before you confirm the notarization request, so you know the fees in advance.",
			},
		],
	},
	{
		category: "Pricing",
		question: "Are there additional fees for IEN or REN?",
		blocks: [
			{
				type: "p",
				text: "IEN and REN sessions are priced at the same standard notarization rate, although fees may vary depending on the applicable ENP and type of notarial act.",
			},
			{
				type: "p",
				text: "Additional services may incur separate fees, such as:",
			},
			{
				type: "ul",
				items: [
					"REN session recording – ₱50 for a secure audiovisual recording kept available online for 90 days",
					"Additional document upload capacity – 1 Qredit (₱50) for an additional 25 MB beyond the standard limit",
					"Extended document access – ₱50 to extend online access to a completed notarized document for up to one year per document",
				],
			},
			{
				type: "p",
				text: "All applicable fees will be clearly disclosed before you confirm the transaction, so you can review the total cost in advance.",
			},
		],
	},
	{
		category: "Pricing",
		question: "How do I pay for a notarization session?",
		blocks: [
			{
				type: "p",
				text: `Payments can be made through the available cash and online payment options provided by ${brand.name}. For Electronic Notaries Public (ENPs) using designated payment facilities, applicable payments may be credited directly to the ENP’s account, subject to the terms, conditions, and processing requirements of the applicable payment provider.`,
			},
			{
				type: "p",
				text: "All applicable fees and charges will be clearly presented before the transaction is confirmed.",
			},
		],
	},
	{
		category: "Pricing",
		question: "What is the cancellation, rescheduling, and refund policy?",
		blocks: [
			{
				type: "p",
				text: `Refund eligibility depends on the reason for cancellation, transaction status, applicable ENP policies, and ${brand.name}’s prevailing terms and conditions. Any approved refund will be processed in accordance with the applicable refund policy.`,
			},
			{
				type: "h",
				text: "Cancellation during an ongoing notarization session",
			},
			{
				type: "p",
				text: "When a client cancels, the platform fee and EDST are non-refundable. Any refund of the notarial act fee is between the client and the ENP. The platform does not decide or issue that refund. A client cancellation does not debit a Qredit and does not return the payment as wallet credit.",
			},
			{
				type: "h",
				text: "Rescheduling",
			},
			{
				type: "ul",
				items: [
					"Before payment, rescheduling has no charge. After payment, choosing a new time costs PHP 50, and 1 Qredit is debited from the ENP or lawyer. That Qredit is non-refundable.",
					"An ENP who will continue with the client should reschedule instead of cancelling the transaction.",
				],
			},
			{
				type: "h",
				text: "No-show",
			},
			{
				type: "p",
				text: "If the client/signatory fails to appear or participate during the scheduled notarization session, the ENP may cancel as a client no-show. A no-show does not debit a Qredit. The platform fee and EDST are non-refundable. Any refund of the notarial act fee is between the client and the ENP.",
			},
			{
				type: "p",
				text: `All applicable fees and refund conditions will be disclosed in accordance with ${brand.name}’s prevailing policies and terms.`,
			},
		],
	},

	// For Electronic Notaries Public (ENPs)
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: `How do I become a ${brand.name} Partner ENP?`,
		blocks: [
			{
				type: "p",
				text: `Getting started is simple. Create your ${brand.name} account, complete the required business information, and upload the legal and supporting documents required for ENP registration.`,
			},
			{
				type: "p",
				text: isNotarioPh
					? "Once your application is submitted, our team reviews your requirements and emails the application status and confirmation. ENP partner onboarding can proceed right away once the requirements are complete."
					: "Once your application is submitted, our team will review your requirements and send you an email with the application status and confirmation. The review and confirmation process typically takes up to three (3) business days, subject to the completeness and verification of your submitted documents.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "How does an ENP receive notarization requests?",
		blocks: [
			{
				type: "p",
				text: `Participating Electronic Notaries Public (ENPs) can receive notarization requests from clients through the ${brand.name} platform. Requests may be matched or assigned based on the ENP’s profile, availability, service coverage, and applicable booking procedures.`,
			},
			{
				type: "p",
				text: "ENPs can manage their availability and accept eligible requests through the platform, helping clients connect with the right notarial professional efficiently and securely.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "Can I set my own schedule and availability?",
		blocks: [
			{
				type: "p",
				text: `Yes. ENPs can manage their availability and schedules through ${brand.name}, allowing them to accept notarization requests based on their preferred working hours, availability, and capacity.`,
			},
			{
				type: "p",
				text: "This gives ENPs greater flexibility and control while helping clients connect with an available ENP at a convenient time.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "Can I reschedule a notarization session?",
		blocks: [
			{
				type: "p",
				text: `Yes. ENPs may coordinate with clients and reschedule notarization sessions through ${brand.name}, subject to client communication, ENP availability, and applicable scheduling policies.`,
			},
			{
				type: "p",
				text: "If an ENP initiates or requests rescheduling during an ongoing electronic notarization session, a 1 Qredit rescheduling fee will apply.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "How do ENPs receive payments?",
		blocks: [
			{
				type: "p",
				text: `ENPs can receive applicable payments through their preferred designated payment facility. ${brand.name} provides participating ENPs with available payment options and facilitates the application and account-linking process.`,
			},
			{
				type: "p",
				text: "ENPs may select a payment facility, complete the required partner application, and link their bank or eligible payment account, subject to the payment provider’s terms, fees, verification procedures, and account requirements.",
			},
			{
				type: "p",
				text: "Payments will be processed and credited in accordance with the applicable payment facility’s policies.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "What are Qredits and how are they consumed?",
		blocks: [
			{
				type: "p",
				text: `Qredits are ${brand.shortName}’s platform usage credits. 1 Qredit = PHP 50, exclusive of VAT, which is added on top. The starting platform fee is PHP 100 (2 Qredits) for a live session and the first signer. Each additional new signer costs 1 Qredit. Consultations cost 1 Qredit per 30 minutes.`,
			},
			{
				type: "p",
				text: isNotarioPh
					? "There is no subscription. Qredits are billed on a prepaid or postpaid plan. There is no minimum monthly or annual Qredits commitment."
					: "There is no subscription fee and no minimum monthly or annual Qredits commitment. ENPs purchase Qredits as needed for the notarization sessions they perform.",
			},
			{
				type: "p",
				text: `Qredits never expire and can be transferred to other lawyers or Electronic Notaries Public onboarded on ${brand.name}.`,
			},
			{
				type: "p",
				text: "Qredits consumed in a transaction are non-refundable, except where a refund is required by Philippine law.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "What happens when my ENP commission expires, is suspended, or revoked?",
		blocks: [
			{
				type: "p",
				text: `${brand.name} ENP Partner status and access to perform electronic notarization are subject to maintaining a valid and active Electronic Notary Public (ENP) commission.`,
			},
			{
				type: "p",
				text: `If an ENP’s commission expires, is suspended, cancelled, or revoked, ${brand.name} may temporarily suspend the ENP’s electronic notarization access until the commission is renewed or reinstated and all applicable requirements are satisfied.`,
			},
			{
				type: "p",
				text: "This helps ensure that electronic notarization services are performed only by duly commissioned and authorized ENPs.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "What is the jurisdiction of ENPs?",
		blocks: [
			{
				type: "p",
				text: "A duly commissioned Electronic Notary Public (ENP) may perform eligible electronic notarial acts:",
			},
			{
				type: "ul",
				items: [
					"For principals located anywhere in the Philippines, subject to the requirements of the Rules on eNotarization; and",
					"For principals located outside the Philippines, provided that, at the time of the electronic notarial act: the ENP is physically located in the Philippines; and the principal is physically present within the premises of a Philippine Embassy, Consular Office, or Office of a Philippine Honorary Consul, as applicable.",
				],
			},
			{
				type: "p",
				text: "This limited cross-border REN arrangement is subject to the Rules on eNotarization and applicable laws and regulations of the jurisdiction where the principal is located.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question:
			"Do I have to possess an existing notarial commission under the 2004 Notarial Rules before I can apply for and be issued an Electronic Notarial Commission?",
		blocks: [
			{
				type: "p",
				text: "No. Holding an existing notarial commission under the 2004 Rules on Notarial Practice is not a prerequisite for obtaining an Electronic Notarial Commission (ENP Commission).",
			},
			{
				type: "p",
				text: "Applicants must, however, meet the qualifications and requirements prescribed under the Supreme Court Rules on eNotarization for the issuance of an Electronic Notarial Commission.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question: "What steps should I take if a principal is located abroad?",
		blocks: [
			{
				type: "p",
				text: "The ENP must verify that all applicable conditions under Section 5, Rule IV of the Rules on eNotarization are satisfied before proceeding. This includes:",
			},
			{
				type: "ul",
				items: [
					"Confirming the principal’s declared location;",
					"Requesting the principal to pan or move the camera to help verify the declared location; and",
					"For principals located abroad, obtaining confirmation from a designated officer of the Philippine foreign service post that the principal is physically present within the required premises.",
				],
			},
			{
				type: "p",
				text: "If all applicable requirements are satisfied, the electronic notarial transaction may proceed. If any required condition is not met, the ENP may refuse to perform or complete the electronic notarial act.",
			},
			{
				type: "p",
				text: "Any refusal to proceed must be properly recorded in the Electronic Notarial Book, in accordance with Section 2(b), Rule VIII of the Rules on eNotarization.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question:
			"Do ENPs have the same reportorial obligation as those under the 2004 Notarial Rules?",
		blocks: [
			{
				type: "p",
				text: "Yes. During the Transitional Period from the effectivity of the Rules on eNotarization until the Supreme Court Central Notarial Database (SC-CND) is established and operational, the ENP must submit the required electronic records to the Supreme Court through the designated reporting channel.",
			},
			{
				type: "p",
				text: "The ENP must submit, within the first ten (10) days of the following month:",
			},
			{
				type: "ul",
				items: [
					"A certified electronic copy of the Electronic Notarial Book containing the month’s entries; and",
					"Copies of the corresponding electronically notarized documents.",
				],
			},
			{
				type: "note",
				text: "Example: Records for January must be submitted on or before February 10.",
			},
			{
				type: "p",
				text: "If there are no entries for the month, the ENP must instead submit a statement confirming that there were no notarial entries to report.",
			},
			{
				type: "p",
				text: "Once the SC-CND is established and operational, this manual reporting requirement will cease, as the ENF will automatically transmit the required records to the SC-CND in accordance with the Rules.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question:
			"Is the creation and retention of AV recordings of the electronic notarial act mandatory?",
		blocks: [
			{
				type: "p",
				text: "No. The creation and retention of an audiovisual (AV) recording of an electronic notarial act is at the discretion and for the benefit of the principal. An ENP is not required to create or retain an AV recording unless the principal requests one, subject to the applicable rules and requirements.",
			},
			{
				type: "p",
				text: "If an AV recording is requested, the request should be made before the electronic notarial act begins.",
			},
		],
	},
	{
		category: "For Electronic Notaries Public (ENPs)",
		question:
			"Are the ENPs required to retain copies of the notarized documents, and copies of the Electronic Notarial Book?",
		blocks: [
			{
				type: "p",
				text: "ENPs are required to retain copies of electronically notarized documents for the duration of their Electronic Notarial Commission, unless a court of competent jurisdiction orders a longer retention period.",
			},
			{
				type: "p",
				text: "ENPs must also maintain a duplicate copy of their Electronic Notarial Book for the duration of their commission.",
			},
			{
				type: "p",
				text: "These retention requirements help preserve the integrity, accessibility, and auditability of electronic notarial records in accordance with the Rules on eNotarization.",
			},
		],
	},

	// For Enterprises
	{
		category: "For Enterprises",
		question: `Can enterprises integrate ${brand.name} with their existing systems?`,
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} is designed to integrate with eligible ERP, case management, document management, and other enterprise systems through secure APIs.`,
			},
			{
				type: "p",
				text: "This enables organizations to initiate notarization requests, exchange documents and data, track transaction status, and retrieve notarized records directly within their existing workflows, reducing manual processes and creating a seamless digital notarization experience.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: `Does ${brand.name} offer API integration?`,
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} provides secure API capabilities that allow organizations to integrate electronic notarization directly into their existing systems, applications, and business workflows.`,
			},
			{
				type: "p",
				text: "This enables organizations to incorporate notarization seamlessly into their digital processes while maintaining security, traceability, and compliance with applicable requirements.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: "Can we automate our eNotarization workflows?",
		blocks: [
			{
				type: "p",
				text: `Yes. Organizations can integrate ${brand.name} into their existing systems, applications, and workflows through secure APIs. This can help automate key processes such as document submission, notarization requests, electronic signing, transaction tracking, and record management, subject to the applicable integration scope and requirements.`,
			},
			{
				type: "p",
				text: "This allows organizations to embed electronic notarization directly into their digital processes without disrupting their existing workflows.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: "Can multiple users manage eNotarization requests?",
		blocks: [
			{
				type: "p",
				text: `Yes. Business and organizational accounts can support multiple authorized users with role-based access, depending on the organization’s ${brand.name} account configuration.`,
			},
			{
				type: "p",
				text: "This allows organizations to assign appropriate access and responsibilities to team members while maintaining security, accountability, and control over notarization transactions and records.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: `Can ${brand.name} support high-volume notarization?`,
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} is designed to support scalable, high-volume electronic notarization workflows for businesses and organizations.`,
			},
			{
				type: "p",
				text: "Organizations can streamline large-volume transactions through features such as batch eNotarization, multiple document uploads, and scheduling of multiple REN sessions, helping teams process notarizations more efficiently while maintaining secure verification, tracking, and record management.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: "Can we track and audit eNotarization transactions?",
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.name} maintains verifiable notarization records, audit trails, transaction histories, and electronic notarial records to support monitoring, traceability, and audit requirements.`,
			},
			{
				type: "p",
				text: "These records help provide a clear and traceable history of each transaction, subject to applicable retention, privacy, security, and regulatory requirements.",
			},
		],
	},
	{
		category: "For Enterprises",
		question: `How can our organization become a ${brand.name} Enterprise Partner?`,
		blocks: [
			{
				type: "p",
				text: `Organizations can partner with ${brand.name} to integrate electronic notarization into their business workflows, serving clients at scale. We offer flexible partnership opportunities based on your organization’s transaction volume, integration requirements, and business objectives.`,
			},
			{
				type: "h",
				text: "Explore our partnership programs",
			},
			{
				type: "ul",
				items: [
					`${brand.name} for Business – Enterprise solutions for businesses and organizations.`,
					`${brand.name} Affiliate Partner – Grow your business by referring clients to ${brand.shortName}.`,
					`${brand.name} Referral Partner – Earn through qualified client referrals and introductions.`,
				],
			},
			{
				type: "p",
				text: "Contact us to discuss partnership opportunities, API integration, high-volume notarization, and customized solutions.",
			},
		],
	},
]
