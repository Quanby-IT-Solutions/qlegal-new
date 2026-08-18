"use client"

import * as React from "react"

import { absoluteApiFileUrl } from "@/core/lib/firm-branding"
import { cn } from "@/core/lib/utils"

export function AuthenticatedFileImage({
	src,
	alt,
	width,
	height,
	className,
}: {
	src: string
	alt: string
	width: number
	height: number
	className?: string
}) {
	const [objectUrl, setObjectUrl] = React.useState<string | null>(null)

	React.useEffect(() => {
		const url = absoluteApiFileUrl(src)
		if (!url) {
			setObjectUrl(null)
			return
		}
		let revoked: string | null = null
		let cancelled = false
		void fetch(url, { credentials: "include" })
			.then(async res => {
				if (!res.ok || cancelled) return
				const blob = await res.blob()
				revoked = URL.createObjectURL(blob)
				if (!cancelled) setObjectUrl(revoked)
			})
			.catch(() => {
				if (!cancelled) setObjectUrl(null)
			})
		return () => {
			cancelled = true
			if (revoked) URL.revokeObjectURL(revoked)
		}
	}, [src])

	if (!objectUrl) {
		return (
			<span
				className={cn("bg-muted inline-block rounded-sm", className)}
				style={{ width, height }}
				aria-hidden
			/>
		)
	}

	return (
		<img
			src={objectUrl}
			alt={alt}
			width={width}
			height={height}
			className={cn("object-contain", className)}
		/>
	)
}
