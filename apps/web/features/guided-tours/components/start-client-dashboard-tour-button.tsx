"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { CLIENT_DASHBOARD_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartClientDashboardTourButton() {
	const { startNextStep } = useNextStep()

	if (!GUIDED_TOURS_ENABLED) return null

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				resetTourCompletion(CLIENT_DASHBOARD_TOUR)
				startNextStep(CLIENT_DASHBOARD_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Portal guide
		</Button>
	)
}
