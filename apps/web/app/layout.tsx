import type { Metadata } from "next"
import { Geist, Geist_Mono, Montserrat } from "next/font/google"

import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { Toaster } from "@/core/components/ui/sonner"
import { ThemeProvider } from "@/core/context/theme-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { NavigationLayoutProvider } from "@/features/navigation/context/navigation-layout-provider"

import "@/core/styles/globals.css"
/** Separate entry — Turbopack can drop `@import` of theme CSS from globals after rebuilds. */
import "@/core/styles/notarioph-theme.css"
import "@livekit/components-styles"
import "@/services/orpc/orpc-server"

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

export const metadata: Metadata = {
	title: {
		default: LANDING_BRAND.name,
		template: `%s | ${LANDING_BRAND.name}`,
	},
	description: "NotarioPH — Supreme Court-compliant electronic notarization for the Philippines.",
	icons: {
		icon: [
			{ url: "/favicon.ico?v=notarioph-mark", sizes: "any" },
			{ url: "/notarioph-icon.png?v=notarioph-mark", type: "image/png", sizes: "512x512" },
		],
		apple: [{ url: "/apple-touch-icon.png?v=notarioph-mark", sizes: "180x180" }],
	},
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html lang="en" className={montserrat.variable} suppressHydrationWarning>
			<body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
				<AuthProvider>
					<QueryProvider>
						<NavigationLayoutProvider>
							<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
								<BreakpointIndicator />
								{children}
								<Toaster richColors closeButton />
							</ThemeProvider>
						</NavigationLayoutProvider>
					</QueryProvider>
				</AuthProvider>
			</body>
		</html>
	)
}
