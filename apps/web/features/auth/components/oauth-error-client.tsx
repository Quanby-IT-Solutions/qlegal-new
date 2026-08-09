"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { GoogleIcon } from "@/features/auth/components/social-icons"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"
import { prepareFreshOAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

/** Cookie/state sync failures — recoverable with a fresh OAuth start. */
const STATE_RELATED_CODES = new Set([
	"state_mismatch",
	"state_security_mismatch",
	"state_invalid",
	"state_not_found",
	"please_restart_the_process",
	"state_generation_error",
	/** Better Auth maps unexpected callback failures here; often stale session/state. */
	"internal_server_error",
])

function normalizeErrorCode(raw: string | null): string | null {
	if (!raw) return null
	return raw.trim().toLowerCase().replace(/\s+/g, "_")
}

function copyForError(code: string | null): { title: string; body: string } {
	if (code && STATE_RELATED_CODES.has(code)) {
		return {
			title: "Sign-in needs a fresh start",
			body: "Your Google sign-in session expired or got out of sync (often from a previous login left open). We’ve cleared the old sign-in data — try Google again.",
		}
	}
	return {
		title: "Something went wrong signing in",
		body: "We couldn’t finish Google sign-in. Try Google again for a fresh session, or return to the login page.",
	}
}

export function OAuthErrorClient() {
	const searchParams = useSearchParams()
	const code = normalizeErrorCode(searchParams.get("error"))
	const { title, body } = copyForError(code)
	const [isPending, setIsPending] = React.useState(false)
	const [retryError, setRetryError] = React.useState<string | null>(null)
	const clearedRef = React.useRef(false)

	React.useEffect(() => {
		if (clearedRef.current) return
		clearedRef.current = true
		void prepareFreshOAuthSignIn()
	}, [])

	const handleTryGoogleAgain = React.useCallback(async () => {
		setIsPending(true)
		setRetryError(null)
		try {
			await prepareFreshOAuthSignIn()
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: getOAuthCallbackUrl(),
				errorCallbackURL: getOAuthErrorUrl(),
			})
			if (result?.error) {
				setRetryError(result.error.message || "Could not start Google sign-in. Please try again.")
				setIsPending(false)
			}
		} catch {
			setRetryError("Could not start Google sign-in. Please try again.")
			setIsPending(false)
		}
	}, [])

	return (
		<AuthBrandShell>
			<div className="mx-auto flex w-full max-w-md flex-col gap-5 text-center">
				<p className="border-border/80 bg-muted/50 text-muted-foreground mx-auto inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
					Sign-in issue
				</p>
				<div className="space-y-2.5">
					<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
						{title}
					</h1>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">{body}</p>
				</div>

				{code ? (
					<p className="text-muted-foreground font-mono text-xs dark:text-white/45">Code: {code}</p>
				) : null}

				{retryError ? (
					<div
						className="border-destructive/30 bg-destructive/8 text-destructive rounded-md border px-3 py-2 text-left text-sm"
						role="alert"
					>
						{retryError}
					</div>
				) : null}

				<div className="flex flex-col gap-2.5">
					<Button
						type="button"
						className="h-10 w-full gap-2.5"
						disabled={isPending}
						onClick={() => void handleTryGoogleAgain()}
						data-testid="oauth-error-retry-google"
					>
						<span className="size-4.5 shrink-0">
							<GoogleIcon />
						</span>
						{isPending ? "Redirecting…" : "Try Google again"}
					</Button>
					<Link
						href={"/login" as Route}
						className={cn(buttonVariants({ variant: "outline" }), "h-10 w-full")}
						data-testid="oauth-error-back-to-login"
					>
						Back to login
					</Link>
					<Link
						href={"/" as Route}
						className={cn(
							buttonVariants({ variant: "ghost" }),
							"text-muted-foreground h-9 w-full dark:text-white/55"
						)}
					>
						Go home
					</Link>
				</div>
			</div>
		</AuthBrandShell>
	)
}
