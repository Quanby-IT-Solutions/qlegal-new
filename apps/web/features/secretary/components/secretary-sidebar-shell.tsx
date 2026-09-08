"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	BookOpen01Icon,
	Chart01Icon,
	FileEditIcon,
	Home01Icon,
	Logout01FreeIcons,
	Message01FreeIcons,
	Search01Icon,
	Shield01FreeIcons,
} from "@hugeicons/core-free-icons"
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
	SidebarSeparator,
	SidebarTrigger,
	useSidebar,
} from "@/core/components/ui/sidebar"
import { TooltipProvider } from "@/core/components/ui/tooltip"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"
import { isMessagesPath } from "@/features/navigation/lib/navigation-layout-preference"
import { isNavItemActive, secretaryNavItems, type NavItem } from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { SecretaryRealtimeNotifier } from "@/features/secretary/components/secretary-realtime-notifier"

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/secretary": Home01Icon,
	"/secretary/requests": FileEditIcon,
	"/secretary/enb-access": Shield01FreeIcons,
	"/secretary/registry": BookOpen01Icon,
	"/secretary/reports": Chart01Icon,
	"/secretary/messages": Message01FreeIcons,
}

const navGroups = [
	{ label: "Workspace", hrefs: ["/secretary", "/secretary/requests", "/secretary/messages"] },
	{
		label: "Records",
		hrefs: ["/secretary/enb-access", "/secretary/registry", "/secretary/reports"],
	},
] as const

const secretaryPageHeaders = [
	{
		path: "/secretary/requests",
		title: "Requests",
		description: "Needs quote, quote sent, booked appointments, and QuickSign.",
	},
	{
		path: "/secretary/enb-access",
		title: "ENB access",
		description: "Read-only ENB access requests for assigned ENPs.",
	},
	{
		path: "/secretary/registry",
		title: "Registry",
		description: "Read-only notarial registry acts for assigned ENPs.",
	},
	{
		path: "/secretary/reports",
		title: "Reports",
		description: "Summary rollups for assigned ENP work.",
	},
	{
		path: "/secretary/messages",
		title: "Messages",
		description: "Conversations with clients and assigned ENPs.",
	},
] as const

function secretaryPageHeader(pathname: string): { title: string; description: string } {
	return (
		secretaryPageHeaders.find(item => pathname.startsWith(item.path)) ?? {
			title: "Daily overview",
			description: "Assigned ENP activity and pending work.",
		}
	)
}

interface SecretarySidebarShellProps {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | SessionBootstrap | null
	children?: React.ReactNode
}

function unreadConversationCount(conversations: Conversation[] | undefined): number {
	return conversations?.reduce((total, conversation) => total + conversation.unreadCount, 0) ?? 0
}

function SecretaryNavLink({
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
	const icon = navIconByHref[item.href] ?? Search01Icon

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
					{item.href === "/secretary/messages" && unreadCount > 0 ? (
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

function SecretarySidebarNav({ unreadCount }: { unreadCount: number }) {
	const pathname = usePathname()
	const { setOpenMobile } = useSidebar()
	const closeMobile = React.useCallback(() => setOpenMobile(false), [setOpenMobile])

	return (
		<>
			{navGroups.map((group, index) => {
				const groupItems = secretaryNavItems.filter(item =>
					(group.hrefs as readonly string[]).includes(item.href as string)
				)
				return (
					<React.Fragment key={group.label}>
						{index > 0 ? <SidebarSeparator className="my-2" /> : null}
						<SidebarGroup>
							<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[0.7rem] tracking-wide uppercase group-data-[collapsible=icon]:sr-only">
								{group.label}
							</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{groupItems.map(item => (
										<SecretaryNavLink
											key={item.href}
											item={item}
											isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
											onNavigate={closeMobile}
											unreadCount={unreadCount}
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

function SecretaryAccountMenu({ user }: { user: SecretarySidebarShellProps["user"] }) {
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

export function SecretarySidebarShell({ user, profile, children }: SecretarySidebarShellProps) {
	const pathname = usePathname()
	const conversationsQ = useConversationsQuery()
	const unreadCount = unreadConversationCount(conversationsQ.data as Conversation[] | undefined)
	const fullBleedContent = isMessagesPath(pathname)
	const overviewContent = pathname === "/secretary"
	const pageHeader = secretaryPageHeader(pathname)
	const firmBranding = profile?.firmBranding ?? null
	const brandName = firmBranding?.name ?? null
	const logoUrl = firmBranding?.logoUrl ?? null

	return (
		<TooltipProvider>
			<SiteRealtimeClient />
			<SecretaryRealtimeNotifier />
			<SidebarProvider
				className={cn(
					(fullBleedContent || overviewContent) && "h-svh max-h-dvh overflow-hidden"
				)}
			>
				<Sidebar collapsible="icon">
					<SidebarHeader className="gap-3">
						<div className="flex items-center gap-2">
							<SidebarBrandLink
								href={"/secretary" as Route}
								portalLabel="Secretary Console"
								brandName={brandName}
								logoUrl={logoUrl}
							/>
						</div>
						<Badge variant="secondary" className="w-fit group-data-[collapsible=icon]:hidden">
							Secretary
						</Badge>
					</SidebarHeader>
					<SidebarContent>
						<SecretarySidebarNav unreadCount={unreadCount} />
					</SidebarContent>
					<SidebarFooter className="gap-3">
						<div className="group-data-[collapsible=icon]:hidden">
							<ThemeSwitcher />
						</div>
						<SecretaryAccountMenu user={user} />
					</SidebarFooter>
				</Sidebar>
				<SidebarInset
					className={cn(
						(fullBleedContent || overviewContent) && "min-h-0 flex-1 overflow-hidden"
					)}
				>
					<header className="bg-background flex h-16 shrink-0 items-center gap-3 border-b px-4 sm:px-6">
						<SidebarTrigger aria-label="Toggle Sidebar" />
						<div className="min-w-0">
							<h1 className="truncate text-sm font-semibold">{pageHeader.title}</h1>
							<p className="text-muted-foreground truncate text-xs">{pageHeader.description}</p>
						</div>
					</header>
					<div
						className={cn(
							fullBleedContent
								? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
								: overviewContent
									? "min-h-0 min-w-0 flex-1 overflow-auto"
									: "min-h-0 flex-1 p-4 md:p-6"
						)}
					>
						{children}
					</div>
				</SidebarInset>
			</SidebarProvider>
		</TooltipProvider>
	)
}
