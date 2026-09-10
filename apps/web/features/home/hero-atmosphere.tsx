"use client"

import { motion, useReducedMotion } from "motion/react"

import { BrandWave } from "@/features/home/brand-wave"

const LIGHT_BLUE = "#2F6BFF"
const NOTARIO_BLUE = "#0B2A68"
const LIGHT_GRAY = "#EEF1F6"

/**
 * Hero atmosphere: soft grid + wash + brand wave.
 * Entrance animation on refresh; wave is shared with auth for brand continuity.
 */
export function HeroAtmosphere() {
	const shouldReduceMotion = useReducedMotion()

	return (
		<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
			{/* Soft graph-paper grid */}
			<motion.div
				className="absolute inset-0"
				initial={shouldReduceMotion ? false : { opacity: 0, scale: 1.04 }}
				animate={{ opacity: 1, scale: 1 }}
				transition={
					shouldReduceMotion ? { duration: 0 } : { duration: 1.1, ease: [0.22, 1, 0.36, 1] }
				}
			>
				<div
					className="absolute inset-0 opacity-[0.5] dark:opacity-[0.32]"
					style={{
						backgroundImage:
							"linear-gradient(to right, color-mix(in srgb, var(--grid-line) 14%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--grid-line) 14%, transparent) 1px, transparent 1px)",
						backgroundSize: "28px 28px",
						maskImage: "radial-gradient(ellipse 70% 60% at 55% 40%, #000 15%, transparent 70%)",
						WebkitMaskImage:
							"radial-gradient(ellipse 70% 60% at 55% 40%, #000 15%, transparent 70%)",
					}}
				/>
			</motion.div>

			{/* Soft wash — light gray only in light mode; dark stays on midnight */}
			<motion.div
				className="absolute inset-0 dark:hidden"
				style={{
					backgroundImage: `linear-gradient(to bottom right, color-mix(in srgb, ${LIGHT_GRAY} 55%, transparent), color-mix(in srgb, ${LIGHT_BLUE} 8%, transparent), color-mix(in srgb, ${NOTARIO_BLUE} 5%, transparent))`,
				}}
				initial={shouldReduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.9, delay: 0.08 }}
			/>
			<motion.div
				className="absolute inset-0 hidden dark:block"
				style={{
					backgroundImage: `linear-gradient(to bottom right, color-mix(in srgb, ${LIGHT_BLUE} 6%, transparent), color-mix(in srgb, ${NOTARIO_BLUE} 10%, transparent))`,
				}}
				initial={shouldReduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.9, delay: 0.08 }}
			/>

			<motion.div
				className="absolute inset-x-0 bottom-0"
				initial={shouldReduceMotion ? false : { opacity: 0, y: 48 }}
				animate={{ opacity: 1, y: 0 }}
				transition={
					shouldReduceMotion
						? { duration: 0 }
						: { type: "spring", stiffness: 90, damping: 20, delay: 0.18 }
				}
			>
				<BrandWave tone="light" idPrefix="hero-wave" />
			</motion.div>
		</div>
	)
}
