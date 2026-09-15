"use client"

import * as React from "react"
import { ShieldUserIcon } from "@hugeicons/core-free-icons"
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
import { cn } from "@/core/lib/utils"
import { SignupLegalConsent } from "@/features/auth/components/signup-legal-consent"

import { GoogleIcon } from "./social-icons"

interface GooglePrivacyConsentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	consented: boolean
	onConsentChange: (next: boolean) => void
	/** Called when the user confirms consent. */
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
	React.useEffect(() => {
		if (!open) return
		onConsentChange(false)
	}, [open, onConsentChange])

	const canContinue = consented && !isPending
	const description =
		mode === "login"
			? "To sign in with Google, read both documents below, check each box, then confirm consent."
			: "To register with Google, read both documents below, check each box, then confirm consent."

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent
				className={cn(
					"gap-4 p-5 sm:gap-5 sm:p-6",
					"max-h-[90vh] w-[min(94vw,48rem)] max-w-none overflow-y-auto",
					"data-[size=default]:max-w-none data-[size=default]:sm:max-w-none"
				)}
			>
				<AlertDialogHeader className="gap-3 sm:place-items-stretch sm:text-left">
					<div className="flex items-start gap-3.5">
						<div className="bg-primary/15 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl dark:bg-violet-500/20 dark:text-violet-200">
							<HugeiconsIcon icon={ShieldUserIcon} className="size-5" strokeWidth={1.75} />
						</div>
						<div className="min-w-0 space-y-1">
							<AlertDialogTitle className="text-lg font-semibold tracking-tight">
								Data privacy consent
							</AlertDialogTitle>
							<AlertDialogDescription className="text-foreground/75 text-sm leading-snug text-pretty dark:text-white/70">
								{description} The checkbox unlocks after both{" "}
								<span className="text-primary font-medium">General Terms</span> and{" "}
								<span className="text-primary font-medium">Privacy Policy</span> are checked.
							</AlertDialogDescription>
						</div>
					</div>
				</AlertDialogHeader>

				{open ? (
					<SignupLegalConsent
						key={open ? "open" : "closed"}
						idPrefix="google-privacy"
						consented={consented}
						onConsentChange={onConsentChange}
						disabled={isPending}
						actionLabel="Continue"
					/>
				) : null}

				<AlertDialogFooter className="sm:justify-between">
					<AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						disabled={!canContinue}
						className="gap-2 dark:bg-violet-500 dark:text-white dark:hover:bg-violet-400"
						onClick={e => {
							e.preventDefault()
							if (!canContinue) return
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
