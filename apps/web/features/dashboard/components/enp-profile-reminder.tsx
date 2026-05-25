"use client"

import * as React from "react"
import Link from "next/link"
import {
	AlertCircleFreeIcons,
	ArrowRight01FreeIcons,
	CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"

type EnpProfileField = {
	label: string
	value: string | null | undefined
}

function nonEmpty(value: string | null | undefined): boolean {
	return typeof value === "string" && value.trim().length > 0
}

function collectEnpProfileFields(profile: UserProfile): EnpProfileField[] {
	return [
		{ label: "Roll Number", value: profile.rollNumber },
		{ label: "NPN (commission number)", value: profile.commissionNumber },
		{ label: "Commission expiry", value: profile.commissionExpiry },
		{ label: "Commission area", value: profile.commissionArea ?? profile.regionProvinceCity },
		{ label: "Office address", value: profile.officeAddress },
		{ label: "PTR Number", value: profile.ptrNumber },
		{ label: "IBP Number", value: profile.ibpNumber },
		{ label: "MCLE Number", value: profile.mcleNumber },
	]
}

export function EnpProfileReminder({ profile }: { profile: UserProfile }) {
	if (profile.role !== "enp") return null

	const fields = collectEnpProfileFields(profile)
	const missing = fields.filter(f => !nonEmpty(f.value))
	const isComplete = missing.length === 0

	if (isComplete) {
		return (
			<Card className="border-emerald-500/25 bg-emerald-500/[0.04] shadow-sm">
				<CardHeader className="flex flex-row items-start gap-3 space-y-0">
					<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-500">
						<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5" strokeWidth={2} />
					</span>
					<div className="min-w-0 flex-1">
						<CardTitle className="text-base">ENP Profile already set up</CardTitle>
						<CardDescription className="text-muted-foreground mt-1 leading-relaxed">
							Your notarial credentials are on file and ready for Supreme Court sync of notarial
							acts.
						</CardDescription>
					</div>
				</CardHeader>
			</Card>
		)
	}

	return (
		<Card className="border-amber-500/25 bg-amber-500/[0.04] shadow-sm">
			<CardHeader className="flex flex-row items-start gap-3 space-y-0">
				<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-500">
					<HugeiconsIcon icon={AlertCircleFreeIcons} className="size-5" strokeWidth={2} />
				</span>
				<div className="min-w-0 flex-1">
					<CardTitle className="text-base">Complete your ENP Profile for SC sync</CardTitle>
					<CardDescription className="text-muted-foreground mt-1 leading-relaxed">
						Your notarial credentials are required so qLegal can sync your notarial acts to the
						Supreme Court eNotarization registry. Add the missing details below.
					</CardDescription>
				</div>
			</CardHeader>
			<CardContent className="space-y-4 pl-[60px]">
				<div>
					<p className="mb-2 text-sm font-medium">Missing fields:</p>
					<ul className="text-muted-foreground grid gap-1 text-sm leading-relaxed sm:grid-cols-2">
						{missing.map(field => (
							<li key={field.label} className="flex items-center gap-2">
								<span
									className="inline-flex size-1.5 shrink-0 rounded-full bg-amber-500"
									aria-hidden
								/>
								{field.label}
							</li>
						))}
					</ul>
				</div>
				<Link href="/profile?focus=notarial" className={buttonVariants({ size: "default" })}>
					Complete ENP Profile
					<HugeiconsIcon icon={ArrowRight01FreeIcons} className="ml-1.5 size-4" strokeWidth={2} />
				</Link>
			</CardContent>
		</Card>
	)
}
