import {
	BUSINESS_TOKEN_POLICY_TITLE,
	businessTokenPolicyBlocks,
} from "./business-token-policy-content"
import type { FaqEntry } from "./faq-content"

export const feeFaqs: FaqEntry[] = [
	{
		category: "Fees",
		question: "Does QLegal require a subscription fee?",
		blocks: [
			{
				type: "h",
				text: "Individual Accounts",
			},
			{
				type: "p",
				text: "No. QLegal does not charge a subscription fee. You only pay when you request notarization services through a QLegal ENP Partner. The applicable notarial service fee and Documentary Stamp Tax (DST), if applicable, will be included in the quotation provided by the ENP and paid directly to the ENP. QLEGAL does not perform notarization. Only the ENP performs notarization.",
			},
			{
				type: "h",
				text: "ENP Partners",
			},
			{
				type: "p",
				text: "There is also no subscription fee. However, to perform notarization transactions through QLegal, certified ENPs must purchase Quanby Tokens, a non-monetary consumption unit used to access QLegal notarization functions. One (1) Quanby Token is priced at ₱50 and is used for the functions involving notarization.",
			},
			{
				type: "p",
				text: "Once certified, ENPs may purchase Quanby Tokens directly from their QLegal dashboard through bank transfer or online payment. They may request a discount by messaging QLegal Sales in their messaging tab.",
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: "Fees depend on the organization's specific requirements, including customization, additional features, integrations, storage, and other enterprise services. QLegal will provide a custom proposal detailing the applicable fees and commercial terms before implementation.",
			},
		],
	},
	{
		category: "Fees",
		question: "Does QLegal offer free onboarding for ENPs and Business Accounts?",
		blocks: [
			{
				type: "p",
				text: "Yes. QLegal offers free onboarding for ENPs and Business Accounts, subject to the applicable terms and availability of the onboarding program.",
			},
			{
				type: "p",
				text: "This includes initial platform orientation, account setup, and guidance on using QLegal's key features and workflows.",
			},
		],
	},
	{
		category: "Fees",
		question:
			"Does QLegal provide orientation and platform demonstrations for ENPs and businesses?",
		blocks: [
			{
				type: "p",
				text: "Yes. QLegal provides platform orientation and demonstrations for ENPs, law firms, businesses, and organizations. To request an orientation or demo, simply click Book a Demo and choose your preferred date and time with the QLegal Team.",
				linkLabel: "Book a Demo",
				href: "/talk-to-sales",
			},
		],
	},
	{
		category: "Fees",
		question:
			"How much does QLegal charge per notarial transaction to the client needing notarization?",
		blocks: [
			{
				type: "p",
				text: "QLegal does not charge Individual Users a notarial service fee. QLegal operates as an Electronic Notarization Facility (ENF) and does not directly provide notarial services to individual clients.",
			},
			{
				type: "p",
				text: "The certified and commissioned Electronic Notary Public (ENP) provides the notarial service and determines the applicable notarial service fee, which is quoted and paid directly by the client to the ENP. Documentary Stamp Tax (DST), if applicable, may also apply.",
			},
			{
				type: "p",
				text: "QLegal directly transacts with ENPs, law firms, businesses, government agencies, and enterprises for its electronic notarization facility and related services.",
			},
		],
	},
	{
		category: "Fees",
		question:
			"Does QLegal require a minimum subscription period or a minimum number of transactions?",
		blocks: [
			{
				type: "p",
				text: "No. QLegal does not require a minimum transaction commitment or a minimum number of notarization transactions.",
			},
			{
				type: "h",
				text: "Individual Accounts",
			},
			{
				type: "p",
				text: "No subscription fee and no minimum transaction requirement. Pay only when you request notarization through a QLegal ENP Partner.",
			},
			{
				type: "h",
				text: "Applicant-ENPs and Commissioned ENPs",
			},
			{
				type: "p",
				text: "No subscription fee and no minimum transaction commitment. ENPs only need to maintain sufficient Quanby Tokens to perform notarization transactions through QLegal.",
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: "Commercial terms, including any applicable subscription, service, or transaction arrangements, are customized based on the organization's requirements and stated in the QLegal proposal.",
			},
			{
				type: "p",
				text: "There is no mandatory minimum transaction volume or commitment unless specifically agreed upon under a Business Account proposal or applicable commercial agreement.",
			},
		],
	},
]

