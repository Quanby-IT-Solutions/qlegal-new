"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"
import { AuthSignInCard } from "@/features/auth/components/auth-sign-in-card"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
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
		<div className="space-y-3 text-center lg:text-left">
			<p className="text-primary border-primary/20 bg-primary/5 mx-auto inline-flex w-fit items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide uppercase lg:mx-0">
				<span className="bg-primary size-1.5 rounded-full" />
				{isRegister ? "Get started" : "Welcome back"}
			</p>
			<AnimatePresence mode="wait" initial={false}>
				<motion.div
					key={isRegister ? "register" : "login"}
					initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
					animate={{ opacity: 1, y: 0 }}
					exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
					transition={headingTransition}
					className="space-y-2"
				>
					<div className="flex items-center justify-center gap-3 lg:justify-start">
						{/*
						  Auth surfaces are dark unless `html.light` — match that CSS,
						  not only next-themes resolvedTheme (avoids black-on-dark flash).
						*/}
						<Link
							href={AUTH_HOME_HREF}
							aria-label={`Go to ${LANDING_BRAND.name} home`}
							className="relative size-11 shrink-0 rounded-md transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none sm:size-12"
						>
							<span className="absolute inset-0 light:hidden">
								<Image
									src={LANDING_BRAND.logoSrc3dLight}
									alt=""
									aria-hidden
									fill
									priority
									className="object-contain drop-shadow-sm"
								/>
							</span>
							<span className="absolute inset-0 hidden light:block">
								<Image
									src={LANDING_BRAND.logoSrc3dDark}
									alt=""
									aria-hidden
									fill
									priority
									className="object-contain drop-shadow-sm"
								/>
							</span>
							<span className="sr-only">{LANDING_BRAND.logoAlt}</span>
						</Link>
						<h1
							data-testid="auth-heading"
							className="text-xl font-semibold tracking-tight sm:text-2xl"
						>
							{isRegister ? (
								<>
									Create your{" "}
									<Link
										href={AUTH_HOME_HREF}
										aria-label={`Go to ${LANDING_BRAND.name} home`}
										className="text-primary hover:underline"
									>
										{LANDING_BRAND.name}
									</Link>{" "}
									account
								</>
							) : (
								<>
									Sign in to{" "}
									<Link
										href={AUTH_HOME_HREF}
										aria-label={`Go to ${LANDING_BRAND.name} home`}
										className="text-primary hover:underline"
									>
										{LANDING_BRAND.name}
									</Link>
								</>
							)}
						</h1>
					</div>
					<p className="text-muted-foreground text-sm">{subtitle}</p>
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
		</AuthBrandShell>
	)
}
