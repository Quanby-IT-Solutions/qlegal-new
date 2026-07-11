"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { setPrincipalDemoActive } from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { IEN_LIVE_PRINCIPAL_QUOTE_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartIenLivePrincipalQuoteTourButton() {
	const { startNextStep } = useNextStep()

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				resetTourCompletion(IEN_LIVE_PRINCIPAL_QUOTE_TOUR)
				setPrincipalDemoActive(true)
				startNextStep(IEN_LIVE_PRINCIPAL_QUOTE_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Quote guide
		</Button>
	)
}
