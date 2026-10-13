import type { Metadata, Viewport } from "next"
import { Dancing_Script, Geist, Geist_Mono, Montserrat } from "next/font/google"

import { GoogleAnalytics } from "@/core/components/google-analytics"
import { RootClientProviders } from "@/core/components/root-client-providers"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { env } from "@/env"

import "@/core/styles/globals.css"
/** Separate entry — Turbopack can drop `@import` of theme CSS from globals after rebuilds. */
import "@/core/styles/notarioph-theme.css"
import "@/core/styles/quanby-legal-theme.css"
import "@/services/orpc/orpc-server"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"

/** Brand typography: Montserrat Regular (400) + Bold (700); 500/600 for UI medium/semibold. */
const montserrat = Montserrat({
	variable: "--font-sans",
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
})

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
})

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
})

const dancingScript = Dancing_Script({
	variable: "--font-script",
	subsets: ["latin"],
	weight: ["500", "600", "700"],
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
				<GoogleAnalytics
					adsConversionId={env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID}
					measurementId={env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
				/>
				<RootClientProviders>{children}</RootClientProviders>
			</body>
		</html>
	)
}
