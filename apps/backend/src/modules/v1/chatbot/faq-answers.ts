import type { ChatbotSection } from "@repo/contracts"

/**
 * Mirror of apps/web/features/home/faq.tsx's `faqs` array. Kept in sync by
 * hand (see the note in ./knowledge.ts) — same questions/answers, used both
 * as instant canned replies and as retrieval chunks for the "faqs" section.
 */
export type FaqEntry = {
	question: string
	answer: string
}

export const FAQ_ENTRIES: FaqEntry[] = [
	{
		question: "What is QLegal used for?",
		answer:
			"QLegal supports electronic notarization workflows from client intake and document review to appointments, signing sessions, notarial registers, recordings, and final document access.",
	},
	{
		question: "Who can use QLegal?",
		answer:
			"The platform is built for clients, principals, witnesses, Electronic Notaries Public, compliance reviewers, and administrators who need a structured notarization workspace.",
	},
	{
		question: "Do I need an account to start?",
		answer:
			"Most workflows require an account so documents, bookings, messages, identity checks, and signed files stay tied to the right user and role.",
	},
	{
		question: "Is creating an account free?",
		answer:
			"Yes. Creating a Quanby Legal account is free and needs no credit card, so you can explore the platform, upload documents, and get a quote before committing to anything.",
	},
	{
		question: "How much does a notarization cost?",
		answer:
			"The account is free, but each notarial act carries a fee in Philippine pesos set by the Electronic Notary Public handling your document. Fees vary by notary and document type, and you will see the amount before you confirm or pay.",
	},
	{
		question: "Is a document notarized through QLegal legally valid?",
		answer:
			"Quanby Legal is built around the Supreme Court's electronic notarization rules, and notarial acts are performed by commissioned Electronic Notaries Public. The notary remains responsible for the legal sufficiency of each act, and completed documents can be checked through the public verification pages.",
	},
	{
		question: "How do clients start a notarization request?",
		answer:
			"Clients can find an ENP, upload documents for review, provide appointment details, complete identity checks when required, and follow the status of their request from their workspace.",
	},
	{
		question: "Can clients upload documents before booking?",
		answer:
			"Yes. Clients can submit documents for review first, then continue to scheduling once the notary is ready to proceed.",
	},
	{
		question: "Where do clients access completed documents?",
		answer:
			"Completed files are available from the client workspace after the signing and notarization workflow is finished.",
	},
	{
		question: "What can an Electronic Notary Public manage in QLegal?",
		answer:
			"ENPs can review documents, manage appointments, run in-person or remote electronic notarization sessions, assign signers, record required evidence, and maintain notarial register entries.",
	},
	{
		question: "Can ENPs handle both IEN and REN sessions?",
		answer:
			"Yes. QLegal supports in-person and remote electronic notarization paths with role-aware meeting, review, signing, and record workflows.",
	},
	{
		question: "Can ENPs review documents before a session?",
		answer:
			"Yes. ENPs can review uploaded files, coordinate with the client, and move approved documents into the proper signing or appointment flow.",
	},
	{
		question: "What does a principal do during a signing session?",
		answer:
			"The principal joins the session, verifies identity when prompted, reviews the document, signs assigned fields, and receives access to the completed notarized document after the workflow is finished.",
	},
	{
		question: "Can a principal sign remotely?",
		answer:
			"Remote signing is supported when the notarization workflow allows it and the principal completes the required access, identity, and session steps.",
	},
	{
		question: "What happens if a principal misses a required field?",
		answer:
			"The signing workflow tracks assigned fields so incomplete principal actions can be identified before the session is completed.",
	},
	{
		question: "Can witnesses be included in a notarization workflow?",
		answer:
			"Yes. Witnesses can be assigned to documents, invited into the signing process, and tracked separately from the principal and ENP so each required participant completes the right action.",
	},
	{
		question: "Do witnesses need separate signing fields?",
		answer:
			"Witness fields can be assigned separately so the system can distinguish witness signatures from principal and notary actions.",
	},
	{
		question: "Can witnesses join the same session?",
		answer:
			"Witnesses can be included in the notarization flow and guided through the actions required for their role.",
	},
	{
		question: "What is the Electronic Notarial Book used for?",
		answer:
			"The ENB keeps notarization records organized with document details, participant activity, evidence, signing status, and register entries that authorized users can inspect later.",
	},
	{
		question: "Who can inspect ENB records?",
		answer:
			"Access is role-aware. ENPs and authorized compliance users can review the records they are permitted to inspect.",
	},
	{
		question: "Does the ENB connect to appointments?",
		answer:
			"Yes. ENB records can be associated with notarization sessions, documents, participants, and register details from the workflow.",
	},
	{
		question: "Is the platform designed around Supreme Court eNotary rules?",
		answer:
			"Yes. The landing workflows are structured around Philippine electronic notarization requirements, including official roles, session evidence, document handling, and compliance records.",
	},
	{
		question: "Does QLegal replace legal judgment?",
		answer:
			"No. QLegal organizes the workflow and records, while notaries and authorized users remain responsible for legal review and compliance decisions.",
	},
	{
		question: "Can commission information be verified?",
		answer:
			"Public verification pages can expose supported commission or document verification details without requiring access to internal dashboards.",
	},
	{
		question: "How does QLegal protect notarization evidence?",
		answer:
			"The system centralizes authenticated access, role-aware workspaces, document-level signing, recordings, registry records, and audit history so notarization activity can be reviewed consistently.",
	},
	{
		question: "Are users separated by role?",
		answer:
			"Yes. Client, principal, witness, ENP, administrator, and compliance workflows are separated so users only see the workspaces and actions relevant to them.",
	},
	{
		question: "Is session evidence retained?",
		answer:
			"The platform is designed to keep notarization evidence such as records, signing activity, and recordings available for authorized review.",
	},
	{
		question: "Which tools are available inside the platform?",
		answer:
			"QLegal includes document review, appointment booking, QuickSign, electronic signatures and seals, notarial registers, verification pages, messaging, recordings, and compliance dashboards.",
	},
	{
		question: "Can users verify completed documents?",
		answer:
			"Yes. Public verification pages allow users to check notarized documents or ENP commission information without entering an internal dashboard.",
	},
	{
		question: "What is QuickSign for?",
		answer:
			"QuickSign helps ENPs and participants move approved documents through signer assignment, field placement, signing, and completion.",
	},
]

