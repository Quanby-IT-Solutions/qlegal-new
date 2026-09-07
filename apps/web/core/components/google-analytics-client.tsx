"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import Script from "next/script"

declare global {
	interface Window {
		dataLayer?: unknown[]
		gtag?: (...args: unknown[]) => void
	}
}

export function GoogleAnalyticsClient({
	adsConversionId,
	measurementId,
}: {
	adsConversionId?: string
	measurementId?: string
}) {
	const pathname = usePathname()
	const isFirstPath = React.useRef(true)
	const loaderId = measurementId ?? adsConversionId

	React.useEffect(() => {
		if (isFirstPath.current) {
			isFirstPath.current = false
			return
		}
		if (!measurementId) return
		if (typeof window.gtag !== "function") return
		window.gtag("config", measurementId, { page_path: pathname })
	}, [measurementId, pathname])

	if (!loaderId) return null

	return (
		<>
			<Script
				src={`https://www.googletagmanager.com/gtag/js?id=${loaderId}`}
				strategy="afterInteractive"
			/>
			<Script id="google-tag" strategy="afterInteractive">
				{`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
${measurementId ? `gtag('config', '${measurementId}');` : ""}
${adsConversionId ? `gtag('config', '${adsConversionId}');` : ""}
`}
			</Script>
		</>
	)
}
