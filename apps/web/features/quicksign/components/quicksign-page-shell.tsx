"use client"

import * as React from "react"

import { PageHeader } from "@/core/components/page-header"
import {
	getIenLiveDemoSnapshot,
	isSessionDemoActive,
	isSessionDemoOnQuicksign,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { QuickSignPageBody } from "@/features/quicksign/components/quicksign-page-body"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function QuicksignPageShell() {
	useIenLiveDemo()
	const hideMarketingHeader = isSessionDemoActive() && isSessionDemoOnQuicksign()

	return (
		<div className={hideMarketingHeader ? "w-full" : "space-y-6"}>
			{hideMarketingHeader ? null : (
				<PageHeader
					title="QuickSign"
					description="Quickly sign and send documents for e-signature."
				/>
			)}
			<QuickSignPageBody />
		</div>
	)
}
