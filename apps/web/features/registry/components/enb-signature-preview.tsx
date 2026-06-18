"use client"

import * as React from "react"

import { cn } from "@/core/lib/utils"
import { prepareEnbSignatureForDisplay } from "@/features/appointments/lib/normalize-enb-signature-image"

function toDataUrl(signatureImageData: string): string {
	return signatureImageData.startsWith("data:")
		? signatureImageData
		: `data:image/png;base64,${signatureImageData}`
}

/** Renders stored signatures on a black pad (white ink via invert). */
export function EnbSignaturePreview({
	signatureImageData,
	alt,
	className,
	imageClassName,
}: {
	signatureImageData: string
	alt: string
	className?: string
	imageClassName?: string
}) {
	const [src, setSrc] = React.useState(() => toDataUrl(signatureImageData))

	React.useEffect(() => {
		let cancelled = false
		void prepareEnbSignatureForDisplay(signatureImageData).then(next => {
			if (!cancelled) setSrc(next)
		})
		return () => {
			cancelled = true
		}
	}, [signatureImageData])

	return (
		<div
			className={cn(
				"flex min-h-24 w-full items-center justify-center overflow-hidden rounded-md border border-border bg-black",
				className
			)}
			style={{ backgroundColor: "#000000" }}
		>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img
				src={src}
				alt={alt}
				className={cn("max-h-28 w-full object-contain invert", imageClassName)}
			/>
		</div>
	)
}
