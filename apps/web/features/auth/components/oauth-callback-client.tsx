"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"

import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import { clearPendingOAuthRole } from "@/features/auth/lib/oauth-pending-role"
import { takeOAuthSignupPhone } from "@/features/auth/lib/oauth-signup-phone"
import {
	consumePostLoginRedirect,
	peekPostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"

async function tryVerifyAdminSessionFromOAuth(): Promise<boolean> {
	const pending = peekPostLoginRedirect()
	if (pending !== "/admin" && !pending?.startsWith("/admin/")) return false

	try {
		const res = await fetch(`${getApiUrl()}/email/mfa/admin-session/verify`, {
			method: "POST",
			credentials: "include",
		})
		if (!res.ok) return false
		consumePostLoginRedirect()
		window.location.replace("/admin")
		return true
	} catch (error) {
		console.error("[OAuth] admin session verify after Google sign-in failed", error)
		return false
	}
}

interface OAuthCallbackMfaClient {
	emailMfa: {
		requestOtp: () => Promise<{ expiresAt: string; resendAvailableAt: string }>
	}
	authProfile: {
		acceptTerms: () => Promise<{ acceptedAt: string }>
		ensureClientProfile: () => Promise<unknown>
		update: (input: { phone: string }) => Promise<unknown>
	}
}

export function OAuthCallbackClient() {
	const router = useRouter()
	const ran = React.useRef(false)
	const { data: session, isPending: sessionPending } = authClient.useSession()

	React.useEffect(() => {
		if (sessionPending || ran.current) return
		if (!session?.user?.id) {
			router.replace("/login")
			return
		}
		ran.current = true

		void (async () => {
			clearPendingOAuthRole()

			const profileClient = orpcClient as unknown as OAuthCallbackMfaClient

			// If the user explicitly consented to terms before the OAuth redirect,
			// persist acceptance to the DB now so the dashboard modal is skipped.
			try {
				if (sessionStorage.getItem("ql-terms-consented") === "1") {
					sessionStorage.removeItem("ql-terms-consented")
					await profileClient.authProfile.acceptTerms()
				}
			} catch (error) {
				console.error("[OAuth] acceptTerms after consent flag failed", error)
			}

			// Persist PH contact number captured on Google sign-up consent.
			try {
				const phone = takeOAuthSignupPhone()
				if (phone) {
					await profileClient.authProfile.ensureClientProfile()
					await profileClient.authProfile.update({ phone })
				}
			} catch (error) {
				console.error("[OAuth] phone save after Google sign-up failed", error)
			}

			// Admin Google sign-in: same MFA skip as password `/admin/signin` when role is admin.
			if (await tryVerifyAdminSessionFromOAuth()) return

			try {
				await profileClient.emailMfa.requestOtp()
			} catch (error) {
				console.error("[OAuth] MFA OTP request failed after Google sign-in", error)
			}
			// Hard navigation avoids soft-router waiting on a cold /mfa compile while
			// this screen stays on "Authenticating securely…".
			await navigateToMfa(router, null, { documentReload: true })
		})()
	}, [sessionPending, session?.user?.id, router])

	return (
		<div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#f4f7fc] dark:bg-[#010d28]">
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.45]"
				style={{
					background: "radial-gradient(circle at center, rgba(3,70,180,0.28) 0%, transparent 55%)",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.08] dark:opacity-[0.12]"
				style={{
					backgroundImage:
						"linear-gradient(to right, rgba(2,26,74,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(2,26,74,0.35) 1px, transparent 1px)",
					backgroundSize: "28px 28px",
				}}
			/>

			<motion.div
				className="relative z-10 flex flex-col items-center justify-center gap-6"
				initial={{ opacity: 0, scale: 0.95 }}
				animate={{ opacity: 1, scale: 1 }}
				transition={{ duration: 0.5, ease: "easeOut" }}
			>
				<div className="relative flex size-20 items-center justify-center rounded-2xl border border-[#0346b4]/20 bg-white shadow-[0_20px_50px_-20px_rgba(2,26,74,0.35)] dark:border-white/10 dark:bg-[#0a1a3d]">
					<motion.svg
						className="size-8 text-[#0346b4] dark:text-[#5b8dff]"
						animate={{ rotate: 360 }}
						transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
						fill="none"
						viewBox="0 0 24 24"
					>
						<circle
							className="opacity-20"
							cx="12"
							cy="12"
							r="10"
							stroke="currentColor"
							strokeWidth="4"
						/>
						<path
							className="opacity-80"
							fill="currentColor"
							d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
						/>
					</motion.svg>
				</div>
				<p className="text-sm font-medium tracking-wide text-[#021a4a]/70 dark:text-white/65">
					Authenticating securely…
				</p>
			</motion.div>
		</div>
	)
}
