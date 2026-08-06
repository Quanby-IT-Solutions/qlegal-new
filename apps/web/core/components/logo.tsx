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
	sm: { width: 75, height: 28 },
	default: { width: 96, height: 36 },
	lg: { width: 128, height: 48 },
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
	const dims = sizeMap[size]
	const content = (
		<div className="flex items-center gap-2">
			{showIcon ? (
				<span
					className="relative inline-flex shrink-0 items-center justify-center"
					style={{ width: dims.width, height: dims.height }}
				>
					<LogoIcon
						size={size}
						src="/notarioph-logo-light.png?v=18"
						alt="NotarioPH"
						className="size-full dark:hidden"
					/>
					<LogoIcon
						size={size}
						src="/notarioph-logo.png?v=18"
						alt=""
						aria-hidden
						className="absolute inset-0 hidden size-full dark:block"
					/>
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
