"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { AuthEmailCredentialsForm } from "@/features/auth/components/auth-email-credentials-form"
import { AuthModeSegment } from "@/features/auth/components/auth-mode-segment"
import { GooglePrivacyConsentDialog } from "@/features/auth/components/google-privacy-consent-dialog"

import { GoogleIcon } from "./social-icons"

interface SSOErrorDetails {
	message: string
	code?: string
	status?: number | string
	name?: string
	endpoint?: string
}

interface AuthSignInCardProps {
	viewMode: "login" | "register"
	postAuthRedirectPath?: string | null
	onSwitchMode: (next: "login" | "register") => void
	errorDetails: SSOErrorDetails | null
	isPending: boolean
	onGoogleSignIn: () => void
}

export function AuthSignInCard({
	viewMode,
	postAuthRedirectPath,
	onSwitchMode,
	errorDetails,
	isPending,
	onGoogleSignIn,
}: AuthSignInCardProps) {
	const isRegister = viewMode === "register"
	const shouldReduceMotion = useReducedMotion()
	const [emailRegisterConsented, setEmailRegisterConsented] = React.useState(false)
	const [googleRegisterConsented, setGoogleRegisterConsented] = React.useState(false)
	const [googleConsentDialogOpen, setGoogleConsentDialogOpen] = React.useState(false)

	React.useEffect(() => {
		if (!isRegister) {
			setEmailRegisterConsented(false)
			setGoogleRegisterConsented(false)
			setGoogleConsentDialogOpen(false)
		}
	}, [isRegister])

	const handleGoogleButtonClick = React.useCallback(() => {
		if (!isRegister) {
			onGoogleSignIn()
			return
		}

		if (googleRegisterConsented) {
			onGoogleSignIn()
			return
		}
		setGoogleConsentDialogOpen(true)
	}, [googleRegisterConsented, isRegister, onGoogleSignIn])

	const handleConfirmGoogleConsent = React.useCallback(() => {
		setGoogleRegisterConsented(true)
		setGoogleConsentDialogOpen(false)
		try {
			sessionStorage.setItem("ql-terms-consented", "1")
		} catch {
			/* ignore */
		}
		onGoogleSignIn()
	}, [onGoogleSignIn])

	const googleButton = (
		<Button
			type="button"
			variant="outline"
			data-testid="continue-with-google"
			className="border-border/80 bg-background hover:bg-muted/60 h-11 w-full gap-2.5 text-sm font-medium shadow-sm dark:border-white/12 dark:bg-[#3d2f55] dark:text-white dark:hover:bg-[#463560]"
			disabled={isPending}
			onClick={handleGoogleButtonClick}
		>
			<span className="size-4.5 shrink-0">
				<GoogleIcon />
			</span>
			{isPending ? "Redirecting…" : "Continue with Google"}
		</Button>
	)

	const divider = (
		<div className="flex items-center gap-3 py-0.5">
			<div className="via-border/80 to-border/40 h-px flex-1 bg-linear-to-r from-transparent" />
			<span className="text-muted-foreground text-[11px] tracking-wide uppercase dark:text-white/45">
				or
			</span>
			<div className="via-border/80 to-border/40 h-px flex-1 bg-linear-to-l from-transparent" />
		</div>
	)

	const errorAlert = errorDetails ? (
		<div
			className="border-destructive/30 bg-destructive/8 text-destructive rounded-md border px-3 py-2 text-sm"
			role="alert"
			aria-live="polite"
		>
			{errorDetails.message}
		</div>
	) : null

	const formContent = isRegister ? (
		<>
			{googleButton}
			{errorAlert}
			{divider}
			<AuthEmailCredentialsForm
				mode={viewMode}
				postAuthRedirectPath={postAuthRedirectPath}
				consented={emailRegisterConsented}
				onConsentChange={setEmailRegisterConsented}
				onConsented={() => setEmailRegisterConsented(true)}
			/>
		</>
	) : (
		<>
			<AuthEmailCredentialsForm mode={viewMode} postAuthRedirectPath={postAuthRedirectPath} />
			{divider}
			{errorAlert}
			{googleButton}
		</>
	)

	const formTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.22, ease: "easeOut" as const }

	return (
		<div className="w-full">
			<div className={cn("flex flex-col", isRegister ? "gap-4" : "gap-3.5")}>
				<AuthModeSegment mode={viewMode} onChange={onSwitchMode} className="w-full" />

				<div className="overflow-hidden">
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={viewMode}
							initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
							animate={{ opacity: 1, y: 0 }}
							exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
							transition={formTransition}
							className={cn("flex flex-col", isRegister ? "gap-4" : "gap-3.5")}
						>
							{formContent}
						</motion.div>
					</AnimatePresence>
				</div>

				<p className="text-muted-foreground border-border/60 border-t pt-3 text-center text-sm dark:border-white/10 dark:text-white/55">
					{isRegister ? (
						<>
							Already have an account?{" "}
							<button
								type="button"
								onClick={() => onSwitchMode("login")}
								className="text-primary font-medium hover:underline dark:text-violet-200 dark:hover:text-white"
								data-testid="switch-to-sign-in"
							>
								Sign in
							</button>
						</>
					) : (
						<>
							Don&apos;t have an account?{" "}
							<button
								type="button"
								onClick={() => onSwitchMode("register")}
								className="text-primary font-medium hover:underline dark:text-violet-200 dark:hover:text-white"
								data-testid="switch-to-sign-up"
							>
								Sign up
							</button>
						</>
					)}
				</p>

				<GooglePrivacyConsentDialog
					open={googleConsentDialogOpen}
					onOpenChange={setGoogleConsentDialogOpen}
					consented={googleRegisterConsented}
					onConsentChange={setGoogleRegisterConsented}
					onConfirm={handleConfirmGoogleConsent}
					isPending={isPending}
				/>
			</div>
		</div>
	)
}
