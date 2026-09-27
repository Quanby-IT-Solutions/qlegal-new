"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { AuthEmailCredentialsForm } from "@/features/auth/components/auth-email-credentials-form"
import { AuthModeSegment } from "@/features/auth/components/auth-mode-segment"
import { RegisterAccountTypeBack } from "@/features/auth/register/components/register-account-type-chooser"
import type { RegisterAccountType } from "@/features/auth/register/lib/register-account-type"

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
	/** Set when register dialog is shown after account-type chooser. */
	accountType?: RegisterAccountType | null
	postAuthRedirectPath?: string | null
	initialEmail?: string | null
	onSwitchMode: (next: "login" | "register") => void
	onChangeAccountType?: (next: RegisterAccountType | null) => void
	errorDetails: SSOErrorDetails | null
	isPending: boolean
	onGoogleSignIn: () => void
}

export function AuthSignInCard({
	viewMode,
	accountType = null,
	postAuthRedirectPath,
	initialEmail = null,
	onSwitchMode,
	onChangeAccountType,
	errorDetails,
	isPending,
	onGoogleSignIn,
}: AuthSignInCardProps) {
	const isRegister = viewMode === "register"
	const shouldReduceMotion = useReducedMotion()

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
			<span className="text-muted-foreground text-[10px] tracking-wide uppercase dark:text-white/45">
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

	let formContent: React.ReactNode
	if (!isRegister) {
		formContent = (
			<>
				{emailForm}
				{divider}
				{errorAlert}
				{googleButton}
			</>
		)
	} else if (accountType === "enterprise") {
		formContent = <EnterpriseSalesLedRegistration onBack={() => onChangeAccountType?.(null)} />
	} else {
		formContent = (
			<>
				{onChangeAccountType ? (
					<RegisterAccountTypeBack
						onBack={() => onChangeAccountType(null)}
						label="Back to account types"
					/>
				) : null}
				{errorAlert}
				{emailForm}
			</>
		)
	}

	const formTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.22, ease: "easeOut" as const }

	const contentKey = !isRegister
		? "login"
		: accountType === "enterprise"
			? "register-enterprise"
			: "register-basic"

	const showModeSegment = !isRegister || accountType === "basic"

	return (
		<div className="flex w-full flex-col gap-3">
			{showModeSegment ? (
				<AuthModeSegment mode={viewMode} onChange={onSwitchMode} className="w-full" />
			) : null}

			<div className={accountType === "enterprise" ? undefined : "overflow-hidden"}>
				<AnimatePresence mode="wait" initial={false}>
					<motion.div
						key={contentKey}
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
					"text-muted-foreground text-center text-sm dark:text-white/55",
					accountType === "enterprise"
						? "pt-1"
						: "border-border/60 border-t pt-3 dark:border-white/10"
				)}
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

function EnterpriseSalesLedRegistration({ onBack }: { onBack: () => void }) {
	return (
		<div className="border-border/70 bg-background/95 flex flex-col gap-4 rounded-2xl border p-5 shadow-sm dark:border-white/10 dark:bg-[#071735]/80">
			<RegisterAccountTypeBack onBack={onBack} label="Back to account types" />
			<div className="space-y-2">
				<h2 className="text-foreground text-xl font-semibold tracking-tight">
					Sales-led enterprise applications
				</h2>
				<p className="text-muted-foreground text-sm leading-relaxed">
					Sales prepares your enterprise application from your inquiry and supporting documents,
					then sends your organization a unique secure link to review, complete, sign, and submit.
				</p>
			</div>
			<Link
				href={"/talk-to-sales" as Route}
				className={cn(buttonVariants({ size: "lg" }), "w-full")}
			>
				Talk to Sales
			</Link>
		</div>
	)
}
