"use client"

import * as React from "react"
import {
	BookOpen01Icon,
	CheckmarkCircle02Icon,
	LegalDocument01Icon,
} from "@hugeicons/core-free-icons"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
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
	/**
	 * `documents` keeps the tall in-card readers (Google consent dialog).
	 * `inline` is the landscape signup card: one checkbox, policies open in a sheet.
	 */
	variant?: "documents" | "inline"
}

function PolicyBullets({ items }: { items: string[] }) {
	return (
		<ul className="text-muted-foreground list-disc space-y-1 pl-4 text-[0.6875rem] leading-snug">
			{items.map(item => (
				<li key={item}>{item}</li>
			))}
		</ul>
	)
}

function SectionBody({ section }: { section: LegalPolicySection }) {
	return (
		<div className="space-y-1.5">
			{section.paragraphs?.map(paragraph => (
				<p
					key={paragraph.slice(0, 64)}
					className="text-muted-foreground text-[0.6875rem] leading-snug"
				>
					{paragraph}
				</p>
			))}
			{section.bullets ? <PolicyBullets items={section.bullets} /> : null}
			{section.subsections?.map((subsection, index) => (
				<div key={subsection.title ?? `section-block-${index}`} className="space-y-1 pt-0.5">
					{subsection.title ? (
						<h5 className="text-foreground text-[0.6875rem] font-semibold">{subsection.title}</h5>
					) : null}
					{subsection.paragraphs?.map(paragraph => (
						<p
							key={paragraph.slice(0, 64)}
							className="text-muted-foreground text-[0.6875rem] leading-snug"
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

function LegalPolicyCompactBody({ document }: { document: LegalPolicyDocument }) {
	return (
		<div className="space-y-2.5">
			<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
				Effective {document.effectiveDate}
			</p>
			{document.intro.map(paragraph => (
				<p
					key={paragraph.slice(0, 64)}
					className="text-muted-foreground text-[0.6875rem] leading-snug"
				>
					{paragraph}
				</p>
			))}
			{document.sections.map(section => (
				<div key={section.title} className="space-y-1.5">
					<h4 className="text-foreground text-[0.6875rem] font-semibold tracking-tight">
						{section.title}
					</h4>
					<SectionBody section={section} />
				</div>
			))}
		</div>
	)
}

function DocumentTabPanel({
	checkboxId,
	title,
	document,
	checked,
	onCheckedChange,
	disabled,
}: {
	checkboxId: string
	title: string
	document: LegalPolicyDocument
	checked: boolean
	onCheckedChange: (next: boolean) => void
	disabled?: boolean
}) {
	return (
		<div className="border-border/80 overflow-hidden rounded-xl border dark:border-white/10">
			<div
				tabIndex={0}
				className="h-28 overflow-y-auto overscroll-contain px-3 py-2"
				aria-label={`${title} document`}
			>
				<LegalPolicyCompactBody document={document} />
			</div>
			<label
				htmlFor={checkboxId}
				className={cn(
					"flex items-center gap-2 border-t px-3 py-2 select-none dark:border-white/10",
					disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
				)}
			>
				<Checkbox
					id={checkboxId}
					checked={checked}
					disabled={disabled}
					onCheckedChange={value => onCheckedChange(value === true)}
					aria-label={`I have read the ${title}`}
					className="shrink-0 after:content-none"
				/>
				<span className="text-foreground/85 text-xs leading-snug dark:text-white/80">
					I have read the {title}
				</span>
			</label>
		</div>
	)
}

function LegalPolicyBody({ document }: { document: LegalPolicyDocument }) {
	return (
		<div className="space-y-4 px-4 pb-6">
			<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
				Effective {document.effectiveDate}
			</p>
			{document.intro.map(paragraph => (
				<p
					key={paragraph.slice(0, 64)}
					className="text-muted-foreground text-[0.6875rem] leading-snug"
				>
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
			<SheetTrigger
				type="button"
				nativeButton
				className="text-primary inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline dark:text-[#5b8dff]"
			>
				<HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={1.75} />
				{title}
			</SheetTrigger>
			<SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
				<SheetHeader>
					<SheetTitle>{document.title}</SheetTitle>
					<SheetDescription className="text-[0.6875rem] leading-snug">
						Effective {document.effectiveDate}
					</SheetDescription>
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
	variant = "documents",
}: SignupLegalConsentProps) {
	const termsId = `${idPrefix}-terms`
	const privacyId = `${idPrefix}-privacy`
	const consentId = `${idPrefix}-consent`
	const [acceptedTerms, setAcceptedTerms] = React.useState(false)
	const [acceptedPrivacy, setAcceptedPrivacy] = React.useState(false)
	const bothAccepted = acceptedTerms && acceptedPrivacy

	const handleTermsChange = React.useCallback(
		(next: boolean) => {
			setAcceptedTerms(next)
			if (!next) onConsentChange(false)
		},
		[onConsentChange]
	)

	const handlePrivacyChange = React.useCallback(
		(next: boolean) => {
			setAcceptedPrivacy(next)
			if (!next) onConsentChange(false)
		},
		[onConsentChange]
	)

	if (variant === "inline") {
		return (
			<div className={cn("space-y-2", className)}>
				<div
					className={cn(
						"flex items-start gap-2.5 rounded-lg border px-3 py-2.5",
						disabled && "opacity-60",
						consented
							? "border-primary/40 bg-primary/8 dark:border-[#5b8dff]/50 dark:bg-[#5b8dff]/10"
							: "border-border bg-muted/40 dark:border-white/12 dark:bg-white/5"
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
					<p className="text-muted-foreground min-w-0 text-xs leading-snug dark:text-white/70">
						By clicking &ldquo;{actionLabel}&rdquo; or &ldquo;Continue with Google&rdquo; you agree
						to the{" "}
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

	return (
		<div className={cn("space-y-2", className)}>
			<Tabs defaultValue="terms" className="gap-1.5">
				<TabsList className="h-8 w-full">
					<TabsTrigger value="terms" className="gap-1 text-xs">
						<HugeiconsIcon icon={BookOpen01Icon} className="size-3.5" strokeWidth={1.75} />
						General Terms
						{acceptedTerms ? (
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								className="text-primary size-3.5"
								strokeWidth={1.75}
							/>
						) : null}
					</TabsTrigger>
					<TabsTrigger value="privacy" className="gap-1 text-xs">
						<HugeiconsIcon icon={LegalDocument01Icon} className="size-3.5" strokeWidth={1.75} />
						Privacy Policy
						{acceptedPrivacy ? (
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								className="text-primary size-3.5"
								strokeWidth={1.75}
							/>
						) : null}
					</TabsTrigger>
				</TabsList>
				<TabsContent value="terms">
					<DocumentTabPanel
						checkboxId={termsId}
						title="General Terms"
						document={TERMS_OF_USE}
						checked={acceptedTerms}
						onCheckedChange={handleTermsChange}
						disabled={disabled}
					/>
				</TabsContent>
				<TabsContent value="privacy">
					<DocumentTabPanel
						checkboxId={privacyId}
						title="Privacy Policy"
						document={PRIVACY_POLICY}
						checked={acceptedPrivacy}
						onCheckedChange={handlePrivacyChange}
						disabled={disabled}
					/>
				</TabsContent>
			</Tabs>

			<label
				htmlFor={consentId}
				className={cn(
					"flex items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors select-none",
					!bothAccepted && "cursor-not-allowed opacity-60",
					bothAccepted && !disabled && "cursor-pointer",
					consented
						? "border-primary bg-primary/10 dark:border-violet-400 dark:bg-violet-500/15"
						: "border-border bg-muted/50 dark:border-violet-300/45 dark:bg-violet-500/10",
					bothAccepted &&
						!consented &&
						!disabled &&
						"hover:border-primary/50 hover:bg-muted dark:hover:border-violet-300 dark:hover:bg-violet-500/15"
				)}
			>
				<Checkbox
					id={consentId}
					checked={consented}
					disabled={!bothAccepted || disabled}
					onCheckedChange={checked => onConsentChange(checked === true)}
					aria-label="Agree to General Terms and Privacy Policy"
					className={cn(
						"mt-0.5 shrink-0 after:content-none",
						"border-foreground/45 bg-background dark:border-violet-200 dark:bg-[#2a1a40]",
						"data-checked:border-primary data-checked:bg-primary dark:data-checked:border-violet-300 dark:data-checked:bg-violet-400 dark:data-checked:text-[#1a0f2e]",
						"disabled:cursor-not-allowed disabled:opacity-60"
					)}
				/>
				<span className="min-w-0 text-xs leading-snug">
					<span className="text-foreground/85 dark:text-white/85">
						By clicking &ldquo;{actionLabel}&rdquo; or &ldquo;Continue with Google&rdquo; you agree
						to the{" "}
						<span className="text-primary font-medium dark:text-violet-200">General Terms</span> and{" "}
						<span className="text-primary font-medium dark:text-violet-200">Privacy Policy</span>.
					</span>{" "}
					<span className="text-muted-foreground dark:text-white/55">
						{bothAccepted
							? "You can now continue."
							: "Open both tabs and check each document first."}
					</span>
				</span>
			</label>
		</div>
	)
}
