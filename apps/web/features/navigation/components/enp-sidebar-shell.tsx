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
	Coupon01FreeIcons,
	File01Icon,
	FileEditFreeIcons,
	HelpCircleFreeIcons,
	Home01Icon,
	Invoice01Icon,
	Logout01FreeIcons,
	Message01FreeIcons,
	Settings01FreeIcons,
	Shield01FreeIcons,
	SignatureFreeIcons,
	UnfoldMoreIcon,
	Upload04Icon,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import {
	EnotarizationPhNotice,
	NavigationNoticeButton,
	PageNoticeProvider,
} from "@/core/components/enotarization-ph-notice"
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
import { firmThemeStyle } from "@/core/lib/firm-branding"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { EnpClientInviteSidebarQr } from "@/features/enp-client-invite/components/enp-client-invite-sidebar-qr"
import { FirmClientInviteSidebarQr } from "@/features/firm-client-invite/components/firm-client-invite-sidebar-qr"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import {
	HeaderExpiryWarningIndicator,
	HeaderExpiryWarningStrip,
} from "@/features/navigation/components/header-expiry-warnings"
import { SidebarAccountMenu } from "@/features/navigation/components/sidebar-account-menu"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"
import {
	SidebarNavBubble,
	sidebarNavIconClassName,
	sidebarNavLabelClassName,
	sidebarNavLinkClassName,
} from "@/features/navigation/components/sidebar-nav-highlight"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import {
	isMeetingSessionPath,
	isMessagesPath,
} from "@/features/navigation/lib/navigation-layout-preference"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"
import {
	enpNavHelpTextByHref,
	enpNavItems,
	enpNavSections,
	isNavItemActive,
	lawyerNavSections,
	type NavItem,
} from "@/features/navigation/nav-config"
import { isConsultationOnlyAccount } from "@/features/profile/lib/account-role-badge"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { RedeemVoucherDialog } from "@/features/vouchers/components/redeem-voucher-dialog"
import { WhatsNewMenu } from "@/features/whats-new/components/whats-new-menu"

interface EnpSidebarShellProps {
	user: { name: string; email: string; image?: string | null } | null
	profile?: UserProfile | SessionBootstrap | null
	phNoticeHidden?: boolean
	children?: React.ReactNode
}

const navIconByHref: Record<string, typeof Home01Icon> = {
	"/dashboard": Home01Icon,
	"/appointments": Calendar03FreeIcons,
	"/available-documents": File01Icon,
	"/transactions": Upload04Icon,
	"/notarized": SignatureFreeIcons,
	"/recordings": CameraVideoFreeIcons,
	"/registry": BookOpen01Icon,
	"/enb-access": AccessIcon,
	"/templates": FileEditFreeIcons,
	"/qchat": Message01FreeIcons,
	"/billing-accounts": Invoice01Icon,
	// Contract Agent is temporarily disabled on the public branch.
	// "/contract-copilot": SparklesIcon,
}

const enpNavItemsByHref = new Map(enpNavItems.map(item => [item.href, item]))

const accountMenuItemClass =
	"hover:!bg-primary hover:!text-primary-foreground focus:!bg-primary focus:!text-primary-foreground data-highlighted:!bg-primary data-highlighted:!text-primary-foreground hover:[&_svg]:!text-primary-foreground focus:[&_svg]:!text-primary-foreground data-highlighted:[&_svg]:!text-primary-foreground dark:hover:!bg-accent dark:hover:!text-accent-foreground dark:focus:!bg-accent dark:focus:!text-accent-foreground dark:data-highlighted:!bg-accent dark:data-highlighted:!text-accent-foreground dark:hover:[&_svg]:!text-accent-foreground dark:focus:[&_svg]:!text-accent-foreground dark:data-highlighted:[&_svg]:!text-accent-foreground"

/** Maps each ENP nav route to the DOM id the ENP dashboard guided tour targets. */
const enpNavTourAnchorByHref: Record<string, string> = {
	"/dashboard": tourAnchors.enpSidebarDashboard,
	"/appointments": tourAnchors.enpAppointmentsNav,
	"/recordings": tourAnchors.enpSidebarRecordings,
	"/registry": tourAnchors.enpSidebarNotarialBook,
	"/enb-access": tourAnchors.enpSidebarEnbAccess,
	"/templates": tourAnchors.enpSidebarLegalTemplates,
	"/qchat": tourAnchors.enpSidebarMessages,
	// Contract Agent is temporarily disabled on the public branch.
	// "/contract-copilot": tourAnchors.enpSidebarContractCopilot,
}

