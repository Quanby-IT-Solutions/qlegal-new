"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

export interface LogoIconProps extends React.ComponentPropsWithoutRef<"div"> {
	size?: "sm" | "default" | "lg"
	className?: string
	src?: string
	alt?: string
}

const sizeMap = {
	sm: { width: 28, height: 22 },
	default: { width: 36, height: 28 },
	lg: { width: 48, height: 37 },
}

export const LogoIcon = React.memo(
	({
		size = "default",
		className,
		src = LANDING_BRAND.logoSrcDark,
		alt = LANDING_BRAND.name,
		...props
	}: LogoIconProps) => {
		const dims = sizeMap[size]
		return (
			<div className={cn("flex items-center justify-center", className)} {...props}>
				<Image
					src={src}
					alt={alt}
					width={dims.width}
					height={dims.height}
					priority
					unoptimized={src.includes("notarioph")}
					className="object-contain"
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
}

export function Logo({
	text = "NotarioPH",
	href,
	size = "lg",
	showIcon = true,
	className,
}: LogoProps) {
	const showBrandWordmark = Boolean(text) && (text === "NotarioPH" || text === "NotarialPH")
	const content = (
		<div className="flex items-center gap-2">
			{showIcon ? (
				<span className="relative inline-flex shrink-0">
					<LogoIcon
						size={size}
						src="/notarioph-logo-light.png?v=13"
						alt={showBrandWordmark ? "" : "NotarioPH"}
						className="dark:hidden"
					/>
					<LogoIcon
						size={size}
						src="/notarioph-logo.png?v=13"
						alt=""
						aria-hidden
						className="hidden dark:block"
					/>
				</span>
			) : null}
			{showBrandWordmark ? (
				<span className="text-foreground text-sm font-semibold tracking-tight">
					Notario
					<span className="text-[var(--brand-red,#ba1318)]">PH</span>
				</span>
			) : text ? (
				<span className="font-semibold">{text}</span>
			) : null}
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
