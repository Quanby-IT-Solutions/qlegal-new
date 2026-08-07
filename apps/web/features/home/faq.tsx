"use client"

import * as React from "react"
import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@/core/components/ui/accordion"
import { Button } from "@/core/components/ui/button"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { cn } from "@/core/lib/utils"

const categories = [
	"General",
	"Clients",
	"ENP",
	"Principal",
	"Witnesses",
	"ENB",
	"Supreme Court",
	"Security",
	"Tools",
] as const

type FaqCategory = (typeof categories)[number]

const faqs: {
	category: FaqCategory
	question: string
	answer: string
}[] = [
	{
		category: "General",
		question: "What is QLegal used for?",
		answer:
			"QLegal supports electronic notarization workflows from client intake and document review to appointments, signing sessions, notarial registers, recordings, and final document access.",
	},
	{
		category: "General",
		question: "Who can use QLegal?",
		answer:
			"The platform is built for clients, principals, witnesses, Electronic Notaries Public, compliance reviewers, and administrators who need a structured notarization workspace.",
	},
	{
		category: "General",
		question: "Do I need an account to start?",
		answer:
			"Most workflows require an account so documents, bookings, messages, identity checks, and signed files stay tied to the right user and role.",
	},
	{
		category: "General",
		question: "Is creating an account free?",
		answer:
			"Yes. Creating a Quanby Legal account is free and needs no credit card, so you can explore the platform, upload documents, and get a quote before committing to anything.",
	},
	{
		category: "General",
		question: "How much does a notarization cost?",
		answer:
			"The account is free, but each notarial act carries a fee in Philippine pesos set by the Electronic Notary Public handling your document. Fees vary by notary and document type, and you will see the amount before you confirm or pay.",
	},
	{
		category: "General",
		question: "Is a document notarized through QLegal legally valid?",
		answer:
			"Quanby Legal is built around the Supreme Court's electronic notarization rules, and notarial acts are performed by commissioned Electronic Notaries Public. The notary remains responsible for the legal sufficiency of each act, and completed documents can be checked through the public verification pages.",
	},
	{
		category: "Clients",
		question: "How do clients start a notarization request?",
		answer:
			"Clients can find an ENP, upload documents for review, provide appointment details, complete identity checks when required, and follow the status of their request from their workspace.",
	},
	{
		category: "Clients",
		question: "Can clients upload documents before booking?",
		answer:
			"Yes. Clients can submit documents for review first, then continue to scheduling once the notary is ready to proceed.",
	},
	{
		category: "Clients",
		question: "Where do clients access completed documents?",
		answer:
			"Completed files are available from the client workspace after the signing and notarization workflow is finished.",
	},
	{
		category: "ENP",
		question: "What can an Electronic Notary Public manage in QLegal?",
		answer:
			"ENPs can review documents, manage appointments, run in-person or remote electronic notarization sessions, assign signers, record required evidence, and maintain notarial register entries.",
	},
	{
		category: "ENP",
		question: "Can ENPs handle both IEN and REN sessions?",
		answer:
			"Yes. QLegal supports in-person and remote electronic notarization paths with role-aware meeting, review, signing, and record workflows.",
	},
	{
		category: "ENP",
		question: "Can ENPs review documents before a session?",
		answer:
			"Yes. ENPs can review uploaded files, coordinate with the client, and move approved documents into the proper signing or appointment flow.",
	},
	{
		category: "Principal",
		question: "What does a principal do during a signing session?",
		answer:
			"The principal joins the session, verifies identity when prompted, reviews the document, signs assigned fields, and receives access to the completed notarized document after the workflow is finished.",
	},
	{
		category: "Principal",
		question: "Can a principal sign remotely?",
		answer:
			"Remote signing is supported when the notarization workflow allows it and the principal completes the required access, identity, and session steps.",
	},
	{
		category: "Principal",
		question: "What happens if a principal misses a required field?",
		answer:
			"The signing workflow tracks assigned fields so incomplete principal actions can be identified before the session is completed.",
	},
	{
		category: "Witnesses",
		question: "Can witnesses be included in a notarization workflow?",
		answer:
			"Yes. Witnesses can be assigned to documents, invited into the signing process, and tracked separately from the principal and ENP so each required participant completes the right action.",
	},
	{
		category: "Witnesses",
		question: "Do witnesses need separate signing fields?",
		answer:
			"Witness fields can be assigned separately so the system can distinguish witness signatures from principal and notary actions.",
	},
	{
		category: "Witnesses",
		question: "Can witnesses join the same session?",
		answer:
			"Witnesses can be included in the notarization flow and guided through the actions required for their role.",
	},
	{
		category: "ENB",
		question: "What is the Electronic Notarial Book used for?",
		answer:
			"The ENB keeps notarization records organized with document details, participant activity, evidence, signing status, and register entries that authorized users can inspect later.",
	},
	{
		category: "ENB",
		question: "Who can inspect ENB records?",
		answer:
			"Access is role-aware. ENPs and authorized compliance users can review the records they are permitted to inspect.",
	},
	{
		category: "ENB",
		question: "Does the ENB connect to appointments?",
		answer:
			"Yes. ENB records can be associated with notarization sessions, documents, participants, and register details from the workflow.",
	},
	{
		category: "Supreme Court",
		question: "Is the platform designed around Supreme Court eNotary rules?",
		answer:
			"Yes. The landing workflows are structured around Philippine electronic notarization requirements, including official roles, session evidence, document handling, and compliance records.",
	},
	{
		category: "Supreme Court",
		question: "Does QLegal replace legal judgment?",
		answer:
			"No. QLegal organizes the workflow and records, while notaries and authorized users remain responsible for legal review and compliance decisions.",
	},
	{
		category: "Supreme Court",
		question: "Can commission information be verified?",
		answer:
			"Public verification pages can expose supported commission or document verification details without requiring access to internal dashboards.",
	},
	{
		category: "Security",
		question: "How does QLegal protect notarization evidence?",
		answer:
			"The system centralizes authenticated access, role-aware workspaces, document-level signing, recordings, registry records, and audit history so notarization activity can be reviewed consistently.",
	},
	{
		category: "Security",
		question: "Are users separated by role?",
		answer:
			"Yes. Client, principal, witness, ENP, administrator, and compliance workflows are separated so users only see the workspaces and actions relevant to them.",
	},
	{
		category: "Security",
		question: "Is session evidence retained?",
		answer:
			"The platform is designed to keep notarization evidence such as records, signing activity, and recordings available for authorized review.",
	},
	{
		category: "Tools",
		question: "Which tools are available inside the platform?",
		answer:
			"QLegal includes document review, appointment booking, QuickSign, electronic signatures and seals, notarial registers, verification pages, messaging, recordings, and compliance dashboards.",
	},
	{
		category: "Tools",
		question: "Can users verify completed documents?",
		answer:
			"Yes. Public verification pages allow users to check notarized documents or ENP commission information without entering an internal dashboard.",
	},
	{
		category: "Tools",
		question: "What is QuickSign for?",
		answer:
			"QuickSign helps ENPs and participants move approved documents through signer assignment, field placement, signing, and completion.",
	},
]

