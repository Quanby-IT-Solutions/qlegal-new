import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono, Inter } from "next/font/google"

import { GoogleAnalytics } from "@/core/components/google-analytics"
import { RootClientProviders } from "@/core/components/root-client-providers"
import { getAppUrl } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { env } from "@/env"

import "@/core/styles/globals.css"
/** Separate entry — Turbopack can drop `@import` of theme CSS from globals after rebuilds. */
import "@/core/styles/notarioph-theme.css"
import "@/core/styles/quanby-legal-theme.css"
import "@/services/orpc/orpc-server"

/** Brand typography: Inter as the primary sans font. */
const inter = Inter({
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

export const metadata: Metadata = {
	metadataBase: new URL(getAppUrl()),
	title: {
		default: LANDING_BRAND.name,
		template: `%s | ${LANDING_BRAND.name}`,
	},
	description:
		"Quanby Legal — Supreme Court-compliant electronic notarization for the Philippines. Online appointments, document signing, notarial registers, and compliance workflows.",
	icons: {
		icon: [{ url: "/LOGO.png", type: "image/png", sizes: "1024x1024" }],
		apple: [{ url: "/LOGO.png", type: "image/png", sizes: "1024x1024" }],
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
		{ media: "(prefers-color-scheme: light)", color: "#ffffff" },
		{ media: "(prefers-color-scheme: dark)", color: "#0b0414" },
	],
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html lang="en" className={`${inter.variable} scroll-smooth`} suppressHydrationWarning>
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
