"use client"

import { motion, useReducedMotion } from "motion/react"

/**
 * Hero atmosphere: soft graph-paper grid + blue→white wash.
 * Entrance animation on refresh for brand presence without clutter.
 */
export function HeroAtmosphere() {
	const shouldReduceMotion = useReducedMotion()

	return (
		<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
			{/* Blue → white gradient (dark: midnight → royal wash) */}
			<motion.div
				className="absolute inset-0 dark:hidden"
				style={{
					backgroundImage:
						"linear-gradient(165deg, color-mix(in srgb, var(--brand-royal) 16%, #eef4ff) 0%, color-mix(in srgb, var(--brand-royal) 8%, #f7f9fc) 42%, #ffffff 100%)",
				}}
				initial={shouldReduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={
					shouldReduceMotion ? { duration: 0 } : { duration: 0.85, ease: [0.22, 1, 0.36, 1] }
				}
			/>
			<motion.div
				className="absolute inset-0 hidden dark:block"
				style={{
					backgroundImage:
						"linear-gradient(165deg, color-mix(in srgb, var(--brand-royal) 22%, var(--brand-midnight)) 0%, var(--brand-midnight-muted) 48%, var(--brand-midnight) 100%)",
				}}
				initial={shouldReduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={
					shouldReduceMotion ? { duration: 0 } : { duration: 0.85, ease: [0.22, 1, 0.36, 1] }
				}
			/>

			{/* Gridlines only in bottom-left + upper-right — clear of the orbit */}
			<motion.div
				className="absolute inset-0"
				initial={shouldReduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={shouldReduceMotion ? { duration: 0 } : { duration: 1, delay: 0.05 }}
			>
				{/* Bottom-left corner */}
				<div
					className="absolute inset-0 opacity-[0.5] dark:opacity-[0.26]"
					style={{
						backgroundImage:
							"linear-gradient(to right, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px)",
						backgroundSize: "32px 32px",
						maskImage:
							"radial-gradient(ellipse 58% 52% at 0% 100%, #000 0%, #000 28%, transparent 72%)",
						WebkitMaskImage:
							"radial-gradient(ellipse 58% 52% at 0% 100%, #000 0%, #000 28%, transparent 72%)",
					}}
				/>
				{/* Upper-right corner */}
				<div
					className="absolute inset-0 opacity-[0.5] dark:opacity-[0.26]"
					style={{
						backgroundImage:
							"linear-gradient(to right, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px)",
						backgroundSize: "32px 32px",
						maskImage:
							"radial-gradient(ellipse 52% 48% at 100% 0%, #000 0%, #000 26%, transparent 70%)",
						WebkitMaskImage:
							"radial-gradient(ellipse 52% 48% at 100% 0%, #000 0%, #000 26%, transparent 70%)",
					}}
				/>
			</motion.div>
		</div>
	)
}
