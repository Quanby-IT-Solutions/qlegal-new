import type { Metadata } from "next"
import { Figtree, Geist, Geist_Mono, Inter, Montserrat, PT_Serif } from "next/font/google"

import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { Toaster } from "@/core/components/ui/sonner"
import { BrandFontProvider } from "@/core/context/brand-font-provider"
import { ThemeProvider } from "@/core/context/theme-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { NavigationLayoutProvider } from "@/features/navigation/context/navigation-layout-provider"

import "@/core/styles/globals.css"
/** Separate entry — Turbopack often drops `@import` of this file from the globals CSS chunk after branch switches / cache rebuilds, leaving Quanby purple on Gorriceta pages. */
import "@/core/styles/gorriceta-theme.css"
import "@livekit/components-styles"
import "@/services/orpc/orpc-server"

const figtree = Figtree({ subsets: ["latin"], variable: "--font-sans" })

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
})

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
})

const inter = Inter({
	variable: "--font-brand-sans",
	subsets: ["latin"],
})

const montserrat = Montserrat({
	variable: "--font-montserrat",
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
})

/** Gorriceta site display face (headings / brand) — scoped via `.enp-gorriceta` etc. */
const ptSerif = PT_Serif({
	variable: "--font-pt-serif",
	subsets: ["latin"],
	weight: ["400", "700"],
})

export const metadata: Metadata = {
	title: {
		default: LANDING_BRAND.name,
		template: `%s | ${LANDING_BRAND.name}`,
	},
	description: "Legal services platform — notarization, e-signatures, and document management.",
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html lang="en" className={figtree.variable} suppressHydrationWarning>
			<body
				className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${montserrat.variable} ${ptSerif.variable} antialiased`}
			>
				<AuthProvider>
					<QueryProvider>
						<NavigationLayoutProvider>
							<BrandFontProvider>
								<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
									<BreakpointIndicator />
									{children}
									<Toaster richColors closeButton />
								</ThemeProvider>
							</BrandFontProvider>
						</NavigationLayoutProvider>
					</QueryProvider>
				</AuthProvider>
			</body>
		</html>
	)
}
