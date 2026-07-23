"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { cn } from "@/core/lib/utils"
import { LandingAdminLoginDialog } from "@/features/landing/components/landing-admin-login-dialog"
import { LandingSecretaryLoginDialog } from "@/features/landing/components/landing-secretary-login-dialog"
import { LandingSuperAdminLoginDialog } from "@/features/landing/components/landing-super-admin-login-dialog"

function DevAccessTriggerIcon({ open }: { open: boolean }) {
	return (
		<svg
			className="size-4"
			fill="none"
			viewBox="0 0 24 24"
			stroke="currentColor"
			strokeWidth={2}
			aria-hidden
		>
			{open ? (
				<path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
			) : (
				<>
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
					/>
				</>
			)}
		</svg>
	)
}

export function AuthDevAccessCollapsible() {
	const [open, setOpen] = React.useState(false)
	const shouldReduceMotion = useReducedMotion()

	const panelTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.28, ease: "easeOut" as const }

	const itemTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.22, ease: "easeOut" as const }

	return (
		<div className="flex w-full flex-col items-center gap-2">
			<button
				type="button"
				onClick={() => setOpen(prev => !prev)}
				aria-expanded={open}
				aria-controls="auth-dev-access-panel"
				aria-label={open ? "Hide developer sign-in options" : "Show developer sign-in options"}
				className={cn(
					"group relative flex size-9 cursor-pointer items-center justify-center rounded-full border border-dashed transition-all duration-200 select-none active:scale-95",
					open
						? "border-primary/45 bg-primary/10 text-primary shadow-primary/10 shadow-sm"
						: "border-muted-foreground/30 bg-muted/40 text-muted-foreground hover:border-primary/35 hover:bg-primary/5 hover:text-primary"
				)}
			>
				<span className="absolute -top-0.5 -right-0.5 flex size-2">
					<span
						className={cn(
							"absolute inline-flex size-full rounded-full opacity-70",
							open ? "bg-primary animate-none" : "animate-ping bg-amber-400"
						)}
					/>
					<span
						className={cn(
							"relative inline-flex size-2 rounded-full",
							open ? "bg-primary" : "bg-amber-400"
						)}
					/>
				</span>
				<DevAccessTriggerIcon open={open} />
			</button>

			<AnimatePresence initial={false}>
				{open ? (
					<motion.div
						id="auth-dev-access-panel"
						key="auth-dev-access-panel"
						initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
						animate={{ opacity: 1, height: "auto" }}
						exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
						transition={panelTransition}
						className="flex w-full flex-col gap-2 overflow-hidden"
					>
						<motion.div
							initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
							animate={{ opacity: 1, y: 0 }}
							exit={shouldReduceMotion ? undefined : { opacity: 0, y: 4 }}
							transition={{ ...itemTransition, delay: shouldReduceMotion ? 0 : 0.04 }}
						>
							<LandingAdminLoginDialog isDevAccess compact />
						</motion.div>
						<motion.div
							initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
							animate={{ opacity: 1, y: 0 }}
							exit={shouldReduceMotion ? undefined : { opacity: 0, y: 4 }}
							transition={{ ...itemTransition, delay: shouldReduceMotion ? 0 : 0.08 }}
						>
							<LandingSecretaryLoginDialog isDevAccess compact />
						</motion.div>
						<motion.div
							initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
							animate={{ opacity: 1, y: 0 }}
							exit={shouldReduceMotion ? undefined : { opacity: 0, y: 4 }}
							transition={{ ...itemTransition, delay: shouldReduceMotion ? 0 : 0.12 }}
						>
							<LandingSuperAdminLoginDialog isDevAccess compact />
						</motion.div>
					</motion.div>
				) : null}
			</AnimatePresence>
		</div>
	)
}