function EnpSectionLabel({
	id,
	children,
	caption,
}: {
	id: string
	children: React.ReactNode
	caption?: string
}) {
	return (
		<>
			<SidebarGroupLabel
				id={id}
				className="text-muted-foreground/80 px-2 text-[0.625rem] font-semibold tracking-widest uppercase"
			>
				{children}
			</SidebarGroupLabel>
			{caption ? (
				<p className="text-muted-foreground/70 -mt-1 mb-1 px-2 text-[0.6875rem] leading-snug group-data-[collapsible=icon]:hidden">
					{caption}
				</p>
			) : null}
		</>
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
	const { isMobile } = useSidebar()
	const helpText = enpNavHelpTextByHref[item.href]
	const helpId = helpText ? `enp-nav-help-${item.href.replace(/[^a-z0-9]+/gi, "-")}` : undefined

	return (
		<SidebarMenuItem id={tourId}>
			<SidebarMenuButton
				isActive={isActive}
				tooltip={{
					// Shown on hover/focus in the expanded sidebar too; touch devices get the
					// screen-reader description only.
					hidden: isMobile,
					children: helpText ? (
						<span className="flex flex-col gap-0.5">
							<span className="font-medium">{item.label}</span>
							<span className="opacity-80">{helpText}</span>
						</span>
					) : (
						item.label
					),
				}}
				aria-describedby={helpId}
				render={<Link href={item.href as Route} onClick={onNavigate} />}
				className={sidebarNavLinkClassName}
			>
				<SidebarNavBubble isActive={isActive} />
				<HugeiconsIcon
					icon={icon}
					className={sidebarNavIconClassName(isActive)}
					strokeWidth={isActive ? 2.25 : 2}
				/>
				<span data-nav-label className={sidebarNavLabelClassName}>
					{item.label}
				</span>
			</SidebarMenuButton>
			{helpText ? (
				<span id={helpId} className="sr-only">
					{helpText}
				</span>
			) : null}
			{item.href === "/qchat" && unreadMsgCount > 0 ? (
				<SidebarMenuBadge className="bg-primary text-primary-foreground text-[0.625rem]">
					{unreadMsgCount > 9 ? "9+" : unreadMsgCount}
				</SidebarMenuBadge>
			) : null}
		</SidebarMenuItem>
	)
}

function EnpSidebarNav({
	unreadMsgCount,
	consultationsOnly = false,
}: {
	unreadMsgCount: number
	consultationsOnly?: boolean
}) {
	const pathname = usePathname()
	const { setOpenMobile, isMobile } = useSidebar()

	const closeMobile = React.useCallback(() => {
		if (isMobile) setOpenMobile(false)
	}, [isMobile, setOpenMobile])

	const navGroups = consultationsOnly ? lawyerNavSections : enpNavSections

	return (
		<>
			{navGroups.map((group, index) => {
				const items = group.hrefs
					.map(href => enpNavItemsByHref.get(href as Route))
					.filter((item): item is NavItem => item !== undefined)

				if (items.length === 0) return null

				return (
					<React.Fragment key={group.id}>
						{index > 0 ? <SidebarSeparator className="bg-sidebar-border/60 mx-2 my-2" /> : null}
						<SidebarGroup
							className="py-0.5"
							role="group"
							aria-labelledby={`enp-nav-section-${group.id}`}
							data-testid={`enp-nav-section-${group.id}`}
						>
							<EnpSectionLabel id={`enp-nav-section-${group.id}`} caption={group.caption}>
								{group.label}
							</EnpSectionLabel>
							<SidebarGroupContent>
								<SidebarMenu className="gap-0.5">
									{items.map(item => (
										<EnpNavLink
											key={item.href}
											item={item}
											isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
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
	const { isMobile } = useSidebar()
	const [voucherOpen, setVoucherOpen] = React.useState(false)

	return (
		<>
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
						<p className="text-muted-foreground truncate text-[0.6875rem] leading-tight">
							{user.email}
						</p>
					</div>
					<HugeiconsIcon
						icon={UnfoldMoreIcon}
						className="text-muted-foreground size-4 shrink-0 group-data-[collapsible=icon]:hidden"
						strokeWidth={2}
					/>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					side={isMobile ? "top" : "right"}
					align={isMobile ? "start" : "end"}
					className="w-[min(14rem,calc(100vw-1rem))] sm:w-56"
				>
					<div className="px-2 py-1.5">
						<p className="text-sm font-medium">{user.name}</p>
						<p className="text-muted-foreground truncate text-xs">{user.email}</p>
						<Badge variant="outline" className="text-primary mt-2 text-[0.625rem]">
							ENP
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
					<DropdownMenuItem
						className={cn(accountMenuItemClass, "gap-2")}
						onClick={() => setVoucherOpen(true)}
					>
						<HugeiconsIcon icon={Coupon01FreeIcons} className="size-4" strokeWidth={2} />
						Voucher
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						variant="destructive"
						className={cn(accountMenuItemClass, "gap-2")}
						onClick={() => signOut.mutate()}
						disabled={signOut.isPending}
					>
						<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
						{signOut.isPending ? "Signing out…" : "Sign out"}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<RedeemVoucherDialog open={voucherOpen} onOpenChange={setVoucherOpen} />
		</>
	)
}

export function EnpSidebarShell({
	user,
	profile,
	phNoticeHidden = false,
	children,
}: EnpSidebarShellProps) {
	const pathname = usePathname()
	const conversationsQuery = useConversationsQuery()
	const convs = conversationsQuery.data as Conversation[] | undefined
	const unreadMsgCount = convs?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0
	const fullBleedContent =
		isMessagesPath(pathname) || pathname === "/settings" || pathname === "/appointments/create"
	const consultationsOnly = isConsultationOnlyAccount(profile)
	const portalLabel = consultationsOnly
		? LANDING_BRAND.portalLabel.lawyer
		: LANDING_BRAND.portalLabel.enp
	// Follows the active workspace only — null in Personal even when the ENP belongs to a firm.
	const workspaceBranding = profile?.firmBranding ?? null

	if (isMeetingSessionPath(pathname)) {
		return (
			<div
				className="enp-notarioph bg-background text-foreground relative flex min-h-dvh flex-col"
				style={firmThemeStyle(profile?.firmBranding)}
			>
				<SiteRealtimeClient />
				<main className="flex flex-1 flex-col">{children}</main>
			</div>
		)
	}

	return (
		<PageNoticeProvider initiallyHidden={phNoticeHidden}>
			<TooltipProvider delay={0}>
				<SidebarProvider
					defaultOpen
					className={cn(
						"enp-notarioph bg-background relative overflow-x-hidden",
						fullBleedContent && "h-svh max-h-dvh overflow-hidden"
					)}
					style={firmThemeStyle(profile?.firmBranding)}
				>
					<SiteRealtimeClient />
					<Sidebar collapsible="icon" variant="sidebar" className="border-sidebar-border/80">
						<SidebarHeader className="flex h-[3.75rem] shrink-0 flex-row items-center gap-0 px-3 py-0">
							<SidebarBrandLink
								href={"/dashboard" as Route}
								portalLabel={portalLabel}
								brandName={workspaceBranding?.name}
								logoUrl={workspaceBranding?.logoUrl}
							/>
						</SidebarHeader>

						<SidebarContent className="gap-0 px-1 py-2">
							<EnpSidebarNav
								unreadMsgCount={unreadMsgCount}
								consultationsOnly={consultationsOnly}
							/>
						</SidebarContent>

						<SidebarFooter className="border-sidebar-border gap-0 border-t p-2">
							{profile?.role === "enp" && workspaceBranding ? (
								<FirmClientInviteSidebarQr enabled orgName={workspaceBranding.name} />
							) : profile?.role === "enp" ? (
								<EnpClientInviteSidebarQr enabled />
							) : null}
							{user ? <EnpUserMenu user={user} /> : null}
						</SidebarFooter>
						<SidebarRail />
					</Sidebar>

					<SidebarInset
						className={cn("relative min-w-0", fullBleedContent && "min-h-0 flex-1 overflow-hidden")}
					>
						<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 relative sticky top-0 z-30 min-w-0 shrink-0 overflow-x-hidden border-b backdrop-blur">
							<div className="flex h-14 min-w-0 items-center gap-1.5 px-3 sm:gap-2 sm:px-4 md:gap-3">
								<SidebarTrigger className="shrink-0" />
								<div className="min-w-0 flex-1" />
								<div className="flex min-w-0 shrink items-center justify-end gap-1 sm:gap-1.5 md:gap-2">
									<HeaderExpiryWarningIndicator />
									<WhatsNewMenu />
									<NavigationNoticeButton initiallyHidden={phNoticeHidden} />
									<SiteNotificationsMenu />
									<ThemeSwitcher />
									{user ? <SidebarAccountMenu user={user} profile={profile} role="enp" /> : null}
								</div>
							</div>
							<HeaderExpiryWarningStrip />
						</header>

						<main
							className={cn(
								"flex min-w-0 flex-1 flex-col",
								["/transactions/create", "/appointments/create"].includes(pathname)
									? "overflow-x-clip"
									: "overflow-x-hidden",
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
								<EnotarizationPhNotice
									initiallyHidden={phNoticeHidden}
									className={cn("shrink-0", fullBleedContent ? "mx-4 mt-4" : "mb-4")}
								/>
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
		</PageNoticeProvider>
	)
}
