"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { brandAssets } from "@/core/brand/brand-assets"
import { LogoIcon } from "@/core/components/logo"
import { useSidebar } from "@/core/components/ui/sidebar"
import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { QUANBY_LEGAL_BRAND } from "@/features/warehouse-tokens/lib/quanby-legal-brand"

const SIDEBAR_LOGO = brandAssets.sidebar
const SIDEBAR_LOGO_DARK = brandAssets.sidebarOnDark
/** Collapsed rail — compact mark */
const SIDEBAR_ICON = brandAssets.icon

function firmInitials(name: string): string {
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")
}

/**
 * Sidebar header brand: horizontal NotarioPH by QLegal lockup when expanded,
 * compact icon when the rail is collapsed. Firm membership always shows the
 * firm name (logo when uploaded, otherwise initials).
 */
export function SidebarBrandLink({
	href,
	portalLabel,
	brandName,
	logoUrl,
	platformBrand = "notarioph",
}: {
	href: Route
	portalLabel: string
	brandName?: string | null
	logoUrl?: string | null
	platformBrand?: "notarioph" | "quanby"
}) {
	const { state } = useSidebar()
	const collapsed = state === "collapsed"
	const firmName = brandName?.trim() || null
	const name =
		firmName || (platformBrand === "quanby" ? QUANBY_LEGAL_BRAND.name : LANDING_BRAND.name)
	const firmLogo = logoUrl?.trim() || null
	const showFirmIdentity = Boolean(firmName)
	const quanby = platformBrand === "quanby" && !showFirmIdentity
	const ariaLabel = showFirmIdentity
		? `${name} ${portalLabel}`
		: quanby
			? QUANBY_LEGAL_BRAND.logoAlt
			: LANDING_BRAND.logoAlt

	return (
		<Link
			href={href}
			className={cn(
				"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
				"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
			)}
			aria-label={ariaLabel}
		>
			{showFirmIdentity ? (
				<>
					{firmLogo ? (
						<LogoIcon size="sm" className="shrink-0" src={firmLogo} alt={`${name} logo`} />
					) : (
						<span
							aria-hidden
							className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-[0.6875rem] font-semibold"
						>
							{firmInitials(name) || "F"}
						</span>
					)}
					<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
						<span className="truncate text-sm font-semibold tracking-tight">{name}</span>
						<span className="text-primary truncate text-[0.6875rem] font-medium">
							{portalLabel}
						</span>
					</div>
				</>
			) : quanby ? (
				<>
					<span className="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#13091f]">
						<Image
							src={QUANBY_LEGAL_BRAND.logoSrc}
							alt={QUANBY_LEGAL_BRAND.name}
							width={28}
							height={28}
							unoptimized
							className="size-7 object-contain"
							priority
						/>
					</span>
					<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
						<span className="truncate text-sm font-semibold tracking-tight">
							{QUANBY_LEGAL_BRAND.name}
						</span>
						<span className="text-primary truncate text-[0.6875rem] font-medium">
							{portalLabel}
						</span>
					</div>
				</>
			) : collapsed ? (
				<span className="relative size-7 shrink-0 overflow-hidden rounded-md">
					<Image
						src={SIDEBAR_ICON}
						alt={LANDING_BRAND.name}
						width={28}
						height={28}
						unoptimized
						className="size-7 object-contain"
						priority
					/>
				</span>
			) : (
				<div className="grid min-w-0 flex-1 gap-0.5 text-left leading-tight">
					<span className="relative block h-8 w-full max-w-[11.5rem]">
						<Image
							src={SIDEBAR_LOGO}
							alt={LANDING_BRAND.name}
							width={184}
							height={50}
							unoptimized
							priority
							className="h-8 w-auto max-w-full object-contain object-left dark:hidden"
						/>
						<Image
							src={SIDEBAR_LOGO_DARK}
							alt=""
							aria-hidden
							width={184}
							height={50}
							unoptimized
							priority
							className="absolute inset-0 hidden h-8 w-auto max-w-full object-contain object-left dark:block"
						/>
					</span>
					<span className="text-primary truncate text-[0.6875rem] font-medium">{portalLabel}</span>
				</div>
			)}
		</Link>
	)
}
