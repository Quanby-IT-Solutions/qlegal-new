"use client"

import * as React from "react"
import Script from "next/script"
import { usePathname } from "next/navigation"

declare global {
	interface Window {
		dataLayer?: unknown[]
		gtag?: (...args: unknown[]) => void
	}
}

export function GoogleAnalyticsClient({ measurementId }: { measurementId: string }) {
	const pathname = usePathname()
	const isFirstPath = React.useRef(true)

	React.useEffect(() => {
		if (isFirstPath.current) {
			isFirstPath.current = false
			return
		}
		if (typeof window.gtag !== "function") return
		window.gtag("config", measurementId, { page_path: pathname })
	}, [measurementId, pathname])

	return (
		<>
			<Script
				src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
				strategy="afterInteractive"
			/>
			<Script id="google-analytics" strategy="afterInteractive">
				{`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${measurementId}');
`}
			</Script>
		</>
	)
}
