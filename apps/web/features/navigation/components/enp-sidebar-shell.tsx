"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	AccessIcon,
	BookOpen01Icon,
	Calendar03FreeIcons,
	CameraVideoFreeIcons,
	FileEditFreeIcons,
	HelpCircleFreeIcons,
	Home01Icon,
	Logout01FreeIcons,
	Message01FreeIcons,
	Settings01FreeIcons,
	Shield01FreeIcons,
	SparklesIcon,
	UnfoldMoreIcon,
	UserCircleFreeIcons,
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
	SidebarMenuBadge,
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
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { HeaderCommissionHearingButton } from "@/features/navigation/components/header-commission-hearing-button"
import {
	HeaderExpiryWarningIndicator,
	HeaderExpiryWarningStrip,
} from "@/features/navigation/components/header-expiry-warnings"
import { SidebarAccountMenu } from "@/features/navigation/components/sidebar-account-menu"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import { PcmtHeaderTitle } from "@/features/navigation/components/pcmt-header-title"
import {
	isMeetingSessionPath,
	isMessagesPath,
} from "@/features/navigation/lib/navigation-layout-preference"
import { getSitePortalBrand } from "@/features/navigation/lib/site-portal-brand"
import { enpNavItems, isNavItemActive, type NavItem } from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"

const CONTRACT_AGENT_PATH = "/contract-copilot"

function resolveEnpShellClass(pathname: string) {
	const portal = getSitePortalBrand()
	if (portal.kind !== "pcmt") return portal.enpShellClass
	// PCMT: full brand on Contract Agent; elsewhere keep Gorriceta page theme + PCMT sidebar.
	if (pathname === CONTRACT_AGENT_PATH || pathname.startsWith(`${CONTRACT_AGENT_PATH}/`)) {
		return portal.enpShellClass
	}
	return `enp-gorriceta ${portal.enpShellClass}-sidebar`
}

interface EnpSidebarShellProps {
	user: { name: string; email: string; image?: string | null } | null
	profile?: UserProfile | null
	children?: React.ReactNode
}

function EnpBrandLink() {
	const { state } = useSidebar()
	const collapsed = state === "collapsed"
	const portal = getSitePortalBrand()
	const { brand } = portal

	return (
		<Link
			href={"/dashboard" as Route}
			className={cn(
				"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
				"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
			)}
		>
			{/* CSS theme classes — avoid next-themes resolvedTheme flash (white mark on light bg) */}
			<span
				className={cn(
					"relative shrink-0 overflow-hidden rounded-md",
					portal.kind === "pcmt" ? "size-11" : "size-7"
				)}
			>
				{portal.kind === "pcmt" ? (
					<LogoIcon size="lg" src={brand.logoSrc} alt={brand.logoAlt} className="size-11" />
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
					<span className="landing-display truncate text-sm font-semibold">{brand.name}</span>
					<span className="text-primary truncate text-[11px] font-medium tracking-wide">
						{portal.kind === "pcmt" ? portal.brand.portalLabel : "ENP Portal"}
					</span>
				</div>
			)}
		</Link>
	)
}

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/dashboard": Home01Icon,
	"/appointments": Calendar03FreeIcons,
	"/recordings": CameraVideoFreeIcons,
	"/registry": BookOpen01Icon,
	"/enb-access": AccessIcon,
	"/legal-templates": FileEditFreeIcons,
	"/messages": Message01FreeIcons,
	"/contract-copilot": SparklesIcon,
}

const enpNavGroups = [
	{ label: "Overview", hrefs: ["/dashboard"] },
	{
		label: "Work",
		hrefs: ["/appointments", "/recordings", "/registry", "/enb-access", "/legal-templates"],
	},
	{ label: "Tools", hrefs: ["/messages", "/contract-copilot"] },
] as const

const enpNavItemsByHref = new Map(enpNavItems.map(item => [item.href, item]))

