"use client"

import { useEffect } from "react"
import Lenis from "lenis"
import { useReducedMotion } from "motion/react"

/**
 * Smooth window scrolling for the public landing page.
 * Respects prefers-reduced-motion and cleans up on unmount.
 */
export function LandingSmoothScroll({ children }: { children: React.ReactNode }) {
	const shouldReduceMotion = useReducedMotion()

	useEffect(() => {
		if (shouldReduceMotion) return

		const lenis = new Lenis({
			duration: 1.1,
			smoothWheel: true,
			touchMultiplier: 1.2,
		})

		let frame = 0
		const raf = (time: number) => {
			lenis.raf(time)
			frame = requestAnimationFrame(raf)
		}
		frame = requestAnimationFrame(raf)

		return () => {
			cancelAnimationFrame(frame)
			lenis.destroy()
		}
	}, [shouldReduceMotion])

	return children
}
