"use client"

import * as React from "react"
import type { Route } from "next"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { AuthSignInCard } from "@/features/auth/components/auth-sign-in-card"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshOAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"
import { RegisterAccountTypeChooser } from "@/features/auth/register/components/register-account-type-chooser"
import {
	parseRegisterAccountType,
	REGISTER_ACCOUNT_TYPE_COPY,
	type RegisterAccountType,
} from "@/features/auth/register/lib/register-account-type"
import { env } from "@/env"

const AUTH_HOME_HREF = "/" as Route

const AuthDevAccessCollapsible = dynamic(
	() =>
		import("@/features/auth/components/auth-dev-access-collapsible").then(
			mod => mod.AuthDevAccessCollapsible
		),
	{ ssr: false }
)

interface SSOErrorDetails {
	message: string
	code?: string
	status?: number | string
	name?: string
	endpoint?: string
}

function extractErrorDetails(raw: unknown, endpoint: string, fallback: string): SSOErrorDetails {
	if (raw && typeof raw === "object") {
		const err = raw as Record<string, unknown>
		const message =
			(typeof err.message === "string" && err.message) ||
			(typeof err.statusText === "string" && err.statusText) ||
			fallback
		return {
			message,
			code: typeof err.code === "string" ? err.code : undefined,
			status:
				typeof err.status === "number" || typeof err.status === "string" ? err.status : undefined,
			name: typeof err.name === "string" ? err.name : undefined,
			endpoint,
		}
	}
	return { message: fallback, endpoint }
}

interface FullPageSocialAuthProps {
	mode?: "login" | "register"
	postAuthRedirectPath?: string | null
}

function buildRegisterHref(
	accountType: RegisterAccountType | null,
	postAuthRedirectPath?: string | null
): Route {
	const params = new URLSearchParams()
	if (accountType) params.set("type", accountType)
	if (postAuthRedirectPath) params.set("redirect", postAuthRedirectPath)
	const qs = params.toString()
	return (qs ? `/register?${qs}` : "/register") as Route
}

/** Login dialog — requires intent=signin so bare /login can show account-type chooser first. */
function buildSignInDialogHref(postAuthRedirectPath?: string | null): Route {
	const params = new URLSearchParams()
	params.set("intent", "signin")
	if (postAuthRedirectPath) params.set("redirect", postAuthRedirectPath)
	return `/login?${params.toString()}` as Route
}

function AuthColumnHeading({
	title,
	subtitle,
	headingKey,
	tone = "default",
}: {
	title: string
	subtitle: React.ReactNode
	headingKey: string
	/** `onDark` — plain form column on the navy auth backdrop (not inside a white card). */
	tone?: "default" | "onDark"
}) {
	const shouldReduceMotion = useReducedMotion()
	const headingTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.2, ease: "easeOut" as const }
	const onDark = tone === "onDark"

	return (
		<AnimatePresence mode="wait" initial={false}>
			<motion.div
				key={headingKey}
				initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
				transition={headingTransition}
				className="space-y-1.5 text-left"
			>
				<h1
					data-testid="auth-heading"
					className={
						onDark
							? "text-2xl font-bold tracking-tight text-white sm:text-[1.7rem]"
							: "text-foreground text-2xl font-bold tracking-tight sm:text-[1.7rem]"
					}
				>
					{title}
				</h1>
				<p className={onDark ? "text-sm text-white/80" : "text-muted-foreground text-sm"}>
					{subtitle}
				</p>
			</motion.div>
		</AnimatePresence>
	)
}

function AccountTypeChooserScreen({
	onSelect,
	onSignIn,
}: {
	onSelect: (type: RegisterAccountType) => void
	onSignIn: () => void
}) {
	return (
		<AuthBrandShell
			formWidth="wide"
			contentVariant="plain"
			footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}
		>
			<AuthColumnHeading
				headingKey="account-type"
				tone="onDark"
				title="Choose your account type"
				subtitle="Select Basic or Enterprise first. The sign-in / sign-up dialog opens only after you choose — or sign in if you already have an account."
			/>
			<RegisterAccountTypeChooser onSelect={onSelect} />
			<p className="text-center text-sm text-white/75">
				Already have an account?{" "}
				<button
					type="button"
					onClick={onSignIn}
					className="font-medium text-[#9bb8ff] hover:text-white hover:underline"
					data-testid="switch-to-sign-in"
				>
					Sign in
				</button>
			</p>
		</AuthBrandShell>
	)
}

