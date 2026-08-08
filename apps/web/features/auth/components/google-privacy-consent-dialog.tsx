"use client"

import * as React from "react"
import { BookOpen01Icon, LegalDocument01Icon, ShieldUserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"

import { LegalDocumentSheet } from "./legal-document-sheet"
import { GoogleIcon } from "./social-icons"

interface GooglePrivacyConsentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	consented: boolean
	onConsentChange: (next: boolean) => void
	onConfirm: () => void
	isPending?: boolean
	/** Sign-in vs sign-up copy; defaults to register wording. */
	mode?: "login" | "register"
}

export function GooglePrivacyConsentDialog({
	open,
	onOpenChange,
	consented,
	onConsentChange,
	onConfirm,
	isPending = false,
	mode = "register",
}: GooglePrivacyConsentDialogProps) {
	const consentId = "google-privacy-consent-checkbox"
	const description =
		mode === "login"
			? "To sign in with Google, acknowledge that your personal information will be collected and processed under Philippine law."
			: "To register with Google, acknowledge that your personal information will be collected and processed under Philippine law."

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent className="gap-5 sm:max-w-lg">
				<AlertDialogHeader className="gap-3 sm:place-items-start sm:text-left">
					<div className="bg-primary/15 text-primary flex size-11 items-center justify-center rounded-xl dark:bg-violet-500/20 dark:text-violet-200">
						<HugeiconsIcon icon={ShieldUserIcon} className="size-5" strokeWidth={1.75} />
					</div>
					<div className="space-y-1.5">
						<AlertDialogTitle className="text-lg font-semibold tracking-tight">
							Data privacy consent
						</AlertDialogTitle>
						<AlertDialogDescription className="text-foreground/75 text-sm leading-relaxed text-pretty dark:text-white/70">
							{description}
						</AlertDialogDescription>
					</div>
				</AlertDialogHeader>

				<div className="space-y-2">
					<p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase dark:text-white/50">
						Required references
					</p>
					<div className="border-border/80 divide-border/80 divide-y overflow-hidden rounded-xl border dark:divide-white/10 dark:border-white/10">
						<div className="bg-muted/40 flex items-start gap-3 px-3.5 py-3 dark:bg-white/[0.04]">
							<span className="bg-primary/12 text-primary mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg dark:bg-violet-400/15 dark:text-violet-200">
								<HugeiconsIcon icon={BookOpen01Icon} className="size-3.5" strokeWidth={1.75} />
							</span>
							<div className="min-w-0 pt-0.5 text-sm leading-snug">
								<LegalDocumentSheet document="ra10173" />
							</div>
						</div>
						<div className="bg-muted/40 flex items-start gap-3 px-3.5 py-3 dark:bg-white/[0.04]">
							<span className="bg-primary/12 text-primary mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg dark:bg-violet-400/15 dark:text-violet-200">
								<HugeiconsIcon icon={LegalDocument01Icon} className="size-3.5" strokeWidth={1.75} />
							</span>
							<div className="min-w-0 pt-0.5 text-sm leading-snug">
								<LegalDocumentSheet document="enb-guidelines" />
							</div>
						</div>
					</div>
				</div>

				<label
					htmlFor={consentId}
					className={cn(
						"group flex cursor-pointer items-start gap-3.5 rounded-xl border-2 p-4 transition-colors select-none",
						consented
							? "border-primary bg-primary/10 dark:border-violet-400 dark:bg-violet-500/15"
							: "border-border bg-muted/50 hover:border-primary/50 hover:bg-muted dark:border-violet-300/45 dark:bg-violet-500/10 dark:hover:border-violet-300 dark:hover:bg-violet-500/15"
					)}
				>
					<Checkbox
						id={consentId}
						checked={consented}
						onCheckedChange={checked => onConsentChange(checked === true)}
						aria-label="Agree to Data Privacy terms"
						className={cn(
							"mt-0.5 size-5 shrink-0 rounded-[5px] border-2 after:content-none",
							"border-foreground/35 dark:border-violet-200 dark:bg-[#2a1a40]",
							"data-checked:border-primary data-checked:bg-primary dark:data-checked:border-violet-300 dark:data-checked:bg-violet-400 dark:data-checked:text-[#1a0f2e]",
							"focus-visible:ring-primary/40 dark:focus-visible:ring-violet-300/50"
						)}
					/>
					<span className="min-w-0 space-y-1.5">
						<span className="text-foreground block text-sm leading-snug font-semibold dark:text-white">
							I agree to the data privacy terms
						</span>
						<span className="text-foreground/70 block text-xs leading-relaxed dark:text-white/65">
							Personal information will be collected and processed under{" "}
							<span className="text-primary font-medium dark:text-violet-200">
								RA 10173 (Data Privacy Act)
							</span>{" "}
							and shared with the Supreme Court per the{" "}
							<span className="text-primary font-medium dark:text-violet-200">
								Electronic Notarization Data Sharing Guidelines
							</span>
							. Session video recordings are stored on AWS as required.
						</span>
					</span>
				</label>

				<AlertDialogFooter className="sm:justify-between">
					<AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						disabled={isPending || !consented}
						className="gap-2 dark:bg-violet-500 dark:text-white dark:hover:bg-violet-400"
						onClick={e => {
							e.preventDefault()
							onConfirm()
						}}
					>
						<span className="size-4 shrink-0 [&_svg]:size-full">
							<GoogleIcon />
						</span>
						Continue with Google
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
