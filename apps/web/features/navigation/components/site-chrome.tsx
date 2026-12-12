"use client"

import { usePathname } from "next/navigation"

import { RememberSignupChannel } from "@/features/auth/components/remember-signup-channel"
import { EnpCommissionExpiryNotice } from "@/features/dashboard/components/enp-commission-expiry-notice"
import { IdentityVerificationRenewalNotice } from "@/features/dashboard/components/identity-verification-renewal-notice"
import { HeaderExpiryWarningsProvider } from "@/features/navigation/components/header-expiry-warnings"
import { isMeetingSessionPath } from "@/features/navigation/lib/navigation-layout-preference"

/**
 * Client shell for authenticated site routes. Keeps query-dependent notices
 * inside a stable client boundary below QueryClientProvider.
 *
 * Government ID and commission expiry render their strip inside each sidebar
 * shell, not here — this shell only showed one for the removed top-bar layout
 * preference. The KYC renewal also shows a modal on first sight (dismissible
 * for 24h). Gated actions prompt verification when attempted.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
	const pathname = usePathname()
	const hideNotices = isMeetingSessionPath(pathname)

	return (
		<HeaderExpiryWarningsProvider>
			<RememberSignupChannel />
			{!hideNotices ? <EnpCommissionExpiryNotice hideInlineBanner /> : null}
			{!hideNotices ? <IdentityVerificationRenewalNotice /> : null}
			{children}
		</HeaderExpiryWarningsProvider>
	)
}
