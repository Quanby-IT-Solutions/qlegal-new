"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { FaqBlocks } from "@/features/home/components/faq-blocks"
import { FaqDocumentModal } from "@/features/home/components/faq-document-modal"
import {
	faqBlocksToPlainText,
	faqCategories,
	faqs,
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

export function FAQ() {
	const [activeCategory, setActiveCategory] = React.useState<FaqCategory>("Enrollment")
	const [query, setQuery] = React.useState("")
	const [selectedFaq, setSelectedFaq] = React.useState<FaqEntry | null>(null)
	const [faqHistory, setFaqHistory] = React.useState<FaqEntry[]>([])

	function openFaq(faq: FaqEntry) {
		setFaqHistory([])
		setSelectedFaq(faq)
	}

	function openNestedFaq(question: string) {
		const nestedFaq = faqs.find(faq => faq.question === question)
		if (!nestedFaq || !selectedFaq) return
		setFaqHistory(history => [...history, selectedFaq])
		setSelectedFaq(nestedFaq)
	}

	function closeFaqDialog(open: boolean) {
		if (open) return
		const previous = faqHistory.at(-1)
		if (previous) {
			goBackInFaq()
			return
		}
		setSelectedFaq(null)
		setFaqHistory([])
	}

	function goBackInFaq() {
		const previous = faqHistory.at(-1)
		if (!previous) return
		setFaqHistory(history => history.slice(0, -1))
		setSelectedFaq(previous)
	}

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
		return faqsWithPlainText.filter(
			faq => faq.category === activeCategory && !faq.nestedUnder
		)
	}, [activeCategory, isSearching, matchedFaqs])

	const lastSelectedFaqRef = React.useRef<FaqEntry | null>(null)
	if (selectedFaq) lastSelectedFaqRef.current = selectedFaq
	const displayedFaq = selectedFaq ?? lastSelectedFaqRef.current
	const displayedDocumentFaq = displayedFaq?.sectionNav ? displayedFaq : null
	const displayedSimpleFaq = displayedFaq && !displayedFaq.sectionNav ? displayedFaq : null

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
						Choose the account that fits your needs
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-base leading-relaxed lg:text-lg">
						Enrollment, fees, account features, commissioning, and QLegal policies for clients,
						businesses, and lawyers applying as Electronic Notaries Public.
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
					className="divide-border/60 mt-2 divide-y"
				>
					{visibleFaqs.length === 0 ? (
						<p className="text-muted-foreground py-8 text-center text-sm">
							No questions in this category.
						</p>
					) : (
						visibleFaqs.map(faq => (
							<button
								key={faq.question}
								type="button"
								onClick={() => openFaq(faq)}
								className="hover:text-primary group flex w-full items-start justify-between gap-4 py-5 text-left transition-colors"
							>
								<span className="min-w-0 flex-1">
									{isSearching ? (
										<span className="text-primary/80 mb-1.5 block text-[0.7rem] font-semibold tracking-[0.14em] uppercase">
											{faq.category}
										</span>
									) : null}
									<span className="text-[0.95rem] font-semibold tracking-tight sm:text-base">
										{faq.question}
									</span>
								</span>
								<HugeiconsIcon
									icon={ArrowRight01Icon}
									strokeWidth={2}
									className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0 transition-colors"
									aria-hidden
								/>
							</button>
						))
					)}
				</div>

				<Dialog open={selectedFaq !== null} onOpenChange={closeFaqDialog}>
					{displayedDocumentFaq ? (
						<FaqDocumentModal
							faq={displayedDocumentFaq}
							onBack={selectedFaq && faqHistory.length > 0 ? goBackInFaq : undefined}
						/>
					) : displayedSimpleFaq ? (
						<DialogContent className="max-h-[min(85vh,720px)] gap-0 overflow-hidden p-0 sm:max-w-2xl">
							<DialogHeader className="border-border/60 border-b px-5 py-4 pr-12 sm:text-left">
								{selectedFaq && faqHistory.length > 0 ? (
									<button
										type="button"
										onClick={goBackInFaq}
										className="text-muted-foreground hover:text-foreground mb-2 text-xs font-medium"
									>
										Back
									</button>
								) : null}
								<DialogTitle className="text-base leading-snug font-semibold tracking-tight sm:text-lg">
									{displayedSimpleFaq.question}
								</DialogTitle>
							</DialogHeader>
							<div className="text-muted-foreground max-h-[min(calc(85vh-5rem),640px)] overflow-y-auto px-5 py-4 text-sm leading-relaxed">
								<FaqBlocks
									blocks={displayedSimpleFaq.blocks}
									onNestedFaqClick={openNestedFaq}
								/>
							</div>
						</DialogContent>
					) : null}
				</Dialog>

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
