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
	Message01FreeIcons,
	Settings01FreeIcons,
	Shield01FreeIcons,
	UserCircleFreeIcons,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import type { UserProfile } from "@repo/contracts"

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
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import { isMessagesPath } from "@/features/navigation/lib/navigation-layout-preference"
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
	"/admin/messages": Message01FreeIcons,
	"/admin/commission-applications": FileEditIcon,
	"/admin/users": UserGroupIcon,
	"/admin/sub-orgs": UserCircleFreeIcons,
	"/admin/branding": Settings01FreeIcons,
	"/admin/clients": UserGroupIcon,
	"/admin/content-filter": Shield01FreeIcons,
	"/admin/settings": Settings01FreeIcons,
	"/admin/sc-sync-monitor": Chart01Icon,
	"/admin/identity-audit": Shield01FreeIcons,
	"/audit-trails": BookOpen01Icon,
	"/admin/compliance": Shield01FreeIcons,
	"/admin/payments": CreditCardIcon,
	"/admin/token-transactions": CreditCardIcon,
	"/admin/token-allocations": CreditCardIcon,
	"/admin/tokens": CreditCardIcon,
	"/admin/tickets": FileEditIcon,
	"/admin/sales-leads": Message01FreeIcons,
	"/admin/orders": FileEditIcon,
	"/admin/chatbot": Message01FreeIcons,
	"/admin/cancellation-analytics": Chart01Icon,
	"/admin/session-usage": Chart01Icon,
}

const adminNavGroups = [
	{ label: "Overview", hrefs: ["/admin"] },
	{
		label: "Operations",
		hrefs: [
			"/admin/messages",
			"/admin/commission-applications",
			"/admin/users",
			"/admin/sub-orgs",
			"/admin/branding",
			"/admin/clients",
			"/admin/tickets",
			"/admin/sales-leads",
			"/admin/orders",
			"/admin/chatbot",
			"/admin/content-filter",
			"/admin/settings",
		],
	},
	{
		label: "Compliance",
		hrefs: [
			"/admin/sc-sync-monitor",
			"/admin/identity-audit",
			"/audit-trails",
			"/admin/compliance",
		],
	},
	{
		label: "Reports",
		hrefs: [
			"/admin/payments",
			"/admin/token-transactions",
			"/admin/token-allocations",
			"/admin/tokens",
			"/admin/session-usage",
			"/admin/cancellation-analytics",
		],
	},
] as const

function sidebarNavItemsForRole(role: SiteRole | null): NavItem[] {
	return adminNavItems.filter(item => !item.roles || (role ? item.roles.includes(role) : false))
}

function roleLabel(role: SiteRole | null): string {
	switch (role) {
		case "super_admin":
			return "Super admin"
		case "sub_org_admin":
			return "Sub-org admin"
		default:
			return "Admin"
	}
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
	unreadCount = 0,
}: {
	item: NavItem
	isActive: boolean
	onNavigate?: () => void
	unreadCount?: number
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
						isActive
							? "text-primary"
							: "text-muted-foreground group-hover/menu-button:text-foreground"
					)}
					strokeWidth={isActive ? 2.25 : 2}
				/>
				<span className="flex min-w-0 flex-1 items-center gap-2">
					<span className="truncate">{item.label}</span>
					{item.href === "/admin/messages" && unreadCount > 0 ? (
						<Badge
							variant="secondary"
							className="bg-primary text-primary-foreground ml-auto h-5 min-w-5 justify-center rounded-full px-1.5 text-[10px]"
						>
							{unreadCount > 9 ? "9+" : unreadCount}
						</Badge>
					) : null}
				</span>
			</SidebarMenuButton>
		</SidebarMenuItem>
	)
}

function AdminSidebarNav({
	role,
	commissionApplicationsEnabled,
}: {
	role: SiteRole | null
	commissionApplicationsEnabled: boolean
}) {
	const pathname = usePathname()
	const { setOpenMobile, isMobile } = useSidebar()
	const conversationsQuery = useConversationsQuery()
	const unreadMsgCount = ((conversationsQuery.data as Conversation[] | undefined) ?? []).reduce(
		(sum, conversation) => sum + conversation.unreadCount,
		0
	)
	const navItemsByHref = React.useMemo(() => {
		const items = sidebarNavItemsForRole(role).filter(item => {
			if (item.href === "/admin/commission-applications") {
				return commissionApplicationsEnabled
			}
			return true
		})
		return new Map(items.map(item => [item.href, item]))
	}, [role, commissionApplicationsEnabled])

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
											unreadCount={item.href === "/admin/messages" ? unreadMsgCount : 0}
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
	const fullBleedContent = isMessagesPath(pathname)

	return (
		<TooltipProvider delay={0}>
			<SidebarProvider
				defaultOpen
				className={cn(
					"bg-background relative",
					fullBleedContent && "h-svh max-h-dvh overflow-hidden"
				)}
			>
				<SiteRealtimeClient />
				<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
					<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
						<Link
							href="/admin"
							className={cn(
								"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
								"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
							)}
						>
							<LogoIcon
								size="sm"
								className="shrink-0"
								src={profile?.firmBranding?.logoUrl}
								alt={profile?.firmBranding?.name ?? "Quanby Legal"}
							/>
							<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
								<span className="truncate text-sm font-semibold tracking-tight">
									{profile?.firmBranding?.name ?? "Quanby Legal"}
								</span>
								<span className="text-primary truncate text-[11px] font-medium">Admin Portal</span>
							</div>
						</Link>
					</SidebarHeader>

					<SidebarContent className="gap-0 px-1 py-2">
						<AdminSidebarNav
							role={role}
							commissionApplicationsEnabled={profile?.commissionApplicationsModuleEnabled === true}
						/>
					</SidebarContent>

					<SidebarFooter className="border-sidebar-border gap-0 border-t p-2">
						<AdminAccountMenu user={user} profile={profile} role={role} />
					</SidebarFooter>
					<SidebarRail />
				</Sidebar>

				<SidebarInset
					className={cn("relative min-w-0", fullBleedContent && "min-h-0 flex-1 overflow-hidden")}
				>
					<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-30 shrink-0 border-b backdrop-blur">
						<div className="flex h-14 items-center gap-3 px-4">
							<SidebarTrigger />
							<span className="font-poppins text-sm font-semibold md:hidden">
								{profile?.firmBranding?.name ?? "Quanby Legal"}
							</span>
							<div className="min-w-0 flex-1" />
							<SiteNotificationsMenu />
							<ThemeSwitcher />
						</div>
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
