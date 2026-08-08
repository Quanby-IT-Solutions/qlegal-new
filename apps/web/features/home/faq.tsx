"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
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
	"Overview",
	"Clients",
	"Notaries",
	"Principals",
	"Witnesses",
	"Records",
	"Compliance",
	"Security",
	"Platform",
] as const

type FaqCategory = (typeof categories)[number]

const faqs: {
	category: FaqCategory
	question: string
	answer: string
}[] = [
	{
		category: "Overview",
		question: "What is Quanby Legal?",
		answer:
			"Quanby Legal is an electronic notarization platform for the Philippines. It covers the full workflow—from document intake and identity verification to appointments, remote or in-person sessions, notarial registers, session evidence, and secure delivery of the completed document.",
	},
	{
		category: "Overview",
		question: "Who is Quanby Legal for?",
		answer:
			"It serves clients seeking notarization, principals and witnesses in a signing session, commissioned Electronic Notaries Public, compliance reviewers, and organizations that need structured, audit-ready notarization at scale.",
	},
	{
		category: "Overview",
		question: "Do I need an account to get started?",
		answer:
			"Yes for most workflows. An account keeps documents, appointments, identity checks, messages, and completed files tied to the correct person and role so nothing is lost between steps.",
	},
	{
		category: "Overview",
		question: "Is creating an account free?",
		answer:
			"Yes. Creating a Quanby Legal account is free and does not require a credit card. You can explore the platform, upload documents, and review a quotation before you commit.",
	},
	{
		category: "Overview",
		question: "How much does a notarization cost?",
		answer:
			"Your account is free. Each notarial act carries a fee in Philippine pesos set by the Electronic Notary Public handling your document. Fees vary by notary and document type, and you always see the amount before you confirm or pay.",
	},
	{
		category: "Overview",
		question: "Are documents notarized through Quanby Legal legally valid?",
		answer:
			"Quanby Legal is built around the Supreme Court’s electronic notarization framework. Notarial acts are performed by commissioned Electronic Notaries Public, who remain responsible for the legal sufficiency of each act. Completed documents can be checked through public verification pages.",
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
		question: "Where do I find completed documents?",
		answer:
			"After signing and notarization are finished, completed files are available from your client workspace whenever you need to download or share them.",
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
		category: "Principals",
		question: "What does a principal do during a signing session?",
		answer:
			"The principal joins the session, completes identity checks when prompted, reviews the document, signs assigned fields, and receives access to the notarized document after the workflow is complete.",
	},
	{
		category: "Principals",
		question: "Can a principal sign remotely?",
		answer:
			"Yes, when the workflow is set up for remote electronic notarization and the principal completes the required access, identity, and session steps.",
	},
	{
		category: "Principals",
		question: "What if a required signature field is missed?",
		answer:
			"Assigned fields are tracked in the signing workflow so incomplete principal actions are visible before the session can be finalized.",
	},
	{
		category: "Witnesses",
		question: "Can witnesses be included in a notarization?",
		answer:
			"Yes. Witnesses can be assigned to a document, invited into the signing process, and tracked separately from the principal and notary so each participant completes the correct action.",
	},
	{
		category: "Witnesses",
		question: "Do witnesses need their own signature fields?",
		answer:
			"Yes when the document requires it. Witness fields can be assigned separately so the system distinguishes witness signatures from principal and notary actions.",
	},
	{
		category: "Witnesses",
		question: "Can witnesses join the same session as the principal?",
		answer:
			"Yes. Witnesses can be included in the same notarization flow and guided through the steps required for their role.",
	},
	{
		category: "Records",
		question: "What is the Electronic Notarial Book (ENB)?",
		answer:
			"The ENB organizes notarization records—document details, participant activity, evidence, signing status, and register entries—so authorized users can inspect them later with a clear audit trail.",
	},
	{
		category: "Records",
		question: "Who can inspect ENB records?",
		answer:
			"Access is role-aware. Electronic Notaries Public and authorized compliance users can review only the records they are permitted to inspect.",
	},
	{
		category: "Records",
		question: "How does the ENB relate to appointments and sessions?",
		answer:
			"ENB entries can be linked to notarization sessions, documents, participants, and register details captured during the workflow, keeping evidence connected to the act itself.",
	},
	{
		category: "Compliance",
		question: "Is Quanby Legal aligned with Supreme Court eNotary rules?",
		answer:
			"Yes. Workflows are structured around Philippine electronic notarization requirements, including official roles, session evidence, document handling, and compliance records.",
	},
	{
		category: "Compliance",
		question: "Does Quanby Legal replace a notary’s legal judgment?",
		answer:
			"No. The platform organizes the workflow and records. Commissioned notaries and authorized users remain responsible for legal review and compliance decisions.",
	},
	{
		category: "Compliance",
		question: "Can commission or document details be verified publicly?",
		answer:
			"Yes. Public verification pages can surface supported commission and document verification details without requiring access to internal dashboards.",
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
			"The platform is designed to retain notarization evidence—including records, signing activity, and recordings—for authorized review in line with workflow requirements.",
	},
	{
		category: "Platform",
		question: "What tools are included?",
		answer:
			"Quanby Legal includes document review, appointment booking, QuickSign, electronic signatures and seals, notarial registers, public verification pages, messaging, session recordings, and compliance dashboards.",
	},
	{
		category: "Platform",
		question: "Can completed documents be verified outside the dashboard?",
		answer:
			"Yes. Public verification pages let anyone check supported notarized documents or ENP commission information without signing into an internal workspace.",
	},
	{
		category: "Platform",
		question: "What is QuickSign?",
		answer:
			"QuickSign helps notaries and participants move approved documents through signer assignment, field placement, signing, and completion in a focused flow.",
	},
]

