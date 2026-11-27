"use client"

import type { Route } from "next"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

/**
 * T-015 "Revised" badge for the ENB and client Notarized lists. `secondary`, never a primary
 * wash (contrast). Links to the current code's verify page.
 */
export function RevisedBadge({ code }: { code: string | null | undefined }) {
	const href = code ? (`/verify/document/${encodeURIComponent(code)}` as Route) : null
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					href ? (
						<Link href={href} className="inline-flex" aria-label="Revised: open the verify page" />
					) : (
						<span className="inline-flex" />
					)
				}
			>
				<Badge variant="secondary">Revised</Badge>
			</TooltipTrigger>
			<TooltipContent>
				A corrected copy was issued. Open the verify page for the current code.
			</TooltipContent>
		</Tooltip>
	)
}
