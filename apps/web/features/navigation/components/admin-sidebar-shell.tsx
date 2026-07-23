"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	BookOpen01Icon,
	Chart01Icon,
	CreditCardIcon,
	FileEditIcon,
	Home01Icon,
	Logout01FreeIcons,
	Settings01FreeIcons,
	Shield01FreeIcons,
	UserCircleFreeIcons,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import type { UserProfile } from "@repo/contracts"

import { BrandFontSwitcher } from "@/core/components/brand-font-switcher"
import { LogoIcon } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarRail,
	SidebarSeparator,
	SidebarTrigger,
	useSidebar,
} from "@/core/components/ui/sidebar"
import { TooltipProvider } from "@/core/components/ui/tooltip"
import { useBrandFont } from "@/core/context/brand-font-provider"
import { cn, getInitials } from "@/core/lib/utils"
import { useFirmCreditsMineQuery } from "@/features/admin/api/firm-credits.hooks"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { adminPortalBrand } from "@/features/navigation/lib/admin-portal-brand"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import {
	adminNavItems,
	isNavItemActive,
	type NavItem,
	type SiteRole,
} from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"

interface AdminSidebarShellProps {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | null
	role: SiteRole | null
	children?: React.ReactNode
}

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/admin": Home01Icon,
	"/admin/commission-applications": FileEditIcon,
	"/admin/users": UserGroupIcon,
	"/admin/secretaries": UserGroupIcon,
	"/admin/content-filter": Shield01FreeIcons,
	"/admin/settings": Settings01FreeIcons,
	"/admin/sub-orgs": UserGroupIcon,
	"/admin/sc-sync-monitor": Chart01Icon,
	"/audit-trails": BookOpen01Icon,
	"/admin/compliance": Shield01FreeIcons,
	"/admin/payments": CreditCardIcon,
	"/admin/firm-credits": CreditCardIcon,
	"/admin/cancellation-analytics": Chart01Icon,
	"/admin/session-usage": Chart01Icon,
}

const adminNavGroups = [
	{ label: "Overview", hrefs: ["/admin"] },
	{
		label: "Operations",
		hrefs: [
			"/admin/commission-applications",
			"/admin/users",
			"/admin/secretaries",
			"/admin/content-filter",
			"/admin/settings",
			"/admin/sub-orgs",
		],
	},
	{
		label: "Compliance",
		hrefs: ["/admin/sc-sync-monitor", "/audit-trails", "/admin/compliance"],
	},
	{
		label: "Billing",
		hrefs: ["/admin/firm-credits"],
	},
	{
		label: "Reports",
		hrefs: [
			"/admin/payments",
			"/admin/cancellation-analytics",
			"/admin/session-usage",
		],
	},
] as const

function sidebarNavItemsForRole(role: SiteRole | null): NavItem[] {
	return adminNavItems.filter(item => !item.roles || (role ? item.roles.includes(role) : false))
}

function FirmCreditsSidebarChip({ role }: { role: SiteRole | null }) {
	const { state } = useSidebar()
	const collapsed = state === "collapsed"
	/** Gorriceta enterprise admins monitor their prepaid balance in the chrome. */
	const enabled = role === "sub_org_admin" || role === "admin"
	const mineQ = useFirmCreditsMineQuery()
	const wallet = mineQ.data?.wallet

	if (!enabled || !wallet) return null

	const low = mineQ.data?.lowBalance === true

	return (
		<Link
			href={"/admin/firm-credits" as Route}
			className={cn(
				"hover:bg-sidebar-accent mb-1 flex items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors",
				"group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
			)}
			title={`${wallet.availableCredits.toLocaleString()} platform credits`}
		>
			{collapsed ? (
				<span
					className={cn(
						"inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums",
						low ? "bg-destructive/15 text-destructive" : "bg-primary/10 text-primary"
					)}
				>
					{wallet.availableCredits > 999 ? "999+" : wallet.availableCredits}
				</span>
			) : (
				<>
					<span
						className={cn(
							"inline-flex size-8 shrink-0 items-center justify-center rounded-md",
							low ? "bg-destructive/15 text-destructive" : "bg-primary/10 text-primary"
						)}
					>
						<HugeiconsIcon icon={CreditCardIcon} className="size-4" strokeWidth={2} />
					</span>
					<div className="min-w-0 flex-1">
						<p className="truncate text-xs font-medium">Platform credits</p>
						<p
							className={cn(
								"truncate text-[11px]",
								low ? "text-destructive" : "text-muted-foreground"
							)}
						>
							{wallet.availableCredits.toLocaleString()} available
							{low ? " · low" : ""}
						</p>
					</div>
				</>
			)}
		</Link>
	)
}

