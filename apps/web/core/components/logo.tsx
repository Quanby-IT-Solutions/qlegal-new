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
	sm: 24,
	default: 32,
	lg: 40,
}

export const LogoIcon = React.memo(
	({
		size = "default",
		className,
		src = LANDING_BRAND.logoSrcDark,
		alt = LANDING_BRAND.name,
		...props
	}: LogoIconProps) => {
		const width = sizeMap[size]
		return (
			<div className={cn("flex items-center justify-center", className)} {...props}>
				<Image
					src={src}
					alt={alt}
					width={width}
					height={width}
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
	const content = (
		<div className="flex items-center gap-2">
			{showIcon ? (
				<span className="relative inline-flex shrink-0">
					<LogoIcon
						size={size}
						src="/notarioph-logo-light.png?v=6"
						alt="NotarioPH"
						className="dark:hidden"
					/>
					<LogoIcon
						size={size}
						src="/notarioph-logo.png?v=2"
						alt=""
						aria-hidden
						className="hidden dark:block"
					/>
				</span>
			) : null}
			{text && <span className="font-semibold">{text}</span>}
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
