"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"

export interface LogoIconProps extends React.ComponentPropsWithoutRef<"div"> {
	size?: "sm" | "default" | "lg"
	className?: string
	src?: string
	alt?: string
	/** Use for wide wordmark assets (e.g. Gorriceta logo). */
	variant?: "square" | "wide"
	/**
	 * Wide wordmarks:
	 * - auto: black in light theme, white in dark theme (via filter if needed)
	 * - light: white wordmark asset (dark backgrounds)
	 * - dark: black wordmark asset (light backgrounds)
	 */
	tone?: "auto" | "light" | "dark"
}

const squareSizeMap = {
	sm: 24,
	default: 32,
	lg: 40,
}

const wideSizeMap = {
	sm: { width: 140, height: 28 },
	default: { width: 168, height: 34 },
	lg: { width: 220, height: 48 },
}

export const LogoIcon = React.memo(
	({
		size = "default",
		className,
		src = "/LOGO.png",
		alt = "Logo",
		variant = "square",
		tone = "auto",
		...props
	}: LogoIconProps) => {
		const dimensions =
			variant === "wide"
				? wideSizeMap[size]
				: { width: squareSizeMap[size], height: squareSizeMap[size] }

		const toneClass =
			variant !== "wide"
				? null
				: tone === "light" || tone === "dark"
					? undefined
					: "brightness-0 dark:brightness-100"

		return (
			<div
				className={cn("flex max-w-full items-center justify-center overflow-hidden", className)}
				{...props}
			>
				<Image
					src={src}
					alt={alt}
					width={dimensions.width}
					height={dimensions.height}
					priority
					quality={100}
					className={cn("max-h-full max-w-full object-contain", toneClass)}
					style={
						variant === "wide"
							? {
									height: dimensions.height,
									width: "auto",
									maxWidth: "100%",
								}
							: undefined
					}
				/>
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
	src?: string
	alt?: string
	variant?: "square" | "wide"
	tone?: "auto" | "light" | "dark"
}

export function Logo({
	text = "Quanby Legal",
	href,
	size = "lg",
	showIcon = true,
	className,
	src,
	alt,
	variant = "square",
	tone = "auto",
}: LogoProps) {
	const content = (
		<div className="flex max-w-full min-w-0 items-center gap-2 overflow-hidden">
			{showIcon && <LogoIcon size={size} src={src} alt={alt} variant={variant} tone={tone} />}
			{text ? <span className="truncate font-semibold">{text}</span> : null}
		</div>
	)

	if (href) {
		return (
			<Link
				className={cn(
					"flex max-w-full min-w-0 shrink items-center overflow-hidden rounded-md transition-colors hover:opacity-80",
					className
				)}
				href={href}
			>
				{content}
			</Link>
		)
	}

	return <div className={cn("inline-flex items-center", className)}>{content}</div>
}
