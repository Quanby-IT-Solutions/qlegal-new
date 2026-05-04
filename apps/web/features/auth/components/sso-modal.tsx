"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn, getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"

import { GoogleIcon } from "./social-icons"

/**
 * Diagnostic snapshot rendered in the UI when SSO fails. We keep this verbose
 * on purpose: staging is currently failing with a generic catch-all, and we
 * need the user to be able to screenshot the modal and tell us exactly which
 * code/status/URL combination is breaking before we can pin the root cause.
 *
 * Once Google SSO is stable on staging this can be slimmed down (or hidden
 * behind NODE_ENV !== "production"), but for now visibility wins.
 */
interface SSOErrorDetails {
	message: string
	code?: string
	status?: number | string
	name?: string
	endpoint?: string
}

function extractErrorDetails(
	raw: unknown,
	endpoint: string,
	fallback: string
): SSOErrorDetails {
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
				typeof err.status === "number" || typeof err.status === "string"
					? err.status
					: undefined,
			name: typeof err.name === "string" ? err.name : undefined,
			endpoint,
		}
	}
	return { message: fallback, endpoint }
}

type SSORole = "attorney_enp" | "client"

interface SSOModalProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

const ROLES: { value: SSORole; label: string; description: string }[] = [
	{
		value: "attorney_enp",
		label: "Attorney / ENP",
		description: "Electronic notary public or legal professional",
	},
	{
		value: "client",
		label: "Client",
		description: "Individual seeking notarization or legal services",
	},
]

export function SSOModal({ open, onOpenChange }: SSOModalProps) {
	const [selectedRole, setSelectedRole] = React.useState<SSORole | null>(null)
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)

	const handleContinueWithGoogle = async () => {
		if (!selectedRole) return
		setIsPending(true)
		setErrorDetails(null)
		// Resolve URLs once so we can include them in diagnostics if the call
		// fails. `endpoint` is the Better Auth route the client will POST to.
		const apiUrl = getApiUrl()
		const endpoint = `${apiUrl}/auth/sign-in/social`
		try {
			// callbackURL ensures Better Auth redirects back to the web app after the
			// OAuth round-trip completes on the API origin. Without it the backend
			// callback handler throws `no_callback_url` and the user lands on the API
			// origin's error page instead of returning to qLegal. The web app exposes
			// /oauth/callback specifically to land on, hydrate the session, and route
			// the user to /dashboard or /.
			const callbackURL = `${getAppUrl()}/oauth/callback`
			console.info("[SSO] starting Google sign-in", {
				endpoint,
				callbackURL,
				role: selectedRole,
			})
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL,
			})
			// Better Auth's React client auto-redirects on success via its
			// redirectPlugin, but errors surface in `result.error`. Log the full
			// object (not just message) and render code/status in the UI so the
			// user can screenshot it for support.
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
			// On success the redirect plugin navigates to Google; we leave isPending
			// true so the button stays in its loading state until the page unloads.
		} catch (error) {
			// Network failures, CORS rejections, and thrown auth errors land here.
			// Log every field we can find so the actual failure mode is visible in
			// the browser console (and surface key bits in the UI for screenshots).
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

	const handleOpenChange = (next: boolean) => {
		if (!next) {
			setSelectedRole(null)
			setIsPending(false)
			setErrorDetails(null)
		}
		onOpenChange(next)
	}

	const handleSelectRole = (role: SSORole) => {
		setSelectedRole(role)
		setErrorDetails(null)
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="text-lg">Welcome to qLegal</DialogTitle>
					<DialogDescription>Choose your role to get started.</DialogDescription>
				</DialogHeader>

				<div className="grid gap-3 py-2">
					{ROLES.map(role => (
						<button
							key={role.value}
							type="button"
							onClick={() => handleSelectRole(role.value)}
							className={cn(
								"flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors",
								selectedRole === role.value
									? "border-primary bg-primary/5 ring-primary/20 ring-2"
									: "hover:bg-muted/50"
							)}
						>
							<span className="text-sm font-medium">{role.label}</span>
							<span className="text-muted-foreground text-xs">{role.description}</span>
						</button>
					))}
				</div>

				{!selectedRole && (
					<p className="text-muted-foreground text-center text-xs">
						Select a role above to continue.
					</p>
				)}

				{errorDetails && (
					<div
						className="border-destructive/40 bg-destructive/5 rounded-md border p-3 text-left"
						role="alert"
						aria-live="polite"
					>
						<p className="text-destructive text-xs font-medium">
							{errorDetails.message}
						</p>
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
					disabled={!selectedRole || isPending}
					onClick={handleContinueWithGoogle}
				>
					<GoogleIcon />
					{isPending ? "Redirecting..." : "Continue with Google"}
				</Button>
			</DialogContent>
		</Dialog>
	)
}
