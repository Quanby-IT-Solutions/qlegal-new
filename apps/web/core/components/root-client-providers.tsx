"use client"

import { NextStepProvider } from "nextstepjs"

import { BreakpointIndicator } from "@/core/components/breakpoint-indicator"
import { DoconchainOrgAutoJoinSync } from "@/core/components/doconchain-org-auto-join-sync"
import { FirmThemeApplier } from "@/core/components/firm-theme-applier"
import { LegacyBrowserBanner } from "@/core/components/legacy-browser-banner"
import { MobileBannerHost } from "@/core/components/mobile-banner-host"
import { GlobalNotieWidget } from "@/features/home/chatbot/components/global-notie-widget"
import { Toaster } from "@/core/components/ui/sonner"
import { ThemeProvider } from "@/core/context/theme-provider"
import { AuthProvider } from "@/services/better-auth/context/auth-provider"
import { QueryProvider } from "@/services/tanstack-query/provider"

export function RootClientProviders({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<AuthProvider>
			<QueryProvider>
				<ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
					{/*
					 * Tour buttons call useNextStep while they render. The guided-tour shell
					 * only wraps client and ENP navigation, so a superadmin, the public lobby,
					 * and the meeting screen throw "useNextStep must be used within a
					 * NextStepProvider" and the page is replaced by the crash screen.
					 * This provider is only the context. The tour overlay stays in
					 * GuidedToursProvider.
					 */}
					<NextStepProvider>
						<DoconchainOrgAutoJoinSync />
						<FirmThemeApplier />
						<BreakpointIndicator />
						<LegacyBrowserBanner />
						{children}
						<Toaster richColors closeButton />
						<MobileBannerHost />
						<GlobalNotieWidget />
					</NextStepProvider>
				</ThemeProvider>
			</QueryProvider>
		</AuthProvider>
	)
}
