"use client"

import { usePathname } from "next/navigation"

import { DailyLivenessNotice } from "@/features/dashboard/components/daily-liveness-notice"
import { EnpCommissionExpiryNotice } from "@/features/dashboard/components/enp-commission-expiry-notice"
import { IdentityVerificationRenewalNotice } from "@/features/dashboard/components/identity-verification-renewal-notice"
import {
	HeaderExpiryWarningsProvider,
	HeaderExpiryWarningStrip,
} from "@/features/navigation/components/header-expiry-warnings"
import { useNavigationLayout } from "@/features/navigation/context/navigation-layout-provider"
import { isMeetingSessionPath } from "@/features/navigation/lib/navigation-layout-preference"

/**
 * Client shell for authenticated site routes. Keeps query-dependent notices
 * inside a stable client boundary below QueryClientProvider.
 *
 * Government ID and commission expiry use the header strip; the 14-day KYC renewal
 * also shows a modal on first sight (dismissible for 24h). Gated actions prompt
 * verification when attempted.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
	const pathname = usePathname()
	const { layout } = useNavigationLayout()
	const hideNotices = isMeetingSessionPath(pathname)
	const showTopStrip = !hideNotices && layout === "header"

	return (
		<HeaderExpiryWarningsProvider>
			{showTopStrip ? <HeaderExpiryWarningStrip /> : null}
			{!hideNotices ? <EnpCommissionExpiryNotice hideInlineBanner /> : null}
			{!hideNotices ? <IdentityVerificationRenewalNotice /> : null}
			{!hideNotices ? <DailyLivenessNotice /> : null}
			{children}
		</HeaderExpiryWarningsProvider>
	)
}
