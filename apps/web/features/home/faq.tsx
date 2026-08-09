"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@/core/components/ui/accordion"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const categories = [
	"General",
	"Clients",
	"Notaries",
	"Documents",
	"Platform",
	"Security",
	"Partners",
] as const

type FaqCategory = (typeof categories)[number]

const faqs: {
	category: FaqCategory
	question: string
	answer: string
}[] = [
	{
		category: "General",
		question: "What is Quanby Legal?",
		answer:
			"Quanby Legal is an accredited Electronic Notarization Facility (ENF) for the Philippines. It connects people who need notarized documents with commissioned Electronic Notaries Public through secure in-person or remote electronic sessions, with identity checks, audit trails, and notarial register workflows.",
	},
	{
		category: "General",
		question: "What is Electronic Notarization (eNotarization)?",
		answer:
			"Electronic notarization is the performance of a notarial act using an Electronic Notarization Facility (ENF) by a commissioned Electronic Notary Public (ENP). It allows notarial acts to be performed remotely or in-person using electronic means, with the same legal force and effect as traditional notarization under Philippine law (A.M. No. 24-10-14-SC).",
	},
	{
		category: "General",
		question: "What is the legal basis for eNotarization in the Philippines?",
		answer:
			"Electronic notarization in the Philippines is governed by A.M. No. 24-10-14-SC (Rules on Electronic Notarization) issued by the Supreme Court, in conjunction with Republic Act No. 8792 (E-Commerce Act), Republic Act No. 10173 (Data Privacy Act), BSP Circular No. 944, and SEC Memorandum Circular No. 28-2020.",
	},
	{
		category: "General",
		question: "What notarial acts can be performed electronically?",
		answer:
			"The following notarial acts may be performed electronically: (1) Acknowledgment — confirming identity and voluntary execution of a document; (2) Jurat — administering an oath or affirmation; (3) Signature Witnessing — attesting to the signing of a document; (4) Affirmation/Oath — administering an oath without a written document. Other notarial acts such as copy certification, protests, and similar acts may also be covered subject to Supreme Court guidelines.",
	},
	{
		category: "General",
		question: "What are the two modes of Electronic Notarization?",
		answer:
			"There are two modes: (1) IEN (In-Person Electronic Notarization) — the principal physically appears before the ENP but the notarial act is performed using electronic means; and (2) REN (Remote Electronic Notarization) — the principal and ENP communicate through a video conference platform, allowing notarization without physical presence. Quanby Legal supports both IEN and REN.",
	},
	{
		category: "General",
		question: "Who can use Quanby Legal?",
		answer:
			"Clients and principals who need documents notarized, witnesses who join signing sessions, commissioned Electronic Notaries Public, compliance reviewers, and organizations that need structured, audit-ready notarization at scale.",
	},
	{
		category: "General",
		question: "Is creating an account free?",
		answer:
			"Yes. Creating a Quanby Legal account is free and does not require a credit card. You can explore the platform, upload documents, and review a quotation before you commit.",
	},
	{
		category: "General",
		question: "How much does a notarization cost?",
		answer:
			"Your account is free. Each notarial act carries a fee in Philippine pesos set by the Electronic Notary Public handling your document. Fees vary by notary, document type, and service (REN, IEN, or QuickSign), and you always see the amount before you confirm or pay.",
	},
	{
		category: "Clients",
		question: "How do I start a notarization request?",
		answer:
			"Create an account, upload your document for review, choose in-person or remote electronic notarization, and share the details your notary needs. Once reviewed, you receive a quotation, complete payment, verify your identity, and proceed to the signing session.",
	},
	{
		category: "Clients",
		question: "Can I upload documents before booking a session?",
		answer:
			"Yes. You can submit documents for review first. Scheduling and payment continue once the Electronic Notary Public is ready to proceed and you accept the quotation.",
	},
	{
		category: "Clients",
		question: "Do I need an account to get started?",
		answer:
			"Yes for most workflows. An account keeps documents, appointments, identity checks, messages, and completed files tied to the correct person and role so nothing is lost between steps.",
	},
	{
		category: "Clients",
		question: "Where do I find completed documents?",
		answer:
			"After signing and notarization are finished, completed files are available from your client workspace whenever you need to download or share them.",
	},
	{
		category: "Clients",
		question: "How do I verify a notarized document?",
		answer:
			"Use the public document verification page and enter the verification code on the notarized document. You can confirm authenticity and, where applicable, review supporting certificate details without signing into an internal dashboard.",
	},
	{
		category: "Clients",
		question: "What does a principal do during a signing session?",
		answer:
			"The principal joins the session, completes identity checks when prompted, reviews the document, signs assigned fields, and receives access to the notarized document after the workflow is complete.",
	},
	{
		category: "Clients",
		question: "Can a principal sign remotely?",
		answer:
			"Yes, when the workflow is set up for remote electronic notarization and the principal completes the required access, identity, and session steps.",
	},
	{
		category: "Clients",
		question: "Can witnesses be included in a notarization?",
		answer:
			"Yes. Witnesses can be assigned to a document, invited into the signing process, and tracked separately from the principal and notary so each participant completes the correct action.",
	},
	{
		category: "Clients",
		question: "What are the technical requirements for Remote Electronic Notarization (REN)?",
		answer:
			"For REN, you need a stable internet connection (recommended 2 Mbps or higher), a device with camera and microphone, a modern browser, a valid government-issued ID for identity verification, and a quiet, well-lit environment. The platform supports HD video conferencing, liveness detection, multi-factor authentication, and session recording.",
	},
	{
		category: "Notaries",
		question: "Who is an Electronic Notary Public (ENP)?",
		answer:
			"An Electronic Notary Public (ENP) is a commissioned notary public who has obtained accreditation from the Electronic Notarization Authority (ENA) of the Supreme Court to perform notarial acts using an accredited Electronic Notarization Facility (ENF). ENPs must be active members of the Philippine Bar in good standing.",
	},
	{
		category: "Notaries",
		question: "How does a lawyer apply to become an ENP?",
		answer:
			"To become an ENP, a lawyer must: (1) Hold a valid notarial commission; (2) Complete the required training or seminar on electronic notarization; (3) Pass the ENP certification requirements of the ENA; (4) Register on an accredited ENF platform such as Quanby Legal; (5) Obtain accreditation from the Electronic Notarization Authority (ENA) under the Supreme Court. On Quanby Legal, attorneys can apply through the platform after completing onboarding and KYC verification.",
	},
	{
		category: "Notaries",
		question: "What are the qualifications of an ENP?",
		answer:
			"An ENP must be: (1) A Filipino citizen or a foreign national as allowed by law; (2) An active member of the Philippine Bar in good standing; (3) A commissioned notary public in the Philippines; (4) Accredited by the ENA; and (5) Using only accredited Electronic Notarization Facilities (ENFs) for performing electronic notarial acts.",
	},
	{
		category: "Notaries",
		question: "Where can an ENP perform electronic notarization?",
		answer:
			"An ENP may perform IEN and REN within the Philippines. Limited extraterritorial REN is allowed as provided under Section 5, Rule IV of A.M. No. 24-10-14-SC. ENFs are required to have geolocation functionality and must prevent use outside the Philippines except where allowed by the Rules.",
	},
	{
		category: "Notaries",
		question: "What can an Electronic Notary Public manage in Quanby Legal?",
		answer:
			"ENPs can review documents, issue quotations, manage appointments, run in-person or remote sessions, assign signers, capture required evidence, apply seals and signatures, and maintain notarial register entries in one workspace.",
	},
	{
		category: "Notaries",
		question: "Does Quanby Legal support both IEN and REN?",
		answer:
			"Yes. The platform supports In-Person Electronic Notarization (IEN) and Remote Electronic Notarization (REN), with role-aware meeting, review, signing, and record workflows for each path.",
	},
	{
		category: "Notaries",
		question: "Can I review documents before the session?",
		answer:
			"Yes. You can review uploaded files, message the client, refine requirements, and move approved documents into the proper signing or appointment flow before the session begins.",
	},
	{
		category: "Notaries",
		question: "Does Quanby Legal replace a notary’s legal judgment?",
		answer:
			"No. The platform organizes the workflow and records. Commissioned notaries and authorized users remain responsible for legal review and compliance decisions.",
	},
	{
		category: "Documents",
		question: "Are electronically notarized documents legally valid?",
		answer:
			"Yes. Under A.M. No. 24-10-14-SC and Republic Act No. 8792 (E-Commerce Act), electronically notarized documents carry the same legal force and effect as traditionally notarized documents. They are admissible as evidence in Philippine courts and government agencies.",
	},
	{
		category: "Documents",
		question: "What documents can be electronically notarized?",
		answer:
			"Any document that may be traditionally notarized may generally be electronically notarized, including deeds of sale, affidavits, special powers of attorney (SPA), contracts, sworn statements, loan agreements, and corporate documents. Some documents may still require specific requirements under other laws or regulations.",
	},
	{
		category: "Documents",
		question: "How are electronically notarized documents stored and retrieved?",
		answer:
			"ENFs are required to maintain an Electronic Notarial Book (automatically populated after each act), store electronically notarized documents and audiovisual recordings, transmit documents to the Supreme Court Central Notarial Database, and retain copies for the required period. Quanby Legal uses DOCONCHAIN's blockchain infrastructure for tamper-evident document storage and verification.",
	},
	{
		category: "Documents",
		question: "What is the Electronic Notarial Seal?",
		answer:
			"The Electronic Notarial Seal is the electronic equivalent of a traditional notarial seal. It is affixed by the ENP to electronically notarized documents to indicate that the notarial act was performed in accordance with A.M. No. 24-10-14-SC. The seal includes the ENP's name, commission details, and expiry date.",
	},
	{
		category: "Documents",
		question: "What is the Electronic Notarial Book (ENB)?",
		answer:
			"The ENB organizes notarization records—document details, participant activity, evidence, signing status, and register entries—so authorized users can inspect them later with a clear audit trail.",
	},
	{
		category: "Documents",
		question: "Who can inspect ENB records?",
		answer:
			"Access is role-aware. Electronic Notaries Public and authorized compliance users can review only the records they are permitted to inspect.",
	},
	{
		category: "Documents",
		question: "How long are session recordings kept?",
		answer:
			"Session recordings are stored securely and retained for five (5) years from the date of the notarial act, as required by Supreme Court rules.",
	},
	{
		category: "Platform",
		question: "What is an Electronic Notarization Facility (ENF)?",
		answer:
			"An ENF is a platform or software accredited by the Supreme Court's Electronic Notarization Authority (ENA) that enables ENPs to perform electronic notarial acts. Quanby Legal is an accredited ENF that supports both IEN and REN, with features including e-KYC, MFA, liveness detection, video conferencing, electronic signatures, Electronic Notarial Book, and blockchain-based document integrity via DOCONCHAIN.",
	},
	{
		category: "Platform",
		question: "What tools are included?",
		answer:
			"Quanby Legal includes document review, appointment booking, QuickSign, electronic signatures and seals, notarial registers, public verification pages, messaging, session recordings, legal templates, and compliance dashboards.",
	},
	{
		category: "Platform",
		question: "What is QuickSign?",
		answer:
			"QuickSign helps notaries and participants move approved documents through signer assignment, field placement, signing, and completion in a focused flow when the ENP has already reviewed and approved the document.",
	},
	{
		category: "Platform",
		question: "How does Quanby Legal ensure document integrity?",
		answer:
			"Quanby Legal is secured by DOCONCHAIN Group Pte. Ltd. (Singapore), which provides blockchain-based document integrity. All notarial acts are recorded on an immutable Hyperledger Fabric blockchain, providing transparent and tamper-proof audit trails. Documents are cryptographically sealed and verifiable by the Supreme Court and authorized parties.",
	},
	{
		category: "Platform",
		question: "Is Quanby Legal aligned with Supreme Court eNotary rules?",
		answer:
			"Yes. Workflows are structured around Philippine electronic notarization requirements under A.M. No. 24-10-14-SC, including official roles, session evidence, document handling, and compliance records.",
	},
	{
		category: "Platform",
		question: "Can completed documents be verified outside the dashboard?",
		answer:
			"Yes. Public verification pages let anyone check supported notarized documents or ENP commission information without signing into an internal workspace.",
	},
	{
		category: "Security",
		question: "Is my personal data protected on Quanby Legal?",
		answer:
			"Yes. Quanby Legal complies with Republic Act No. 10173 (Data Privacy Act of 2012) and is registered with the National Privacy Commission (NPC). The platform uses encryption and tamper-evident security measures as required by A.M. No. 24-10-14-SC. Personal information collected during notarization is processed in accordance with the Electronic Notarization Data Sharing Guidelines of the Supreme Court.",
	},
	{
		category: "Security",
		question: "How does Quanby Legal protect notarization evidence?",
		answer:
			"Authenticated access, role-aware workspaces, document-level signing, session recordings, registry records, and audit history are centralized so notarization activity can be reviewed consistently and securely.",
	},
	{
		category: "Security",
		question: "Are users separated by role?",
		answer:
			"Yes. Client, principal, witness, ENP, administrator, and compliance experiences are separated so each user only sees the workspaces and actions relevant to their role.",
	},
	{
		category: "Security",
		question: "Is session evidence retained?",
		answer:
			"The platform is designed to retain notarization evidence—including records, signing activity, and recordings—for authorized review in line with workflow requirements and Supreme Court retention rules.",
	},
	{
		category: "Security",
		question: "What data is shared with the Supreme Court?",
		answer:
			"Per notarial act, mandatory reporting to the National Electronic Notarial Repository includes ENP commission details, party names and ID references, document or act type, date and time, transaction ID, document hash, and recording metadata. This reporting cannot be waived.",
	},
	{
		category: "Partners",
		question: "What is the Quanby Legal partner-network program?",
		answer:
			"It's a licensing model that lets a law firm operate its own branded electronic notarization service on top of the QLegal platform — including onboarding its own partner and affiliate firms into that network.",
	},
	{
		category: "Partners",
		question: "How much does it cost to join?",
		answer:
			"Onboarding onto the partner-network program is free. There is no upfront cost to set up a white-labeled portal or begin onboarding your network.",
	},
	{
		category: "Partners",
		question: "How does the revenue share work?",
		answer:
			"Partner firms earn a share of revenue — up to 55% — on notarization transactions processed through their network, scaled to transaction volume.",
	},
	{
		category: "Partners",
		question: 'What does "white-labeled" actually mean here?',
		answer:
			"Your firm gets an embeddable notarization portal that runs under your own branding on your own website. Your clients interact with your firm's brand; QLegal's infrastructure runs underneath it.",
	},
	{
		category: "Partners",
		question: "Can our firm onboard other firms under us?",
		answer:
			"Yes. A partner firm can recruit and onboard its own affiliate and partner firms into its network, and earn revenue share on transactions across that entire network — not just its own.",
	},
	{
		category: "Partners",
		question: "Is there a minimum number of firms or transaction volume required to join?",
		answer:
			"No minimum is required to join the program. Revenue share scales up with transaction volume as your network grows.",
	},
	{
		category: "Partners",
		question: "Who handles compliance and Supreme Court alignment?",
		answer:
			"The underlying notarization workflow — identity verification, session recording, notarial register, registry sync — is handled by QLegal and built around the Supreme Court's Electronic Notarization Rules, regardless of which firm's branding sits on top.",
	},
	{
		category: "Partners",
		question: "Do our clients know they're using Quanby's platform?",
		answer:
			"Not necessarily — the portal is white-labeled under your firm's brand. QLegal operates as the infrastructure behind it.",
	},
	{
		category: "Partners",
		question: "How is this different from just creating a regular QLegal account?",
		answer:
			"A standard account lets your firm notarize documents directly. The partner-network program adds a branded portal, the ability to onboard other firms underneath you, and a revenue share on transactions across that network.",
	},
	{
		category: "Partners",
		question: "What's the difference between the Individual and Business tier for this?",
		answer:
			"The Individual tier is free and built for direct use by a single notary or client. The partner-network and white-labeling features are part of the Business tier, built for firms, ENPs, and enterprises that want to scale and manage a network.",
	},
	{
		category: "Partners",
		question: "How do we get started?",
		answer:
			"Contact the Quanby Legal team at inquiries@quanbyit.com or through Talk to Sales to discuss onboarding your firm and setting up your white-labeled network.",
	},
	{
		category: "Partners",
		question: "Can our IBP chapter set this up for its members?",
		answer:
			"Yes — Quanby is actively working with IBP chapters on this. Reach out to Quanby directly to discuss a chapter-level partnership.",
	},
]

