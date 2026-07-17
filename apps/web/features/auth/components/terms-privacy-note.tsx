import * as React from "react"

import { Checkbox } from "@/core/components/ui/checkbox"
import { FieldDescription } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"

import { LegalDocumentSheet } from "./legal-document-sheet"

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
						aria-label="Agree to Data Privacy terms"
					/>
					<label htmlFor={id} className="text-muted-foreground cursor-pointer select-none">
						{compact ? (
							<>
								I agree to processing under{" "}
								<LegalDocumentSheet document="ra10173" externalUrl={termsUrl} /> and the{" "}
								<LegalDocumentSheet document="enb-guidelines" externalUrl={privacyUrl} />.
							</>
						) : (
							<>
								All parties and their personal information shall be collected and processed in
								accordance with <LegalDocumentSheet document="ra10173" externalUrl={termsUrl} /> and
								shall be shared with the Supreme Court in accordance with the{" "}
								<LegalDocumentSheet document="enb-guidelines" externalUrl={privacyUrl} />; check
								storage of video recording to AWS account.
							</>
						)}
					</label>
				</span>
			) : (
				<span className="text-muted-foreground">
					By clicking continue, your information is processed per{" "}
					<LegalDocumentSheet document="ra10173" externalUrl={termsUrl} /> and the{" "}
					<LegalDocumentSheet document="enb-guidelines" externalUrl={privacyUrl} />.
				</span>
			)}
		</FieldDescription>
	)
}