function roleLabel(role: SiteRole | null): string {
	switch (role) {
		case "super_admin":
			return "Super admin"
		case "sub_org_admin":
			return "Organization admin"
		case "admin":
			return "Platform admin"
		default:
			return "Admin"
	}
}

function AdminBrandLink({ role }: { role: SiteRole | null }) {
	const { state } = useSidebar()
	const collapsed = state === "collapsed"
	const portal = adminPortalBrand(role)
	const brand = portal.brand

	return (
		<Link
			href={"/admin" as Route}
			className={cn(
				"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
				"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
			)}
		>
			<span className="relative size-7 shrink-0">
				{portal.kind === "quanby" ? (
					<LogoIcon size="sm" src={brand.logoSrc} alt={brand.logoAlt} className="size-7" />
				) : (
					<>
						<LogoIcon
							size="sm"
							src={brand.logoSrc3dDark}
							alt={brand.logoAlt}
							className="size-7 dark:hidden"
						/>
						<LogoIcon
							size="sm"
							src={brand.logoSrc3dLight}
							alt=""
							aria-hidden
							className="hidden size-7 dark:block"
						/>
					</>
				)}
			</span>
			{collapsed ? null : (
				<div className="grid min-w-0 flex-1 text-left leading-tight">
					<span
						className={cn(
							"truncate text-sm font-semibold",
							portal.kind === "gorriceta" && "landing-display"
						)}
					>
						{brand.name}
					</span>
					<span className="text-primary truncate text-[11px] font-medium tracking-wide">
						{portal.portalLabel}
					</span>
				</div>
			)}
		</Link>
	)
}

function AdminSectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[10px] font-semibold tracking-widest uppercase">
			{children}
		</SidebarGroupLabel>
	)
}

function AdminNavLink({
	item,
	isActive,
	onNavigate,
}: {
	item: NavItem
	isActive: boolean
	onNavigate?: () => void
}) {
	const icon = navIconByHref[item.href] ?? Home01Icon

	return (
		<SidebarMenuItem>
			<SidebarMenuButton
				isActive={isActive}
				tooltip={item.label}
				render={<Link href={item.href as Route} onClick={onNavigate} />}
				className={cn(
					"h-9 rounded-lg transition-all duration-150 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:[&>span]:hidden",
					isActive
						? "bg-sidebar-accent/80 text-sidebar-primary ring-sidebar-border font-medium ring-1"
						: "text-sidebar-foreground/80 hover:text-sidebar-foreground"
				)}
			>
				<HugeiconsIcon
					icon={icon}
					className={cn(
						"size-4 shrink-0 transition-colors",
						isActive ? "text-accent" : "text-accent/70 group-hover/menu-button:text-accent"
					)}
					strokeWidth={isActive ? 2.25 : 2}
				/>
				<span>{item.label}</span>
			</SidebarMenuButton>
		</SidebarMenuItem>
	)
}

function AdminSidebarNav({ role }: { role: SiteRole | null }) {
	const pathname = usePathname()
	const { setOpenMobile, isMobile } = useSidebar()
	const navItemsByHref = React.useMemo(
		() => new Map(sidebarNavItemsForRole(role).map(item => [item.href, item])),
		[role]
	)

	const closeMobile = React.useCallback(() => {
		if (isMobile) setOpenMobile(false)
	}, [isMobile, setOpenMobile])

	return (
		<>
			{adminNavGroups.map((group, index) => {
				const items = group.hrefs
					.map(href => navItemsByHref.get(href as Route))
					.filter((item): item is NavItem => item !== undefined)

				if (items.length === 0) return null

				return (
					<React.Fragment key={group.label}>
						{index > 0 ? <SidebarSeparator className="bg-sidebar-border/60 mx-2 my-2" /> : null}
						<SidebarGroup className="py-0.5">
							<AdminSectionLabel>{group.label}</AdminSectionLabel>
							<SidebarGroupContent>
								<SidebarMenu className="gap-0.5">
									{items.map(item => (
										<AdminNavLink
											key={item.href}
											item={item}
											isActive={isNavItemActive(pathname, item.href)}
											onNavigate={closeMobile}
										/>
									))}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					</React.Fragment>
				)
			})}
		</>
	)
}

