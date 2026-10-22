"use client"

import type { ReactNode } from "react"
import Link from "next/link"

import { buttonVariants } from "@/core/components/ui/button"
import { trackLandingConversion } from "@/core/lib/google-ads-conversions"
import { cn } from "@/core/lib/utils"

const NOTARIZE_NOW_HREF = "https://notario.ph/consultation?purpose=notarization"

interface LandingNotarizeButtonProps {
	className?: string
	size?: "default" | "sm" | "lg"
	children?: ReactNode
}

export function LandingNotarizeButton({
	className,
	size = "lg",
	children = "Notarize now",
}: LandingNotarizeButtonProps) {
	return (
		<Link
			href={NOTARIZE_NOW_HREF}
			className={cn(buttonVariants({ size }), className)}
			onClick={() => trackLandingConversion("notarize_start")}
		>
			{children}
		</Link>
	)
}

export function LandingNotarizeLinkButton({
	className,
	size = "sm",
	children = "Notarize now",
}: LandingNotarizeButtonProps) {
	return (
		<Link
			href={NOTARIZE_NOW_HREF}
			className={cn(buttonVariants({ size }), className)}
			onClick={() => trackLandingConversion("notarize_start")}
		>
			{children}
		</Link>
	)
}
