"use client"

import * as React from "react"
import { Lottie, type LottieHandle } from "lottie-react"

import { cn } from "@/core/lib/utils"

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

	React.useEffect(() => {
		const player = lottieRef.current
		if (!player) return
		if (playing) {
			player.play()
			return
		}
		player.stop()
	}, [playing])

	return (
		<Lottie
			lottieRef={lottieRef}
			src={src}
			autoplay={false}
			loop
			rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
			className={cn(
				"flex size-full max-h-full max-w-full items-center justify-center",
				"[&_svg]:h-full [&_svg]:max-h-full [&_svg]:w-full [&_svg]:max-w-full",
				className
			)}
			aria-hidden
		/>
	)
}