/**
 * Mirror of the office/contact data in apps/web/features/home/footer.tsx
 * (contact.tsx was removed — the footer now owns this content and the
 * "#contact" anchor). Kept separate from FAQ_ENTRIES (which mirrors the
 * visible FAQ accordion) since these aren't shown as FAQ items on the page —
 * they're canned answers for common contact questions so they resolve
 * instantly instead of depending on retrieval + the LLM.
 */
export const CONTACT_QUICK_ANSWERS: FaqEntry[] = [
	{
		question: "How do I contact QLegal?",
		answer:
			"Email inquiries@quanbyit.com for demos, support, and partnerships, or visit one of our offices in Metro Manila, Quezon City, or Legazpi (DOSC or Cabangan).",
	},
	{
		question: "What is your email address?",
		answer: "inquiries@quanbyit.com",
	},
	{
		question: "Where are your offices located?",
		answer:
			"QLegal (Quanby Solutions Inc.) has offices in Metro Manila, Quezon City, and two locations in Legazpi (DOSC and Cabangan), all in the Philippines.",
	},
	{
		question: "Do you have an office in Metro Manila?",
		answer:
			"Yes — 7F The Camden Place, 2692 Dominga Street, Malate, Manila, 1004 Metro Manila, Philippines. Phone: +63 917 178 1290.",
	},
	{
		question: "Do you have an office in Quezon City?",
		answer:
			"Yes — Karlmed Bldg GF, 46 Sct. Madriñan St, Diliman, Quezon City, 1103 Metro Manila, Philippines. Phone: +63 917 178 1391.",
	},
	{
		question: "Do you have an office in Legazpi, DOSC?",
		answer:
			"Yes — 4F DOSC Bldg, Landco Kapantawan, Legazpi City, 4500 Albay, Philippines. Phone: +63 52 201 1127.",
	},
	{
		question: "Do you have an office in Legazpi, Cabangan?",
		answer: "Yes — 3rd Floor Jonil's Bldg., Cabangan East, Legazpi City. Phone: +63 981 101 3843.",
	},
	{
		question: "Are you on social media?",
		answer:
			"Yes — YouTube (@QuanbySolutions), Facebook (Quanby Solutions Inc. and Quanby Legal), and LinkedIn (Quanby Solutions Inc.).",
	},
]

