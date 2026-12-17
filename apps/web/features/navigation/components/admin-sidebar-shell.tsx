"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
	BookOpen01Icon,
	Calendar03FreeIcons,
	Chart01Icon,
	Coupon01FreeIcons,
	CreditCardIcon,
	FileEditIcon,
	Home01Icon,
	Logout01FreeIcons,
	Message01FreeIcons,
	SecurityLockIcon,
	Settings01FreeIcons,
	Shield01FreeIcons,
	UserAccountIcon,
	UserCircleFreeIcons,
	UserGroupIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import {
	isOperationsAdminPathAllowed,
	roleLabel as sharedRoleLabel,
	type SessionBootstrap,
	type UserProfile,
} from "@repo/contracts"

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
import { firmThemeStyle } from "@/core/lib/firm-branding"
import { cn, getInitials } from "@/core/lib/utils"
import { AdminAccessDenied } from "@/features/admin/components/admin-access-denied"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import { isMessagesPath } from "@/features/navigation/lib/navigation-layout-preference"
import {
	adminNavItems,
	isNavItemActive,
	operationsAdminNavItems,
	type NavItem,
	type SiteRole,
} from "@/features/navigation/nav-config"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"

interface AdminSidebarShellProps {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | SessionBootstrap | null
	role: SiteRole | null
	children?: React.ReactNode
}

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/admin": Home01Icon,
	"/admin/messages": Message01FreeIcons,
	"/admin/commission-applications": FileEditIcon,
	"/admin/commission-certificates": FileEditIcon,
	"/admin/lawyer-verifications": Shield01FreeIcons,
	"/admin/users": UserGroupIcon,
	"/admin/professionals": UserAccountIcon,
	"/admin/sub-orgs": UserCircleFreeIcons,
	"/admin/enterprises": UserGroupIcon,
	"/admin/secretaries": UserGroupIcon,
	"/admin/secretary-logs": BookOpen01Icon,
	"/admin/branding": Settings01FreeIcons,
	"/admin/clients": UserGroupIcon,
	"/admin/bookings": Calendar03FreeIcons,
	"/admin/billing-accounts": CreditCardIcon,
	"/admin/intake": FileEditIcon,
	"/admin/content-filter": Shield01FreeIcons,
	"/admin/settings": Settings01FreeIcons,
	"/admin/integration-api-keys": Settings01FreeIcons,
	"/admin/paymongo-accounts": CreditCardIcon,
	"/admin/sc-sync-monitor": Chart01Icon,
	"/admin/identity-audit": Shield01FreeIcons,
	"/admin/inhouse-kyc-review": Shield01FreeIcons,
	"/admin/audit-trails": BookOpen01Icon,
	"/admin/notarization-logs": BookOpen01Icon,
	"/admin/notarized-documents": FileEditIcon,
	"/admin/notarized-document-backfill": BookOpen01Icon,
	"/admin/consultation-logs": BookOpen01Icon,
	"/admin/enp-notarial-books": BookOpen01Icon,
	"/admin/submit-scp-date": Calendar03FreeIcons,
	"/admin/compliance": Shield01FreeIcons,
	"/admin/enb-access": BookOpen01Icon,
	"/admin/ctc-requests": FileEditIcon,
	"/admin/notarial-requests": FileEditIcon,
	"/admin/payments": CreditCardIcon,
	"/admin/token-transactions": CreditCardIcon,
	"/admin/token-allocations": Chart01Icon,
	"/admin/postpaid-statements": CreditCardIcon,
	"/admin/vouchers": Coupon01FreeIcons,
	"/admin/qredit-bank-transfers": CreditCardIcon,
	"/admin/recording-extensions": Video01Icon,
	"/admin/tokens": Chart01Icon,
	"/admin/orders": FileEditIcon,
	"/admin/doconchain-parent-org": UserGroupIcon,
	"/admin/chatbot": Message01FreeIcons,
	"/admin/cancellation-analytics": Chart01Icon,
	"/admin/daily-document-appointment-analytics": Chart01Icon,
	"/admin/enp-performance": Chart01Icon,
	"/admin/session-usage": Chart01Icon,
	"/admin/doconchain-credits": CreditCardIcon,
}

const adminNavGroups = [
	{ label: "Overview", hrefs: ["/admin"] },
	{
		label: "Operations",
		hrefs: [
			"/admin/messages",
			"/admin/commission-applications",
			"/admin/commission-certificates",
			"/admin/lawyer-verifications",
			"/admin/users",
			"/admin/professionals",
			"/admin/sub-orgs",
			"/admin/enterprises",
			"/admin/secretaries",
			"/admin/secretary-logs",
			"/admin/branding",
			"/admin/clients",
			"/admin/bookings",
			"/admin/billing-accounts",
			"/admin/intake",
			"/admin/orders",
			"/admin/chatbot",
			"/admin/content-filter",
			"/admin/settings",
			"/admin/integration-api-keys",
			"/admin/paymongo-accounts",
		],
	},
	{
		label: "DocOnChain",
		hrefs: [
			"/admin/doconchain-parent-org",
			"/admin/notarized-document-backfill",
			"/admin/doconchain-credits",
		],
	},
	{
		label: "Compliance",
		hrefs: [
			"/admin/sc-sync-monitor",
			"/admin/identity-audit",
			"/admin/inhouse-kyc-review",
			"/admin/audit-trails",
			"/admin/notarization-logs",
			"/admin/notarized-documents",
			"/admin/consultation-logs",
			"/admin/enp-notarial-books",
			"/admin/submit-scp-date",
			"/admin/compliance",
			"/admin/enb-access",
			"/admin/ctc-requests",
			"/admin/notarial-requests",
		],
	},
	{
		label: "Reports",
		hrefs: [
			"/admin/payments",
			"/admin/enp-performance",
			"/admin/token-transactions",
			"/admin/token-allocations",
			"/admin/postpaid-statements",
			"/admin/vouchers",
			"/admin/qredit-bank-transfers",
			"/admin/recording-extensions",
			"/admin/tokens",
			"/admin/session-usage",
			"/admin/cancellation-analytics",
			"/admin/daily-document-appointment-analytics",
		],
	},
] as const

