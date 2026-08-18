"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { LogoIcon } from "@/core/components/logo"
import { useSidebar } from "@/core/components/ui/sidebar"
import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

const SIDEBAR_LOGO = "/notarioph-logo-sidebar.png?v=2"
const SIDEBAR_LOGO_DARK = "/notarioph-logo-sidebar-dark.png?v=2"
/** Collapsed rail — compact mark */
const SIDEBAR_ICON = "/notarioph-icon.png?v=primary-21"

/**
 * Sidebar header brand: horizontal NotarioPH lockup when expanded,
 * compact icon when the rail is collapsed. Firm branding replaces the lockup.
 */
export function SidebarBrandLink({
	href,
	portalLabel,
	brandName,
	logoUrl,
}: {
	href: Route
	portalLabel: string
	brandName?: string | null
	logoUrl?: string | null
}) {
	const { state } = useSidebar()
	const collapsed = state === "collapsed"
	const name = brandName?.trim() || LANDING_BRAND.name
	const firmLogo = logoUrl?.trim() || null

	return (
		<Link
			href={href}
			className={cn(
				"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
				"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
			)}
			aria-label={firmLogo ? `${name} ${portalLabel}` : LANDING_BRAND.logoAlt}
		>
			{firmLogo ? (
				<>
					<LogoIcon size="sm" className="shrink-0" src={firmLogo} alt={`${name} logo`} />
					<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
						<span className="truncate text-sm font-semibold tracking-tight">{name}</span>
						<span className="text-primary truncate text-[11px] font-medium">{portalLabel}</span>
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
					<span className="text-primary truncate text-[11px] font-medium">{portalLabel}</span>
				</div>
			)}
		</Link>
	)
}
