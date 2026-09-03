"use client"

import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { DoconchainOrgAutoJoinSync } from "@/core/components/doconchain-org-auto-join-sync"
import { FirmThemeApplier } from "@/core/components/firm-theme-applier"
import { LegacyBrowserBanner } from "@/core/components/legacy-browser-banner"
import { Toaster } from "@/core/components/ui/sonner"
import { ThemeProvider } from "@/core/context/theme-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"
import { NavigationLayoutProvider } from "@/features/navigation/context/navigation-layout-provider"

export function RootClientProviders({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<AuthProvider>
			<QueryProvider>
				<NavigationLayoutProvider>
					<ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
						<DoconchainOrgAutoJoinSync />
						<FirmThemeApplier />
						<BreakpointIndicator />
						<LegacyBrowserBanner />
						{children}
						<Toaster richColors closeButton />
					</ThemeProvider>
				</NavigationLayoutProvider>
			</QueryProvider>
		</AuthProvider>
	)
}
