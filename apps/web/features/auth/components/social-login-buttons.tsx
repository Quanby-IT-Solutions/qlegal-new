"use client"

import { Button } from "@/core/components/ui/button"
import { Field } from "@/core/components/ui/field"
import { authClient } from "@/services/better-auth/auth-client"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"

import { AppleIcon, GoogleIcon, MetaIcon } from "./social-icons"

interface SocialLoginButtonsProps {
	action?: "login" | "signup"
	onAppleClick?: () => void
	onGoogleClick?: () => void
	onMetaClick?: () => void
	disabled?: boolean
}

export function SocialLoginButtons({
	action = "login",
	onAppleClick,
	onGoogleClick,
	onMetaClick,
	disabled = false,
}: SocialLoginButtonsProps) {
	const actionText = action === "login" ? "Login" : "Sign up"

	const handleGoogleClick = async () => {
		clearBetterAuthBrowserCookies()
		await authClient.signIn.social({
			provider: "google",
			callbackURL: getOAuthCallbackUrl(),
			errorCallbackURL: getOAuthErrorUrl(),
		})
	}

	return (
		<Field className="grid grid-cols-3 gap-4">
			<Button
				variant="outline"
				type="button"
				disabled={disabled}
				onClick={onAppleClick}
				className="hover:cursor-pointer"
			>
				<AppleIcon />
				<span className="sr-only">{actionText} with Apple</span>
			</Button>
			<Button
				variant="outline"
				type="button"
				disabled={disabled}
				onClick={onGoogleClick ?? handleGoogleClick}
				className="hover:cursor-pointer"
			>
				<GoogleIcon />
				<span className="sr-only">{actionText} with Google</span>
			</Button>
			<Button
				variant="outline"
				type="button"
				disabled={disabled}
				onClick={onMetaClick}
				className="hover:cursor-pointer"
			>
				<MetaIcon />
				<span className="sr-only">{actionText} with Meta</span>
			</Button>
		</Field>
	)
}
