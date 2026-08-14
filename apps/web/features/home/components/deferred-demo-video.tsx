"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

const DemoVideo = dynamic(() => import("@/features/home/demo-video").then(mod => mod.DemoVideo), {
	ssr: false,
	loading: () => (
		<div id="demo" className="min-h-[640px] md:min-h-[800px] lg:min-h-[1000px]" aria-busy="true" />
	),
})

export function DeferredDemoVideo() {
	const ref = useRef<HTMLDivElement | null>(null)
	const [shouldLoad, setShouldLoad] = useState(false)

	useEffect(() => {
		if (shouldLoad) return
		const node = ref.current
		if (!node) return

		const observer = new IntersectionObserver(
			entries => {
				if (entries.some(entry => entry.isIntersecting)) {
					setShouldLoad(true)
					observer.disconnect()
				}
			},
			{ rootMargin: "600px 0px" }
		)

		observer.observe(node)
		return () => observer.disconnect()
	}, [shouldLoad])

	return (
		<div ref={ref}>
			{shouldLoad ? (
				<DemoVideo />
			) : (
				<div
					id="demo"
					className="min-h-[640px] md:min-h-[800px] lg:min-h-[1000px]"
					aria-hidden
				/>
			)}
		</div>
	)
}
