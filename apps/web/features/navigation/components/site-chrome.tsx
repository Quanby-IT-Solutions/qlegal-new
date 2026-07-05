"use client"

import { usePathname } from "next/navigation"

import { EnpCommissionExpiryNotice } from "@/features/dashboard/components/enp-commission-expiry-notice"
import { GovernmentIdExpiryNotice } from "@/features/dashboard/components/government-id-expiry-notice"
import {
	HeaderExpiryWarningsProvider,
	HeaderExpiryWarningStrip,
} from "@/features/navigation/components/header-expiry-warnings"
import { useNavigationLayout } from "@/features/navigation/context/navigation-layout-provider"
import { isMeetingSessionPath } from "@/features/navigation/lib/navigation-layout-preference"

/**
 * Client shell for authenticated site routes. Keeps query-dependent notices
 * inside a stable client boundary below QueryClientProvider.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
	const pathname = usePathname()
	const { layout } = useNavigationLayout()
	const hideNotices = isMeetingSessionPath(pathname)
	const showTopStrip = !hideNotices && layout === "header"

	return (
		<HeaderExpiryWarningsProvider>
			{showTopStrip ? <HeaderExpiryWarningStrip /> : null}
			{!hideNotices ? <GovernmentIdExpiryNotice hideInlineBanner /> : null}
			{!hideNotices ? <EnpCommissionExpiryNotice hideInlineBanner /> : null}
			{children}
		</HeaderExpiryWarningsProvider>
	)
}
