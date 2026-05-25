"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"

import type { UserProfile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { clearPendingOAuthRole } from "@/features/auth/lib/oauth-pending-role"
import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestedClient inference gap vs OpenAPI link
const rpc = orpcClient as any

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
			const storedRedirect = consumePostLoginRedirect()
			if (storedRedirect) {
				router.replace(storedRedirect as Route)
				return
			}
			let nextPath = "/dashboard"
			try {
				const me = (await rpc.authProfile.me()) as UserProfile | undefined
				if (me && shouldRedirectToOnboarding(me)) {
					nextPath = "/onboarding"
				}
			} catch (e) {
				console.error("[OAuth callback] profile/me (redirect decision)", e)
			}
			router.replace(nextPath as Route)
		})()
	}, [sessionPending, session?.user?.id, router])

	return (
		<div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[var(--background)]">
			{/* Ambient background decoration */}
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.1]"
				style={{
					background: "radial-gradient(circle at center, var(--primary) 0%, transparent 50%)",
				}}
			/>

			<motion.div
				className="relative z-10 flex flex-col items-center justify-center gap-6"
				initial={{ opacity: 0, scale: 0.95 }}
				animate={{ opacity: 1, scale: 1 }}
				transition={{ duration: 0.5, ease: "easeOut" }}
			>
				<div className="relative flex size-20 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--primary)]/10 shadow-2xl">
					{/* Custom brand-colored spinner */}
					<motion.svg
						className="size-8 text-[var(--primary)]"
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
				<p className="font-montserrat text-sm font-medium tracking-wide text-[var(--muted-foreground)]">
					Authenticating securely…
				</p>
			</motion.div>
		</div>
	)
}