export function FullPageSocialAuth({
	mode = "login",
	postAuthRedirectPath,
}: FullPageSocialAuthProps) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	const wantsSignInDialog = mode === "login" && searchParams.get("intent") === "signin"
	const accountType = parseRegisterAccountType(searchParams.get("type"))
	const initialEmail = searchParams.get("email")?.trim() || null
	const showAccountTypeChooser = !wantsSignInDialog && !(mode === "register" && accountType)

	const setAccountType = React.useCallback(
		(next: RegisterAccountType | null) => {
			router.replace(buildRegisterHref(next, postAuthRedirectPath), { scroll: false })
		},
		[postAuthRedirectPath, router]
	)

	const openSignInDialog = React.useCallback(() => {
		setErrorDetails(null)
		router.replace(buildSignInDialogHref(postAuthRedirectPath), { scroll: false })
	}, [postAuthRedirectPath, router])

	const switchAuthMode = React.useCallback(
		(next: "login" | "register") => {
			setErrorDetails(null)
			if (next === "login") {
				openSignInDialog()
				return
			}
			// Sign up → account-type chooser (never open the dialog until a type is chosen).
			router.replace(buildRegisterHref(null, postAuthRedirectPath), { scroll: false })
		},
		[openSignInDialog, postAuthRedirectPath, router]
	)

	const handleContinueWithGoogle = async () => {
		setIsPending(true)
		setErrorDetails(null)

		const apiUrl = getApiUrl()
		const endpoint = `${apiUrl}/auth/sign-in/social`
		try {
			await prepareFreshOAuthSignIn()
			if (postAuthRedirectPath) {
				savePostLoginRedirect(postAuthRedirectPath)
			}
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: getOAuthCallbackUrl(),
				errorCallbackURL: getOAuthErrorUrl(),
			})
			if (result?.error) {
				setErrorDetails(
					extractErrorDetails(
						result.error,
						endpoint,
						"Sign-in failed. Please try again or contact support."
					)
				)
				setIsPending(false)
				return
			}
		} catch (error) {
			setErrorDetails(
				extractErrorDetails(
					error,
					endpoint,
					"Unexpected error starting Google sign-in. Please try again."
				)
			)
			setIsPending(false)
		}
	}

	if (showAccountTypeChooser) {
		return <AccountTypeChooserScreen onSelect={setAccountType} onSignIn={openSignInDialog} />
	}

	const showingEnterprise = accountType === "enterprise"
	const showingBasicSignup = accountType === "basic"
	const showingLogin = wantsSignInDialog

	const dialogTitle = showingLogin
		? "Nice to see you again."
		: showingEnterprise
			? "Request Enterprise firm setup"
			: "Create your account"

	const dialogSubtitle = showingLogin ? (
		<>
			Sign in to your{" "}
			<Link
				href={AUTH_HOME_HREF}
				aria-label="Go to QLegal home"
				className="text-primary font-medium hover:underline"
			>
				QLegal
			</Link>{" "}
			account.
		</>
	) : showingEnterprise ? (
		REGISTER_ACCOUNT_TYPE_COPY.enterprise.audience
	) : (
		<>
			<span className="text-foreground/80 font-medium dark:text-white/75">
				{REGISTER_ACCOUNT_TYPE_COPY.basic.tagline}.
			</span>{" "}
			{REGISTER_ACCOUNT_TYPE_COPY.basic.audience}
		</>
	)

	return (
		<AuthBrandShell
			formWidth={showingEnterprise || showingBasicSignup ? "wide" : "narrow"}
			desktopAlign={showingEnterprise ? "start" : "center"}
			contentVariant={showingEnterprise ? "plain" : "card"}
			footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}
		>
			<AuthColumnHeading
				headingKey={showingLogin ? "login" : showingEnterprise ? "enterprise" : "basic"}
				tone={showingEnterprise ? "onDark" : "default"}
				title={dialogTitle}
				subtitle={dialogSubtitle}
			/>

			<AuthSignInCard
				viewMode={showingLogin ? "login" : "register"}
				accountType={showingLogin ? null : accountType}
				postAuthRedirectPath={postAuthRedirectPath}
				initialEmail={initialEmail}
				onSwitchMode={switchAuthMode}
				onChangeAccountType={setAccountType}
				errorDetails={errorDetails}
				isPending={isPending}
				onGoogleSignIn={() => void handleContinueWithGoogle()}
			/>
		</AuthBrandShell>
	)
}
