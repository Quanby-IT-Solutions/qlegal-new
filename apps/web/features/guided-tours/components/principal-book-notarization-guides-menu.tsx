"use client"

import { useState } from "react"
import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/components/ui/hover-card"
import { cn } from "@/core/lib/utils"
import { StartBookNotarizationTourButton } from "@/features/guided-tours/components/start-book-notarization-tour-button"
import { StartIenLivePrincipalQuoteTourButton } from "@/features/guided-tours/components/start-ien-live-principal-quote-tour-button"
import { StartRenPrincipalSessionTourButton } from "@/features/guided-tours/components/start-ren-principal-session-tour-button"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"

export function PrincipalBookNotarizationGuidesMenu() {
	const [open, setOpen] = useState(false)

	if (!GUIDED_TOURS_ENABLED) return null

	return (
		<HoverCard open={open} onOpenChange={setOpen}>
			<HoverCardTrigger
				delay={80}
				closeDelay={150}
				className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
			>
				<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
				Guides
			</HoverCardTrigger>
			<HoverCardContent
				align="end"
				className="flex w-60 flex-col gap-1.5 [&_button]:w-full [&_button]:justify-start"
				onClick={() => setOpen(false)}
			>
				<StartBookNotarizationTourButton />
				<StartIenLivePrincipalQuoteTourButton />
				<StartRenPrincipalSessionTourButton />
			</HoverCardContent>
		</HoverCard>
	)
}
