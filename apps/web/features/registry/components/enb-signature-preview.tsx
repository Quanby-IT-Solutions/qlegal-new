"use client"

import * as React from "react"

import { normalizeEnbSignatureDataUrl } from "@/features/appointments/lib/normalize-enb-signature-image"

function toDataUrl(signatureImageData: string): string {
	return signatureImageData.startsWith("data:")
		? signatureImageData
		: `data:image/png;base64,${signatureImageData}`
}

/** Renders ENB signature PNGs as high-contrast black on white. */
export function EnbSignaturePreview({
	signatureImageData,
	alt,
	className,
}: {
	signatureImageData: string
	alt: string
	className?: string
}) {
	const [src, setSrc] = React.useState(() => toDataUrl(signatureImageData))

	React.useEffect(() => {
		let cancelled = false
		void normalizeEnbSignatureDataUrl(signatureImageData).then(next => {
			if (!cancelled) setSrc(next)
		})
		return () => {
			cancelled = true
		}
	}, [signatureImageData])

	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img src={src} alt={alt} className={className} />
	)
}
