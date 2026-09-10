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
import {
	faqBlocksToPlainText,
	faqCategories,
	faqs,
	type FaqBlock,
	type FaqCategory,
	type FaqEntry,
} from "@/features/home/lib/faq-content"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const faqsWithPlainText: Array<FaqEntry & { answer: string }> = faqs.map(faq => ({
	...faq,
	answer: faqBlocksToPlainText(faq.blocks),
}))

const faqJsonLd = {
	"@context": "https://schema.org",
	"@type": "FAQPage",
	"mainEntity": faqsWithPlainText.map(faq => ({
		"@type": "Question",
		"name": faq.question,
		"acceptedAnswer": {
			"@type": "Answer",
			"text": faq.answer,
		},
	})),
}

function FaqBlocks({ blocks }: { blocks: FaqBlock[] }) {
	return (
		<div className="space-y-3">
			{blocks.map((block, index) => {
				const key = `${block.type}-${index}`
				switch (block.type) {
					case "h":
						return (
							<p
								key={key}
								className="text-foreground pt-1 text-sm font-semibold tracking-tight first:pt-0"
							>
								{block.text}
							</p>
						)
					case "p":
						return (
							<p key={key} className="text-justify">
								{block.text}
							</p>
						)
					case "note":
						return (
							<p
								key={key}
								className="border-border/70 bg-muted/40 text-foreground/90 rounded-lg border px-3 py-2 text-sm leading-relaxed"
							>
								{block.text}
							</p>
						)
					case "ul":
						return (
							<ul key={key} className="list-disc space-y-1.5 pl-5 text-justify">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						)
					case "ol":
						return (
							<ol key={key} className="list-decimal space-y-1.5 pl-5 text-justify">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ol>
						)
					case "table":
						return (
							<div key={key} className="border-border/70 overflow-x-auto rounded-lg border">
								<table className="w-full min-w-[20rem] text-left text-sm">
									<thead className="bg-muted/50">
										<tr>
											{block.headers.map(header => (
												<th
													key={header}
													className="text-foreground border-border/60 border-b px-3 py-2 font-semibold"
												>
													{header}
												</th>
											))}
										</tr>
									</thead>
									<tbody>
										{block.rows.map(row => (
											<tr key={row.join("|")} className="border-border/50 border-b last:border-0">
												{row.map((cell, cellIndex) => (
													<td
														key={`${row[0]}-${cellIndex}`}
														className="text-muted-foreground px-3 py-2 align-top"
													>
														{cell}
													</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)
				}
			})}
		</div>
	)
}

export function FAQ() {
	const [activeCategory, setActiveCategory] = React.useState<FaqCategory>("Enrollment")
	const [query, setQuery] = React.useState("")

	const normalizedQuery = query.trim().toLowerCase()
	const isSearching = normalizedQuery.length > 0

	const matchedFaqs = React.useMemo(() => {
		if (!isSearching) return faqsWithPlainText
		return faqsWithPlainText.filter(
			faq =>
				faq.question.toLowerCase().includes(normalizedQuery) ||
				faq.answer.toLowerCase().includes(normalizedQuery) ||
				faq.category.toLowerCase().includes(normalizedQuery)
		)
	}, [isSearching, normalizedQuery])

	const visibleFaqs = React.useMemo(() => {
		if (isSearching) return matchedFaqs
		return faqsWithPlainText.filter(faq => faq.category === activeCategory)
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
						Applicant-ENP enrollment questions
					</h2>
					<p className="text-muted-foreground mt-4 text-base leading-relaxed lg:text-lg">
						Enrollment, fees, account features, commissioning, and NotarioPH policies for lawyers
						applying as Electronic Notaries Public.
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
						{faqCategories.map(category => {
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
						{faqsWithPlainText.map(faq => {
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
									<AccordionContent className="text-muted-foreground pb-5 text-sm leading-relaxed sm:pr-10">
										{isSearching ? (
											<p className="text-primary/80 mb-2 text-[0.7rem] font-semibold tracking-[0.14em] uppercase">
												{faq.category}
											</p>
										) : null}
										<FaqBlocks blocks={faq.blocks} />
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
