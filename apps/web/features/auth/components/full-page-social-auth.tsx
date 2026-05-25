"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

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

	return (
		<div className="flex w-full max-w-md flex-col gap-6">
			<Card>
				<CardContent className="flex flex-col gap-6 p-8">
					<div className="flex flex-col gap-2 text-center">
						<h1 className="text-2xl font-bold">
							{mode === "register" ? "Create your account" : "Sign in to qLegal"}
						</h1>
						<p className="text-muted-foreground text-sm text-balance">
							{mode === "register"
								? "Continue with Google to create your client account and go straight to the dashboard."
								: "Continue with Google. If you’re finishing ENP setup, we’ll take you back to onboarding."}
						</p>
					</div>

					{errorDetails && (
						<div
							className="border-destructive/40 bg-destructive/5 rounded-md border p-3 text-left"
							role="alert"
							aria-live="polite"
						>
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
					)}

					<Button
						className="w-full gap-2"
						size="lg"
						disabled={isPending}
						onClick={() => void handleContinueWithGoogle()}
					>
						<GoogleIcon />
						{isPending ? "Redirecting..." : "Continue with Google"}
					</Button>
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
							className="text-foreground underline-offset-4 hover:underline"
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
							className="text-foreground underline-offset-4 hover:underline"
						>
							Create an account
						</Link>
					</>
				)}
			</p>
		</div>
	)
}
