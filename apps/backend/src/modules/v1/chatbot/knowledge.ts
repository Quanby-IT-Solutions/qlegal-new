import type { ChatbotSection } from "@repo/contracts"

import {
	CONTACT_QUICK_ANSWERS,
	ENP_COMMISSION_QUICK_ANSWERS,
	FAQ_ENTRIES,
	PARTNER_QUICK_ANSWERS,
} from "./faq-answers"

/**
 * Hand-authored mirror of the public marketing copy (landing page sections +
 * the /verify route). Kept separate from the frontend source files on purpose
 * — the backend can't import .tsx from apps/web. Update alongside
 * apps/web/features/home/{how-it-works,features,faq,contact,compliance,ens-commission-announcement,trusted-by}.tsx
 * and apps/web/app/(public)/verify when that copy changes.
 */
export type KnowledgeChunk = {
	id: string
	section: ChatbotSection
	heading: string
	text: string
}

export const KNOWLEDGE_CHUNKS: KnowledgeChunk[] = [
	// how-it-works
	{
		id: "how-it-works-overview",
		section: "how-it-works",
		heading: "A frictionless path to a sealed document",
		text: "QLegal's notarization workflow runs entirely in your browser, 24/7 — no office visit, no printing, no couriers.",
	},
	{
		id: "how-it-works-step-1",
		section: "how-it-works",
		heading: "Step 1: Upload your document",
		text: "Submit your file for review first, so the notary can check it before anything is scheduled.",
	},
	{
		id: "how-it-works-step-2",
		section: "how-it-works",
		heading: "Step 2: Book your appointment",
		text: "Find an Electronic Notary Public and set the details for a remote (REN) or in-person (IEN) session.",
	},
	{
		id: "how-it-works-step-3",
		section: "how-it-works",
		heading: "Step 3: Verify and sign",
		text: "Complete the identity checks, then sign your assigned fields in a live notarization session.",
	},
	{
		id: "how-it-works-step-4",
		section: "how-it-works",
		heading: "Step 4: Get your notarized file",
		text: "Download the sealed document from your workspace once the notarization workflow is complete.",
	},

	// features (solutions grid)
	{
		id: "features-overview",
		section: "features",
		heading: "Solutions for every notarization",
		text: "QLegal is one workflow from intake to sealed document — for clients, notaries, and compliance review.",
	},
	{
		id: "features-remote",
		section: "features",
		heading: "Remote notarization",
		text: "Complete a REN (remote electronic notarization) session online — no travel and no office queue, anywhere in the Philippines.",
	},
	{
		id: "features-in-person",
		section: "features",
		heading: "In-person notarization",
		text: "Run an IEN (in-person electronic notarization) session when the document or parties require a face-to-face act.",
	},
	{
		id: "features-identity",
		section: "features",
		heading: "Identity verification",
		text: "Liveness checks, 13+ government IDs, and PSA validation, aligned with BSP Circulars 1213 to 1215.",
	},
	{
		id: "features-seal",
		section: "features",
		heading: "Digital seal and audit trail",
		text: "Each file carries an accredited notarial seal and a tamper-evident trail of the session.",
	},
	{
		id: "features-register",
		section: "features",
		heading: "Notarial register",
		text: "Acts, audit details, and registry entries update as you work — no separate logbook to reconcile.",
	},
	{
		id: "features-review",
		section: "features",
		heading: "Document review",
		text: "Clients upload documents first so the notary can approve the file before anything is scheduled.",
	},

	// verify
	{
		id: "verify-overview",
		section: "verify",
		heading: "Verify a certificate",
		text: "The public verification page lets anyone check a notarized document or an Electronic Notary Public's commission without logging in or entering an internal dashboard. Look up by document code, act number, or certificate ID at /verify.",
	},

	// compliance
	{
		id: "compliance-overview",
		section: "compliance",
		heading: "Supreme Court accredited ENF",
		text: "QLegal is built for Philippine electronic notarial workflows under Supreme Court eNotary rules — identity assurance, live sessions, sealed documents, and registry-ready records. Accreditation can be verified at sc.judiciary.gov.ph.",
	},

	// contact
	{
		id: "contact-email",
		section: "contact",
		heading: "Contact by email",
		text: "For demos, support, and partnerships, email inquiries@quanbyit.com.",
	},
	{
		id: "contact-offices",
		section: "contact",
		heading: "Office locations",
		text: "QLegal (Quanby Solutions Inc.) has offices in Metro Manila (+63 917 178 1290), Quezon City (+63 917 178 1391), Legazpi (+63 52 201 1127), and Las Vegas, USA (+1 775 242 4442).",
	},
	{
		id: "contact-social",
		section: "contact",
		heading: "Social channels",
		text: "QLegal / Quanby Solutions Inc. is on YouTube (@QuanbySolutions), Facebook (Quanby Solutions Inc. and Quanby Legal), and LinkedIn (Quanby Solutions Inc.).",
	},
	...CONTACT_QUICK_ANSWERS.map(
		(entry, index): KnowledgeChunk => ({
			id: `contact-quick-${index}`,
			section: "contact",
			heading: entry.question,
			text: entry.answer,
		})
	),

	// enp-commission
	{
		id: "enp-commission-overview",
		section: "enp-commission",
		heading: "Electronic notarial commission applications open August 10, 2026",
		text: "The Supreme Court's Electronic Notary Services (ENS) is accepting applications from members of the Philippine Bar. Applicants must submit the required documents, complete assessment and a virtual summary hearing, and pass evaluation before a commission can be issued. A qualified Electronic Notary Public receives a commission valid for two years.",
	},
	...ENP_COMMISSION_QUICK_ANSWERS.map(
		(entry, index): KnowledgeChunk => ({
			id: `enp-commission-quick-${index}`,
			section: "enp-commission",
			heading: entry.question,
			text: entry.answer,
		})
	),

	// partners
	...PARTNER_QUICK_ANSWERS.map(
		(entry, index): KnowledgeChunk => ({
			id: `partners-quick-${index}`,
			section: "partners",
			heading: entry.question,
			text: entry.answer,
		})
	),

	// faqs
	...FAQ_ENTRIES.map(
		(entry, index): KnowledgeChunk => ({
			id: `faq-${index}`,
			section: "faqs",
			heading: entry.question,
			text: entry.answer,
		})
	),
]
