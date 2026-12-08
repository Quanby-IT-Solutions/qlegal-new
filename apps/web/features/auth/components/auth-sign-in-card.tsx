"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { authIntroDelay, useAuthIntro } from "@/features/auth/components/auth-intro"
import { AuthEmailCredentialsForm } from "@/features/auth/components/auth-email-credentials-form"
import { AuthModeSegment } from "@/features/auth/components/auth-mode-segment"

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
	initialEmail?: string | null
	onSwitchMode: (next: "login" | "register") => void
	errorDetails: SSOErrorDetails | null
	isPending: boolean
	onGoogleSignIn: () => void
}

export function AuthSignInCard({
	viewMode,
	postAuthRedirectPath,
	initialEmail = null,
	onSwitchMode,
	errorDetails,
	isPending,
	onGoogleSignIn,
}: AuthSignInCardProps) {
	const isRegister = viewMode === "register"
	const shouldReduceMotion = useReducedMotion()
	const intro = useAuthIntro()

	const markTermsConsented = React.useCallback(() => {
		try {
			sessionStorage.setItem("ql-terms-consented", "1")
		} catch {
			/* ignore */
		}
	}, [])

	const handleGoogleButtonClick = React.useCallback(() => {
		if (isRegister) {
			markTermsConsented()
		}
		onGoogleSignIn()
	}, [isRegister, markTermsConsented, onGoogleSignIn])

	const googleButton = (
		<Button
			type="button"
			variant="outline"
			data-testid="continue-with-google"
			className="border-border/80 bg-background hover:bg-muted/60 h-10 w-full gap-2.5 text-sm font-medium shadow-sm dark:border-white/12 dark:bg-[#0a1a3d] dark:text-white dark:hover:bg-[#12244f]"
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
		<div className="flex items-center gap-3">
			<div className="via-border/80 to-border/40 h-px flex-1 bg-linear-to-r from-transparent" />
			<span className="text-muted-foreground text-[0.625rem] tracking-wide uppercase dark:text-white/45">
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

	const emailForm = (
		<AuthEmailCredentialsForm
			mode={viewMode}
			postAuthRedirectPath={postAuthRedirectPath}
			initialEmail={initialEmail}
			googlePending={isPending}
			onGoogleSignIn={isRegister ? handleGoogleButtonClick : undefined}
		/>
	)

	const formContent = !isRegister ? (
		<>
			{emailForm}
			<div
				className={intro ? "auth-intro-item" : undefined}
				style={intro ? authIntroDelay("0.86s") : undefined}
			>
				{divider}
			</div>
			{errorAlert}
			<div
				className={intro ? "auth-intro-item" : undefined}
				style={intro ? authIntroDelay("0.96s") : undefined}
			>
				{googleButton}
			</div>
		</>
	) : (
		<>
			{errorAlert}
			{emailForm}
		</>
	)

	const formTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.22, ease: "easeOut" as const }

	return (
		<div className="flex w-full flex-col gap-3">
			<div
				className={intro ? "auth-intro-item" : undefined}
				style={intro ? authIntroDelay("0.44s") : undefined}
			>
				<AuthModeSegment mode={viewMode} onChange={onSwitchMode} className="w-full" />
			</div>

			<div className="overflow-hidden">
				<AnimatePresence mode="wait" initial={false}>
					<motion.div
						key={isRegister ? "register" : "login"}
						initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
						transition={formTransition}
						className="flex flex-col gap-3"
					>
						{formContent}
					</motion.div>
				</AnimatePresence>
			</div>

			<p
				className={cn(
					"text-muted-foreground border-border/60 border-t pt-3 text-center text-sm dark:border-white/10 dark:text-white/55",
					intro && "auth-intro-item"
				)}
				style={intro ? authIntroDelay("1.08s") : undefined}
			>
				{isRegister ? (
					<>
						Already have an account?{" "}
						<button
							type="button"
							onClick={() => onSwitchMode("login")}
							className="text-primary font-medium hover:underline dark:text-[#5b8dff] dark:hover:text-white"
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
							className="text-primary font-medium hover:underline dark:text-[#5b8dff] dark:hover:text-white"
							data-testid="switch-to-sign-up"
						>
							Sign up
						</button>
					</>
				)}
			</p>
		</div>
	)
}
