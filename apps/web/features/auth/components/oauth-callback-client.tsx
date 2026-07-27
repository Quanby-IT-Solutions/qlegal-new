"use client"

import * as React from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"

import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { clearPendingOAuthRole } from "@/features/auth/lib/oauth-pending-role"
import { navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"

interface OAuthCallbackMfaClient {
	emailMfa: {
		requestOtp: () => Promise<{ expiresAt: string; resendAvailableAt: string }>
	}
	authProfile: {
		acceptTerms: () => Promise<{ acceptedAt: string }>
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

			// If the user explicitly consented to terms before the OAuth redirect,
			// persist acceptance to the DB now so the dashboard modal is skipped.
			try {
				if (sessionStorage.getItem("ql-terms-consented") === "1") {
					sessionStorage.removeItem("ql-terms-consented")
					await (orpcClient as unknown as OAuthCallbackMfaClient).authProfile.acceptTerms()
				}
			} catch (error) {
				console.error("[OAuth] acceptTerms after consent flag failed", error)
			}

			try {
				await (orpcClient as unknown as OAuthCallbackMfaClient).emailMfa.requestOtp()
			} catch (error) {
				console.error("[OAuth] MFA OTP request failed after Google sign-in", error)
			}
			await navigateToMfa(router)
		})()
	}, [sessionPending, session?.user?.id, router])

	return (
		<div
			className={cn(
				"auth-gorriceta bg-background relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden"
			)}
		>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.14]"
				style={{
					background:
						"radial-gradient(circle at center, var(--landing-gold, var(--primary)) 0%, transparent 52%)",
				}}
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.45]"
				style={{
					backgroundImage:
						"linear-gradient(to right, var(--landing-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--landing-grid) 1px, transparent 1px)",
					backgroundSize: "48px 48px",
					maskImage: "radial-gradient(ellipse at center, black 20%, transparent 72%)",
				}}
			/>

			<motion.div
				className="relative z-10 flex flex-col items-center justify-center gap-6"
				initial={{ opacity: 0, scale: 0.95 }}
				animate={{ opacity: 1, scale: 1 }}
				transition={{ duration: 0.5, ease: "easeOut" }}
			>
				<div className="border-border bg-card relative flex size-20 items-center justify-center rounded-2xl border shadow-2xl shadow-[var(--landing-gold)]/10">
					<Image
						src={LANDING_BRAND.logoSrc3dLight}
						alt=""
						width={40}
						height={40}
						priority
						className="pointer-events-none absolute size-10 opacity-[0.18] light:hidden"
						aria-hidden
					/>
					<Image
						src={LANDING_BRAND.logoSrc3dGold}
						alt=""
						width={40}
						height={40}
						priority
						className="pointer-events-none absolute hidden size-10 opacity-[0.22] light:block"
						aria-hidden
					/>
					<motion.svg
						className="text-primary relative z-10 size-8"
						animate={{ rotate: 360 }}
						transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
						fill="none"
						viewBox="0 0 24 24"
						aria-hidden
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
							className="opacity-90"
							fill="currentColor"
							d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
						/>
					</motion.svg>
				</div>
				<div className="flex flex-col items-center gap-1.5">
					<p className="text-foreground text-sm font-semibold tracking-wide">
						{LANDING_BRAND.name}
					</p>
					<p className="text-muted-foreground text-sm font-medium tracking-wide">
						Authenticating securely…
					</p>
				</div>
			</motion.div>
		</div>
	)
}
