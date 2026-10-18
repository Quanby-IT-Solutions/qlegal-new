"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { AuthenticatedFileImage } from "@/core/components/authenticated-file-image"
import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { brandAssets } from "@/core/brand/brand-assets"

export interface LogoIconProps extends React.ComponentPropsWithoutRef<"div"> {
	size?: "sm" | "default" | "lg"
	className?: string
	src?: string | null
	alt?: string
}

const sizeMap = {
	sm: 24,
	default: 32,
	lg: 40,
}

/** Firm uploads use authenticated API URLs; `/public` assets load directly. */
function isAuthenticatedLogoSrc(src: string | null | undefined): src is string {
	if (!src?.trim()) return false
	const value = src.trim()
	if (
		value.startsWith("/LOGO") ||
		value.startsWith("/partners/") ||
		value.startsWith("/notarioph") ||
		value.startsWith("/qlegal")
	) {
		return false
	}
	return true
}

export const LogoIcon = React.memo(
	({ size = "default", className, src, alt = LANDING_BRAND.name, ...props }: LogoIconProps) => {
		const width = sizeMap[size]
		const imageSrc = src?.trim() || brandAssets.icon
		return (
			<div className={cn("flex items-center justify-center", className)} {...props}>
				{isAuthenticatedLogoSrc(src) ? (
					<AuthenticatedFileImage
						src={src}
						alt={alt}
						width={width}
						height={width}
						className="object-contain"
					/>
				) : (
					<Image
						src={imageSrc}
						alt={alt}
						width={width}
						height={width}
						priority
						unoptimized
						className="object-contain"
					/>
				)}
			</div>
		)
	}
)
LogoIcon.displayName = "LogoIcon"

export interface LogoProps {
	text?: string
	href?: Route<string>
	showIcon?: boolean
	size?: "sm" | "default" | "lg"
	className?: string
	iconSrc?: string | null
}

export function Logo({
	text = LANDING_BRAND.name,
	href,
	size = "lg",
	showIcon = true,
	className,
	iconSrc,
}: LogoProps) {
	const content = (
		<div className="flex items-center gap-2">
			{showIcon ? <LogoIcon size={size} src={iconSrc} alt={`${text} logo`} /> : null}
			{text ? <span className="font-semibold">{text}</span> : null}
		</div>
	)

	if (href) {
		return (
			<Link
				className={cn("flex items-center rounded-md transition-colors hover:opacity-80", className)}
				href={href}
			>
				{content}
			</Link>
		)
	}

	return <div className={cn("inline-flex items-center", className)}>{content}</div>
}
