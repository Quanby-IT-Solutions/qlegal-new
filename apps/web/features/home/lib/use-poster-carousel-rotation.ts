"use client"

import { useEffect, useState } from "react"

import type { CarouselApi } from "@/core/components/ui/carousel"

export function usePosterCarouselRotation(api: CarouselApi, enabled: boolean) {
	const [paused, setPaused] = useState(false)

	useEffect(() => {
		if (!api || !enabled || paused) return
		const timer = window.setInterval(() => api.scrollNext(), 5_000)
		return () => window.clearInterval(timer)
	}, [api, enabled, paused])

	return { paused, setPaused }
}
