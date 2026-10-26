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
import { Input } from "@/core/components/ui/input"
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

const HOW_IT_WORKS_QUESTION = "How does eNotarization work?"
const HOW_IT_WORKS_ENTRY_ID = "how-it-works-faq-entry"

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
							<p key={key} className="leading-relaxed">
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
							<ul key={key} className="list-disc space-y-1.5 pl-5 leading-relaxed">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						)
					case "ol":
						return (
							<ol key={key} className="list-decimal space-y-1.5 pl-5 leading-relaxed">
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
	const [activeCategory, setActiveCategory] = React.useState<FaqCategory>("General Information")
	const [searchQuery, setSearchQuery] = React.useState("")
	const [expandedFaqs, setExpandedFaqs] = React.useState<string[]>([])
	const deferredQuery = React.useDeferredValue(searchQuery)
	const normalizedQuery = deferredQuery.trim().toLowerCase()

	React.useEffect(() => {
		const revealHowItWorksFaq = () => {
			setSearchQuery("")
			setActiveCategory("Electronic Notarization")
			setExpandedFaqs([HOW_IT_WORKS_QUESTION])
		}
		const handleHashChange = () => {
			if (window.location.hash === "#how-it-works-faq") revealHowItWorksFaq()
		}
		const handleLinkClick = (event: MouseEvent) => {
			if (!(event.target instanceof Element)) return
			const link = event.target.closest("a[href]")
			if (
				link instanceof HTMLAnchorElement &&
				link.hash === "#how-it-works-faq" &&
				link.pathname === window.location.pathname
			) {
				revealHowItWorksFaq()
			}
		}

		handleHashChange()
		window.addEventListener("hashchange", handleHashChange)
		document.addEventListener("click", handleLinkClick)
		return () => {
			window.removeEventListener("hashchange", handleHashChange)
			document.removeEventListener("click", handleLinkClick)
		}
	}, [])

	React.useEffect(() => {
		if (
			window.location.hash !== "#how-it-works-faq" ||
			activeCategory !== "Electronic Notarization"
		) {
			return
		}
		const frame = window.requestAnimationFrame(() => {
			document
				.getElementById(HOW_IT_WORKS_ENTRY_ID)
				?.scrollIntoView?.({ behavior: "smooth", block: "start" })
		})
		return () => window.cancelAnimationFrame(frame)
	}, [activeCategory, expandedFaqs])

	const visibleFaqs = React.useMemo(() => {
		if (normalizedQuery) {
			return faqsWithPlainText.filter(
				faq =>
					faq.question.toLowerCase().includes(normalizedQuery) ||
					faq.answer.toLowerCase().includes(normalizedQuery)
			)
		}
		return faqsWithPlainText.filter(faq => faq.category === activeCategory)
	}, [activeCategory, normalizedQuery])

	return (
		<section
			id="faqs"
			aria-labelledby="faqs-heading"
			className="bg-background relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
		>
			<span id="how-it-works-faq" className="absolute top-0 scroll-mt-24" aria-hidden />
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
			/>

			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-2xl text-center"
				>
					<h2
						id="faqs-heading"
						className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl md:text-[2.5rem] dark:text-white"
					>
						How it Works
					</h2>
					<label className="relative mx-auto mt-4 block max-w-xl sm:mt-5">
						<span className="sr-only">Search FAQs</span>
						<HugeiconsIcon
							icon={Search01Icon}
							strokeWidth={2}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
							aria-hidden
						/>
						<Input
							type="search"
							value={searchQuery}
							onChange={event => setSearchQuery(event.target.value)}
							placeholder="Search questions…"
							autoComplete="off"
							className="h-11 border-[var(--brand-navy)]/15 bg-white pl-10 shadow-none dark:bg-[var(--brand-midnight-elevated)]"
						/>
					</label>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 22 }}
					delay={0.08}
					transition={{ duration: 0.5, ease: "easeOut" }}
				>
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
									{category === "For Electronic Notary Publics (ENPs)"
										? "For ENPs"
										: category === "Electronic Notarization"
											? "ENotarization"
											: category === "General Information"
												? "General"
												: category === "Legal Compliance"
													? "Security"
													: category}
								</button>
							)
						})}
					</div>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 22 }}
					delay={0.12}
					transition={{ duration: 0.5, ease: "easeOut" }}
				>
					<div
						id="faq-panel"
						role="tabpanel"
						aria-label={normalizedQuery ? "Search results" : `${activeCategory} questions`}
						className="mt-6"
					>
						{visibleFaqs.length > 0 ? (
							<Accordion
								key={normalizedQuery || activeCategory}
								value={expandedFaqs}
								onValueChange={setExpandedFaqs}
								className="divide-border/60 divide-y"
							>
								{visibleFaqs.map(faq => (
									<AccordionItem
										key={faq.question}
										id={faq.question === HOW_IT_WORKS_QUESTION ? HOW_IT_WORKS_ENTRY_ID : undefined}
										value={faq.question}
										className="scroll-mt-24 border-0"
									>
										<AccordionTrigger
											className={cn(
												"hover:text-primary gap-3 py-4 text-left text-sm font-semibold tracking-tight hover:no-underline sm:gap-4 sm:text-[0.95rem]",
												faq.question === HOW_IT_WORKS_QUESTION && "text-base sm:text-lg"
											)}
										>
											{faq.question}
										</AccordionTrigger>
										<AccordionContent
											className={cn(
												"text-muted-foreground pb-4 text-sm leading-relaxed",
												faq.question === HOW_IT_WORKS_QUESTION &&
													"text-foreground text-base leading-7 font-medium sm:text-lg sm:leading-8 [&_li]:pl-1 [&_ol]:space-y-4"
											)}
										>
											<FaqBlocks blocks={faq.blocks} />
										</AccordionContent>
									</AccordionItem>
								))}
							</Accordion>
						) : (
							<p className="text-muted-foreground py-8 text-sm">
								No questions match “{deferredQuery.trim()}”. Try another search term.
							</p>
						)}
					</div>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					delay={0.14}
					transition={{ duration: 0.45, ease: "easeOut" }}
				>
					<div className="border-border/60 mt-10 flex flex-col items-start justify-between gap-4 border-t pt-8 sm:flex-row sm:items-center">
						<p className="text-muted-foreground text-sm leading-relaxed">
							Still have questions? Our team can walk you through enrollment and fees.
						</p>
						<div className="flex flex-wrap items-center gap-4">
							<a
								href="mailto:inquiries@notario.ph"
								className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold transition-opacity hover:opacity-90"
							>
								inquiries@notario.ph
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
				</MotionEffect>
			</div>
		</section>
	)
}
