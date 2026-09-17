"use client"

import type { ReactNode } from "react"
import type { Route } from "next"
import Link from "next/link"

import { trackLandingConversion } from "@/core/lib/google-ads-conversions"

type ConversionAction = Parameters<typeof trackLandingConversion>[0]

export function TrackedLandingLink({
	action,
	children,
	className,
	href,
}: {
	action: ConversionAction
	children: ReactNode
	className?: string
	href: Route
}) {
	return (
		<Link
			href={href}
			className={className}
			onClick={() => {
				trackLandingConversion(action)
			}}
		>
			{children}
		</Link>
	)
}
