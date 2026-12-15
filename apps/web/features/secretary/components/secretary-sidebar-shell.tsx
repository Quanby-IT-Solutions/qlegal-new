"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	BookOpen01Icon,
	Chart01Icon,
	FileEditIcon,
	HelpCircleFreeIcons,
	Home01Icon,
	Logout01FreeIcons,
	Message01FreeIcons,
	Search01Icon,
	Settings01FreeIcons,
	Shield01FreeIcons,
	Time04Icon,
	UnfoldMoreIcon,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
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
import { firmThemeStyle } from "@/core/lib/firm-branding"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"
import { isMessagesPath } from "@/features/navigation/lib/navigation-layout-preference"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"
import { isNavItemActive, secretaryNavItems, type NavItem } from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { SecretaryRealtimeNotifier } from "@/features/secretary/components/secretary-realtime-notifier"
import {
	ENTERPRISE_SECRETARY_HREFS,
	SecretaryKindProvider,
} from "@/features/secretary/lib/secretary-kind-context"

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/secretary": Home01Icon,
	"/secretary/availability": Time04Icon,
	"/secretary/requests": FileEditIcon,
	"/secretary/enb-access": Shield01FreeIcons,
	"/secretary/record-requests": FileEditIcon,
	"/secretary/registry": BookOpen01Icon,
	"/secretary/reports": Chart01Icon,
	"/secretary/messages": Message01FreeIcons,
}

const navGroups = [
	{
		label: "Workspace",
		hrefs: ["/secretary", "/secretary/availability", "/secretary/requests", "/secretary/messages"],
	},
	{
		label: "Records",
		hrefs: [
			"/secretary/enb-access",
			"/secretary/record-requests",
			"/secretary/registry",
			"/secretary/reports",
		],
	},
] as const

const secretaryPageHeaders = [
	{
		path: "/secretary/availability",
		title: "ENP schedules",
		description: "Set notarization and consultation hours for ENPs in your organization.",
	},
	{
		path: "/secretary/requests/history",
		title: "Request history",
		description: "Completed appointments, denied ENP changes, and final cancellations.",
	},
	{
		path: "/secretary/appointments",
		title: "Session signing",
		description:
			"Set up eDST, then add Blockchain signers and plot signature fields before or during the meeting (confirmed or in-session).",
	},
	{
		path: "/secretary/requests",
		title: "Document requests",
		description:
			"Needs quote, quote sent, appointments, IEN sessions, and completed notarizations.",
	},
	{
		path: "/secretary/enb-access",
		title: "ENB access",
		description: "Read-only ENB access requests for assigned ENPs.",
	},
	{
		path: "/secretary/record-requests",
		title: "Record requests",
		description: "Inspection and reproduction requests for assigned ENPs.",
	},
	{
		path: "/secretary/registry",
		title: "Notarial Book (ENB)",
		description:
			"Open a covered ENP's Electronic Notarial Book — same tools as the notary, including SCP submit.",
	},
	{
		path: "/secretary/reports",
		title: "Reports",
		description: "Summary rollups for assigned ENP work.",
	},
	{
		path: "/secretary/messages",
		title: "QChat",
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
							className="bg-primary text-primary-foreground ml-auto h-5 min-w-5 justify-center rounded-full px-1.5 text-[0.625rem]"
						>
							{unreadCount > 9 ? "9+" : unreadCount}
						</Badge>
					) : null}
				</span>
			</SidebarMenuButton>
		</SidebarMenuItem>
	)
}

