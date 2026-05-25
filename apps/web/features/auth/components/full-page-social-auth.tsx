"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	AlertCircleFreeIcons,
	CalendarUserFreeIcons,
	JusticeScaleFreeIcons,
	Shield01FreeIcons,
	SignatureFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { TermsPrivacyNote } from "@/features/auth/components/terms-privacy-note"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

import { GoogleIcon } from "./social-icons"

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
	/** After OAuth, return here (e.g. guest session lobby). Falls back to dashboard/onboarding. */
	postAuthRedirectPath?: string | null
}

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]

const FEATURES: Array<{ icon: HugeIcon; label: string }> = [
	{ icon: JusticeScaleFreeIcons, label: "Supreme Court compliant notarization" },
	{ icon: Shield01FreeIcons, label: "Secure Google OAuth with KYC verification" },
	{ icon: SignatureFreeIcons, label: "QuickSign or live remote notary sessions" },
	{ icon: CalendarUserFreeIcons, label: "One dashboard for appointments and registry" },
]

export function FullPageSocialAuth({
	mode = "login",
	postAuthRedirectPath,
}: FullPageSocialAuthProps) {
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	const handleContinueWithGoogle = async () => {
		setIsPending(true)
		setErrorDetails(null)

		const apiUrl = getApiUrl()
		const endpoint = `${apiUrl}/auth/sign-in/social`
		try {
			// Drop stale OAuth state/session cookies from a prior attempt or sign-out.
			clearBetterAuthBrowserCookies()
			if (postAuthRedirectPath) {
				savePostLoginRedirect(postAuthRedirectPath)
			}
			const callbackURL = `${getAppUrl()}/oauth/callback`
			console.info("[SSO] starting Google sign-in", {
				endpoint,
				callbackURL,
			})
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL,
			})
			if (result?.error) {
				console.error("[SSO] Google sign-in returned error", {
					error: result.error,
					endpoint,
					callbackURL,
				})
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
			console.info("[SSO] Google sign-in dispatched (awaiting redirect)", result)
		} catch (error) {
			const err = error as {
				name?: string
				message?: string
				status?: number | string
				code?: string
				body?: unknown
				cause?: unknown
			} | null
			console.error("[SSO] Google sign-in threw", {
				name: err?.name,
				message: err?.message,
				status: err?.status,
				code: err?.code,
				body: err?.body,
				cause: err?.cause,
				endpoint,
				raw: error,
			})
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

	const heading = mode === "register" ? "Create your account" : "Welcome back"
	const subtitle =
		mode === "register"
			? "Continue with Google to set up your client account and start booking notaries."
			: "Continue with Google. First-time users choose Attorney / ENP or Client inside onboarding."

	return (
		<div className="flex w-full max-w-md flex-col gap-6">
			<div className="space-y-2 text-center">
				<span className="border-border/60 bg-background/60 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide uppercase backdrop-blur">
					<span className="inline-flex size-1.5 rounded-full bg-emerald-500" aria-hidden />
					{mode === "register" ? "Get started in seconds" : "Sign in to qLegal"}
				</span>
				<h1 className="text-foreground text-3xl font-semibold tracking-tight">{heading}</h1>
				<p className="text-muted-foreground mx-auto max-w-sm text-balance">{subtitle}</p>
			</div>

			<Card className="border-border/80 relative overflow-hidden shadow-lg ring-1 shadow-black/5 ring-black/[0.04] dark:shadow-black/30">
				{/* Subtle top accent line */}
				<div
					aria-hidden
					className="from-primary/60 via-primary/20 absolute inset-x-0 top-0 h-px bg-gradient-to-r to-transparent"
				/>
				<CardContent className="flex flex-col gap-5 px-6 py-7">
					{errorDetails && (
						<div
							className="border-destructive/40 bg-destructive/5 flex gap-3 rounded-md border p-3 text-left"
							role="alert"
							aria-live="polite"
						>
							<span className="text-destructive mt-0.5 shrink-0">
								<HugeiconsIcon icon={AlertCircleFreeIcons} className="size-4" strokeWidth={2} />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-destructive text-xs font-medium">{errorDetails.message}</p>
								{(errorDetails.code ||
									errorDetails.status !== undefined ||
									errorDetails.name ||
									errorDetails.endpoint) && (
									<dl className="text-muted-foreground mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 font-mono text-[10px] leading-snug">
										{errorDetails.code && (
											<>
												<dt>code</dt>
												<dd className="break-all">{errorDetails.code}</dd>
											</>
										)}
										{errorDetails.status !== undefined && (
											<>
												<dt>status</dt>
												<dd className="break-all">{String(errorDetails.status)}</dd>
											</>
										)}
										{errorDetails.name && (
											<>
												<dt>name</dt>
												<dd className="break-all">{errorDetails.name}</dd>
											</>
										)}
										{errorDetails.endpoint && (
											<>
												<dt>endpoint</dt>
												<dd className="break-all">{errorDetails.endpoint}</dd>
											</>
										)}
									</dl>
								)}
								<p className="text-muted-foreground mt-2 text-[10px]">
									Check the browser console for full details (filter by
									<code className="font-mono"> [SSO] </code>).
								</p>
							</div>
						</div>
					)}

					<Button
						className="h-11 w-full gap-2 text-sm font-medium"
						size="lg"
						disabled={isPending}
						onClick={() => void handleContinueWithGoogle()}
					>
						<GoogleIcon />
						{isPending ? "Redirecting…" : "Continue with Google"}
					</Button>

					<div className="text-muted-foreground flex items-center gap-3 text-[11px] tracking-wide uppercase">
						<div className="bg-border h-px flex-1" />
						<span>What you get</span>
						<div className="bg-border h-px flex-1" />
					</div>

					<ul className="space-y-3">
						{FEATURES.map(feature => (
							<li
								key={feature.label}
								className="text-foreground/90 flex items-start gap-3 text-sm leading-snug"
							>
								<span className="bg-primary/10 text-primary inline-flex size-8 shrink-0 items-center justify-center rounded-md">
									<HugeiconsIcon icon={feature.icon} className="size-4" strokeWidth={2} />
								</span>
								<span className="pt-1">{feature.label}</span>
							</li>
						))}
					</ul>
				</CardContent>
			</Card>

			<TermsPrivacyNote />

			<p className="text-muted-foreground text-center text-sm">
				{mode === "register" ? (
					<>
						Already have an account?{" "}
						<Link
							href={
								(postAuthRedirectPath
									? `/login?redirect=${encodeURIComponent(postAuthRedirectPath)}`
									: "/login") as Route
							}
							className="text-foreground font-medium underline-offset-4 hover:underline"
						>
							Sign in
						</Link>
					</>
				) : (
					<>
						New to qLegal?{" "}
						<Link
							href={
								(postAuthRedirectPath
									? `/register?redirect=${encodeURIComponent(postAuthRedirectPath)}`
									: "/register") as Route
							}
							className="text-foreground font-medium underline-offset-4 hover:underline"
						>
							Create an account
						</Link>
					</>
				)}
			</p>
		</div>
	)
}
