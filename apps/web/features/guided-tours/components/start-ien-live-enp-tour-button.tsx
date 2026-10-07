"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import { setEnpDemoActive } from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { IEN_LIVE_ENP_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartIenLiveEnpTourButton() {
	const { startNextStep } = useNextStep()

	if (!GUIDED_TOURS_ENABLED) return null

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				resetTourCompletion(IEN_LIVE_ENP_TOUR)
				setEnpDemoActive(true)
				startNextStep(IEN_LIVE_ENP_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Review &amp; quote guide
		</Button>
	)
}
