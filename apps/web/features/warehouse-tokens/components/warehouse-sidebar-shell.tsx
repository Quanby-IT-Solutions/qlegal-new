"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { BubbleChatIcon, Home01Icon, Logout01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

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
	SidebarTrigger,
	useSidebar,
} from "@/core/components/ui/sidebar"
import { TooltipProvider } from "@/core/components/ui/tooltip"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"
import { isNavItemActive, warehouseNavItems, type NavItem } from "@/features/navigation/nav-config"
import { QUANBY_LEGAL_BRAND } from "@/features/warehouse-tokens/lib/quanby-legal-brand"

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/warehouse": Home01Icon,
	"/warehouse/messages": BubbleChatIcon,
}

interface WarehouseSidebarShellProps {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | SessionBootstrap | null
	children?: React.ReactNode
}

function WarehouseNavLink({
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
						isActive
							? "text-primary"
							: "text-muted-foreground group-hover/menu-button:text-foreground"
					)}
					strokeWidth={isActive ? 2.25 : 2}
				/>
				<span className="truncate">{item.label}</span>
			</SidebarMenuButton>
		</SidebarMenuItem>
	)
}

function WarehouseSidebarNav() {
	const pathname = usePathname()
	const { setOpenMobile } = useSidebar()
	const closeMobile = React.useCallback(() => setOpenMobile(false), [setOpenMobile])

	return (
		<SidebarGroup>
			<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[0.7rem] tracking-wide uppercase group-data-[collapsible=icon]:sr-only">
				Supply
			</SidebarGroupLabel>
			<SidebarGroupContent>
				<SidebarMenu>
					{warehouseNavItems.map(item => (
						<WarehouseNavLink
							key={item.href}
							item={item}
							isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
							onNavigate={closeMobile}
						/>
					))}
				</SidebarMenu>
			</SidebarGroupContent>
		</SidebarGroup>
	)
}

function WarehouseAccountMenu({ user }: { user: WarehouseSidebarShellProps["user"] }) {
	const signOut = useSignOutMutation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<button className="hover:bg-sidebar-accent/70 flex w-full items-center gap-2 rounded-lg p-2 text-left transition-colors" />
				}
			>
				<Avatar className="size-8">
					<AvatarImage src={user.image ?? undefined} alt={user.name} />
					<AvatarFallback>{getInitials(user.name)}</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
					<p className="truncate text-sm font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-xs">{user.email}</p>
				</div>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				<div className="px-2 py-1.5">
					<p className="truncate text-sm font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-xs">{user.email}</p>
				</div>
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

export function WarehouseSidebarShell({ user, children }: WarehouseSidebarShellProps) {
	return (
		<TooltipProvider>
			<SidebarProvider>
				<Sidebar collapsible="icon">
					<SidebarHeader className="gap-3">
						<div className="flex items-center justify-between gap-2">
							<SidebarBrandLink
								href={"/warehouse" as Route}
								portalLabel={QUANBY_LEGAL_BRAND.portalLabel}
								platformBrand="quanby"
							/>
							<SidebarTrigger className="md:hidden" />
						</div>
						<Badge variant="secondary" className="w-fit group-data-[collapsible=icon]:hidden">
							Warehouse
						</Badge>
					</SidebarHeader>
					<SidebarContent>
						<WarehouseSidebarNav />
					</SidebarContent>
					<SidebarFooter className="gap-3">
						<div className="group-data-[collapsible=icon]:hidden">
							<ThemeSwitcher />
						</div>
						<WarehouseAccountMenu user={user} />
					</SidebarFooter>
					<SidebarRail />
				</Sidebar>
				<SidebarInset>
					<header className="bg-background flex h-12 items-center gap-3 border-b px-4 md:hidden">
						<SidebarTrigger />
						<div className="min-w-0">
							<p className="truncate text-sm font-medium">Token Warehouse</p>
						</div>
					</header>
					<div className="flex-1 p-4 md:p-6">{children}</div>
				</SidebarInset>
			</SidebarProvider>
		</TooltipProvider>
	)
}
