"use client"

import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/core/lib/utils"

/** Handwritten network accent — “Building a more connected Philippines.” */
export function ConnectedPhilippinesAccent({ className }: { className?: string }) {
	const shouldReduceMotion = useReducedMotion()

	return (
		<motion.p
			aria-hidden
			className={cn(
				"pointer-events-none font-[family-name:var(--font-script)] text-[1.85rem] leading-[1.2] font-semibold tracking-normal text-[var(--brand-navy)] select-none sm:text-[2.15rem] lg:text-[2.35rem]",
				"rotate-[-12deg] dark:text-[var(--brand-royal-soft)]",
				className
			)}
			animate={shouldReduceMotion ? undefined : { y: [0, -10, 0] }}
			transition={
				shouldReduceMotion
					? undefined
					: {
							duration: 4.2,
							repeat: Number.POSITIVE_INFINITY,
							ease: "easeInOut",
						}
			}
		>
			Building a
			<br />
			more connected
			<br />
			<span className="relative inline-block pb-1">
				Philippines.
				<svg
					className="absolute -bottom-0.5 left-[-4%] h-2.5 w-[108%] text-[var(--brand-red)]"
					viewBox="0 0 180 12"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
					aria-hidden
				>
					<path
						d="M2 8.5C28 4.5 54 3 90 4.5C126 6 152 7.5 178 5"
						stroke="currentColor"
						strokeWidth="3.5"
						strokeLinecap="round"
					/>
				</svg>
			</span>
		</motion.p>
	)
}
