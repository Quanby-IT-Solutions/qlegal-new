"use client"

import * as React from "react"

import { Checkbox } from "@/core/components/ui/checkbox"
import { FieldDescription } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"
import { LegalPolicyDocumentSheet } from "@/features/legal/components/legal-policy-document-sheet"
import { PRIVACY_POLICY } from "@/features/legal/lib/privacy-policy-content"
import { TERMS_OF_USE } from "@/features/legal/lib/terms-of-use-content"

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

function PolicySheetLink({
	kind,
	children,
}: {
	kind: "terms" | "privacy"
	children: React.ReactNode
}) {
	return (
		<LegalPolicyDocumentSheet
			document={kind === "terms" ? TERMS_OF_USE : PRIVACY_POLICY}
			triggerClassName="inline"
		>
			<span className="text-primary cursor-pointer underline underline-offset-2">{children}</span>
		</LegalPolicyDocumentSheet>
	)
}

function ExternalPolicyLink({ href, children }: { href: string; children: React.ReactNode }) {
	return (
		<a href={href} className="text-primary underline underline-offset-2">
			{children}
		</a>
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

	const termsLink =
		termsUrl && termsUrl.startsWith("http") ? (
			<ExternalPolicyLink href={termsUrl}>General Terms</ExternalPolicyLink>
		) : (
			<PolicySheetLink kind="terms">General Terms</PolicySheetLink>
		)

	const privacyLink =
		privacyUrl && privacyUrl.startsWith("http") ? (
			<ExternalPolicyLink href={privacyUrl}>Privacy Policy</ExternalPolicyLink>
		) : (
			<PolicySheetLink kind="privacy">Privacy Policy</PolicySheetLink>
		)

	const consentCopy = (
		<>
			By clicking &ldquo;Continue&rdquo;, or signing up with your Google account, you are agreeing
			to the {termsLink}. For information on our privacy and data use practices please see our{" "}
			{privacyLink}.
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
