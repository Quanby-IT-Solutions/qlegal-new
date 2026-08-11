"use client"

import * as React from "react"
import {
	BookOpen01Icon,
	CheckmarkCircle02Icon,
	LegalDocument01Icon,
	ShieldUserIcon,
} from "@hugeicons/core-free-icons"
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
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	isValidPhilippinePhoneInput,
	normalizePhilippineMobile,
	sanitizePhoneInput,
} from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { LegalPolicyDocumentSheet } from "@/features/legal/components/legal-policy-document-sheet"
import { PRIVACY_POLICY } from "@/features/legal/lib/privacy-policy-content"
import { TERMS_OF_USE, type LegalPolicyDocument } from "@/features/legal/lib/terms-of-use-content"

import { GoogleIcon } from "./social-icons"

interface GooglePrivacyConsentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	consented: boolean
	onConsentChange: (next: boolean) => void
	/** Called when the user confirms; includes normalized phone when required. */
	onConfirm: (data: { phone?: string }) => void
	isPending?: boolean
	/** Sign-in vs sign-up copy; defaults to register wording. */
	mode?: "login" | "register"
}

function ReferenceCard({
	document,
	title,
	subtitle,
	icon,
	opened,
	onOpen,
}: {
	document: LegalPolicyDocument
	title: string
	subtitle: string
	icon: typeof BookOpen01Icon
	opened: boolean
	onOpen: () => void
}) {
	return (
		<LegalPolicyDocumentSheet document={document} onOpen={onOpen}>
			<span
				className={cn(
					"bg-muted/40 hover:bg-muted/70 flex min-h-[4.5rem] items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
					"dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.07]",
					opened
						? "border-primary/35 dark:border-violet-400/40"
						: "border-border/80 dark:border-white/10"
				)}
			>
				<span className="bg-primary/12 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg dark:bg-violet-400/15 dark:text-violet-200">
					<HugeiconsIcon icon={icon} className="size-4" strokeWidth={1.75} />
				</span>
				<span className="min-w-0 flex-1 pt-0.5 text-sm leading-snug">
					<span className="text-primary font-medium underline decoration-dotted underline-offset-2">
						{title}
					</span>
					<span className="text-muted-foreground mt-0.5 block text-xs dark:text-white/50">
						{subtitle}
					</span>
				</span>
				{opened ? (
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						className="text-primary mt-0.5 size-4 shrink-0 dark:text-violet-300"
						strokeWidth={1.75}
					/>
				) : null}
			</span>
		</LegalPolicyDocumentSheet>
	)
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
	const phoneId = "google-privacy-consent-phone"
	const requirePhone = mode === "register"
	const [openedTerms, setOpenedTerms] = React.useState(false)
	const [openedPrivacy, setOpenedPrivacy] = React.useState(false)
	const [phone, setPhone] = React.useState("")
	const [phoneTouched, setPhoneTouched] = React.useState(false)

	React.useEffect(() => {
		if (!open) return
		setOpenedTerms(false)
		setOpenedPrivacy(false)
		setPhone("")
		setPhoneTouched(false)
		onConsentChange(false)
	}, [open, onConsentChange])

	const hasOpenedRequired = openedTerms && openedPrivacy
	const phoneValid = !requirePhone || isValidPhilippinePhoneInput(phone)
	const phoneError =
		requirePhone && phoneTouched && !phoneValid
			? "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)"
			: null
	const canContinue = consented && phoneValid && !isPending

	const description =
		mode === "login"
			? "To sign in with Google, open both references below first, then confirm consent."
			: "To register with Google, enter your Philippine contact number, open both references below, then confirm consent."

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent
				className={cn(
					"gap-4 p-5 sm:gap-5 sm:p-6",
					"w-[min(94vw,48rem)] max-w-none",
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
								<span className="text-primary font-medium">Privacy Policy</span> are opened.
							</AlertDialogDescription>
						</div>
					</div>
				</AlertDialogHeader>

				{requirePhone ? (
					<div className="space-y-2">
						<Label htmlFor={phoneId} className="text-sm font-medium">
							Contact number
						</Label>
						<Input
							id={phoneId}
							type="tel"
							inputMode="tel"
							autoComplete="tel"
							placeholder="09XXXXXXXXX or +639XXXXXXXXX"
							value={phone}
							disabled={isPending}
							aria-invalid={phoneError ? true : undefined}
							aria-describedby={phoneError ? `${phoneId}-error` : undefined}
							onBlur={() => setPhoneTouched(true)}
							onChange={e => setPhone(sanitizePhoneInput(e.target.value))}
							className="h-10"
						/>
						{phoneError ? (
							<p id={`${phoneId}-error`} className="text-destructive text-xs">
								{phoneError}
							</p>
						) : (
							<p className="text-muted-foreground text-xs dark:text-white/50">
								Philippine mobile only. We save this on your profile after Google sign-up.
							</p>
						)}
					</div>
				) : null}

				<div className="space-y-2">
					<p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase dark:text-white/50">
						Required references
					</p>
					<div className="grid gap-2.5 sm:grid-cols-2">
						<ReferenceCard
							document={TERMS_OF_USE}
							title="General Terms"
							subtitle="Quanby Legal Terms of Use"
							icon={BookOpen01Icon}
							opened={openedTerms}
							onOpen={() => setOpenedTerms(true)}
						/>
						<ReferenceCard
							document={PRIVACY_POLICY}
							title="Privacy Policy"
							subtitle="Data processing and privacy practices"
							icon={LegalDocument01Icon}
							opened={openedPrivacy}
							onOpen={() => setOpenedPrivacy(true)}
						/>
					</div>
				</div>

				<label
					htmlFor={consentId}
					className={cn(
						"group flex items-start gap-3 rounded-xl border-2 px-3.5 py-3 transition-colors select-none",
						!hasOpenedRequired && "cursor-not-allowed opacity-60",
						hasOpenedRequired && "cursor-pointer",
						consented
							? "border-primary bg-primary/10 dark:border-violet-400 dark:bg-violet-500/15"
							: "border-border bg-muted/50 dark:border-violet-300/45 dark:bg-violet-500/10",
						hasOpenedRequired &&
							!consented &&
							"hover:border-primary/50 hover:bg-muted dark:hover:border-violet-300 dark:hover:bg-violet-500/15"
					)}
				>
					<Checkbox
						id={consentId}
						checked={consented}
						disabled={!hasOpenedRequired}
						onCheckedChange={checked => onConsentChange(checked === true)}
						aria-label="Agree to General Terms and Privacy Policy by continuing"
						className={cn(
							"mt-0.5 size-5 shrink-0 rounded-[5px] border-2 after:content-none",
							"border-foreground/45 bg-background dark:border-violet-200 dark:bg-[#2a1a40]",
							"data-checked:border-primary data-checked:bg-primary dark:data-checked:border-violet-300 dark:data-checked:bg-violet-400 dark:data-checked:text-[#1a0f2e]",
							"focus-visible:ring-primary/40 dark:focus-visible:ring-violet-300/50",
							"disabled:cursor-not-allowed disabled:opacity-60"
						)}
					/>
					<span className="min-w-0 space-y-1">
						<span className="text-foreground/85 block text-sm leading-snug dark:text-white/85">
							By clicking &ldquo;Continue&rdquo;, or signing up with your Google account, you are
							agreeing to the{" "}
							<span className="text-primary font-medium dark:text-violet-200">General Terms</span>.
							For information on our privacy and data use practices please see our{" "}
							<span className="text-primary font-medium dark:text-violet-200">Privacy Policy</span>.
						</span>
						<span className="text-muted-foreground block text-xs leading-snug dark:text-white/55">
							{hasOpenedRequired
								? "You can now confirm consent and continue with Google."
								: "Open both required references above to enable this checkbox."}
						</span>
					</span>
				</label>

				<AlertDialogFooter className="sm:justify-between">
					<AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						disabled={!canContinue}
						className="gap-2 dark:bg-violet-500 dark:text-white dark:hover:bg-violet-400"
						onClick={e => {
							e.preventDefault()
							if (!canContinue) return
							if (requirePhone) {
								setPhoneTouched(true)
								const normalized = normalizePhilippineMobile(phone)
								if (!normalized) return
								onConfirm({ phone: normalized })
								return
							}
							onConfirm({})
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