const categoryCounts = Object.fromEntries(
	categories.map(category => [category, faqs.filter(faq => faq.category === category).length])
) as Record<FaqCategory, number>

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

function FaqSupportLinks({ className }: { className?: string }) {
	return (
		<div className={className}>
			<p className="text-foreground text-sm font-semibold tracking-tight">Still have questions?</p>
			<p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
				Talk with our team about demos, enterprise plans, or integrations.
			</p>
			<div className="mt-4 flex flex-wrap gap-3">
				<Link
					href={"/talk-to-sales" as Route}
					className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold hover:opacity-90"
				>
					Talk to Sales
					<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" />
				</Link>
				<Link
					href={"/register" as Route}
					className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
				>
					Create free account
				</Link>
			</div>
		</div>
	)
}

export function FAQ() {
	const [activeCategory, setActiveCategory] = React.useState<FaqCategory>("Overview")

	const visibleFaqs = React.useMemo(
		() => faqs.filter(faq => faq.category === activeCategory),
		[activeCategory]
	)

	const firstQuestion = visibleFaqs[0]?.question ?? ""

	return (
		<section id="faqs" className="relative overflow-hidden py-20 lg:py-28">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
			/>

			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/5 to-[rgb(233,30,140)]/5" />
			<div
				aria-hidden
				className="pointer-events-none absolute -top-24 right-0 size-[28rem] rounded-full bg-[rgb(91,26,128)]/8 blur-3xl"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute bottom-0 left-0 size-[22rem] rounded-full bg-[rgb(233,30,140)]/6 blur-3xl"
			/>

			<div className="relative z-10 mx-auto grid max-w-7xl items-start gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] lg:gap-16 lg:px-8">
				<div className="lg:sticky lg:top-28 lg:self-start">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 20 }}
						transition={{ duration: 0.5 }}
					>
						<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">FAQs</p>
						<h2 className="text-foreground mt-3 max-w-xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
							Answers for every role in the notarization workflow
						</h2>
						<p className="text-muted-foreground mt-4 max-w-md text-base leading-relaxed lg:text-lg">
							Browse by audience or topic—from getting started and fees to ENP sessions, records,
							and compliance.
						</p>

						<div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="FAQ categories">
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
											"inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wide transition-colors",
											isActive
												? "bg-primary text-primary-foreground shadow-[0_8px_24px_-12px_rgba(91,26,128,0.65)]"
												: "border-border/80 bg-background/80 text-muted-foreground hover:border-primary/25 hover:text-foreground border backdrop-blur-sm"
										)}
									>
										{category}
										<span
											className={cn(
												"tabular-nums",
												isActive ? "text-primary-foreground/75" : "text-muted-foreground/70"
											)}
										>
											{categoryCounts[category]}
										</span>
									</button>
								)
							})}
						</div>

						<FaqSupportLinks className="border-border/70 mt-10 hidden border-t pt-8 lg:block" />
					</MotionEffect>
				</div>

				{/* Every question stays mounted; non-active categories are hidden with CSS so the
				    answers remain in the DOM and crawlable. */}
				<div className="min-w-0 self-start">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 24 }}
						delay={0.06}
						transition={{ duration: 0.5 }}
					>
						<div
							id="faq-panel"
							role="tabpanel"
							aria-label={`${activeCategory} questions`}
							className="border-border/70 bg-background/85 overflow-hidden rounded-2xl border shadow-[0_24px_60px_-36px_rgba(18,6,32,0.35)] backdrop-blur-sm"
						>
							<div className="border-border/60 flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-7">
								<div>
									<p className="text-foreground text-sm font-semibold tracking-tight">
										{activeCategory}
									</p>
									<p className="text-muted-foreground mt-0.5 text-xs">
										{visibleFaqs.length}{" "}
										{visibleFaqs.length === 1 ? "question" : "questions"} in this topic
									</p>
								</div>
							</div>

							<Accordion
								key={activeCategory}
								defaultValue={[firstQuestion]}
								hiddenUntilFound
								className="divide-border/60 divide-y px-2 sm:px-3"
							>
								{faqs.map(faq => (
									<AccordionItem
										key={faq.question}
										value={faq.question}
										className={cn(
											"border-0 not-last:border-b-0",
											faq.category !== activeCategory && "hidden"
										)}
									>
										<AccordionTrigger className="hover:text-primary min-h-14 gap-4 px-3 py-4 text-[0.95rem] font-semibold tracking-tight hover:no-underline sm:px-4 sm:text-base">
											{faq.question}
										</AccordionTrigger>
										<AccordionContent className="text-muted-foreground px-3 pb-5 text-sm leading-relaxed sm:px-4 sm:pr-12">
											<p>{faq.answer}</p>
										</AccordionContent>
									</AccordionItem>
								))}
							</Accordion>
						</div>

						<FaqSupportLinks className="border-border/70 mt-10 border-t pt-6 lg:hidden" />
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
