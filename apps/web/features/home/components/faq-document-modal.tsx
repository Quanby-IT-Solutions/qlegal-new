"use client"

import * as React from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { DialogContent, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { FaqBlocks } from "@/features/home/components/faq-blocks"
import type { FaqEntry } from "@/features/home/lib/faq-content"
import { extractFaqSections } from "@/features/home/lib/faq-section-utils"

interface FaqDocumentModalProps {
	faq: FaqEntry
	onBack?: () => void
}

export function FaqDocumentModal({ faq, onBack }: FaqDocumentModalProps) {
	const contentRef = React.useRef<HTMLDivElement>(null)
	const [activeSectionId, setActiveSectionId] = React.useState<string | null>(null)

	const sections = React.useMemo(() => extractFaqSections(faq.blocks), [faq])

	React.useEffect(() => {
		setActiveSectionId(null)
	}, [faq])

	function scrollToSection(sectionId: string) {
		const container = contentRef.current
		const target = container?.querySelector<HTMLElement>(`#${CSS.escape(sectionId)}`)
		if (!container || !target) return

		setActiveSectionId(sectionId)
		const containerTop = container.getBoundingClientRect().top
		const targetTop = target.getBoundingClientRect().top
		container.scrollTo({
			top: container.scrollTop + (targetTop - containerTop) - 8,
			behavior: "smooth",
		})
	}

	return (
		<DialogContent
			showCloseButton={!onBack}
			className="flex max-h-[min(90vh,800px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
		>
			{onBack ? (
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="absolute top-2 right-2 z-10"
					onClick={onBack}
					aria-label="Back to previous question"
				>
					<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
				</Button>
			) : null}
			<DialogHeader className="border-border/60 shrink-0 border-b px-5 py-4 pr-12 sm:text-left">
				{onBack ? (
					<button
						type="button"
						onClick={onBack}
						className="text-muted-foreground hover:text-foreground mb-2 text-xs font-medium"
					>
						Back
					</button>
				) : null}
				<DialogTitle className="text-base leading-snug font-semibold tracking-tight sm:text-lg">
					{faq.question}
				</DialogTitle>
			</DialogHeader>

			<div className="flex min-h-0 flex-1 flex-col lg:flex-row">
				<aside className="border-border/60 shrink-0 border-b lg:w-56 lg:border-r lg:border-b-0 xl:w-64">
					<p className="text-muted-foreground px-4 pt-3 pb-1 text-[11px] font-medium tracking-wide uppercase lg:px-3">
						On this page
					</p>
					<nav
						className="flex gap-1 overflow-x-auto px-3 pb-3 lg:max-h-[min(calc(90vh-7rem),680px)] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:px-2 lg:pb-4"
						aria-label="Policy sections"
					>
						{sections.map((section, index) => {
							const isActive = activeSectionId === section.id
							return (
								<button
									key={`${section.id}-${index}`}
									type="button"
									onClick={() => scrollToSection(section.id)}
									className={cn(
										"shrink-0 rounded-md px-2.5 py-1.5 text-left text-xs leading-snug transition-colors lg:w-full lg:shrink",
										isActive
											? "bg-primary/10 text-primary font-medium"
											: "text-muted-foreground hover:bg-muted hover:text-foreground"
									)}
								>
									{section.title}
								</button>
							)
						})}
					</nav>
				</aside>

				<div
					ref={contentRef}
					className="text-muted-foreground min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm leading-relaxed"
				>
					<FaqBlocks blocks={faq.blocks} withSectionIds />
				</div>
			</div>
		</DialogContent>
	)
}