function SecretarySidebarNav({
	unreadCount,
	enterprise,
}: {
	unreadCount: number
	enterprise: boolean
}) {
	const pathname = usePathname()
	const { setOpenMobile } = useSidebar()
	const closeMobile = React.useCallback(() => setOpenMobile(false), [setOpenMobile])

	return (
		<>
			{navGroups.map((group, index) => {
				const groupItems = secretaryNavItems.filter(
					item =>
						(group.hrefs as readonly string[]).includes(item.href as string) &&
						(!enterprise || ENTERPRISE_SECRETARY_HREFS.has(item.href as string))
				)
				if (groupItems.length === 0) return null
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

const accountMenuItemClass =
	"hover:!bg-primary hover:!text-primary-foreground focus:!bg-primary focus:!text-primary-foreground data-highlighted:!bg-primary data-highlighted:!text-primary-foreground hover:[&_svg]:!text-primary-foreground focus:[&_svg]:!text-primary-foreground data-highlighted:[&_svg]:!text-primary-foreground dark:hover:!bg-accent dark:hover:!text-accent-foreground dark:focus:!bg-accent dark:focus:!text-accent-foreground dark:data-highlighted:!bg-accent dark:data-highlighted:!text-accent-foreground dark:hover:[&_svg]:!text-accent-foreground dark:focus:[&_svg]:!text-accent-foreground dark:data-highlighted:[&_svg]:!text-accent-foreground"

function SecretaryAccountMenu({
	user,
	roleLabel,
}: {
	user: SecretarySidebarShellProps["user"]
	roleLabel: string
}) {
	const signOut = useSignOutMutation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label="Open account menu"
				className="ring-sidebar-ring hover:bg-sidebar-accent flex items-center gap-2 rounded-lg p-1.5 text-left text-sm outline-hidden transition-colors focus-visible:ring-2 sm:gap-2.5 sm:p-2"
			>
				<Avatar className="ring-sidebar-border size-8 shrink-0 ring-1">
					<AvatarImage src={user.image ?? undefined} alt={user.name} />
					<AvatarFallback className="from-primary to-accent bg-gradient-to-br text-xs font-semibold text-white">
						{getInitials(user.name)}
					</AvatarFallback>
				</Avatar>
				<div className="hidden min-w-0 text-left sm:block">
					<p className="max-w-32 truncate text-sm leading-tight font-medium">{user.name}</p>
					<p className="text-muted-foreground max-w-40 truncate text-[0.6875rem] leading-tight">
						{user.email}
					</p>
				</div>
				<HugeiconsIcon
					icon={UnfoldMoreIcon}
					className="text-muted-foreground hidden size-4 shrink-0 sm:block"
					strokeWidth={2}
				/>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-[min(14rem,calc(100vw-1rem))] sm:w-56">
				<div className="px-2 py-1.5">
					<p className="truncate text-sm font-medium">{user.name}</p>
					<p className="text-muted-foreground truncate text-xs">{user.email}</p>
					<Badge variant="outline" className="text-primary mt-2 text-[0.625rem]">
						{roleLabel}
					</Badge>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					className={accountMenuItemClass}
					render={<Link href="/profile" className="gap-2" />}
				>
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					My Profile
				</DropdownMenuItem>
				<DropdownMenuItem
					className={accountMenuItemClass}
					render={<Link href="/settings" className="gap-2" />}
				>
					<HugeiconsIcon icon={Settings01FreeIcons} className="size-4" strokeWidth={2} />
					Settings
				</DropdownMenuItem>
				<DropdownMenuItem
					className={accountMenuItemClass}
					render={<Link href="/profile?focus=kyc" className="gap-2" />}
				>
					<HugeiconsIcon icon={Shield01FreeIcons} className="size-4" strokeWidth={2} />
					Compliance & Privacy
				</DropdownMenuItem>
				<DropdownMenuItem
					className={accountMenuItemClass}
					render={
						<a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="gap-2" />
					}
				>
					<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
					Help & Support
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					className={cn(accountMenuItemClass, "gap-2")}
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
	const requestsContent = pathname.startsWith("/secretary/requests")
	const pageHeader = secretaryPageHeader(pathname)
	const firmBranding = profile?.firmBranding ?? null
	const brandName = firmBranding?.name ?? null
	const logoUrl = firmBranding?.logoUrl ?? null
	const secretaryKind = profile?.secretaryKind ?? "enp"
	const enterprise = secretaryKind === "enterprise"
	const roleLabel = enterprise ? "Enterprise Secretary" : "ENP Secretary"
	const pageAllowed = !enterprise || ENTERPRISE_SECRETARY_HREFS.has(pathname)

	return (
		<SecretaryKindProvider kind={secretaryKind}>
			<TooltipProvider>
				<SiteRealtimeClient />
				<SecretaryRealtimeNotifier />
				<SidebarProvider
					className={cn((fullBleedContent || overviewContent) && "h-svh max-h-dvh overflow-hidden")}
					style={firmThemeStyle(firmBranding)}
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
								{roleLabel}
							</Badge>
						</SidebarHeader>
						<SidebarContent>
							<SecretarySidebarNav unreadCount={unreadCount} enterprise={enterprise} />
						</SidebarContent>
						<SidebarFooter />
					</Sidebar>
					<SidebarInset
						className={cn(
							(fullBleedContent || overviewContent) && "min-h-0 flex-1 overflow-hidden",
							requestsContent && "bg-transparent"
						)}
					>
						<header
							className={cn(
								"flex shrink-0 items-center justify-between gap-3 px-4 sm:px-6",
								requestsContent
									? "h-12 border-b-0 bg-transparent md:h-14 md:px-8"
									: "bg-background h-16 border-b"
							)}
						>
							<SidebarTrigger aria-label="Toggle Sidebar" />
							<div className="flex min-w-0 flex-1 items-center gap-3">
								<div className="min-w-0">
									<h1 className="truncate text-sm font-semibold">{pageHeader.title}</h1>
									<p className="text-muted-foreground truncate text-xs">{pageHeader.description}</p>
								</div>
							</div>
							{pathname === "/secretary/requests" && !enterprise ? (
								<Button
									nativeButton={false}
									render={
										<Link
											href={"/secretary/requests/history" as Route}
											aria-label="Open request history"
										/>
									}
									variant="outline"
									size="sm"
									className="shrink-0 gap-1.5"
								>
									<HugeiconsIcon icon={Time04Icon} className="size-4" aria-hidden="true" />
									History
								</Button>
							) : null}
							<ThemeSwitcher />
							<SecretaryAccountMenu user={user} roleLabel={roleLabel} />
						</header>
						<div
							className={cn(
								fullBleedContent
									? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
									: overviewContent
										? "min-h-0 min-w-0 flex-1 overflow-auto"
										: requestsContent
											? pathname === "/secretary/requests/create"
												? "bg-muted/20 min-h-0 min-w-0 flex-1 overflow-visible p-4 md:p-8"
												: "bg-muted/20 min-h-0 flex-1 overflow-auto p-4 md:p-8"
											: "min-h-0 min-w-0 flex-1 p-4 md:p-6"
							)}
						>
							{pageAllowed ? (
								children
							) : (
								<div className="text-muted-foreground mx-auto max-w-md p-8 text-center text-sm">
									Enterprise Secretaries have view-only access to appointments and document reviews.
								</div>
							)}
						</div>
					</SidebarInset>
				</SidebarProvider>
			</TooltipProvider>
		</SecretaryKindProvider>
	)
}
