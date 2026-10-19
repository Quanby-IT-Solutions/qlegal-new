"use client"

import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/core/lib/utils"

interface AuthModeSegmentProps {
	mode: "login" | "register"
	onChange: (mode: "login" | "register") => void
	className?: string
}

export function AuthModeSegment({ mode, onChange, className }: AuthModeSegmentProps) {
	const shouldReduceMotion = useReducedMotion()

	return (
		<div
			className={cn(
				"bg-muted/70 border-border/70 relative grid grid-cols-2 gap-1 rounded-xl border p-1 shadow-inner",
				"dark:border-white/12 dark:bg-[#061530]/90",
				className
			)}
			role="tablist"
			aria-label="Sign in or sign up"
		>
			{(["login", "register"] as const).map(option => {
				const active = mode === option
				return (
					<button
						key={option}
						type="button"
						role="tab"
						aria-selected={active}
						onClick={() => onChange(option)}
						className={cn(
							"relative rounded-lg px-3 py-2 text-sm font-medium transition-colors",
							active
								? "text-foreground dark:text-white"
								: "text-muted-foreground hover:text-foreground dark:text-white/50 dark:hover:text-white/80"
						)}
					>
						{active ? (
							<motion.span
								layoutId="auth-mode-indicator"
								className={cn(
									"bg-background ring-border/60 absolute inset-0 rounded-lg shadow-sm ring-1",
									"dark:bg-[#12244f] dark:shadow-md dark:ring-white/12"
								)}
								transition={
									shouldReduceMotion
										? { duration: 0 }
										: { type: "spring", stiffness: 500, damping: 35 }
								}
							/>
						) : null}
						<span className="relative z-10">{option === "login" ? "Sign in" : "Sign up"}</span>
					</button>
				)
			})}
		</div>
	)
}
