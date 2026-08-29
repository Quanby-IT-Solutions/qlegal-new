"use client"

import * as React from "react"

import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useEnpOnboardingSubOrgsQuery } from "@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks"

export function EnpOnboardingSubOrgSelect({
	value,
	onChange,
	locked = false,
	id = "enp-onboarding-sub-org",
	label = "Partner group",
	className,
	required = true,
}: {
	value: string
	onChange: (subOrgId: string) => void
	locked?: boolean
	id?: string
	label?: string
	className?: string
	required?: boolean
}) {
	const subOrgsQ = useEnpOnboardingSubOrgsQuery()
	const items = subOrgsQ.data?.items ?? []

	React.useEffect(() => {
		if (!value && items.length > 0) {
			const preferred =
				items.find(item => item.name.toLowerCase().includes("quanby")) ?? items[0]
			if (preferred) onChange(preferred.id)
		}
	}, [items, onChange, value])

	const selected = items.find(item => item.id === value)

	if (subOrgsQ.isPending) {
		return (
			<div className={cn("space-y-2", className)}>
				<Label htmlFor={id}>{label}</Label>
				<Skeleton className="h-10 w-full" />
			</div>
		)
	}

	if (subOrgsQ.isError) {
		return (
			<div className={cn("space-y-2", className)}>
				<Label htmlFor={id}>{label}</Label>
				<p className="text-destructive text-sm" role="alert">
					{subOrgsQ.error instanceof Error
						? subOrgsQ.error.message
						: "Could not load partner groups."}
				</p>
			</div>
		)
	}

	if (items.length === 0) {
		return (
			<div className={cn("space-y-2", className)}>
				<Label htmlFor={id}>{label}</Label>
				<p className="text-muted-foreground text-sm">
					No partner groups are available yet. Contact support to continue.
				</p>
			</div>
		)
	}

	return (
		<div className={cn("space-y-2", className)}>
			<Label htmlFor={id}>
				{label}
				{required ? <span className="text-destructive"> *</span> : null}
			</Label>
			{locked && selected ? (
				<div
					id={id}
					className="border-border bg-muted/40 text-foreground rounded-lg border px-3 py-2.5 text-sm"
				>
					<span className="font-medium">{selected.name}</span>
					<span className="text-muted-foreground ml-2 text-xs">(assigned via invite link)</span>
				</div>
			) : (
				<Select
					value={value}
					onValueChange={next => {
						if (typeof next === "string" && next) onChange(next)
					}}
					disabled={locked}
				>
					<SelectTrigger id={id} className="h-10 w-full">
						<SelectValue>{selected?.name ?? "Select partner group"}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{items.map(subOrg => (
							<SelectItem key={subOrg.id} value={subOrg.id}>
								{subOrg.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
		</div>
	)
}
