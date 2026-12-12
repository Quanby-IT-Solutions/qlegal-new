"use client"

import * as React from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { useIsMobile } from "@/core/hooks/use-mobile"
import {
	dismissMobileBanner,
	getMobileBanners,
	subscribeMobileBanners,
	type MobileBanner,
} from "@/core/lib/mobile-banner"

const SERVER_BANNERS: readonly MobileBanner[] = []
const getServerBanners = () => SERVER_BANNERS

/** Renders the phone-only error banners from `showMobileBanner`. Renders nothing on desktop. */
export function MobileBannerHost() {
	const isMobile = useIsMobile()
	const banners = React.useSyncExternalStore(
		subscribeMobileBanners,
		getMobileBanners,
		getServerBanners
	)

	if (!isMobile || banners.length === 0) return null

	return (
		<div className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-[100] flex flex-col gap-2">
			{banners.map(banner => (
				<Alert key={banner.id} variant="destructive" className="pointer-events-auto shadow-md">
					<AlertTitle>{banner.title}</AlertTitle>
					{banner.description ? <AlertDescription>{banner.description}</AlertDescription> : null}
					{banner.action ? (
						<div className="mt-1">
							<Button
								type="button"
								variant="destructive"
								size="xs"
								onClick={() => {
									if (banner.action?.onClick() !== false) dismissMobileBanner(banner.id)
								}}
							>
								{banner.action.label}
							</Button>
						</div>
					) : null}
					<AlertAction>
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							aria-label="Dismiss"
							onClick={() => dismissMobileBanner(banner.id)}
						>
							<HugeiconsIcon icon={Cancel01Icon} aria-hidden />
						</Button>
					</AlertAction>
				</Alert>
			))}
		</div>
	)
}