/** Maps each ENP nav route to the DOM id the ENP dashboard guided tour targets. */
const enpNavTourAnchorByHref: Record<string, string> = {
	"/dashboard": tourAnchors.enpSidebarDashboard,
	"/appointments": tourAnchors.enpAppointmentsNav,
	"/recordings": tourAnchors.enpSidebarRecordings,
	"/registry": tourAnchors.enpSidebarNotarialBook,
	"/enb-access": tourAnchors.enpSidebarEnbAccess,
	"/legal-templates": tourAnchors.enpSidebarLegalTemplates,
	"/messages": tourAnchors.enpSidebarMessages,
	"/contract-copilot": tourAnchors.enpSidebarContractCopilot,
}

function EnpSectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[10px] font-semibold tracking-widest uppercase">
			{children}
		</SidebarGroupLabel>
	)
}

function EnpNavLink({
	item,
	isActive,
	unreadMsgCount,
	onNavigate,
}: {
	item: NavItem
	isActive: boolean
	unreadMsgCount: number
	onNavigate?: () => void
}) {
	const icon = navIconByHref[item.href] ?? Home01Icon
	const tourId = enpNavTourAnchorByHref[item.href]

	return (
		<SidebarMenuItem id={tourId}>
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
			{item.href === "/messages" && unreadMsgCount > 0 ? (
				<SidebarMenuBadge className="bg-primary text-primary-foreground text-[10px]">
					{unreadMsgCount > 9 ? "9+" : unreadMsgCount}
				</SidebarMenuBadge>
			) : null}
		</SidebarMenuItem>
	)
}