function AdminAccountMenu({
	user,
	profile,
	role,
}: {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | null
	role: SiteRole | null
}) {
	const signOut = useSignOutMutation()
	const accountName = profile?.name ?? user.name
	const accountEmail = profile?.email ?? user.email
	const accountImage = profile?.avatarUrl ?? user.image ?? null

	return (
		<DropdownMenu>
			<DropdownMenuTrigger className="ring-sidebar-ring hover:bg-sidebar-accent flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm outline-hidden transition-colors group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-2 focus-visible:ring-2">
				<Avatar className="ring-sidebar-border size-8 shrink-0 ring-1">
					{accountImage ? <AvatarImage src={accountImage} alt={accountName} /> : null}
					<AvatarFallback className="from-primary to-accent bg-gradient-to-br text-xs font-semibold text-white">
						{getInitials(accountName)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
					<p className="truncate text-sm leading-tight font-medium">{accountName}</p>
					<p className="text-muted-foreground truncate text-[11px] leading-tight">{accountEmail}</p>
				</div>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="right" align="end" className="w-64">
				<div className="px-2 py-2">
					<p className="truncate text-sm font-medium">{accountName}</p>
					<p className="text-muted-foreground truncate text-xs">{accountEmail}</p>
					<Badge variant="outline" className="text-primary mt-2 text-[10px]">
						{roleLabel(role)}
					</Badge>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem render={<Link href="/admin/profile" className="gap-2" />}>
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					Profile & KYC
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					className="gap-2"
					onClick={() => signOut.mutate()}
					disabled={signOut.isPending}
				>
					<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
					{signOut.isPending ? "Signing out..." : "Sign out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

export function AdminSidebarShell({ user, profile, role, children }: AdminSidebarShellProps) {
	const pathname = usePathname()
	const { font: brandFont } = useBrandFont()
	const portal = adminPortalBrand(role)
	const brandFontClass =
		portal.kind === "gorriceta"
			? brandFont === "inter"
				? "font-inter"
				: "font-pt-serif"
			: undefined

	return (
		<TooltipProvider delay={0}>
			<SidebarProvider
				defaultOpen
				className={cn(portal.shellClass, "bg-background relative", brandFontClass)}
			>
				<SiteRealtimeClient />
				<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
					<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
						<AdminBrandLink role={role} />
					</SidebarHeader>

					<SidebarContent className="gap-0 px-1 py-2">
						<AdminSidebarNav role={role} />
					</SidebarContent>

					<SidebarFooter className="border-sidebar-border gap-0 border-t p-2">
						<FirmCreditsSidebarChip role={role} />
						<AdminAccountMenu user={user} profile={profile} role={role} />
					</SidebarFooter>
					<SidebarRail />
				</Sidebar>

				<SidebarInset className="relative min-w-0">
					<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-30 shrink-0 border-b backdrop-blur">
						<div className="flex h-14 items-center gap-3 px-4">
							<SidebarTrigger />
							<span
								className={cn(
									"truncate text-sm font-semibold md:hidden",
									portal.kind === "gorriceta" && "landing-display"
								)}
							>
								{portal.brand.name}
							</span>
							<div className="min-w-0 flex-1" />
							<SiteNotificationsMenu />
							<ThemeSwitcher />
							{portal.kind === "gorriceta" ? <BrandFontSwitcher /> : null}
						</div>
					</header>

					<main className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
						<div className="w-full min-w-0 px-4 py-4 sm:px-5 lg:px-6">
							<motion.div
								key={pathname}
								initial={{ opacity: 0, y: 6 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ duration: 0.15, ease: "easeOut" }}
								className="min-w-0 space-y-4"
							>
								{children}
							</motion.div>
						</div>
					</main>
				</SidebarInset>
			</SidebarProvider>
		</TooltipProvider>
	)
}
