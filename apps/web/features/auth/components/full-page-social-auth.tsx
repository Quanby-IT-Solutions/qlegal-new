"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"
import { AuthSignInCard } from "@/features/auth/components/auth-sign-in-card"
import {
	AUTH_UI_QUERY_KEY,
	buildAuthModeHref,
	parseAuthUiVariant,
} from "@/features/auth/lib/auth-ui-variant"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { env } from "@/env"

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

function AuthColumnHeading({ isRegister, subtitle }: { isRegister: boolean; subtitle: string }) {
	const shouldReduceMotion = useReducedMotion()
	const headingTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.22, ease: "easeOut" as const }

	return (
		<div className="flex flex-col items-center text-center">
			<AnimatePresence mode="wait" initial={false}>
				<motion.div
					key={isRegister ? "register" : "login"}
					initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
					animate={{ opacity: 1, y: 0 }}
					exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
					transition={headingTransition}
					className="flex flex-col items-center gap-3 sm:gap-3.5"
				>
					<p className="text-primary text-[11px] font-semibold tracking-[0.22em] uppercase">
						{isRegister ? "Get started" : "Sign in"}
					</p>

					<h1
						data-testid="auth-heading"
						className="landing-display text-foreground text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-3xl md:text-4xl"
					>
						{isRegister ? (
							<>
								Create your <span className="text-primary">account</span>
							</>
						) : (
							<>
								Welcome <span className="text-primary">back</span>
							</>
						)}
					</h1>

					<div
						aria-hidden="true"
						className="via-primary h-px w-14 bg-linear-to-r from-transparent to-transparent sm:w-16"
					/>

					<p className="text-muted-foreground mx-auto max-w-[22rem] text-sm leading-relaxed sm:max-w-sm">
						{subtitle}
					</p>
				</motion.div>
			</AnimatePresence>
		</div>
	)
}

export function FullPageSocialAuth({
	mode = "login",
	postAuthRedirectPath,
}: FullPageSocialAuthProps) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const [viewMode, setViewMode] = React.useState<"login" | "register">(mode)
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	React.useEffect(() => {
		setViewMode(mode)
	}, [mode])

	const isRegister = viewMode === "register"
	const uiVariant = parseAuthUiVariant(searchParams.get(AUTH_UI_QUERY_KEY))

	const switchAuthMode = React.useCallback(
		(next: "login" | "register") => {
			setViewMode(next)
			setErrorDetails(null)
			router.replace(
				buildAuthModeHref(next, {
					redirect: postAuthRedirectPath,
					ui: uiVariant,
				}) as Route,
				{ scroll: false }
			)
		},
		[postAuthRedirectPath, router, uiVariant]
	)

	const handleContinueWithGoogle = async () => {
		setIsPending(true)
		setErrorDetails(null)

		const apiUrl = getApiUrl()
		const endpoint = `${apiUrl}/auth/sign-in/social`
		try {
			clearBetterAuthBrowserCookies()
			if (postAuthRedirectPath) {
				savePostLoginRedirect(postAuthRedirectPath)
			}
			const callbackURL = `${getAppUrl()}/oauth/callback`
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL,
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

	const subtitle = isRegister
		? "Choose Attorney / ENP or Client during onboarding."
		: "Access appointments, documents, and your notarial registry."

	return (
		<AuthBrandShell footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}>
			<AuthColumnHeading isRegister={isRegister} subtitle={subtitle} />

			<AuthSignInCard
				viewMode={viewMode}
				postAuthRedirectPath={postAuthRedirectPath}
				onSwitchMode={switchAuthMode}
				errorDetails={errorDetails}
				isPending={isPending}
				onGoogleSignIn={() => void handleContinueWithGoogle()}
			/>
		</AuthBrandShell>
	)
}
