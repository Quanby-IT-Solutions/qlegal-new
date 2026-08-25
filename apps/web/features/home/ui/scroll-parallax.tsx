"use client"

import { useRef, type ReactNode } from "react"
import {
	motion,
	useReducedMotion,
	useScroll,
	useSpring,
	useTransform,
	type MotionValue,
} from "motion/react"

import { cn } from "@/core/lib/utils"

function useParallax(
	value: MotionValue<number>,
	distance: number,
	enabled: boolean
): MotionValue<number> | number {
	const raw = useTransform(value, [0, 1], enabled ? [distance, -distance] : [0, 0])
	return useSpring(raw, { stiffness: 90, damping: 28, mass: 0.35 })
}

/**
 * Semi-parallax + light 3D perspective as a section scrolls through the viewport.
 * Subtle by design — disabled when the user prefers reduced motion.
 * Set `enableParallax={false}` for sections that rely on `position: sticky`
 * (transforms on an ancestor break sticky positioning).
 */
export function ScrollScene({
	children,
	className,
	depth = 1,
	tilt = true,
	enableParallax = true,
}: {
	children: ReactNode
	className?: string
	/** Multiplier for vertical parallax travel (0.5–1.5 typical). */
	depth?: number
	/** Soft rotateX as the section enters/leaves. */
	tilt?: boolean
	/** When false, only opacity eases — safe for sticky children. */
	enableParallax?: boolean
}) {
	const ref = useRef<HTMLDivElement>(null)
	const shouldReduceMotion = useReducedMotion()
	const enabled = !shouldReduceMotion
	const move = enabled && enableParallax

	const { scrollYProgress } = useScroll({
		target: ref,
		offset: ["start end", "end start"],
	})

	const y = useParallax(scrollYProgress, 36 * depth, move)
	const opacity = useTransform(
		scrollYProgress,
		[0, 0.12, 0.88, 1],
		enabled ? [0.55, 1, 1, 0.75] : [1, 1, 1, 1]
	)
	const rotateX = useTransform(
		scrollYProgress,
		[0, 0.28, 0.72, 1],
		move && tilt ? [7, 0, 0, -4] : [0, 0, 0, 0]
	)
	const scale = useTransform(
		scrollYProgress,
		[0, 0.2, 0.8, 1],
		move ? [0.985, 1, 1, 0.992] : [1, 1, 1, 1]
	)

	return (
		<div
			ref={ref}
			className={cn("relative", className)}
			style={move ? { perspective: "1200px" } : undefined}
		>
			<motion.div
				style={{
					y,
					opacity,
					rotateX,
					scale,
					transformPerspective: move ? 1200 : undefined,
					transformStyle: move ? "preserve-3d" : undefined,
				}}
				className={move ? "will-change-transform" : undefined}
			>
				{children}
			</motion.div>
		</div>
	)
}

/**
 * Background / decorative layer that drifts opposite the scroll direction.
 */
export function ParallaxLayer({
	children,
	className,
	speed = 0.25,
}: {
	children: ReactNode
	className?: string
	/** Positive = drifts upward while scrolling down. */
	speed?: number
}) {
	const ref = useRef<HTMLDivElement>(null)
	const shouldReduceMotion = useReducedMotion()
	const enabled = !shouldReduceMotion

	const { scrollYProgress } = useScroll({
		target: ref,
		offset: ["start end", "end start"],
	})

	const y = useParallax(scrollYProgress, 80 * speed, enabled)

	return (
		<motion.div ref={ref} style={{ y }} className={cn("will-change-transform", className)}>
			{children}
		</motion.div>
	)
}
