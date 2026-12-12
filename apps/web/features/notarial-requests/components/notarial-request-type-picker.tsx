"use client"

import type { Route } from "next"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"

type RequestTypeOption = {
	key: string
	title: string
	description: string
	href: string | null
}

/** CTC is the first type; the other two follow later. */
export const NOTARIAL_REQUEST_TYPE_OPTIONS: readonly RequestTypeOption[] = [
	{
		key: "ctc",
		title: "Certified True Copy (CTC)",
		description:
			"Request a certified true copy of an electronically notarized document from the ENP's notarial book.",
		href: "/notarial-request/ctc",
	},
	{
		key: "inspection",
		title: "Inspection of notarial records",
		description: "Ask to inspect an entry in an ENP's notarial book.",
		href: null,
	},
	{
		key: "reproduction",
		title: "Reproduction of notarial records",
		description: "Ask for a reproduction of notarial records.",
		href: null,
	},
]

export function NotarialRequestTypePicker({ disabled }: { disabled?: boolean }) {
	return (
		<ul
			className="grid grid-cols-1 gap-3 sm:grid-cols-3"
			data-testid="notarial-request-type-picker"
		>
			{NOTARIAL_REQUEST_TYPE_OPTIONS.map(option => {
				const available = Boolean(option.href) && !disabled
				const body = (
					<>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-sm font-semibold">{option.title}</p>
							{option.href ? null : <Badge variant="secondary">Coming soon</Badge>}
						</div>
						<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
							{option.description}
						</p>
					</>
				)
				return (
					<li key={option.key}>
						{available ? (
							<Link
								href={option.href as Route}
								className="hover:border-primary hover:bg-muted/40 block h-full rounded-lg border p-4 transition-colors"
							>
								{body}
							</Link>
						) : (
							<div aria-disabled="true" className={cn("h-full rounded-lg border p-4 opacity-60")}>
								{body}
							</div>
						)}
					</li>
				)
			})}
		</ul>
	)
}
