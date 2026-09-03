"use client"

import * as React from "react"

import type { OnboardingPartnerPublic } from "@repo/contracts"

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
import { useActiveOnboardingPartnersQuery } from "@/features/onboarding-partners/api/onboarding-partners.hooks"
import { DEFAULT_ONBOARDING_PARTNER_SLUG } from "@/features/onboarding-partners/lib/onboarding-partner-cookie"

export function OnboardingPartnerSelect({
	value,
	onChange,
	locked = false,
	id = "onboarding-partner",
	label = "Partner group",
	className,
	required = true,
}: {
	value: string
	onChange: (slug: string) => void
	locked?: boolean
	id?: string
	label?: string
	className?: string
	required?: boolean
}) {
	const partnersQ = useActiveOnboardingPartnersQuery()
	const items = partnersQ.data?.items ?? []

	React.useEffect(() => {
		if (!value && items.length > 0) {
			const preferred = items.find(p => p.slug === DEFAULT_ONBOARDING_PARTNER_SLUG) ?? items[0]
			if (preferred) onChange(preferred.slug)
		}
	}, [items, onChange, value])

	const selected: OnboardingPartnerPublic | undefined = items.find(p => p.slug === value)

	if (partnersQ.isPending) {
		return (
			<div className={cn("space-y-2", className)}>
				<Label htmlFor={id}>{label}</Label>
				<Skeleton className="h-10 w-full" />
			</div>
		)
	}

	if (partnersQ.isError) {
		return (
			<div className={cn("space-y-2", className)}>
				<Label htmlFor={id}>{label}</Label>
				<p className="text-destructive text-sm" role="alert">
					{partnersQ.error instanceof Error
						? partnersQ.error.message
						: "Could not load partner groups."}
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
					<span className="font-medium">{selected.displayName}</span>
					<span className="text-muted-foreground ml-2 text-xs">
						(assigned via partner promo QR)
					</span>
				</div>
			) : (
				<Select
					value={value || undefined}
					onValueChange={next => {
						if (typeof next === "string" && next) onChange(next)
					}}
					disabled={locked}
				>
					<SelectTrigger id={id} className="h-10 w-full">
						<SelectValue>{selected?.displayName ?? "Select partner group"}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{items.map(partner => (
							<SelectItem key={partner.id} value={partner.slug}>
								{partner.displayName}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
		</div>
	)
}