function EnpSidebarNav({ unreadMsgCount }: { unreadMsgCount: number }) {
	const pathname = usePathname()
	const { setOpenMobile, isMobile } = useSidebar()

	const closeMobile = React.useCallback(() => {
		if (isMobile) setOpenMobile(false)
	}, [isMobile, setOpenMobile])

	return (
		<>
			{enpNavGroups.map((group, index) => {
				const items = group.hrefs
					.map(href => enpNavItemsByHref.get(href as Route))
					.filter((item): item is NavItem => item !== undefined)

				if (items.length === 0) return null

				return (
					<React.Fragment key={group.label}>
						{index > 0 ? <SidebarSeparator className="bg-sidebar-border/60 mx-2 my-2" /> : null}
						<SidebarGroup className="py-0.5">
							<EnpSectionLabel>{group.label}</EnpSectionLabel>
							<SidebarGroupContent>
								<SidebarMenu className="gap-0.5">
									{items.map(item => (
										<EnpNavLink
											key={item.href}
											item={item}
											isActive={isNavItemActive(pathname, item.href)}
											unreadMsgCount={unreadMsgCount}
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

function EnpUserMenu({ user }: { user: { name: string; email: string; image?: string | null } }) {
	const signOut = useSignOutMutation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={cn(
					"ring-sidebar-ring hover:bg-sidebar-accent flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm outline-hidden transition-colors",
					"focus-visible:ring-2",
					"group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-2"
				)}
			>
				<Avatar className="ring-sidebar-border size-8 shrink-0 ring-1">
					{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
					<AvatarFallback className="from-primary to-accent bg-gradient-to-br text-xs font-semibold text-white">
						{getInitials(user.name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
					<p className="truncate text-sm leading-tight font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-[11px] leading-tight">{user.email}</p>
				</div>
				<HugeiconsIcon
					icon={UnfoldMoreIcon}
					className="text-muted-foreground size-4 shrink-0 group-data-[collapsible=icon]:hidden"
					strokeWidth={2}
				/>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="right" align="end" className="w-56">
				<div className="px-2 py-1.5">
					<p className="text-sm font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-xs">{user.email}</p>
					<Badge variant="outline" className="text-primary mt-2 text-[10px]">
						ENP
					</Badge>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem render={<Link href="/profile" className="gap-2" />}>
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					My Profile
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link href="/settings" className="gap-2" />}>
					<HugeiconsIcon icon={Settings01FreeIcons} className="size-4" strokeWidth={2} />
					Settings
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link href="/profile?focus=kyc" className="gap-2" />}>
					<HugeiconsIcon icon={Shield01FreeIcons} className="size-4" strokeWidth={2} />
					Compliance & Privacy
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link href="/submit-ticket" className="gap-2" />}>
					<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
					Help & Support
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					className="gap-2"
					onClick={() => signOut.mutate()}
					disabled={signOut.isPending}
				>
					<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
					{signOut.isPending ? "Signing out…" : "Sign out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

export function EnpSidebarShell({ user, profile, children }: EnpSidebarShellProps) {
	const pathname = usePathname()
	const { font: brandFont } = useBrandFont()
	const portal = getSitePortalBrand()
	const conversationsQuery = useConversationsQuery()
	const convs = conversationsQuery.data as Conversation[] | undefined
	const unreadMsgCount = convs?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0
	const fullBleedContent = isMessagesPath(pathname)
	const brandFontClass =
		portal.useBrandFontSwitcher && brandFont === "inter"
			? "font-inter"
			: portal.useBrandFontSwitcher
				? "font-pt-serif"
				: undefined
	const shellClass = resolveEnpShellClass(pathname)

	if (isMeetingSessionPath(pathname)) {
		return (
			<div
				className={cn(
					shellClass,
					"bg-background text-foreground relative flex min-h-dvh flex-col",
					brandFontClass
				)}
			>
				<SiteRealtimeClient />
				<main className="flex flex-1 flex-col">{children}</main>
			</div>
		)
	}

	return (
		<TooltipProvider delay={0}>
			<SidebarProvider
				defaultOpen
				className={cn(
					shellClass,
					"bg-background relative",
					brandFontClass,
					fullBleedContent && "h-svh max-h-dvh overflow-hidden"
				)}
			>
				<SiteRealtimeClient />
				<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
					<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
						<EnpBrandLink />
					</SidebarHeader>

					<SidebarContent className="gap-0 px-1 py-2">
						<EnpSidebarNav unreadMsgCount={unreadMsgCount} />
					</SidebarContent>

					<SidebarFooter className="border-sidebar-border gap-0 border-t p-2">
						{user ? <EnpUserMenu user={user} /> : null}
					</SidebarFooter>
					<SidebarRail />
				</Sidebar>

				<SidebarInset
					className={cn("relative min-w-0", fullBleedContent && "min-h-0 flex-1 overflow-hidden")}
				>
					<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 relative sticky top-0 z-30 shrink-0 border-b backdrop-blur">
						<div className="flex h-14 items-center gap-3 px-4">
							<SidebarTrigger />
							{portal.kind === "pcmt" ? (
								<PcmtHeaderTitle />
							) : (
								<>
									<span className="landing-display text-sm font-semibold md:hidden">
										{portal.brand.name}
									</span>
									<div className="min-w-0 flex-1" />
								</>
							)}
							<HeaderCommissionHearingButton />
							<HeaderExpiryWarningIndicator />
							<SiteNotificationsMenu />
							<ThemeSwitcher />
							{portal.useBrandFontSwitcher ? <BrandFontSwitcher /> : null}
							{user ? <SidebarAccountMenu user={user} profile={profile} role="enp" /> : null}
						</div>
						<HeaderExpiryWarningStrip />
					</header>

					<main
						className={cn(
							"flex min-w-0 flex-1 flex-col overflow-x-hidden",
							fullBleedContent && "min-h-0 overflow-hidden"
						)}
					>
						<div
							className={cn(
								"w-full min-w-0",
								fullBleedContent
									? "flex min-h-0 flex-1 flex-col overflow-hidden"
									: "px-4 py-4 sm:px-5 lg:px-6"
							)}
						>
							<motion.div
								key={pathname}
								initial={{ opacity: 0, y: 6 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ duration: 0.15, ease: "easeOut" }}
								className={cn(
									"min-w-0",
									fullBleedContent ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "space-y-4"
								)}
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
