"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { brand } from "@/core/brand/brand"
import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { authIntroDelay, useAuthIntro } from "@/features/auth/components/auth-intro"
import { AuthSignInCard } from "@/features/auth/components/auth-sign-in-card"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshOAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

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
	const intro = useAuthIntro()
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
					className={
						intro
							? "auth-intro-item text-foreground text-2xl font-bold tracking-tight sm:text-[1.7rem]"
							: "text-foreground text-2xl font-bold tracking-tight sm:text-[1.7rem]"
					}
					style={intro ? authIntroDelay("0.24s") : undefined}
				>
					{title}
				</h1>
				<p
					className={intro ? "auth-intro-item text-muted-foreground text-sm" : "text-muted-foreground text-sm"}
					style={intro ? authIntroDelay("0.34s") : undefined}
				>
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

	const dialogTitle = isLogin ? "Welcome back" : "Create your account"
	const dialogSubtitle = isLogin ? (
		<>
			Sign in to your{" "}
			<Link
				href={AUTH_HOME_HREF}
				aria-label={`Go to ${brand.shortName} home`}
				className="text-primary font-medium hover:underline"
			>
				{brand.name}
			</Link>{" "}
			account.
		</>
	) : (
		`Create a free ${brand.shortName} account to get started with electronic notarization.`
	)

	return (
		<AuthBrandShell formWidth={isLogin ? "narrow" : "wide"} contentVariant="card" introAnimation>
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
