"use client"

import * as React from "react"
import { BookOpen01Icon, LegalDocument01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import { PRIVACY_POLICY } from "@/features/legal/lib/privacy-policy-content"
import {
	TERMS_OF_USE,
	type LegalPolicyDocument,
	type LegalPolicySection,
} from "@/features/legal/lib/terms-of-use-content"

export interface SignupLegalConsentProps {
	idPrefix?: string
	consented: boolean
	onConsentChange: (next: boolean) => void
	disabled?: boolean
	/** Verb used in the main consent copy, e.g. "Continue" or "Create account". */
	actionLabel?: string
	className?: string
}

function PolicyBullets({ items }: { items: string[] }) {
	return (
		<ul className="text-muted-foreground list-disc space-y-1 pl-4 text-sm leading-relaxed">
			{items.map(item => (
				<li key={item}>{item}</li>
			))}
		</ul>
	)
}

function SectionBody({ section }: { section: LegalPolicySection }) {
	return (
		<div className="space-y-2">
			{section.paragraphs?.map(paragraph => (
				<p key={paragraph.slice(0, 64)} className="text-muted-foreground text-sm leading-relaxed">
					{paragraph}
				</p>
			))}
			{section.bullets ? <PolicyBullets items={section.bullets} /> : null}
			{section.subsections?.map(subsection => (
				<div key={subsection.title} className="space-y-1.5 pt-1">
					<h5 className="text-foreground text-sm font-semibold">{subsection.title}</h5>
					{subsection.paragraphs?.map(paragraph => (
						<p
							key={paragraph.slice(0, 64)}
							className="text-muted-foreground text-sm leading-relaxed"
						>
							{paragraph}
						</p>
					))}
					{subsection.bullets ? <PolicyBullets items={subsection.bullets} /> : null}
				</div>
			))}
		</div>
	)
}

function LegalPolicyBody({ document }: { document: LegalPolicyDocument }) {
	return (
		<div className="space-y-4 px-4 pb-6">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
				Effective {document.effectiveDate}
			</p>
			{document.intro.map(paragraph => (
				<p key={paragraph.slice(0, 64)} className="text-muted-foreground text-sm leading-relaxed">
					{paragraph}
				</p>
			))}
			{document.sections.map(section => (
				<div key={section.title} className="space-y-2">
					<h4 className="text-foreground text-sm font-semibold tracking-tight">{section.title}</h4>
					<SectionBody section={section} />
				</div>
			))}
		</div>
	)
}

function PolicyLink({
	title,
	document,
	icon,
}: {
	title: string
	document: LegalPolicyDocument
	icon: typeof BookOpen01Icon
}) {
	return (
		<Sheet>
			<SheetTrigger className="text-primary inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline">
				<HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={1.75} />
				{title}
			</SheetTrigger>
			<SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
				<SheetHeader>
					<SheetTitle>{document.title}</SheetTitle>
					<SheetDescription>Effective {document.effectiveDate}</SheetDescription>
				</SheetHeader>
				<LegalPolicyBody document={document} />
			</SheetContent>
		</Sheet>
	)
}

export function SignupLegalConsent({
	idPrefix = "signup-legal",
	consented,
	onConsentChange,
	disabled = false,
	actionLabel = "Continue",
	className,
}: SignupLegalConsentProps) {
	const consentId = `${idPrefix}-consent`

	return (
		<div className={cn("space-y-2", className)}>
			<div
				className={cn(
					"flex items-start gap-2.5 rounded-lg border px-3 py-2.5",
					disabled && "opacity-60",
					consented ? "border-primary/40 bg-primary/8" : "border-border bg-muted/40"
				)}
			>
				<Checkbox
					id={consentId}
					checked={consented}
					disabled={disabled}
					onCheckedChange={checked => onConsentChange(checked === true)}
					aria-label="Agree to General Terms and Privacy Policy"
					className="mt-0.5 shrink-0 after:content-none"
				/>
				<p className="text-muted-foreground min-w-0 text-xs leading-snug">
					By clicking &ldquo;{actionLabel}&rdquo; or &ldquo;Continue with Google&rdquo; you agree to
					the{" "}
					<PolicyLink title="General Terms" document={TERMS_OF_USE} icon={BookOpen01Icon} /> and{" "}
					<PolicyLink
						title="Privacy Policy"
						document={PRIVACY_POLICY}
						icon={LegalDocument01Icon}
					/>
					.
				</p>
			</div>
		</div>
	)
}