/**
 * FAQPage structured data covering every question — not just the visible category.
 * Emitted during SSR so crawlers get all answers regardless of which tab is active.
 */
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

	const firstQuestion = React.useMemo(
		() => faqs.find(faq => faq.category === activeCategory)?.question ?? "",
		[activeCategory]
	)

	return (
		<section id="faqs" className="relative overflow-hidden py-12 lg:py-16">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
			/>
			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.65fr_1fr] lg:gap-12 lg:px-8">
				<div className="lg:sticky lg:top-28 lg:self-start">
					<p className="text-primary bg-primary/10 mb-3 inline-flex rounded-md px-3 py-1 text-xs font-bold tracking-wide uppercase">
						FAQs
					</p>
					<h2 className="max-w-xl text-4xl leading-tight font-bold tracking-tight sm:text-5xl lg:text-6xl">
						Electronic notarization FAQs
					</h2>
					<p className="text-muted-foreground mt-4 max-w-lg text-base leading-relaxed">
						Filter by role or workflow area to quickly find the answers that match how you use
						QLegal.
					</p>

					<TooltipProvider delay={200}>
						<div className="mt-5 flex flex-wrap gap-2" aria-label="FAQ categories">
							{categories.map(category => (
								<Tooltip key={category}>
									<TooltipTrigger
										render={
											<Button
												type="button"
												variant={activeCategory === category ? "default" : "outline"}
												size="sm"
												aria-pressed={activeCategory === category}
												onClick={() => setActiveCategory(category)}
												className={cn(
													"rounded-full px-4",
													activeCategory !== category && "bg-background/70 backdrop-blur"
												)}
											>
												{category}
											</Button>
										}
									/>
									<TooltipContent>Show {category} answers</TooltipContent>
								</Tooltip>
							))}
							<Tooltip>
								<TooltipTrigger
									render={
										<button
											type="button"
											className="text-muted-foreground hover:text-foreground inline-flex size-8 items-center justify-center rounded-full border"
											aria-label="How FAQ filters work"
										>
											<HugeiconsIcon
												icon={HelpCircleFreeIcons}
												className="size-4"
												strokeWidth={2}
											/>
										</button>
									}
								/>
								<TooltipContent className="max-w-[14rem] text-left">
									Click a category to switch the questions.
								</TooltipContent>
							</Tooltip>
						</div>
					</TooltipProvider>
				</div>

				{/* Every question stays mounted; non-active categories are hidden with CSS so the
				    answers remain in the DOM and crawlable. */}
				<Accordion
					key={activeCategory}
					defaultValue={[firstQuestion]}
					hiddenUntilFound
					className="gap-3"
				>
					{faqs.map(faq => (
						<AccordionItem
							key={faq.question}
							value={faq.question}
							className={cn(
								"bg-muted/40 hover:bg-muted/60 rounded-lg border px-5 shadow-sm transition-colors not-last:border-b-0 sm:px-7",
								faq.category !== activeCategory && "hidden"
							)}
						>
							<AccordionTrigger className="min-h-16 gap-4 py-4 text-base font-bold hover:no-underline sm:text-lg">
								{faq.question}
							</AccordionTrigger>
							<AccordionContent className="text-muted-foreground pb-5 text-sm leading-relaxed ease-out data-closed:duration-350 data-open:duration-500 sm:pr-10">
								<p>{faq.answer}</p>
							</AccordionContent>
						</AccordionItem>
					))}
				</Accordion>
			</div>
		</section>
	)
}
