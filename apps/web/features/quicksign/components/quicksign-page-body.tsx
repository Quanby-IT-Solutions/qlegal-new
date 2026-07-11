"use client"

import * as React from "react"

import {
	getIenLiveDemoSnapshot,
	isSessionDemoActive,
	isSessionDemoOnQuicksign,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { IenSessionQuicksignDemo } from "@/features/guided-tours/components/ien-session-quicksign-demo"
import { QuickSignContent } from "@/features/quicksign/components/quicksign-content"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function QuickSignPageBody() {
	useIenLiveDemo()

	if (isSessionDemoActive() && isSessionDemoOnQuicksign()) {
		return <IenSessionQuicksignDemo />
	}

	return <QuickSignContent />
}