/**
 * Short identity answers for "what is QLegal" style questions — mirrors the
 * hero.tsx tagline, kept short on purpose rather than pulling in longer
 * descriptive copy.
 */
export const ABOUT_QUICK_ANSWERS: FaqEntry[] = [
	{
		question: "What is QLegal?",
		answer: "24/7 Electronic Notarization — Anywhere in the Philippines",
	},
	{
		question: "What is Quanby Legal?",
		answer: "24/7 Electronic Notarization — Anywhere in the Philippines",
	},
	{
		question: "Is QLegal a platform?",
		answer:
			"No — QLegal (Quanby Legal) is an Electronic Notarization Facility (ENF), not a platform. It's Supreme Court–accredited and supports electronic notarization workflows — client intake, document review, appointments, and signing sessions — available 24/7, anywhere in the Philippines.",
	},
	{
		question: "Is Quanby Legal a platform?",
		answer:
			"No — QLegal (Quanby Legal) is an Electronic Notarization Facility (ENF), not a platform. It's Supreme Court–accredited and supports electronic notarization workflows — client intake, document review, appointments, and signing sessions — available 24/7, anywhere in the Philippines.",
	},
]

/** The full client notarization workflow, from upload to receiving the notarized file. */
export const HOW_IT_WORKS_QUICK_ANSWERS: FaqEntry[] = [
	{
		question: "How does notarization work?",
		answer: [
			"Here's how it works:",
			"1. Upload your document — upload your signed or unsigned document, select In Person (IEN) or Remote (REN) Electronic Notary Public, and select the document type. Submit it and an available ENP will review it and send you a quote.",
			"2. Review and pay — review the quotation from the ENP. Message them if you have questions. Once satisfied, accept the quotation and pay by cash or online payment options.",
			"3. Verify and sign — once payment is confirmed, complete identity verification (eKYC and a liveness check). You'll then receive a link to sign the designated fields during your IEN or REN session. Read and agree to the document before signing.",
			"4. Receive your notarized document — once signed and verified, the ENP completes the notarization. The notarized document syncs securely to the SC registry, and you can download it anytime from your account.",
		].join("\n"),
	},
	{
		question: "How do I upload a document for notarization?",
		answer:
			"Upload your signed or unsigned document, select In Person (IEN) or Remote (REN) Electronic Notary Public, and select the document type. Submit it and an available Electronic Notary Public will review the document and send you a quote.",
	},
	{
		question: "How does the quote and payment process work?",
		answer:
			"Review the quotation from the Electronic Notary Public — message them if you have questions. Once you're satisfied, accept the quotation and pay by cash or online payment options.",
	},
	{
		question: "How does identity verification work for notarization?",
		answer:
			"Once payment is confirmed, you complete identity verification, including eKYC and a liveness check. You'll then receive a link to sign the designated fields during your In Person (IEN) or Remote (REN) session. Read and agree to the document before signing.",
	},
	{
		question: "How do I receive my notarized document?",
		answer:
			"After your document is signed and your identity verified, the Electronic Notary Public completes the notarization. It syncs securely to the SC registry, and you can download it anytime from your account.",
	},
]

/**
 * Mirror of apps/web/features/home/ens-commission-announcement.tsx — the
 * Supreme Court Electronic Notary Services (ENS) commissioning announcement
 * (text + the four official ENS graphics: what an ENP is, required
 * documents, the 5-step commissioning process, and the Aug 10, 2026
 * application opening date).
 */
