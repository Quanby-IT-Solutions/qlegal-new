import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { Checkbox } from "@/core/components/ui/checkbox"
import { FieldDescription } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"

const TERMS_HREF = "/terms-of-use" as Route
const PRIVACY_HREF = "/privacy-policy" as Route

export interface TermsPrivacyNoteProps {
	id?: string
	termsUrl?: string | null
	privacyUrl?: string | null
	consentRequired?: boolean
	consented?: boolean
	onConsentChange?: (next: boolean) => void
	onConsented?: () => void
	compact?: boolean
}

function PolicyLink({ href, children }: { href: Route | string; children: React.ReactNode }) {
	const className = "text-primary underline underline-offset-2"
	if (typeof href === "string" && href.startsWith("http")) {
		return (
			<a href={href} target="_blank" rel="noopener noreferrer" className={className}>
				{children}
			</a>
		)
	}
	return (
		<Link href={href as Route} target="_blank" rel="noopener noreferrer" className={className}>
			{children}
		</Link>
	)
}

export function TermsPrivacyNote({
	id = "terms-privacy-consent",
	termsUrl,
	privacyUrl,
	consentRequired = false,
	consented = false,
	onConsentChange,
	onConsented,
	compact = false,
}: TermsPrivacyNoteProps) {
	const showConsent =
		consentRequired && (typeof onConsentChange === "function" || typeof onConsented === "function")
	const termsHref = termsUrl || TERMS_HREF
	const privacyHref = privacyUrl || PRIVACY_HREF

	const consentCopy = (
		<>
			By clicking &ldquo;Continue&rdquo;, or signing up with your Google account, you are agreeing
			to the <PolicyLink href={termsHref}>General Terms</PolicyLink>. For information on our privacy
			and data use practices please see our{" "}
			<PolicyLink href={privacyHref}>Privacy Policy</PolicyLink>.
		</>
	)

	return (
		<FieldDescription
			className={cn(
				"px-0 text-left",
				compact ? "text-[11px] leading-snug" : "text-xs leading-relaxed"
			)}
		>
			{showConsent ? (
				<span className="inline-flex items-start gap-2">
					<Checkbox
						id={id}
						className="mt-0.5 shrink-0 after:content-none"
						checked={consented}
						onCheckedChange={checked => {
							const next = checked === true
							onConsentChange?.(next)
							if (next && typeof onConsented === "function") onConsented()
						}}
						aria-label="Agree to General Terms and Privacy Policy"
					/>
					<label htmlFor={id} className="text-muted-foreground cursor-pointer select-none">
						{consentCopy}
					</label>
				</span>
			) : (
				<span className="text-muted-foreground">{consentCopy}</span>
			)}
		</FieldDescription>
	)
}