function sidebarNavItemsForRole(role: SiteRole | null): NavItem[] {
	return adminNavItems.filter(item => !item.roles || (role ? item.roles.includes(role) : false))
}

/** Account-menu badge from the shared role-label map (T-008 §3.1; Rev 1 R2: admin is "Admin"). */
function accountRoleBadge(profile: UserProfile | SessionBootstrap | null | undefined): string {
	return profile?.role ? sharedRoleLabel(profile.role, true) : "Admin"
}

function hasCapability(
	profile: UserProfile | SessionBootstrap | null | undefined,
	capability: string
): boolean {
	return Boolean(
		profile &&
		"capabilities" in profile &&
		Array.isArray(profile.capabilities) &&
		(profile.capabilities as string[]).includes(capability)
	)
}

function AdminSectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<SidebarGroupLabel className="text-muted-foreground/80 px-2 text-[0.625rem] font-semibold tracking-widest uppercase">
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
	// T-015 contrast: the Notarized Documents item uses the label colour for its active icon and
	// text (sidebar-primary fails 3:1 in QLegal dark). Other items keep their current styling.
	const labelColourActive = isActive && item.href === "/admin/notarized-documents"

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
						: "text-sidebar-foreground/80 hover:text-sidebar-foreground",
					labelColourActive && "text-sidebar-accent-foreground"
				)}
			>
				<HugeiconsIcon
					icon={icon}
					className={cn(
						"size-4 shrink-0 transition-colors",
						isActive
							? labelColourActive
								? "text-current"
								: "text-primary"
							: "text-muted-foreground group-hover/menu-button:text-foreground"
					)}
					strokeWidth={isActive ? 2.25 : 2}
				/>
				<span className="flex min-w-0 flex-1 items-center gap-2">
					<span className="truncate">{item.label}</span>
					{item.href === "/admin/messages" && unreadCount > 0 ? (
						<Badge
							aria-label={`${unreadCount} unread conversations`}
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

	// T-008 design §4: five items, no section labels.
	if (role === "operations_admin") {
		return (
			<SidebarGroup className="py-0.5">
				<SidebarGroupContent>
					<SidebarMenu className="gap-0.5">
						{operationsAdminNavItems.map(item => (
							<AdminNavLink
								key={item.href}
								item={item}
								isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
								onNavigate={closeMobile}
								unreadCount={item.href === "/admin/messages" ? unreadMsgCount : 0}
							/>
						))}
					</SidebarMenu>
				</SidebarGroupContent>
			</SidebarGroup>
		)
	}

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
											isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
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
	profile?: UserProfile | SessionBootstrap | null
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
					<p className="text-muted-foreground truncate text-[0.6875rem] leading-tight">
						{accountEmail}
					</p>
				</div>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="right" align="end" className="w-64">
				<div className="px-2 py-2">
					<p className="truncate text-sm font-medium">{accountName}</p>
					<p className="text-muted-foreground truncate text-xs">{accountEmail}</p>
					<Badge variant="outline" className="text-primary mt-2 text-[0.625rem]">
						{accountRoleBadge(profile)}
					</Badge>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem render={<Link href="/admin/profile" className="gap-2" />}>
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					{role === "operations_admin" ? "My profile" : "Profile & KYC"}
				</DropdownMenuItem>
				{hasCapability(profile, "account.security") ? (
					<DropdownMenuItem render={<Link href={"/admin/security" as Route} className="gap-2" />}>
						<HugeiconsIcon icon={SecurityLockIcon} className="size-4" strokeWidth={2} />
						Security
					</DropdownMenuItem>
				) : null}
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
	const router = useRouter()
	const fullBleedContent = isMessagesPath(pathname)
	const isOperationsAdmin = role === "operations_admin"
	// T-008 design §4: Operations Admin lands on QChat and sees only allow-listed pages. Client-side
	// navigations keep this layout mounted, so the path is checked here as well as on the server.
	const landsOnQchat = isOperationsAdmin && pathname === "/admin"
	const pathDenied = isOperationsAdmin && !landsOnQchat && !isOperationsAdminPathAllowed(pathname)
	React.useEffect(() => {
		if (landsOnQchat) router.replace("/admin/messages" as Route)
	}, [landsOnQchat, router])

	return (
		<TooltipProvider delay={0}>
			<SidebarProvider
				defaultOpen
				className={cn(
					"bg-background relative",
					fullBleedContent && "h-svh max-h-dvh overflow-hidden"
				)}
				style={firmThemeStyle(profile?.firmBranding)}
			>
				<SiteRealtimeClient />
				<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
					<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
						<SidebarBrandLink
							href={(isOperationsAdmin ? "/admin/messages" : "/admin") as Route}
							portalLabel="Admin Portal"
							brandName={profile?.firmBranding?.name}
							logoUrl={profile?.firmBranding?.logoUrl}
						/>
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
								{pathDenied ? (
									<AdminAccessDenied canUseQchat={hasCapability(profile, "qchat.staff")} />
								) : landsOnQchat ? null : (
									children
								)}
							</motion.div>
						</div>
					</main>
				</SidebarInset>
			</SidebarProvider>
		</TooltipProvider>
	)
}
