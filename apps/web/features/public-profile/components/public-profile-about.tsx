"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader } from "@/core/components/ui/card"

/** Same collapse rule as the directory card. */
export const PUBLIC_PROFILE_BIONOTE_COLLAPSE_CHARS = 360

export function PublicProfileAbout({ bionote }: { bionote: string | null }) {
	const [expanded, setExpanded] = React.useState(false)
	const text = bionote?.trim() ?? ""
	const collapsible = text.length > PUBLIC_PROFILE_BIONOTE_COLLAPSE_CHARS
	const shown =
		collapsible && !expanded
			? `${text.slice(0, PUBLIC_PROFILE_BIONOTE_COLLAPSE_CHARS).trimEnd()}…`
			: text

	return (
		<Card aria-labelledby="public-profile-about-heading" role="region">
			<CardHeader>
				<h2 id="public-profile-about-heading" className="text-base font-medium">
					About
				</h2>
			</CardHeader>
			<CardContent className="space-y-2">
				{text ? (
					<p className="text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
						{shown}
					</p>
				) : (
					<p className="text-muted-foreground text-sm">
						This professional hasn&apos;t added a bionote yet.
					</p>
				)}
				{collapsible ? (
					<Button
						type="button"
						variant="link"
						className="text-primary h-auto p-0"
						aria-expanded={expanded}
						onClick={() => setExpanded(value => !value)}
					>
						{expanded ? "Show less" : "Read more"}
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
