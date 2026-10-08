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
	const [mounted, setMounted] = React.useState(false)
	const loaderId = measurementId ?? adsConversionId
	const NextScript = Script as React.ComponentType<
		React.PropsWithChildren<{ id?: string; src?: string; strategy?: "afterInteractive" }>
	>

	React.useEffect(() => {
		setMounted(true)
	}, [])

	React.useEffect(() => {
		if (!mounted) return
		if (isFirstPath.current) {
			isFirstPath.current = false
			return
		}
		if (!measurementId) return
		if (typeof window.gtag !== "function") return
		window.gtag("config", measurementId, { page_path: pathname })
	}, [measurementId, mounted, pathname])

	// Defer Script until after mount so next/script never schedules updates during SSR/pre-mount.
	if (!mounted || !loaderId) return null

	return (
		<>
			<NextScript
				src={`https://www.googletagmanager.com/gtag/js?id=${loaderId}`}
				strategy="afterInteractive"
			/>
			<NextScript id="google-tag" strategy="afterInteractive">
				{`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
${measurementId ? `gtag('config', '${measurementId}');` : ""}
${adsConversionId ? `gtag('config', '${adsConversionId}');` : ""}
`}
			</NextScript>
		</>
	)
}
