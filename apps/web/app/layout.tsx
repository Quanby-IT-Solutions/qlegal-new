import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import Script from "next/script"

import { GoogleAnalytics } from "@/core/components/google-analytics"
import { RootClientProviders } from "@/core/components/root-client-providers"
import { fontSizeInitScript } from "@/core/lib/font-size-preference"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { env } from "@/env"

import "@/core/styles/globals.css"
/** Separate entry — Turbopack can drop `@import` of theme CSS from globals after rebuilds. */
import "@/core/styles/notarioph-theme.css"
import "@/core/styles/quanby-legal-theme.css"
import "@/services/orpc/orpc-server"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"

/**
 * Brand typography, served from this repository rather than fetched at build time.
 *
 * `next/font/google` downloads the font CSS from fonts.googleapis.com while webpack runs,
 * then reads the result with a regular expression. A build host that cannot reach Google —
 * no egress, a proxy, a captive network — gets something that does not match, and the
 * failure surfaces as `Cannot read properties of null (reading '1')` inside the font
 * loader, which says nothing about the network. That is what broke the staging build.
 *
 * These are the same four families, as the variable `woff2` Google itself serves for the
 * latin subset — one file each, because every weight the app uses lives on the `wght` axis.
 * Nothing about the build now depends on the network.
 */
const montserrat = localFont({
	src: "./fonts/montserrat-variable.woff2",
	variable: "--font-sans",
	weight: "100 900",
	display: "swap",
	// Google's own metrics for the fallback, so swapping in the real face does not reflow.
	adjustFontFallback: "Arial",
	fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

const geistSans = localFont({
	src: "./fonts/geist-variable.woff2",
	variable: "--font-geist-sans",
	weight: "100 900",
	display: "swap",
	adjustFontFallback: "Arial",
	fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

const geistMono = localFont({
	src: "./fonts/geist-mono-variable.woff2",
	variable: "--font-geist-mono",
	weight: "100 900",
	display: "swap",
	fallback: ["ui-monospace", "SFMono-Regular", "monospace"],
})

const dancingScript = localFont({
	src: "./fonts/dancing-script-variable.woff2",
	variable: "--font-script",
	weight: "400 700",
	display: "swap",
	fallback: ["cursive"],
})

export const metadata: Metadata = {
	metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
	title: {
		default: LANDING_BRAND.name,
		template: `%s | ${LANDING_BRAND.name}`,
	},
	description: `${brand.name} — Supreme Court-compliant electronic notarization for the Philippines. Online appointments, document signing, notarial registers, and compliance workflows.`,
	icons: {
		icon: [
			{ url: brandAssets.favicon, sizes: "any" },
			{ url: brandAssets.icon, type: "image/png", sizes: "512x512" },
		],
		apple: [{ url: brandAssets.appleTouchIcon, sizes: "180x180" }],
	},
	openGraph: {
		type: "website",
		siteName: LANDING_BRAND.name,
		locale: "en_PH",
	},
	twitter: {
		card: "summary_large_image",
	},
}

export const viewport: Viewport = {
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: brand.palette.white },
		{ media: "(prefers-color-scheme: dark)", color: brand.palette.midnight },
	],
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html
			lang="en-PH"
			// The brand this build serves, for the stylesheet (`SET-3`). Copy and artwork read
			// it from JS; the colour tokens are CSS, so they need it on an element.
			data-brand={brand.id}
			className={`${montserrat.variable} ${dancingScript.variable} scroll-smooth`}
			suppressHydrationWarning
		>
			<body
				className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
				suppressHydrationWarning
			>
				{/* Apply the saved text size before hydration through Next.js script loading. */}
				<Script
					id="font-size-preference-init"
					strategy="beforeInteractive"
					dangerouslySetInnerHTML={{ __html: fontSizeInitScript }}
				/>
				<GoogleAnalytics
					adsConversionId={env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID}
					measurementId={env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
				/>
				<RootClientProviders>{children}</RootClientProviders>
			</body>
		</html>
	)
}
