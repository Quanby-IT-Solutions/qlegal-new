"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"
import { AuthSignInCard } from "@/features/auth/components/auth-sign-in-card"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { ensureGuestAuthOrNavigate } from "@/features/auth/lib/navigate-after-auth"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { env } from "@/env"

const AUTH_HOME_HREF = "/" as Route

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
		: { duration: 0.2, ease: "easeOut" as const }

	return (
		<AnimatePresence mode="wait" initial={false}>
			<motion.div
				key={isRegister ? "register" : "login"}
				initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
				transition={headingTransition}
				className="space-y-1.5 text-left"
			>
				<h1
					data-testid="auth-heading"
					className="text-2xl font-bold tracking-tight text-[#021a4a] sm:text-[1.7rem] dark:text-white"
				>
					{isRegister ? "Create your account" : "Nice to see you again."}
				</h1>
				<p className="text-sm text-[#2e2e2e]/70 dark:text-white/60">
					{isRegister ? (
						subtitle
					) : (
						<>
							Sign in to your{" "}
							<Link
								href={AUTH_HOME_HREF}
								aria-label="Go to NotarialPH home"
								className="font-medium text-[#0346b4] hover:underline dark:text-[#5b8dff]"
							>
								NotarialPH
							</Link>{" "}
							account.
						</>
					)}
				</p>
			</motion.div>
		</AnimatePresence>
	)
}

export function FullPageSocialAuth({
	mode = "login",
	postAuthRedirectPath,
}: FullPageSocialAuthProps) {
	const router = useRouter()
	const [viewMode, setViewMode] = React.useState<"login" | "register">(mode)
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	React.useEffect(() => {
		setViewMode(mode)
	}, [mode])

	const isRegister = viewMode === "register"

	const switchAuthMode = React.useCallback(
		(next: "login" | "register") => {
			setViewMode(next)
			setErrorDetails(null)
			const base = next === "register" ? "/register" : "/login"
			const href = postAuthRedirectPath
				? `${base}?redirect=${encodeURIComponent(postAuthRedirectPath)}`
				: base
			router.replace(href as Route, { scroll: false })
		},
		[postAuthRedirectPath, router]
	)

	const handleContinueWithGoogle = async () => {
		setIsPending(true)
		setErrorDetails(null)

		const canContinue = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
		if (!canContinue) {
			setIsPending(false)
			return
		}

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
		: "Access your appointments, documents, and notarial registry."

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

			{!isRegister ? (
				<p className="text-center text-sm text-[#2e2e2e]/70 dark:text-white/60">
					Don&apos;t have an account?{" "}
					<button
						type="button"
						onClick={() => switchAuthMode("register")}
						className="font-medium text-[#0346b4] hover:underline dark:text-[#5b8dff]"
					>
						Sign up now
					</button>
				</p>
			) : (
				<p className="text-center text-sm text-[#2e2e2e]/70 dark:text-white/60">
					Already have an account?{" "}
					<button
						type="button"
						onClick={() => switchAuthMode("login")}
						className="font-medium text-[#0346b4] hover:underline dark:text-[#5b8dff]"
					>
						Sign in
					</button>
				</p>
			)}
		</AuthBrandShell>
	)
}
