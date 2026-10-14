import { brand } from "@/core/brand/brand"

import {
	BUSINESS_TOKEN_POLICY_TITLE,
	businessTokenPolicyBlocks,
} from "./business-token-policy-content"
import type { FaqEntry } from "./faq-content"

export const feeFaqs: FaqEntry[] = [
	{
		category: "Pricing",
		question: `Does ${brand.shortName} require a subscription fee?`,
		blocks: [
			{
				type: "h",
				text: "Individual Accounts",
			},
			{
				type: "p",
				text: `No. ${brand.shortName} does not charge a subscription fee. You only pay when you request notarization services through a ${brand.shortName} ENP Partner. The applicable notarial service fee and Documentary Stamp Tax (DST), if applicable, will be included in the quotation provided by the ENP and paid directly to the ENP. QLEGAL does not perform notarization. Only the ENP performs notarization.`,
			},
			{
				type: "h",
				text: "ENP Partners",
			},
			{
				type: "p",
				text: `There is also no subscription fee. However, to perform notarization transactions through ${brand.shortName}, certified ENPs must purchase Quanby Tokens (Qredits), a non-monetary consumption unit used for notarization sessions. One (1) Quanby Token is priced at ₱50. Session consumption is 1 Qredit per signer (including the ENP).`,
			},
			{
				type: "p",
				text: `Once certified, ENPs may purchase Quanby Tokens directly from their ${brand.shortName} dashboard through bank transfer or online payment. They may request a discount by messaging ${brand.shortName} Sales in their messaging tab.`,
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: `Fees depend on the organization's specific requirements, including customization, additional features, integrations, storage, and other enterprise services. ${brand.shortName} will provide a custom proposal detailing the applicable fees and commercial terms before implementation.`,
			},
		],
	},
	{
		category: "Pricing",
		question: `Does ${brand.shortName} offer free onboarding for ENPs and Business Accounts?`,
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.shortName} offers free onboarding for ENPs and Business Accounts, subject to the applicable terms and availability of the onboarding program.`,
			},
			{
				type: "p",
				text: `This includes initial platform orientation, account setup, and guidance on using ${brand.shortName}'s key features and workflows.`,
			},
		],
	},
	{
		category: "Pricing",
		question: `Does ${brand.shortName} provide orientation and platform demonstrations for ENPs and businesses?`,
		blocks: [
			{
				type: "p",
				text: `Yes. ${brand.shortName} provides platform orientation and demonstrations for ENPs, law firms, businesses, and organizations. To request an orientation or demo, simply click Book a Demo and choose your preferred date and time with the ${brand.shortName} Team.`,
				linkLabel: "Book a Demo",
				href: "/talk-to-sales",
			},
		],
	},
	{
		category: "Pricing",
		question: `How much does ${brand.shortName} charge per notarial transaction to the client needing notarization?`,
		blocks: [
			{
				type: "p",
				text: `${brand.shortName} does not charge Individual Users a notarial service fee. ${brand.shortName} operates as an Electronic Notarization Facility (ENF) and does not directly provide notarial services to individual clients.`,
			},
			{
				type: "p",
				text: "The certified and commissioned Electronic Notary Public (ENP) provides the notarial service and determines the applicable notarial service fee, which is quoted and paid directly by the client to the ENP. Documentary Stamp Tax (DST), if applicable, may also apply.",
			},
			{
				type: "p",
				text: `${brand.shortName} directly transacts with ENPs, law firms, businesses, government agencies, and enterprises for its electronic notarization facility and related services.`,
			},
		],
	},
	{
		category: "Pricing",
		question: `Does ${brand.shortName} require a minimum subscription period or a minimum number of transactions?`,
		blocks: [
			{
				type: "p",
				text: `No. ${brand.shortName} does not require a minimum transaction commitment or a minimum number of notarization transactions.`,
			},
			{
				type: "h",
				text: "Individual Accounts",
			},
			{
				type: "p",
				text: `No subscription fee and no minimum transaction requirement. Pay only when you request notarization through a ${brand.shortName} ENP Partner.`,
			},
			{
				type: "h",
				text: "Applicant-ENPs and Commissioned ENPs",
			},
			{
				type: "p",
				text: `No subscription fee and no minimum transaction commitment. ENPs only need to maintain sufficient Quanby Tokens to perform notarization transactions through ${brand.shortName}.`,
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: `Commercial terms, including any applicable subscription, service, or transaction arrangements, are customized based on the organization's requirements and stated in the ${brand.shortName} proposal.`,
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
		category: "Legal Compliance",
		question: `What is ${brand.shortName}'s cancellation and refund policy for notarization transactions?`,
		blocks: [
			{
				type: "h",
				text: "Individual Client Accounts",
			},
			{
				type: "p",
				text: `${brand.shortName} does not directly charge the client for the ENP's notarial service. Cancellation, rescheduling, or refund of the notarial service fee is subject to the terms and policies established in agreement with the commissioned ENP. ${brand.shortName} may assist with the transaction and platform-related concerns, but the ENP determines the applicable refund or cancellation terms for their professional service.`,
			},
			{
				type: "p",
				text: `For the full platform-level appointment framework, see ${brand.shortName} ENP Cancellation, Rescheduling & No-Show Fee Policy in the Policies tab.`,
			},
			{
				type: "h",
				text: "Business Accounts",
			},
			{
				type: "p",
				text: `Cancellation and refund terms for ${brand.shortName} services, subscriptions, tokens, storage, customization, or other enterprise services are governed by the Business Account agreement or proposal. Any applicable refund, cancellation period, or termination conditions will be clearly stated in the commercial terms before the account or service is activated.`,
			},
			{
				type: "p",
				text: "For token expiration, suspension, and non-refund terms applicable to Business Accounts, see the Business Token Policy in the Policies section.",
			},
			{
				type: "note",
				text: "Important: Electronic Documentary Stamp purchased is non-refundable and non-cancellable once paid at checkout. Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is generally not reversible or refundable as a completed notarization service, subject to applicable Supreme Court rules and the ENP's professional obligations.",
			},
		],
	},
	{
		category: "Legal Compliance",
		question: `${brand.shortName} ENP Cancellation, Rescheduling & No-Show Fee Policy`,
		blocks: [
			{
				type: "p",
				text: "Effective Date: October 19, 2026",
			},
			{
				type: "p",
				text: `Applies To: ${brand.shortName} Electronic Notary Public (ENP) Partners and their clients`,
			},
			{
				type: "h",
				text: "1. Purpose",
			},
			{
				type: "p",
				text: `This policy establishes clear and transparent guidelines for the cancellation, rescheduling, and no-show of notarization appointments booked through ${brand.shortName}.`,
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
				text: `${brand.shortName} does not determine or collect the ENP's professional notarial service fee unless otherwise agreed under a specific ${brand.shortName} service arrangement.`,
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
				text: `A client may cancel an appointment more than 24 hours before the scheduled time without a cancellation fee imposed by ${brand.shortName}. Any refund of an amount already paid to the ENP will be subject to the ENP's disclosed cancellation and refund terms.`,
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
				text: `Clients may request to reschedule their appointment through the ${brand.shortName} platform.`,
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
				text: "If the client remains unavailable after the ENP's reasonable waiting period set at 10 minutes after the session starts, the ENP may close the appointment as a no-show.",
			},
			{
				type: "h",
				text: "5A. Starting the Session",
			},
			{
				type: "p",
				text: "For REN and consultation video meetings, either the assigned ENP or the assigned client may open the session once the schedule window allows. After the session is open, both parties may join the LiveKit room.",
			},
			{
				type: "h",
				text: "5B. ENP No-Show",
			},
			{
				type: "p",
				text: "If the ENP does not join within 10 minutes after the session starts, the client may close the appointment as a notary no-show. Any held online payment is refunded in full to the client wallet, and no client cancellation fee applies. The client should be offered free rescheduling or a refund consistent with Section 6.",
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
				text: `7. ${brand.shortName} Platform Fees`,
			},
			{
				type: "p",
				text: `${brand.shortName} platform-related fees, including applicable Quanby Token consumption, are governed separately by ${brand.shortName}'s applicable commercial and token policies. Where a notarization transaction is cancelled before the ENP begins the notarization process, ${brand.shortName} may, subject to its transaction rules, determine whether the consumed token can be restored or credited.`,
			},
			{
				type: "p",
				text: `Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is considered completed and is generally not reversible or refundable through ${brand.shortName}, subject to applicable law and Supreme Court rules.`,
			},
			{
				type: "h",
				text: "8. Refund Processing",
			},
			{
				type: "p",
				text: `Where a refund is approved, the refund will be processed according to the applicable payment method and ${brand.shortName} or ENP processing procedures.`,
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
				text: `This policy governs ${brand.shortName}'s platform-level appointment management framework. The commissioned ENP remains responsible for the provision of the notarial service and compliance with applicable Supreme Court rules, professional obligations, and applicable laws.`,
			},
			{
				type: "p",
				text: `${brand.shortName} reserves the right to update this policy when necessary to reflect changes in applicable regulations, platform functionality, or business requirements.`,
			},
			{
				type: "p",
				text: `${brand.shortName}. Secure. Compliant. Connected.`,
			},
		],
	},
	{
		category: "Legal Compliance",
		question: BUSINESS_TOKEN_POLICY_TITLE,
		sectionNav: true,
		blocks: businessTokenPolicyBlocks,
	},
]
