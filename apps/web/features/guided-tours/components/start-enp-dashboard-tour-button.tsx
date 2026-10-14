"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { dismissEnpCommissionNotice } from "@/features/dashboard/lib/enp-commission-notice-bridge"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { ENP_DASHBOARD_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartEnpDashboardTourButton() {
	const { startNextStep } = useNextStep()

	if (!GUIDED_TOURS_ENABLED) return null

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				dismissEnpCommissionNotice()
				resetTourCompletion(ENP_DASHBOARD_TOUR)
				startNextStep(ENP_DASHBOARD_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Portal guide
		</Button>
	)
}