const faqJsonLd = {
	"@context": "https://schema.org",
	"@type": "FAQPage",
	"mainEntity": faqs.map(faq => ({
		"@type": "Question",
		"name": faq.question,
		"acceptedAnswer": {
			"@type": "Answer",
			"text": faq.answer,
		},
	})),
}

export function FAQ() {
	const [activeCategory, setActiveCategory] = React.useState<FaqCategory>("General")
	const [query, setQuery] = React.useState("")

	const normalizedQuery = query.trim().toLowerCase()
	const isSearching = normalizedQuery.length > 0

	const matchedFaqs = React.useMemo(() => {
		if (!isSearching) return faqs
		return faqs.filter(
			faq =>
				faq.question.toLowerCase().includes(normalizedQuery) ||
				faq.answer.toLowerCase().includes(normalizedQuery) ||
				faq.category.toLowerCase().includes(normalizedQuery)
		)
	}, [isSearching, normalizedQuery])

	const visibleFaqs = React.useMemo(() => {
		if (isSearching) return matchedFaqs
		return faqs.filter(faq => faq.category === activeCategory)
	}, [activeCategory, isSearching, matchedFaqs])

	const firstQuestion = visibleFaqs[0]?.question ?? ""
	const visibleQuestions = React.useMemo(
		() => new Set(visibleFaqs.map(faq => faq.question)),
		[visibleFaqs]
	)

	return (
		<section id="faqs" className="relative overflow-hidden py-16 lg:py-20">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
			/>

			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />

			<div className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-8 max-w-2xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">FAQs</p>
					<h2 className="text-foreground mt-3 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
						Common questions, clear answers
					</h2>
					<p className="text-muted-foreground mt-4 text-base leading-relaxed lg:text-lg">
						From eNotarization rules and ENP requirements to partner networks, documents, and
						security.
					</p>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 18 }}
					delay={0.04}
					transition={{ duration: 0.45 }}
				>
					<label className="relative block">
						<span className="sr-only">Search FAQs</span>
						<HugeiconsIcon
							icon={Search01Icon}
							strokeWidth={1.75}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
							aria-hidden
						/>
						<input
							type="search"
							value={query}
							onChange={event => setQuery(event.target.value)}
							placeholder="Search questions…"
							className="border-border/80 bg-background/80 text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary/40 focus-visible:ring-primary/20 h-11 w-full rounded-xl border pr-4 pl-10 text-sm outline-none focus-visible:ring-2"
						/>
					</label>
				</MotionEffect>

				{!isSearching ? (
					<div
						className="border-border/60 mt-8 flex justify-center gap-1 overflow-x-auto border-b pb-px [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						role="tablist"
						aria-label="FAQ categories"
					>
						{categories.map(category => {
							const isActive = activeCategory === category
							return (
								<button
									key={category}
									type="button"
									role="tab"
									aria-selected={isActive}
									aria-controls="faq-panel"
									onClick={() => setActiveCategory(category)}
									className={cn(
										"shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium tracking-tight transition-colors",
										isActive
											? "border-primary text-foreground"
											: "text-muted-foreground hover:text-foreground border-transparent"
									)}
								>
									{category}
								</button>
							)
						})}
					</div>
				) : (
					<p className="text-muted-foreground mt-8 text-center text-sm">
						{matchedFaqs.length === 0
							? "No matching questions."
							: `${matchedFaqs.length} ${matchedFaqs.length === 1 ? "result" : "results"}`}
					</p>
				)}

				<div
					id="faq-panel"
					role="tabpanel"
					aria-label={isSearching ? "Search results" : `${activeCategory} questions`}
					className="mt-2"
				>
					<Accordion
						key={isSearching ? `search:${normalizedQuery}` : activeCategory}
						defaultValue={firstQuestion ? [firstQuestion] : []}
						hiddenUntilFound
						className="divide-border/60 divide-y"
					>
						{faqs.map(faq => {
							const isVisible = visibleQuestions.has(faq.question)
							return (
								<AccordionItem
									key={faq.question}
									value={faq.question}
									className={cn("border-0", !isVisible && "hidden")}
								>
									<AccordionTrigger className="hover:text-primary gap-4 py-5 text-left text-[0.95rem] font-semibold tracking-tight hover:no-underline sm:text-base">
										{faq.question}
									</AccordionTrigger>
									<AccordionContent className="text-muted-foreground pb-5 text-justify text-sm leading-relaxed sm:pr-10">
										{isSearching ? (
											<p className="text-primary/80 mb-2 text-[0.7rem] font-semibold tracking-[0.14em] uppercase">
												{faq.category}
											</p>
										) : null}
										<p className="text-justify">{faq.answer}</p>
									</AccordionContent>
								</AccordionItem>
							)
						})}
					</Accordion>
				</div>

				<div className="border-border/60 mt-12 space-y-6 border-t pt-8">
					<div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
						<div>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Still have questions?
							</p>
							<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
								Talk with our team about demos, enterprise plans, or integrations.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-4">
							<Link
								href={"/talk-to-sales" as Route}
								className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold hover:opacity-90"
							>
								Talk to Sales
								<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" />
							</Link>
							<Link
								href={"/register" as Route}
								className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors"
							>
								Create free account
							</Link>
						</div>
					</div>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Source:{" "}
						<a
							href="https://sc.judiciary.gov.ph/enotary-services/faqs/"
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary underline underline-offset-2"
						>
							Supreme Court PH — eNotary FAQs
						</a>{" "}
						·{" "}
						<a
							href="https://sc.judiciary.gov.ph/10869/"
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary underline underline-offset-2"
						>
							A.M. No. 24-10-14-SC
						</a>
					</p>
				</div>
			</div>
		</section>
	)
}
