"use client"

import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@/core/components/ui/accordion"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type {
	LegalPolicyDocument,
	LegalPolicySection,
} from "@/features/legal/lib/terms-of-use-content"

interface LegalPolicyPageProps {
	document: LegalPolicyDocument
	relatedHref: Route
	relatedLabel: string
	supportEmail?: string
	dpoEmail?: string
	compactHeading?: boolean
}

function sectionId(title: string) {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
}

function PolicyText({ text }: { text: string }) {
	const parts = text.split("Privacy Policy")
	if (parts.length === 1) return text
	return parts.map((part, index) => (
		<span key={`${index}-${part.slice(0, 12)}`}>
			{part}
			{index < parts.length - 1 ? (
				<Link
					href={"/privacy-policy" as Route}
					className="text-primary underline underline-offset-2"
				>
					Privacy Policy
				</Link>
			) : null}
		</span>
	))
}

function PolicyBullets({ items }: { items: string[] }) {
	return (
		<ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-snug">
			{items.map(item => (
				<li key={item}>{item}</li>
			))}
		</ul>
	)
}

function SectionBody({ section }: { section: LegalPolicySection }) {
	return (
		<div className="space-y-2.5">
			{section.paragraphs?.map(paragraph => (
				<p
					key={paragraph.slice(0, 64)}
					className="text-muted-foreground text-justify text-sm leading-snug"
				>
					<PolicyText text={paragraph} />
				</p>
			))}
			{section.bullets ? <PolicyBullets items={section.bullets} /> : null}
			{section.subsections?.map((subsection, index) => (
				<div key={subsection.title ?? `section-block-${index}`} className="space-y-2 pt-1">
					{subsection.title ? (
						<h3 className="text-foreground text-sm font-semibold">{subsection.title}</h3>
					) : null}
					{subsection.paragraphs?.map(paragraph => (
						<p
							key={paragraph.slice(0, 64)}
							className="text-muted-foreground text-justify text-sm leading-snug"
						>
							<PolicyText text={paragraph} />
						</p>
					))}
					{subsection.bullets ? <PolicyBullets items={subsection.bullets} /> : null}
				</div>
			))}
		</div>
	)
}

export function LegalPolicyPage({
	document,
	relatedHref,
	relatedLabel,
	supportEmail = "support@quanbyit.com",
	dpoEmail = "dpo@quanbyit.com",
	compactHeading = false,
}: LegalPolicyPageProps) {
	const introPreview = document.intro.slice(0, 2)
	const introRest = document.intro.slice(2)

	return (
		<div className="bg-background min-h-screen">
			<header className="border-border/70 bg-background/90 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
					<div className="flex min-w-0 items-center gap-3">
						<Link
							href={"/" as Route}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"text-muted-foreground h-8 gap-1.5 px-2"
							)}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={1.75} />
							<span className="sr-only sm:not-sr-only">Home</span>
						</Link>
						<Logo href={"/" as Route} text={brand.name} size="sm" />
					</div>
					<div className="flex items-center gap-2">
						<Link
							href={relatedHref}
							className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 text-xs")}
						>
							{relatedLabel}
						</Link>
						<ThemeSwitcher />
					</div>
				</div>
			</header>

			<div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:px-8">
				<aside className="lg:sticky lg:top-16 lg:self-start">
					<p className="text-muted-foreground mb-2 text-[0.6875rem] font-medium tracking-wide uppercase">
						On this page
					</p>
					<nav className="border-border/70 max-h-[70vh] space-y-0.5 overflow-y-auto rounded-xl border p-2 text-sm">
						{document.sections.map(section => (
							<a
								key={section.title}
								href={`#${sectionId(section.title)}`}
								className="text-muted-foreground hover:bg-muted hover:text-foreground block rounded-md px-2.5 py-1.5 text-xs leading-snug transition-colors"
							>
								{section.title}
							</a>
						))}
					</nav>
				</aside>

				<article className="min-w-0">
					<header className="border-border/60 space-y-2 border-b pb-5">
						<p
							className={cn(
								"text-muted-foreground font-medium tracking-wide uppercase",
								compactHeading ? "text-[0.6875rem]" : "text-xs"
							)}
						>
							Effective {document.effectiveDate}
						</p>
						<h1
							className={cn(
								"text-foreground font-semibold tracking-tight text-balance",
								compactHeading ? "text-base sm:text-lg" : "text-2xl sm:text-3xl"
							)}
						>
							{document.title}
						</h1>
						<p className="text-muted-foreground text-xs leading-snug sm:text-sm">
							Expand a section below to read details, or jump from the table of contents.
						</p>
					</header>

					<div className="mt-5 space-y-2.5">
						{introPreview.map(paragraph => (
							<p
								key={paragraph.slice(0, 48)}
								className={cn(
									"text-muted-foreground text-justify leading-snug",
									compactHeading ? "text-[0.6875rem]" : "text-sm"
								)}
							>
								{paragraph}
							</p>
						))}
						{introRest.length > 0 ? (
							<Accordion>
								<AccordionItem value="intro-more" className="border-border/60 border-b-0">
									<AccordionTrigger className="text-primary py-2 text-xs font-medium hover:no-underline">
										Show full introduction
									</AccordionTrigger>
									<AccordionContent className="space-y-2.5 pb-3">
										{introRest.map(paragraph => (
											<p
												key={paragraph.slice(0, 48)}
												className={cn(
													"text-muted-foreground text-justify leading-snug",
													compactHeading ? "text-[0.6875rem]" : "text-sm"
												)}
											>
												{paragraph}
											</p>
										))}
									</AccordionContent>
								</AccordionItem>
							</Accordion>
						) : null}
					</div>

					<div className="border-border/70 mt-6 overflow-hidden rounded-xl border">
						<Accordion multiple className="divide-border/70 divide-y">
							{document.sections.map(section => {
								const id = sectionId(section.title)
								return (
									<AccordionItem
										key={section.title}
										value={id}
										id={id}
										className="scroll-mt-20 border-b-0 px-3 sm:px-4"
									>
										<AccordionTrigger className="hover:text-primary py-3 text-sm font-semibold tracking-tight hover:no-underline sm:text-[0.95rem]">
											{section.title}
										</AccordionTrigger>
										<AccordionContent className="pb-4">
											<SectionBody section={section} />
										</AccordionContent>
									</AccordionItem>
								)
							})}
						</Accordion>
					</div>

					<footer className="border-border/60 text-muted-foreground mt-8 space-y-2 border-t pt-5 text-sm">
						<p>
							Questions? Contact{" "}
							<a
								href={`mailto:${supportEmail}`}
								className="text-primary underline underline-offset-2"
							>
								{supportEmail}
							</a>{" "}
							or our Data Protection Officer at{" "}
							<a href={`mailto:${dpoEmail}`} className="text-primary underline underline-offset-2">
								{dpoEmail}
							</a>
							.
						</p>
						<p>
							Also see our{" "}
							<Link href={relatedHref} className="text-primary underline underline-offset-2">
								{relatedLabel}
							</Link>
							.
						</p>
					</footer>
				</article>
			</div>
		</div>
	)
}
