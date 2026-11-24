"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { Separator } from "@/core/components/ui/separator"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import type {
	LegalPolicyDocument,
	LegalPolicySection,
} from "@/features/legal/lib/terms-of-use-content"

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

interface LegalPolicyDocumentSheetProps {
	document: LegalPolicyDocument
	/** Called when the sheet opens (marks the reference as opened for consent gates). */
	onOpen?: () => void
	triggerClassName?: string
	children: React.ReactNode
}

/**
 * Opens Terms / Privacy (or any {@link LegalPolicyDocument}) in a side sheet
 * so the user stays on the current tab / dialog.
 */
export function LegalPolicyDocumentSheet({
	document,
	onOpen,
	triggerClassName,
	children,
}: LegalPolicyDocumentSheetProps) {
	return (
		<Sheet
			onOpenChange={open => {
				if (open) onOpen?.()
			}}
		>
			<SheetTrigger
				className={cn("w-full text-left", triggerClassName)}
				onPointerDown={e => e.stopPropagation()}
				onClick={e => e.stopPropagation()}
			>
				{children}
			</SheetTrigger>

			<SheetContent
				side="right"
				overlayClassName="z-[60]"
				className="z-[60] w-full gap-0 overflow-hidden p-0 sm:max-w-lg"
			>
				<SheetHeader className="border-border/60 shrink-0 border-b pb-3">
					<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
						Effective {document.effectiveDate}
					</p>
					<SheetTitle className="text-base leading-snug text-balance">{document.title}</SheetTitle>
					<SheetDescription className="text-xs leading-snug">
						Scroll to read the full document. Close this panel to return to consent.
					</SheetDescription>
				</SheetHeader>

				<div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
					{document.intro.map(paragraph => (
						<p
							key={paragraph.slice(0, 64)}
							className="text-muted-foreground text-justify text-[0.6875rem] leading-snug"
						>
							<PolicyText text={paragraph} />
						</p>
					))}

					<Separator />

					{document.sections.map((section, index) => (
						<React.Fragment key={section.title}>
							<div className="space-y-2">
								<h3 className="text-foreground text-sm font-semibold tracking-tight">
									{section.title}
								</h3>
								<SectionBody section={section} />
							</div>
							{index < document.sections.length - 1 ? <Separator className="opacity-40" /> : null}
						</React.Fragment>
					))}
				</div>
			</SheetContent>
		</Sheet>
	)
}
