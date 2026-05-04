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
import { cn, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"

import { GoogleIcon } from "./social-icons"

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
	const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

	const handleContinueWithGoogle = async () => {
		if (!selectedRole) return
		setIsPending(true)
		try {
			// callbackURL ensures Better Auth redirects back to the web app after the
			// OAuth round-trip completes on the API origin. Without it the backend
			// callback handler throws `no_callback_url` and the user lands on the API
			// origin's error page instead of returning to qLegal. The web app exposes
			// /oauth/callback specifically to land on, hydrate the session, and route
			// the user to /dashboard or /.
			const callbackURL = `${getAppUrl()}/oauth/callback`
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL,
			})
			// Better Auth's React client auto-redirects on success via its
			// redirectPlugin, but errors surface in `result.error`. Surface them so
			// failures don't appear as a silent no-op to the user.
			if (result?.error) {
				console.error("Google sign-in failed:", result.error)
				setErrorMessage(
					result.error.message || "Sign-in failed. Please try again or contact support."
				)
				setIsPending(false)
			}
			// On success the redirect plugin navigates to Google; we leave isPending
			// true so the button stays in its loading state until the page unloads.
		} catch (error) {
			console.error("Google sign-in threw:", error)
			setErrorMessage(
				error instanceof Error
					? error.message
					: "Unexpected error starting Google sign-in. Please try again."
			)
			setIsPending(false)
		}
	}

	const handleOpenChange = (next: boolean) => {
		if (!next) {
			setSelectedRole(null)
			setIsPending(false)
			setErrorMessage(null)
		}
		onOpenChange(next)
	}

	const handleSelectRole = (role: SSORole) => {
		setSelectedRole(role)
		setErrorMessage(null)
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

				{errorMessage && (
					<p
						className="text-destructive text-center text-xs"
						role="alert"
						aria-live="polite"
					>
						{errorMessage}
					</p>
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