export const policyFaqs: FaqEntry[] = [
	{
		category: "Policies",
		question: "What is electronic notarization?",
		blocks: [
			{
				type: "p",
				text: "Electronic notarization allows eligible electronic documents to be notarized through a secure Electronic Notarization Facility (ENF) by a commissioned Electronic Notary Public (ENP).",
			},
			{
				type: "p",
				text: "Depending on the applicable notarial act, the process may be conducted through In-Person Electronic Notarization (IEN) or Remote Electronic Notarization (REN).",
			},
			{
				type: "p",
				text: "QLegal provides the secure digital facility used to support the electronic notarization process — identity verification, document handling, electronic signing, videoconferencing for applicable remote transactions, and electronic notarial records.",
			},
		],
	},
	{
		category: "Policies",
		question: "What can be electronically notarized?",
		blocks: [
			{
				type: "p",
				text: "Under the Supreme Court Rules on Electronic Notarization, covered electronic notarial acts include:",
			},
			{
				type: "ul",
				items: [
					"Acknowledgment by Electronic Means",
					"Affirmation or Oath by Electronic Means",
					"Jurat by Electronic Means",
					"Signature Witnessing by Electronic Means",
				],
			},
			{
				type: "p",
				text: "Electronic notarization applies only to eligible electronic documents and transactions. Certain acts, including notarial wills and deposition taking, are excluded under the current Rules.",
			},
		],
	},
	{
		category: "Policies",
		question: "What is Remote Electronic Notarization (REN)?",
		blocks: [
			{
				type: "p",
				text: "Complete an eligible electronic notarial transaction remotely through secure videoconferencing with a commissioned Electronic Notary Public.",
			},
			{
				type: "p",
				text: "QLegal supports the identity verification, electronic document, signing, videoconferencing and transaction-record requirements used in applicable Remote Electronic Notarization workflows.",
			},
		],
	},
	{
		category: "Policies",
		question: "What is QLegal's cancellation and refund policy for notarization transactions?",
		blocks: [
			{
				type: "h",
				text: "Individual Client Accounts",
			},
			{
				type: "p",
				text: "QLegal does not directly charge the client for the ENP's notarial service. Cancellation, rescheduling, or refund of the notarial service fee is subject to the terms and policies established in agreement with the commissioned ENP. QLegal may assist with the transaction and platform-related concerns, but the ENP determines the applicable refund or cancellation terms for their professional service.",
			},
			{
				type: "nestedFaq",
				question: "QLegal ENP Cancellation, Rescheduling & No-Show Fee Policy",
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: "Cancellation and refund terms for QLegal services, subscriptions, tokens, storage, customization, or other enterprise services are governed by the Business Account agreement or proposal. Any applicable refund, cancellation period, or termination conditions will be clearly stated in the commercial terms before the account or service is activated.",
			},
			{
				type: "nestedFaq",
				question: BUSINESS_TOKEN_POLICY_TITLE,
			},
			{
				type: "note",
				text: "Important: Electronic Documentary Stamp purchased is non-refundable and non-cancellable once paid at checkout. Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is generally not reversible or refundable as a completed notarization service, subject to applicable Supreme Court rules and the ENP's professional obligations.",
			},
		],
	},
	{
		category: "Policies",
		question: "QLegal ENP Cancellation, Rescheduling & No-Show Fee Policy",
		nestedUnder: "What is QLegal's cancellation and refund policy for notarization transactions?",
		sectionNav: true,
		blocks: [
			{
				type: "p",
				text: "Effective Date: October 19, 2026",
			},
			{
				type: "p",
				text: "Applies To: QLegal Electronic Notary Public (ENP) Partners and their clients",
			},
			{
				type: "h",
				text: "1. Purpose",
			},
			{
				type: "p",
				text: "This policy establishes clear and transparent guidelines for the cancellation, rescheduling, and no-show of notarization appointments booked through QLegal.",
			},
			{
				type: "p",
				text: "The policy is intended to protect the time and professional services of commissioned ENPs while providing clients with reasonable flexibility to manage their appointments.",
			},
			{
				type: "h",
				text: "2. ENP-Set Notarial Fees",
			},
			{
				type: "p",
				text: "The notarial service fee is determined by the commissioned ENP and must be clearly disclosed to the client before the appointment is confirmed.",
			},
			{
				type: "p",
				text: "QLegal does not determine or collect the ENP's professional notarial service fee unless otherwise agreed under a specific QLegal service arrangement.",
			},
			{
				type: "p",
				text: "Applicable Documentary Stamp Tax (DST) and other legally required charges, if any, should be disclosed separately.",
			},
			{
				type: "h",
				text: "3. Cancellation by the Client",
			},
			{
				type: "h",
				text: "More than 24 Hours Before the Appointment",
			},
			{
				type: "p",
				text: "A client may cancel an appointment more than 24 hours before the scheduled time without a cancellation fee imposed by QLegal. Any refund of an amount already paid to the ENP will be subject to the ENP's disclosed cancellation and refund terms.",
			},
			{
				type: "h",
				text: "Within 24 Hours of the Appointment",
			},
			{
				type: "p",
				text: "For cancellations made within 24 hours but more than 2 hours before the appointment, the ENP may charge a cancellation fee of up to 10% of the quoted notarial service fee, provided that this fee was disclosed to and accepted by the client before confirmation. Documentary Stamps purchased are non-refundable as per BIR policy.",
			},
			{
				type: "h",
				text: "Less Than 2 Hours Before the Appointment",
			},
			{
				type: "p",
				text: "For cancellations made less than 2 hours before the appointment, the ENP may charge a cancellation fee of up to 20% of the quoted notarial service fee, subject to prior disclosure and client acceptance.",
			},
			{
				type: "h",
				text: "4. Rescheduling",
			},
			{
				type: "p",
				text: "Clients may request to reschedule their appointment through the QLegal platform.",
			},
			{
				type: "h",
				text: "More Than 24 Hours Before the Appointment",
			},
			{
				type: "p",
				text: "First rescheduling request: No rescheduling fee.",
			},
			{
				type: "h",
				text: "Within 24 Hours",
			},
			{
				type: "p",
				text: "A rescheduling request made within 24 hours may be subject to a ₱50 rescheduling fee, or another amount clearly disclosed by the ENP before confirmation. The fee may be waived at the ENP's discretion for reasonable circumstances.",
			},
			{
				type: "h",
				text: "Repeated Rescheduling",
			},
			{
				type: "p",
				text: "A second or subsequent rescheduling request may be subject to a reasonable administrative fee determined by the ENP and disclosed before the rescheduled appointment is confirmed.",
			},
			{
				type: "h",
				text: "5. Client No-Show",
			},
			{
				type: "p",
				text: "A client is considered a no-show if they fail to attend the scheduled appointment and do not provide reasonable notice.",
			},
			{
				type: "p",
				text: "For an ENP REN/IEN appointment, the ENP may charge a no-show fee of up to 20% of the quoted notarial service fee, provided the fee was disclosed and accepted by the client in advance.",
			},
			{
				type: "p",
				text: "If the client remains unavailable after the ENP's reasonable waiting period set at 10 minutes after the time of the scheduled appointment, the ENP may close the appointment as a no-show.",
			},
			{
				type: "h",
				text: "6. ENP Cancellation or Rescheduling",
			},
			{
				type: "p",
				text: "If the ENP must cancel or reschedule an appointment for reasons attributable to the ENP, the client should be offered:",
			},
			{
				type: "ul",
				items: [
					"Free rescheduling; or",
					"Refund of the amount paid for the affected notarial service, as applicable.",
				],
			},
			{
				type: "p",
				text: "The ENP should not charge the client a cancellation or rescheduling fee when the change is initiated by the ENP, except where otherwise justified and agreed upon.",
			},
			{
				type: "h",
				text: "7. QLegal Platform Fees",
			},
			{
				type: "p",
				text: "QLegal platform-related fees, including applicable Quanby Token consumption, are governed separately by QLegal's applicable commercial and token policies. Where a notarization transaction is cancelled before the ENP begins the notarization process, QLegal may, subject to its transaction rules, determine whether the consumed token can be restored or credited.",
			},
			{
				type: "p",
				text: "Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is considered completed and is generally not reversible or refundable through QLegal, subject to applicable law and Supreme Court rules.",
			},
			{
				type: "h",
				text: "8. Refund Processing",
			},
			{
				type: "p",
				text: "Where a refund is approved, the refund will be processed according to the applicable payment method and QLegal or ENP processing procedures.",
			},
			{
				type: "p",
				text: "Any refund of the ENP's professional notarial fee is the responsibility of the ENP, subject to the ENP's disclosed terms and applicable professional and legal requirements.",
			},
			{
				type: "h",
				text: "9. Exceptional Circumstances",
			},
			{
				type: "p",
				text: "Cancellation or rescheduling fees may be waived or adjusted for reasonable circumstances, including:",
			},
			{
				type: "ul",
				items: [
					"Emergency situations",
					"Serious illness or incapacity",
					"Natural disasters or severe weather",
					"Government-declared emergencies",
					"Significant technical or connectivity problems",
					"Other circumstances reasonably beyond the client's control",
				],
			},
			{
				type: "p",
				text: "The ENP may request reasonable supporting information where appropriate.",
			},
			{
				type: "h",
				text: "10. Transparency Requirement",
			},
			{
				type: "p",
				text: "Before a client confirms an appointment, the applicable Notarial Service Fee + Applicable Taxes/Charges + Cancellation/Rescheduling Terms must be clearly presented to the client.",
			},
			{
				type: "p",
				text: "By confirming the appointment, the client acknowledges and accepts the applicable fees and cancellation/rescheduling conditions.",
			},
			{
				type: "h",
				text: "11. Policy Authority",
			},
			{
				type: "p",
				text: "This policy governs QLegal's platform-level appointment management framework. The commissioned ENP remains responsible for the provision of the notarial service and compliance with applicable Supreme Court rules, professional obligations, and applicable laws.",
			},
			{
				type: "p",
				text: "QLegal reserves the right to update this policy when necessary to reflect changes in applicable regulations, platform functionality, or business requirements.",
			},
			{
				type: "p",
				text: "QLegal — Secure. Compliant. Connected.",
			},
		],
	},
	{
		category: "Policies",
		question: BUSINESS_TOKEN_POLICY_TITLE,
		nestedUnder: "What is QLegal's cancellation and refund policy for notarization transactions?",
		sectionNav: true,
		blocks: businessTokenPolicyBlocks,
	},
]
