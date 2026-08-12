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
				className="space-y-2.5 text-center"
			>
				<p className="border-border/80 bg-muted/50 text-muted-foreground mx-auto inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
					<span className="bg-primary size-1.5 animate-pulse rounded-full dark:bg-violet-300" />
					{isRegister ? "Get started" : "Welcome back"}
				</p>
				<h1
					data-testid="auth-heading"
					className="text-foreground text-2xl font-semibold tracking-tight sm:text-[1.7rem] dark:text-white"
				>
					{isRegister ? (
						<>
							Create your{" "}
							<Link
								href={AUTH_HOME_HREF}
								aria-label="Go to QLegal home"
								className="text-primary hover:underline dark:text-violet-300 dark:hover:text-violet-200"
							>
								QLegal
							</Link>{" "}
							account
						</>
					) : (
						<>
							Sign in to{" "}
							<Link
								href={AUTH_HOME_HREF}
								aria-label="Go to QLegal home"
								className="text-primary hover:underline dark:text-violet-300 dark:hover:text-violet-200"
							>
								QLegal
							</Link>
						</>
					)}
				</h1>
				<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
					{subtitle}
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
	const searchParams = useSearchParams()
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
			const params = new URLSearchParams()
			const email = searchParams.get("email")?.trim()
			const name = searchParams.get("name")?.trim()
			if (email) params.set("email", email)
			if (name && next === "register") params.set("name", name)
			if (postAuthRedirectPath) params.set("redirect", postAuthRedirectPath)
			const base = next === "register" ? "/register" : "/login"
			const qs = params.toString()
			const href = qs ? `${base}?${qs}` : base
			router.replace(href as Route, { scroll: false })
		},
		[postAuthRedirectPath, router, searchParams]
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
