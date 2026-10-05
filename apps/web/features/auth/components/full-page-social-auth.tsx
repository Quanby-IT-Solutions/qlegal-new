"use client"

import * as React from "react"
import type { Route } from "next"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { getApiUrl } from "@/core/lib/utils"
import { authClient, platformAuthFetchOptions } from "@/services/better-auth/auth-client"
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

function buildAuthHref(mode: "login" | "register", postAuthRedirectPath?: string | null): Route {
	const params = new URLSearchParams()
	if (postAuthRedirectPath) params.set("redirect", postAuthRedirectPath)
	const qs = params.toString()
	const path = mode === "login" ? "/login" : "/register"
	return (qs ? `${path}?${qs}` : path) as Route
}

function AuthColumnHeading({
	title,
	subtitle,
	headingKey,
}: {
	title: string
	subtitle: React.ReactNode
	headingKey: string
}) {
	const shouldReduceMotion = useReducedMotion()
	const headingTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.2, ease: "easeOut" as const }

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
					className="text-foreground text-2xl font-bold tracking-tight sm:text-[1.7rem]"
				>
					{title}
				</h1>
				<p className="text-muted-foreground text-sm">{subtitle}</p>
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
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	const isLogin = mode === "login"
	const initialEmail = searchParams.get("email")?.trim() || null

	const switchAuthMode = React.useCallback(
		(next: "login" | "register") => {
			setErrorDetails(null)
			router.replace(buildAuthHref(next, postAuthRedirectPath), { scroll: false })
		},
		[postAuthRedirectPath, router]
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
				fetchOptions: platformAuthFetchOptions(),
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

	const dialogTitle = isLogin ? "Nice to see you again." : "Create your account"
	const dialogSubtitle = isLogin ? (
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
	) : (
		"Create a free NotarioPH by QLegal account to get started with digital notarization."
	)

	return (
		<AuthBrandShell
			formWidth={isLogin ? "narrow" : "wide"}
			contentVariant="card"
			footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}
		>
			<AuthColumnHeading
				headingKey={isLogin ? "login" : "register"}
				title={dialogTitle}
				subtitle={dialogSubtitle}
			/>

			<AuthSignInCard
				viewMode={isLogin ? "login" : "register"}
				postAuthRedirectPath={postAuthRedirectPath}
				initialEmail={initialEmail}
				onSwitchMode={switchAuthMode}
				errorDetails={errorDetails}
				isPending={isPending}
				onGoogleSignIn={() => void handleContinueWithGoogle()}
			/>
		</AuthBrandShell>
	)
}