export const ENP_COMMISSION_QUICK_ANSWERS: FaqEntry[] = [
	{
		question: "What is an Electronic Notary Public (ENP)?",
		answer:
			"An ENP is a member of the Philippine Bar who is commissioned to perform electronic notarial acts as prescribed by the Rules on Electronic Notarization.",
	},
	{
		question: "When does ENP commission application open?",
		answer:
			"Applications for an electronic notarial commission through the Supreme Court's Electronic Notary Services (ENS) open August 10, 2026. Applicants must be members of the Philippine Bar.",
	},
	{
		question: "What documents do I need to apply as an ENP?",
		answer: [
			"You'll need these documents:",
			"- ENP Application Form",
			"- JEPS proof of payment",
			"- IBP Certificate of No Pending Case",
			"- MCLE Certificate",
			"- Professional Tax Receipt (current year)",
			"- ENF Provider Certification",
			"See Rule VI of the Rules on Electronic Notarization for full requirements.",
		].join("\n"),
	},
	{
		question: "What is the ENP commissioning process?",
		answer: [
			"The ENP commissioning process has five steps:",
			"1. File your application and pay the ₱3,000 fee via the JePS Payment Portal after signing up on the eNotarization Portal.",
			"2. Initial assessment of your submitted documents.",
			"3. A virtual summary hearing on the eNotarization Rules and ENF use.",
			"4. Evaluation of your qualifications.",
			"5. Issuance of your certificate.",
			"You must also register with a preferred SC-accredited ENF and complete the on-demand instructional video.",
		].join("\n"),
	},
	{
		question: "How long is an ENP commission valid?",
		answer: "A qualified Electronic Notary Public receives a commission valid for two years.",
	},
	{
		question: "Where can I get help with my ENP application?",
		answer:
			"Visit the ENS microsite (sc.judiciary.gov.ph/enotary-services) for information and updates, or submit the ENS Helpdesk Form (tinyurl.com/ENSHelpdeskForm) for concerns and public assistance.",
	},
]

/**
 * Mirror of apps/web/features/home/trusted-by.tsx's `partners` list.
 */
export const PARTNER_QUICK_ANSWERS: FaqEntry[] = [
	{
		question: "Who are QLegal's partners?",
		answer:
			"QLegal is trusted by legal and technology partners, including Gorriceta Africa Cauton & Saavedra (gorricetalaw.com) and NotarioPH (notario.ph).",
	},
]

const STOP_WORDS = new Set([
	"a",
	"an",
	"the",
	"is",
	"are",
	"do",
	"does",
	"can",
	"i",
	"to",
	"for",
	"of",
	"in",
	"on",
	"what",
	"who",
	"how",
	"my",
	"your",
	"it",
	"be",
	"and",
	"or",
])

function keywordsOf(text: string): Set<string> {
	return new Set(
		text
			.toLowerCase()
			.replace(/[^a-z0-9\s]/g, " ")
			.split(/\s+/)
			.filter(word => word.length > 2 && !STOP_WORDS.has(word))
	)
}

const QUICK_ANSWER_POOL: { entry: FaqEntry; section: ChatbotSection }[] = [
	...FAQ_ENTRIES.map(entry => ({ entry, section: "faqs" as const })),
	...ABOUT_QUICK_ANSWERS.map(entry => ({ entry, section: "about" as const })),
	...HOW_IT_WORKS_QUICK_ANSWERS.map(entry => ({ entry, section: "how-it-works" as const })),
	...CONTACT_QUICK_ANSWERS.map(entry => ({ entry, section: "contact" as const })),
	...ENP_COMMISSION_QUICK_ANSWERS.map(entry => ({ entry, section: "enp-commission" as const })),
	...PARTNER_QUICK_ANSWERS.map(entry => ({ entry, section: "partners" as const })),
]

const QUICK_ANSWER_KEYWORD_SETS = QUICK_ANSWER_POOL.map(item => ({
	...item,
	keywords: keywordsOf(item.entry.question),
}))

export type QuickAnswerMatch = { entry: FaqEntry; section: ChatbotSection }

/**
 * Cheap keyword-overlap match against the curated FAQ + contact quick-answer
 * lists. Returns the best match only when the overlap is strong enough to be
 * confident it's the same question, so ambiguous input falls through to
 * retrieval + the LLM instead.
 */
export function matchFaq(message: string): QuickAnswerMatch | null {
	const queryKeywords = keywordsOf(message)
	if (queryKeywords.size === 0) return null

	let best: { entry: FaqEntry; section: ChatbotSection; score: number } | null = null
	for (const { entry, section, keywords } of QUICK_ANSWER_KEYWORD_SETS) {
		let overlap = 0
		for (const word of queryKeywords) {
			if (keywords.has(word)) overlap++
		}
		if (overlap === 0) continue
		const score = overlap / Math.max(keywords.size, queryKeywords.size)
		if (!best || score > best.score) best = { entry, section, score }
	}

	if (best && best.score >= 0.6) return { entry: best.entry, section: best.section }
	return null
}
