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
import { faqSections } from "@/features/home/lib/faq-accordion-content"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const faqJsonLd = {
	"@context": "https://schema.org",
	"@type": "FAQPage",
	"mainEntity": faqSections.flatMap(section =>
		section.items.map(faq => ({
			"@type": "Question",
			"name": faq.question,
			"acceptedAnswer": { "@type": "Answer", "text": faq.answer },
		}))
	),
}

const emphasizedFaqText = "“Apply as an ENP”"
const onboardingRequirements =
	"QLegal’s ENP onboarding, KYC, certification, and facility requirements"
const commissionedInstructionsPrefix = "Once commissioned, complete "
const commissionedInstructionsMiddle =
	" to activate your ENP account and start providing electronic notarization services through QLegal. Click "
const commissionedInstructionsSuffix = " for complete instruction."

function FaqAnswer({ answer }: { answer: string }) {
	return answer.split("\n\n").map(paragraph => {
		if (paragraph.startsWith(commissionedInstructionsPrefix)) {
			return (
				<p key={paragraph}>
					{commissionedInstructionsPrefix}
					<strong className="text-foreground font-bold">{onboardingRequirements}</strong>
					{commissionedInstructionsMiddle}
					<Link
						href={"/enp-commission-application" as Route}
						className="text-primary font-medium underline underline-offset-2"
					>
						Apply as an ENP
					</Link>
					{commissionedInstructionsSuffix}
				</p>
			)
		}

		const [beforeEmphasis, afterEmphasis] = paragraph.split(emphasizedFaqText)

		return (
			<p key={paragraph}>
				{beforeEmphasis}
				{afterEmphasis === undefined ? null : (
					<>
						<strong className="text-foreground font-bold">{emphasizedFaqText}</strong>
						{afterEmphasis}
					</>
				)}
			</p>
		)
	})
}

export function FAQ() {
	const [query, setQuery] = React.useState("")
	const [openSection, setOpenSection] = React.useState<string | null>(null)
	const normalizedQuery = query.trim().toLowerCase()
	const isSearching = normalizedQuery.length > 0

	const visibleSections = React.useMemo(() => {
		if (!isSearching) return faqSections

		return faqSections
			.map(section => ({
				...section,
				items: section.items.filter(
					faq =>
						faq.question.toLowerCase().includes(normalizedQuery) ||
						faq.answer.toLowerCase().includes(normalizedQuery) ||
						section.title.toLowerCase().includes(normalizedQuery)
				),
			}))
			.filter(section => section.items.length > 0)
	}, [isSearching, normalizedQuery])

	const resultCount = visibleSections.reduce((count, section) => count + section.items.length, 0)
	const openSections = isSearching
		? visibleSections.map(section => section.title)
		: openSection
			? [openSection]
			: []

	return (
		<section id="faqs" className="relative overflow-hidden py-16 lg:py-20">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
			/>

			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />

			<div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-8 max-w-2xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						Frequently Asked Questions
					</p>
					<h2 className="text-foreground mt-3 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
						Choose the account that fits your needs
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-base leading-relaxed lg:text-lg">
						Enrollment, fees, account features, commissioning, document eligibility, and QLegal
						policies for clients, businesses, and lawyers applying as Electronic Notaries Public.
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

				{isSearching ? (
					<p className="text-muted-foreground mt-8 text-center text-sm">
						{resultCount === 0
							? "No matching questions."
							: `${resultCount} ${resultCount === 1 ? "result" : "results"}`}
					</p>
				) : null}

				<div
					id="faq-panel"
					role="region"
					aria-label={isSearching ? "Search results" : "FAQ questions"}
					className="mt-8"
				>
					{visibleSections.length === 0 ? (
						<p className="text-muted-foreground py-8 text-center text-sm">
							No questions available.
						</p>
					) : (
						<Accordion
							value={openSections}
							multiple={isSearching}
							onValueChange={values => {
								if (!isSearching) setOpenSection((values.at(-1) as string | undefined) ?? null)
							}}
							className="divide-border/60 divide-y"
						>
							{visibleSections.map(section => (
								<AccordionItem key={section.title} value={section.title} className="w-full">
									<AccordionTrigger className="text-primary py-5 text-xl font-bold tracking-tight hover:no-underline sm:text-2xl">
										{section.title}
									</AccordionTrigger>
									<AccordionContent className="pb-4">
										<Accordion className="divide-border/60 divide-y">
											{section.items.map(faq => (
												<AccordionItem key={faq.question} value={faq.question}>
													<AccordionTrigger className="hover:text-primary py-4 text-[0.95rem] font-semibold tracking-tight hover:no-underline sm:text-base">
														{faq.question}
													</AccordionTrigger>
													<AccordionContent className="text-muted-foreground space-y-4 pb-5 leading-relaxed">
														<FaqAnswer answer={faq.answer} />
													</AccordionContent>
												</AccordionItem>
											))}
										</Accordion>
									</AccordionContent>
								</AccordionItem>
							))}
						</Accordion>
					)}
				</div>

				<div className="border-border/60 mt-12 space-y-6 border-t pt-8">
					<div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
						<div>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Still have questions?
							</p>
							<p className="text-muted-foreground mt-1 text-justify text-sm leading-relaxed">
								Request the enrollment agreement, fee schedule, or talk with our team.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-4">
							<a
								href="mailto:inquiries@quanbyit.com"
								className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold hover:opacity-90"
							>
								inquiries@quanbyit.com
								<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" />
							</a>
							<Link
								href={"/talk-to-sales" as Route}
								className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors"
							>
								Talk to Sales
							</Link>
						</div>
					</div>
					<p className="text-muted-foreground text-justify text-xs leading-relaxed">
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
