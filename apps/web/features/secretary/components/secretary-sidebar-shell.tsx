"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	BookOpen01Icon,
	Chart01Icon,
	File01Icon,
	Home01Icon,
	Logout01FreeIcons,
	Message01Icon,
	Note01Icon,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import { BrandFontSwitcher } from "@/core/components/brand-font-switcher"
import { LogoIcon } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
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
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import { isMessagesPath } from "@/features/navigation/lib/navigation-layout-preference"
import { secretaryNavItems, type NavItem } from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"

interface SecretarySidebarShellProps {
	user: { name: string; email: string }
	children: React.ReactNode
}

const iconByHref: Record<string, typeof Home01Icon> = {
	"/secretary": Home01Icon,
	"/secretary/requests": File01Icon,
	"/secretary/enb-access": Note01Icon,
	"/secretary/registry": BookOpen01Icon,
	"/secretary/reports": Chart01Icon,
	"/secretary/messages": Message01Icon,
}

const secretaryNavGroups = [
	{ label: "Overview", hrefs: ["/secretary"] },
	{
		label: "Operations",
		hrefs: ["/secretary/requests", "/secretary/enb-access", "/secretary/registry"],
	},
	{ label: "Reports", hrefs: ["/secretary/reports"] },
	{ label: "Messages", hrefs: ["/secretary/messages"] },
] as const

function SecretarySectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[10px] font-semibold tracking-widest uppercase">
			{children}
		</SidebarGroupLabel>
	)
}

function isSecretaryNavItemActive(pathname: string, href: string): boolean {
	if (href === "/secretary") return pathname === href
	return pathname === href || pathname.startsWith(`${href}/`)
}

function SecretaryNavLink({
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
	const icon = iconByHref[item.href] ?? Home01Icon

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
				<span>{item.label}</span>
			</SidebarMenuButton>
			{item.href === "/secretary/messages" && unreadMsgCount > 0 ? (
				<SidebarMenuBadge className="bg-primary text-primary-foreground min-w-5 text-[10px] font-semibold">
					{unreadMsgCount > 9 ? "9+" : unreadMsgCount}
				</SidebarMenuBadge>
			) : null}
		</SidebarMenuItem>
	)
}

function SecretarySidebarNav({ unreadMsgCount }: { unreadMsgCount: number }) {
	const pathname = usePathname()
	const { setOpenMobile, isMobile } = useSidebar()
	const navItemsByHref = React.useMemo(
		() => new Map(secretaryNavItems.map(item => [item.href, item])),
		[]
	)

	const closeMobile = React.useCallback(() => {
		if (isMobile) setOpenMobile(false)
	}, [isMobile, setOpenMobile])

	return (
		<>
			{secretaryNavGroups.map((group, index) => {
				const items = group.hrefs
					.map(href => navItemsByHref.get(href))
					.filter((item): item is NavItem => item !== undefined)

				return (
					<React.Fragment key={group.label}>
						{index > 0 ? <SidebarSeparator className="bg-sidebar-border/60 mx-2 my-2" /> : null}
						<SidebarGroup className="py-0.5">
							<SecretarySectionLabel>{group.label}</SecretarySectionLabel>
							<SidebarGroupContent>
								<SidebarMenu className="gap-0.5">
									{items.map(item => (
										<SecretaryNavLink
											key={item.href}
											item={item}
											isActive={isSecretaryNavItemActive(pathname, item.href)}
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

function SecretaryAccountMenu({ user }: { user: { name: string; email: string } }) {
	const signOut = useSignOutMutation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger className="ring-sidebar-ring hover:bg-sidebar-accent flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm outline-hidden transition-colors group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-2 focus-visible:ring-2">
				<Avatar className="ring-sidebar-border size-8 shrink-0 ring-1">
					<AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold">
						{getInitials(user.name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
					<p className="truncate text-sm leading-tight font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-[11px] leading-tight">{user.email}</p>
				</div>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="right" align="end" className="w-64">
				<div className="px-2 py-2">
					<p className="truncate text-sm font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-xs">{user.email}</p>
					<Badge variant="outline" className="text-primary mt-2 text-[10px]">
						Secretary
					</Badge>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem disabled className="gap-2">
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					Read-only console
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

export function SecretarySidebarShell({ user, children }: SecretarySidebarShellProps) {
	const pathname = usePathname()
	const { font: brandFont } = useBrandFont()
	const conversationsQuery = useConversationsQuery()
	const convs = conversationsQuery.data as Conversation[] | undefined
	const unreadMsgCount = convs?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0
	const fullBleedContent = isMessagesPath(pathname)
	const brandFontClass = brandFont === "inter" ? "font-inter" : "font-pt-serif"

	return (
		<TooltipProvider delay={0}>
			<SidebarProvider
				defaultOpen
				className={cn(
					"enp-gorriceta bg-background relative",
					brandFontClass,
					fullBleedContent && "h-svh max-h-dvh overflow-hidden"
				)}
			>
				<SiteRealtimeClient />
				<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
					<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
						<Link
							href="/secretary"
							className={cn(
								"ring-sidebar-ring hover:bg-sidebar-accent/60 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors outline-none focus-visible:ring-2",
								"group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
							)}
						>
							<LogoIcon
								size="sm"
								src="/gorriceta-monogram-3d-dark.png"
								alt="Gorriceta"
								className="shrink-0"
							/>
							<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
								<span className="truncate text-sm font-semibold tracking-tight">Gorriceta</span>
								<span className="text-primary truncate text-[11px] font-medium">
									Secretary Console
								</span>
							</div>
						</Link>
					</SidebarHeader>
					<SidebarContent className="gap-0 px-1 py-2">
						<SecretarySidebarNav unreadMsgCount={unreadMsgCount} />
					</SidebarContent>
					<SidebarFooter className="border-sidebar-border gap-0 border-t p-2">
						<SecretaryAccountMenu user={user} />
					</SidebarFooter>
					<SidebarRail />
				</Sidebar>
				<SidebarInset
					className={cn("relative min-w-0", fullBleedContent && "min-h-0 flex-1 overflow-hidden")}
				>
					<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 relative sticky top-0 z-30 shrink-0 border-b backdrop-blur">
						<div className="flex h-14 items-center gap-3 px-4">
							<SidebarTrigger />
							<span className="font-poppins text-sm font-semibold md:hidden">Gorriceta</span>
							<div className="min-w-0 flex-1" />
							<SiteNotificationsMenu />
							<ThemeSwitcher />
							<BrandFontSwitcher />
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
