import * as React from "react"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { FieldDescription } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"

export interface TermsPrivacyNoteProps {
	termsUrl?: string | null
	privacyUrl?: string | null
	consentRequired?: boolean
	consented?: boolean
	onConsented?: () => void
}

export function TermsPrivacyNote({
	termsUrl,
	privacyUrl,
	consentRequired = false,
	consented = false,
	onConsented,
}: TermsPrivacyNoteProps) {
	const [open, setOpen] = React.useState(false)
	const effectiveTermsUrl = termsUrl ?? process.env.NEXT_PUBLIC_TERMS_URL ?? null
	const effectivePrivacyUrl = privacyUrl ?? process.env.NEXT_PUBLIC_PRIVACY_URL ?? null

	const canConsent = consentRequired && !consented && typeof onConsented === "function"
	const showConsent = consentRequired && typeof onConsented === "function"

	return (
		<>
			<FieldDescription className="px-1 text-center text-[11px] leading-snug sm:px-4 sm:text-xs">
				By clicking continue, you agree to our{" "}
				<button
					type="button"
					className={cn(buttonVariants({ variant: "link" }), "text-muted-foreground h-auto px-0")}
					onClick={() => setOpen(true)}
				>
					Terms of Service
				</button>{" "}
				and{" "}
				<button
					type="button"
					className={cn(buttonVariants({ variant: "link" }), "text-muted-foreground h-auto px-0")}
					onClick={() => setOpen(true)}
				>
					Privacy Policy
				</button>
				.
			</FieldDescription>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Terms & privacy</DialogTitle>
						<DialogDescription>
							Review our Terms of Service and Privacy Policy. These links will open in a new tab.
						</DialogDescription>
					</DialogHeader>

					<div className="grid gap-2">
						<a
							className={cn(buttonVariants({ variant: "outline" }), "w-full justify-center")}
							href={effectiveTermsUrl ?? "#"}
							target="_blank"
							rel="noreferrer"
							aria-disabled={!effectiveTermsUrl}
							onClick={e => {
								if (!effectiveTermsUrl) e.preventDefault()
							}}
						>
							Open Terms of Service
						</a>
						<a
							className={cn(buttonVariants({ variant: "outline" }), "w-full justify-center")}
							href={effectivePrivacyUrl ?? "#"}
							target="_blank"
							rel="noreferrer"
							aria-disabled={!effectivePrivacyUrl}
							onClick={e => {
								if (!effectivePrivacyUrl) e.preventDefault()
							}}
						>
							Open Privacy Policy
						</a>
						{(!effectiveTermsUrl || !effectivePrivacyUrl) && (
							<p className="text-muted-foreground text-xs">
								Links are not configured yet. Provide URLs later to enable them.
							</p>
						)}
					</div>

					<DialogFooter>
						{showConsent ? (
							<button
								type="button"
								className={cn(buttonVariants(), "w-full sm:w-auto")}
								disabled={!canConsent}
								onClick={() => {
									onConsented?.()
									setOpen(false)
								}}
							>
								I agree
							</button>
						) : null}
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}
