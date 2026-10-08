"use client"

import * as React from "react"
import { Lottie, type LottieHandle } from "lottie-react"

import { cn } from "@/core/lib/utils"

type LottieAnimationData = Record<string, unknown>

export function HowItWorksLottie({
	src,
	playing,
	className,
}: {
	src: string
	playing: boolean
	className?: string
}) {
	const lottieRef = React.useRef<LottieHandle>(null)
	const [animationData, setAnimationData] = React.useState<LottieAnimationData | null>(null)

	React.useEffect(() => {
		const controller = new AbortController()

		setAnimationData(null)
		fetch(src, { signal: controller.signal })
			.then(response => {
				if (!response.ok) {
					throw new Error(`Unable to load Lottie asset: ${response.status}`)
				}
				return response.json() as Promise<LottieAnimationData>
			})
			.then(data => {
				setAnimationData(data)
			})
			.catch(error => {
				if (error instanceof DOMException && error.name === "AbortError") return
				setAnimationData(null)
			})

		return () => {
			controller.abort()
		}
	}, [src])

	React.useEffect(() => {
		const player = lottieRef.current
		if (!player) return
		if (playing) {
			player.play()
			return
		}
		player.stop()
	}, [playing, animationData])

	const containerClassName = cn(
		"flex size-full max-h-full max-w-full items-center justify-center",
		"[&_svg]:h-full [&_svg]:max-h-full [&_svg]:w-full [&_svg]:max-w-full",
		className
	)

	if (!animationData) {
		return <div className={containerClassName} aria-hidden />
	}

	return (
		<Lottie
			lottieRef={lottieRef}
			src={animationData}
			autoplay={false}
			loop
			rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
			className={containerClassName}
			aria-hidden
		/>
	)
}
