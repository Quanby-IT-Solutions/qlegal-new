import * as React from "react"

import { buttonVariants } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { FieldDescription } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"

export interface TermsPrivacyNoteProps {
	id?: string
	termsUrl?: string | null
	privacyUrl?: string | null
	consentRequired?: boolean
	consented?: boolean
	onConsentChange?: (next: boolean) => void
	onConsented?: () => void
}

function LegalDocumentLink({
	children,
	href,
}: {
	children: React.ReactNode
	href: string | null | undefined
}) {
	if (!href) {
		return (
			<span className="text-muted-foreground underline underline-offset-4 opacity-60">
				{children}
			</span>
		)
	}

	return (
		<a
			className={cn(
				buttonVariants({ variant: "link" }),
				"text-muted-foreground relative z-10 h-auto px-0"
			)}
			href={href}
			target="_blank"
			rel="noreferrer noopener"
			onPointerDown={event => event.stopPropagation()}
			onClick={event => event.stopPropagation()}
		>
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
}: TermsPrivacyNoteProps) {
	const effectiveTermsUrl = termsUrl ?? env.NEXT_PUBLIC_TERMS_URL ?? null
	const effectivePrivacyUrl = privacyUrl ?? env.NEXT_PUBLIC_PRIVACY_URL ?? null

	const showConsent =
		consentRequired && (typeof onConsentChange === "function" || typeof onConsented === "function")

	return (
		<FieldDescription
			className={cn(
				"text-[11px] leading-snug sm:text-xs",
				showConsent ? "px-0 text-left" : "px-1 text-center sm:px-4"
			)}
		>
			{showConsent ? (
				<span className="inline-flex items-start justify-start gap-2">
					<Checkbox
						id={id}
						className="after:content-none"
						checked={consented}
						onCheckedChange={checked => {
							const next = checked === true
							onConsentChange?.(next)
							if (next && typeof onConsented === "function") onConsented()
						}}
						aria-label="Agree to Terms of Service and Privacy Policy"
					/>
					<span className="select-none">
						<label htmlFor={id} className="cursor-pointer">
							I agree to the{" "}
						</label>
						<LegalDocumentLink href={effectiveTermsUrl}>Terms of Service</LegalDocumentLink> and{" "}
						<LegalDocumentLink href={effectivePrivacyUrl}>Privacy Policy</LegalDocumentLink>.
					</span>
				</span>
			) : (
				<>
					By clicking continue, you agree to our{" "}
					<LegalDocumentLink href={effectiveTermsUrl}>Terms of Service</LegalDocumentLink> and{" "}
					<LegalDocumentLink href={effectivePrivacyUrl}>Privacy Policy</LegalDocumentLink>.
				</>
			)}
		</FieldDescription>
	)
}
