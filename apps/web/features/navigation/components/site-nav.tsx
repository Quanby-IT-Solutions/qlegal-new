"use client"

import * as React from "react"
import type { Route } from "next"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LockIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AnimatePresence, motion } from "motion/react"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import {
	EnotarizationPhNotice,
	PhNoticeHeaderButton,
} from "@/core/components/enotarization-ph-notice"
import { LogoIcon } from "@/core/components/logo"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Separator } from "@/core/components/ui/separator"
import { useThemeTransition } from "@/core/context/theme-provider"
import { cn, getInitials } from "@/core/lib/utils"
import { ClientAppointmentLifecycleNotifier } from "@/features/appointments/components/client-appointment-lifecycle-notifier"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import {
	useAuthProfileMeQuery,
	useSessionBootstrapQuery,
} from "@/features/dashboard/api/dashboard.hooks"
import { EnpCommissionCertificateNoticeDialog } from "@/features/enp-commission-certificate/components/enp-commission-certificate-notice-dialog"
import { GuidedToursProvider } from "@/features/guided-tours/components/guided-tours-provider"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"
import { ClientEnpReassignmentNotifier } from "@/features/navigation/components/client-enp-reassignment-notifier"
import { ClientPendingQuoteCountdown } from "@/features/navigation/components/client-pending-quote-countdown"
import { ClientSidebarShell } from "@/features/navigation/components/client-sidebar-shell"
import { EnpDocumentUploadNotifier } from "@/features/navigation/components/enp-document-upload-notifier"
import { EnpQuotePaidNotifier } from "@/features/navigation/components/enp-quote-paid-notifier"
import { EnpSidebarShell } from "@/features/navigation/components/enp-sidebar-shell"
import { HeaderExpiryWarningIndicator } from "@/features/navigation/components/header-expiry-warnings"
import { PrincipalDocumentApprovedNotifier } from "@/features/navigation/components/principal-document-approved-notifier"
import { SigningLinkSentNotifier } from "@/features/navigation/components/signing-link-sent-notifier"
import { SiteNotificationsMenu } from "@/features/navigation/components/site-notifications-menu"
import { useNavigationLayout } from "@/features/navigation/context/navigation-layout-provider"
import {
	isMeetingSessionPath,
	isMessagesPath,
} from "@/features/navigation/lib/navigation-layout-preference"
import { siteRoleFromUserProfile } from "@/features/navigation/lib/site-role-from-profile"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"
import {
	getNavItemsByRole,
	isNavItemActive,
	navItemDisplayLabel,
	partitionNavItems,
	type NavItem,
	type SiteRole,
} from "@/features/navigation/nav-config"
import {
	accountRoleBadgeLabel,
	isLawyerAccount,
	resolveProfileAccountRoleBadge,
} from "@/features/profile/lib/account-role-badge"
import { profilePathForSiteRole } from "@/features/profile/lib/profile-routes"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { SecretarySidebarShell } from "@/features/secretary/components/secretary-sidebar-shell"
import { WhatsNewMenu } from "@/features/whats-new/components/whats-new-menu"

const GuidedTourLaunchers = dynamic(
	() =>
		import("@/features/guided-tours/components/guided-tour-launchers").then(
			mod => mod.GuidedTourLaunchers
		),
	{ ssr: false }
)

const brandName = (profile?: UserProfile | SessionBootstrap | null) =>
	profile?.firmBranding?.name ?? LANDING_BRAND.name

function SiteBrandMark({
	profile,
	size = 36,
}: {
	profile?: UserProfile | SessionBootstrap | null
	size?: number
}) {
	return (
		<LogoIcon
			size={size >= 36 ? "lg" : "default"}
			src={profile?.firmBranding?.logoUrl}
			alt={`${brandName(profile)} logo`}
			className="pointer-events-none size-9 select-none"
		/>
	)
}

const PlusIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-5", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
	</svg>
)

const SunIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z"
		/>
	</svg>
)

const MoonIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
		/>
	</svg>
)

const LogoutIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
		/>
	</svg>
)

const UserIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
		/>
	</svg>
)

const SettingsIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
		/>
		<circle cx="12" cy="12" r="3" strokeLinecap="round" strokeLinejoin="round" />
	</svg>
)

const ShieldIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
		/>
	</svg>
)

const HelpIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-4", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			strokeLinecap="round"
			strokeLinejoin="round"
			d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
		/>
	</svg>
)

const MenuIcon = ({ className }: { className?: string }) => (
	<svg
		className={cn("size-6", className)}
		fill="none"
		viewBox="0 0 24 24"
		stroke="currentColor"
		strokeWidth="2"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
	</svg>
)

interface SiteNavProps {
	user: { name: string; email: string; image?: string | null } | null
	role: SiteRole | null
	profile?: UserProfile | SessionBootstrap | null
	complianceAuditAccess?: boolean
	phNoticeHidden?: boolean
}

interface QuickAction {
	label: string
	href?: string
}

const mockQuickActions: Record<string, QuickAction[]> = {
	client: [],
	enp: [],
	admin: [
		{ label: "Create System User", href: "/admin/users" },
		{ label: "View System Health", href: "/admin" },
		{ label: "Download Audit Logs", href: "/admin" },
	],
	witness: [{ label: "Join Active Session" }],
}

function DesktopNavLink({
	item,
	isActive,
	unreadMsgCount,
}: {
	item: NavItem
	isActive: boolean
	unreadMsgCount: number
}) {
	return (
		<Link
			href={item.href as Route}
			className={cn(
				"font-poppins relative flex h-14 shrink-0 items-center px-2.5 text-xs font-medium tracking-wide whitespace-nowrap transition-colors duration-200 outline-none xl:px-3 xl:text-[0.8125rem]",
				isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
			)}
		>
			{navItemDisplayLabel(item, true)}
			{item.href === "/qchat" && unreadMsgCount > 0 && (
				<span className="bg-accent shadow-accent/50 absolute -top-0.5 -right-1 flex size-4 items-center justify-center rounded-full text-[0.5625rem] font-bold text-white shadow-sm">
					{unreadMsgCount > 9 ? "9+" : unreadMsgCount}
				</span>
			)}
			{isActive ? (
				<motion.div
					layoutId="qlegal-nav-active-indicator"
					className="from-primary via-accent absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-gradient-to-r to-pink-500"
					transition={{ type: "spring", stiffness: 380, damping: 30 }}
				/>
			) : null}
		</Link>
	)
}

export function SiteNav({
	user,
	role,
	profile: initialProfile,
	complianceAuditAccess: _complianceAuditAccess = false,
	phNoticeHidden = false,
	children,
}: SiteNavProps & { children?: React.ReactNode }) {
	const pathname = usePathname()
	const [mounted, setMounted] = React.useState(false)
	const [actionsOpen, setActionsOpen] = React.useState(false)
	const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

	const { resolvedTheme, setTheme } = useThemeTransition()
	const signOut = useSignOutMutation()
	const conversationsQuery = useConversationsQuery()
	const profileQ = useSessionBootstrapQuery(initialProfile ?? undefined)
	const fullProfileQ = useAuthProfileMeQuery()
	const profile = profileQ.data ?? initialProfile ?? null

	React.useEffect(() => {
		setMounted(true)
	}, [])

	React.useEffect(() => {
		const mq = window.matchMedia("(min-width: 1024px)")
		const closeMobileMenu = () => {
			if (mq.matches) setMobileMenuOpen(false)
		}
		mq.addEventListener("change", closeMobileMenu)
		return () => mq.removeEventListener("change", closeMobileMenu)
	}, [])

	// Prefer live bootstrap over the SSR prop. Never treat a failed/pending bootstrap as
	// "client" — that flips real ENPs into Client Portal. Keep bootstrap timeout short
	// (PERF-5); resolve role via client refetch instead of blocking navigation for 10s+.
	const roleFromBootstrap = siteRoleFromUserProfile(profile?.role)
	const resolvedRole = roleFromBootstrap ?? role
	const activeRole: SiteRole = resolvedRole ?? "client"
	const roleUnresolved =
		!resolvedRole && (profileQ.isPending || profileQ.isFetching || !profileQ.isFetched)
	const bootstrapFailed = !resolvedRole && profileQ.isFetched && !profileQ.isFetching
	const { layout: navigationLayout } = useNavigationLayout()
	const isEnpRole = activeRole === "enp" || activeRole === "attorney_enp"
	const isClientRole = Boolean(resolvedRole) && activeRole === "client"
	const fullBleedContent = isMessagesPath(pathname)
	const accountDeactivated =
		profile !== null && "accountStatus" in profile && profile.accountStatus === "deactivated"

	function wrapGuidedTours(node: React.ReactNode) {
		if (!isClientRole && !isEnpRole) return node

		return (
			<GuidedToursProvider>
				{fullProfileQ.data ? (
					<EnpCommissionCertificateNoticeDialog profile={fullProfileQ.data} />
				) : null}
				<SigningLinkSentNotifier />
				{isEnpRole ? (
					<>
						<EnpDocumentUploadNotifier />
						<EnpQuotePaidNotifier />
					</>
				) : null}
				{isClientRole ? (
					<>
						<ClientEnpReassignmentNotifier />
						<ClientAppointmentLifecycleNotifier />
						<PrincipalDocumentApprovedNotifier />
						<ClientPendingQuoteCountdown />
					</>
				) : null}
				{node}
				<GuidedTourLaunchers role={activeRole} />
			</GuidedToursProvider>
		)
	}

	function wrapClientGuidedTours(node: React.ReactNode) {
		return wrapGuidedTours(node)
	}

	if (accountDeactivated) {
		return (
			<div className="bg-background text-foreground relative flex min-h-dvh flex-col">
				<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
					<div className="border-border bg-muted/50 text-muted-foreground mb-6 flex size-16 items-center justify-center rounded-2xl border">
						<HugeiconsIcon icon={LockIcon} className="size-8" strokeWidth={1.7} aria-hidden />
					</div>
					<h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
						Your account is currently deactivated
					</h1>
					<p className="text-muted-foreground mt-3 max-w-md text-sm leading-6">
						You cannot access your Notario account while it is deactivated. Contact support if you
						believe this was unexpected or need help restoring access.
					</p>
					<a
						href={SUPPORT_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="bg-primary text-primary-foreground hover:bg-primary/90 mt-6 inline-flex h-10 items-center justify-center rounded-md px-5 text-sm font-medium transition-colors"
					>
						Contact support
					</a>
				</main>
			</div>
		)
	}

	if (isMeetingSessionPath(pathname)) {
		return (
			<div className="bg-background text-foreground relative flex min-h-dvh flex-col">
				<SiteRealtimeClient />
				{isClientRole || isEnpRole ? <SigningLinkSentNotifier /> : null}
				{isEnpRole ? (
					<>
						<EnpDocumentUploadNotifier />
						<EnpQuotePaidNotifier />
					</>
				) : null}
				{isClientRole ? (
					<>
						<ClientEnpReassignmentNotifier />
						<ClientAppointmentLifecycleNotifier />
						<PrincipalDocumentApprovedNotifier />
						<ClientPendingQuoteCountdown />
					</>
				) : null}
				<main className="flex flex-1 flex-col">{children}</main>
			</div>
		)
	}

	if (roleUnresolved || bootstrapFailed) {
		return (
			<div className="bg-background text-foreground relative flex min-h-dvh flex-col">
				<SiteRealtimeClient />
				<main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
					{bootstrapFailed ? (
						<>
							<p className="text-foreground text-sm font-medium">
								We could not load your account role
							</p>
							<p className="text-muted-foreground max-w-sm text-sm">
								The profile service timed out or was unreachable. Refreshing usually fixes this — we
								will not assume you are a client.
							</p>
							<button
								type="button"
								className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-md px-4 py-2 text-sm font-medium"
								onClick={() => void profileQ.refetch()}
							>
								Try again
							</button>
						</>
					) : (
						<>
							<div
								className="border-muted-foreground/30 border-t-primary size-8 animate-spin rounded-full border-2"
								aria-hidden
							/>
							<p className="text-muted-foreground text-sm">Loading your workspace…</p>
						</>
					)}
				</main>
			</div>
		)
	}

	if (isEnpRole && navigationLayout === "sidebar") {
		return wrapGuidedTours(
			<EnpSidebarShell user={user} profile={profile} phNoticeHidden={phNoticeHidden}>
				{children}
			</EnpSidebarShell>
		)
	}

	if (isClientRole && navigationLayout === "sidebar") {
		return wrapClientGuidedTours(
			<ClientSidebarShell user={user} profile={profile} phNoticeHidden={phNoticeHidden}>
				{children}
			</ClientSidebarShell>
		)
	}

	if (activeRole === "secretary" && navigationLayout === "sidebar" && user) {
		return (
			<SecretarySidebarShell user={user} profile={profile}>
				{children}
			</SecretarySidebarShell>
		)
	}

	const baseNavItems = getNavItemsByRole(activeRole)
	const visibleNavItems = baseNavItems
	const { primary: primaryNavItems, overflow: overflowNavItems } =
		partitionNavItems(visibleNavItems)
	const overflowActive = overflowNavItems.some(item =>
		isNavItemActive(pathname, item.href, item.activeMatch)
	)

	const convs = conversationsQuery.data as Conversation[] | undefined
	const unreadMsgCount = convs?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0

	const activeQuickActions = (mockQuickActions[activeRole] || mockQuickActions.client) ?? []
	const accountName = profile?.name ?? user?.name ?? "Account"
	const accountEmail = profile?.email ?? user?.email ?? ""
	const accountImage = profile?.avatarUrl ?? user?.image ?? null
	const isKycVerified = profile?.identityStatus === "verified"
	const kycStatusLabel = isKycVerified ? "KYC verified" : "KYC not verified"
	const isCertifiedEnp = resolveProfileAccountRoleBadge(profile ?? { role: activeRole }) === "enp"
	const isLawyer = isLawyerAccount(profile)
	const accountBadge = resolveProfileAccountRoleBadge(profile ?? { role: activeRole })

	const getRoleGradientPill = (userRole: SiteRole, badge: string) => {
		switch (badge) {
			case "lawyer":
				return "from-amber-600 to-orange-500 shadow-amber-500/10 text-white font-medium"
			case "enp":
				return "from-primary to-accent shadow-purple-500/10 text-white font-medium"
			case "client":
				return "from-pink-500 to-rose-400 shadow-pink-500/10 text-white font-medium"
			default:
				if (userRole === "admin") return "bg-primary shadow-purple-950/20 text-white font-medium"
				return "from-pink-500 to-rose-400 text-white"
		}
	}

	const getRoleDisplay = (
		userRole: SiteRole,
		badge: ReturnType<typeof resolveProfileAccountRoleBadge>
	) => {
		if (userRole === "admin" || userRole === "super_admin") return "Admin"
		if (userRole === "witness") return "Witness"
		return accountRoleBadgeLabel(badge)
	}

	const accountLinks = [
		{
			href: profilePathForSiteRole(activeRole),
			icon: <UserIcon />,
			label: "My Profile",
		},
		{
			href: "/settings" as Route,
			icon: <SettingsIcon />,
			label: "Settings",
		},
		{
			href: profilePathForSiteRole(activeRole, { focus: "kyc" }),
			icon: <ShieldIcon />,
			label: "Compliance & Privacy",
		},
	]

	return wrapClientGuidedTours(
		<div className="bg-background text-foreground relative flex min-h-screen flex-col transition-colors duration-300">
			<SiteRealtimeClient />
			{/* Fixed Premium Header */}
			<header className="border-border bg-background/85 sticky top-0 z-50 w-full border-b backdrop-blur-md">
				<div className="mx-auto flex h-14 max-w-7xl items-stretch justify-between gap-3 px-4 sm:px-6 lg:px-8">
					{/* Left Section: Logo & Brand Wordmark */}
					<Link
						href="/dashboard"
						className="group flex shrink-0 items-center gap-2.5 self-center focus-visible:outline-none"
					>
						<motion.div
							whileHover={{ scale: 1.05 }}
							whileTap={{ scale: 0.95 }}
							className="relative flex items-center justify-center"
						>
							<SiteBrandMark profile={profile} />
						</motion.div>
						<span className="from-foreground via-foreground to-muted-foreground hidden bg-gradient-to-r bg-clip-text text-base font-bold tracking-tight text-transparent transition-opacity group-hover:opacity-90 sm:inline">
							{brandName(profile)}
						</span>
					</Link>

					{/* Center Section: Primary Navigation Links (Desktop) */}
					<nav
						className="relative hidden min-w-0 flex-1 items-stretch justify-center lg:flex"
						aria-label="Primary"
					>
						<div className="flex items-stretch">
							{primaryNavItems.map(item => (
								<DesktopNavLink
									key={item.href}
									item={item}
									isActive={isNavItemActive(pathname, item.href, item.activeMatch)}
									unreadMsgCount={unreadMsgCount}
								/>
							))}
							{overflowNavItems.length > 0 ? (
								<DropdownMenu>
									<DropdownMenuTrigger
										className={cn(
											"font-poppins relative flex h-14 shrink-0 items-center gap-1 px-2.5 text-xs font-medium tracking-wide whitespace-nowrap transition-colors duration-200 outline-none xl:px-3 xl:text-[0.8125rem]",
											overflowActive
												? "text-foreground"
												: "text-muted-foreground hover:text-foreground"
										)}
									>
										More
										<svg
											className="size-3.5 opacity-70"
											fill="none"
											viewBox="0 0 24 24"
											stroke="currentColor"
											strokeWidth="2"
											aria-hidden
										>
											<path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
										</svg>
										{overflowActive ? (
											<motion.div
												layoutId="qlegal-nav-active-indicator"
												className="from-primary via-accent absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-gradient-to-r to-pink-500"
												transition={{ type: "spring", stiffness: 380, damping: 30 }}
											/>
										) : null}
									</DropdownMenuTrigger>
									<DropdownMenuContent align="center" className="min-w-44">
										{overflowNavItems.map(item => {
											const isActive = isNavItemActive(pathname, item.href, item.activeMatch)
											return (
												<DropdownMenuItem
													key={item.href}
													render={
														<Link
															href={item.href as Route}
															className={cn(
																"font-poppins w-full",
																isActive && "text-foreground font-semibold"
															)}
														/>
													}
												>
													{item.label}
												</DropdownMenuItem>
											)
										})}
									</DropdownMenuContent>
								</DropdownMenu>
							) : null}
						</div>
					</nav>

					{/* Right Section: Controls & Profile */}
					<div className="flex shrink-0 items-center gap-2 self-center sm:gap-3">
						{activeQuickActions.length > 0 ? (
							<div className="relative">
								<motion.button
									whileHover={{ scale: 1.05 }}
									whileTap={{ scale: 0.95 }}
									onClick={() => {
										setActionsOpen(!actionsOpen)
									}}
									className={cn(
										"border-border text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-full border transition-all duration-200",
										actionsOpen && "bg-muted text-foreground border-accent"
									)}
									aria-label="Quick Actions"
								>
									<PlusIcon
										className={cn("transition-transform duration-200", actionsOpen && "rotate-45")}
									/>
								</motion.button>
								<AnimatePresence>
									{actionsOpen && (
										<motion.div
											initial={{ opacity: 0, y: 10, scale: 0.95 }}
											animate={{ opacity: 1, y: 0, scale: 1 }}
											exit={{ opacity: 0, y: 10, scale: 0.95 }}
											transition={{ duration: 0.15 }}
											className="border-border bg-card absolute right-0 mt-2 w-52 rounded-xl border p-2.5 shadow-xl shadow-purple-950/20"
										>
											<div className="text-muted-foreground px-2.5 pb-2 text-[0.625rem] font-bold tracking-wider uppercase">
												Quick Actions
											</div>
											<div className="space-y-1">
												{activeQuickActions.map((action, i) =>
													action.href ? (
														<Link
															key={i}
															href={action.href as Route}
															onClick={() => setActionsOpen(false)}
															className="font-poppins text-foreground hover:bg-muted block w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors"
														>
															{action.label}
														</Link>
													) : (
														<button
															key={i}
															onClick={() => setActionsOpen(false)}
															className="font-poppins text-foreground hover:bg-muted w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors"
														>
															{action.label}
														</button>
													)
												)}
											</div>
										</motion.div>
									)}
								</AnimatePresence>
							</div>
						) : null}

						{/* Notifications Bell */}
						<HeaderExpiryWarningIndicator />
						<WhatsNewMenu triggerClassName="rounded-full border border-border" />
						{(isClientRole || isEnpRole) && pathname !== "/transactions/create" ? (
							<PhNoticeHeaderButton initiallyHidden={phNoticeHidden} />
						) : null}
						<SiteNotificationsMenu triggerClassName="rounded-full border border-border" />

						{/* Custom Pill-Switch Dark Mode Toggle */}
						<div className="relative">
							{mounted && (
								<div
									onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
									className="bg-muted border-border relative flex h-7 w-12 cursor-pointer items-center rounded-full border p-0.5 transition-all duration-300"
								>
									<motion.div
										layout
										className="bg-card border-border z-10 flex size-5.5 items-center justify-center rounded-full border shadow-md"
										transition={{ type: "spring", stiffness: 500, damping: 30 }}
										style={{
											marginLeft: resolvedTheme === "dark" ? "auto" : "0px",
										}}
									>
										{resolvedTheme === "dark" ? (
											<MoonIcon className="text-accent size-3" />
										) : (
											<SunIcon className="size-3 text-amber-500" />
										)}
									</motion.div>
								</div>
							)}
						</div>

						{mounted && user ? (
							isCertifiedEnp ? (
								<Badge
									variant="outline"
									className="border-primary/30 text-primary hidden h-8 px-3 text-xs font-semibold sm:inline-flex"
								>
									ENP Certified
								</Badge>
							) : isLawyer ? (
								<Badge
									variant="outline"
									className="hidden h-8 border-amber-600/40 px-3 text-xs font-semibold text-amber-800 sm:inline-flex dark:text-amber-300"
								>
									Lawyer
								</Badge>
							) : isClientRole ? (
								<ApplyAsEnpButton profile={profile} />
							) : null
						) : null}

						{/* User Avatar & Account Dialog */}
						<div className="relative">
							{mounted && user && (
								<Dialog>
									<DialogTrigger
										render={
											<motion.button
												whileHover={{ scale: 1.05 }}
												whileTap={{ scale: 0.95 }}
												onClick={() => setActionsOpen(false)}
												className="border-border hover:border-accent relative flex items-center justify-center rounded-full border p-0.5 transition-colors outline-none"
												aria-label="Open account menu"
											/>
										}
									>
										<Avatar size="sm" className="border-border size-[34px] border">
											{accountImage && <AvatarImage src={accountImage} alt={accountName} />}
											<AvatarFallback className="from-primary to-accent font-poppins bg-gradient-to-tr text-xs font-semibold text-white">
												{getInitials(accountName)}
											</AvatarFallback>
										</Avatar>
									</DialogTrigger>
									<DialogContent className="gap-0 p-0 sm:max-w-md">
										<DialogHeader className="px-5 pt-5 pb-4">
											<DialogTitle>Account</DialogTitle>
											<DialogDescription>
												Review your account status and manage profile preferences.
											</DialogDescription>
										</DialogHeader>
										<div className="px-5 pb-5">
											<div className="border-border/70 bg-muted/30 flex items-start gap-3 rounded-lg border p-3">
												<Avatar className="border-border size-12 border">
													{accountImage && <AvatarImage src={accountImage} alt={accountName} />}
													<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-white">
														{getInitials(accountName)}
													</AvatarFallback>
												</Avatar>
												<div className="min-w-0 flex-1">
													<p className="font-poppins text-foreground truncate text-sm font-semibold">
														{accountName}
													</p>
													<p className="text-muted-foreground truncate text-xs">{accountEmail}</p>
													<div className="mt-2 flex flex-wrap gap-1.5">
														<Badge
															className={cn(
																"bg-gradient-to-tr text-[0.625rem] font-semibold tracking-wide text-white uppercase shadow-sm",
																getRoleGradientPill(activeRole, accountBadge)
															)}
														>
															{getRoleDisplay(activeRole, accountBadge)}
														</Badge>
														<Badge
															variant={isKycVerified ? "secondary" : "outline"}
															className={cn(
																"text-[0.625rem] font-semibold",
																isKycVerified
																	? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
																	: "text-muted-foreground"
															)}
														>
															{kycStatusLabel}
														</Badge>
													</div>
												</div>
											</div>

											<div className="mt-4 space-y-1">
												{accountLinks.map(item => (
													<Link
														key={item.label}
														href={item.href}
														className="text-muted-foreground hover:text-foreground hover:bg-muted flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors"
													>
														{item.icon}
														{item.label}
													</Link>
												))}
												<a
													href={SUPPORT_URL}
													target="_blank"
													rel="noopener noreferrer"
													className="text-muted-foreground hover:text-foreground hover:bg-muted flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors"
												>
													<HelpIcon />
													Help & Support
												</a>
											</div>

											<Separator className="my-3" />

											<Button
												type="button"
												variant="destructive"
												className="w-full justify-start gap-3"
												onClick={() => signOut.mutate()}
												disabled={signOut.isPending}
											>
												<LogoutIcon />
												{signOut.isPending ? "Signing out..." : "Sign out"}
											</Button>
										</div>
									</DialogContent>
								</Dialog>
							)}
						</div>

						{/* Mobile Hamburger Button */}
						<motion.button
							whileHover={{ scale: 1.05 }}
							whileTap={{ scale: 0.95 }}
							onClick={() => setMobileMenuOpen(true)}
							className="border-border text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-full border transition-colors lg:hidden"
							aria-label="Open Navigation Menu"
						>
							<MenuIcon />
						</motion.button>
					</div>
				</div>
			</header>

			{/* Full Screen Mobile Overlay Menu */}
			<AnimatePresence>
				{mobileMenuOpen && (
					<motion.div
						initial={{ opacity: 0, y: -20 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -20 }}
						transition={{ duration: 0.25 }}
						className="bg-background fixed inset-0 z-50 flex flex-col p-6 lg:hidden"
					>
						<div className="border-border/60 flex items-center justify-between border-b pb-6">
							<Link
								href="/dashboard"
								className="flex items-center gap-3"
								onClick={() => setMobileMenuOpen(false)}
							>
								<SiteBrandMark profile={profile} />
								<span className="text-lg font-bold tracking-tight">{brandName(profile)}</span>
							</Link>
							<button
								onClick={() => setMobileMenuOpen(false)}
								className="border-border text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-full border"
								aria-label="Close Navigation Menu"
							>
								<svg
									className="size-5"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
									strokeWidth="2"
								>
									<path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
								</svg>
							</button>
						</div>

						<nav className="flex flex-col gap-1 py-8">
							{primaryNavItems.map(item => (
								<Link
									key={item.href}
									href={item.href as Route}
									onClick={() => setMobileMenuOpen(false)}
									className={cn(
										"font-poppins rounded-lg px-2 py-2.5 text-xl font-medium transition-colors",
										isNavItemActive(pathname, item.href, item.activeMatch)
											? "bg-muted text-foreground"
											: "text-muted-foreground hover:text-foreground"
									)}
								>
									{item.label}
								</Link>
							))}
							{overflowNavItems.length > 0 ? (
								<>
									<p className="text-muted-foreground mt-4 px-2 text-[0.6875rem] font-semibold tracking-wider uppercase">
										More
									</p>
									{overflowNavItems.map(item => (
										<Link
											key={item.href}
											href={item.href as Route}
											onClick={() => setMobileMenuOpen(false)}
											className={cn(
												"font-poppins rounded-lg px-2 py-2.5 text-lg font-medium transition-colors",
												isNavItemActive(pathname, item.href, item.activeMatch)
													? "bg-muted text-foreground"
													: "text-muted-foreground hover:text-foreground"
											)}
										>
											{item.label}
										</Link>
									))}
								</>
							) : null}
						</nav>

						<div className="border-border/60 mt-auto border-t pt-6">
							{user && (
								<div className="flex items-center gap-3">
									<Avatar className="border-border size-11 border">
										{user.image && <AvatarImage src={user.image} alt={user.name} />}
										<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-white">
											{getInitials(user.name)}
										</AvatarFallback>
									</Avatar>
									<div>
										<p className="font-poppins text-sm font-semibold">{user.name}</p>
										<p className="text-muted-foreground text-xs">{user.email}</p>
									</div>
								</div>
							)}
							<div className="mt-6 flex gap-3">
								<button
									onClick={() => {
										setMobileMenuOpen(false)
										signOut.mutate()
									}}
									className="text-destructive flex-1 rounded-xl bg-red-500/10 py-3 text-center text-sm font-semibold transition-all hover:bg-red-500/20"
								>
									Sign out
								</button>
							</div>
						</div>
					</motion.div>
				)}
			</AnimatePresence>

			{/* Faint ambient decorative layers to honor Philippine SC ENF Gravitas */}
			<div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
				{/* Drifting Q monogram SVG at 3-5% opacity */}
				<motion.div
					className="text-primary/3 absolute -top-32 -right-32 size-[500px] opacity-5 sm:size-[800px]"
					animate={{
						rotate: 360,
						x: [0, 20, -20, 0],
						y: [0, -20, 20, 0],
					}}
					transition={{
						rotate: { duration: 120, repeat: Infinity, ease: "linear" },
						x: { duration: 15, repeat: Infinity, ease: "easeInOut" },
						y: { duration: 15, repeat: Infinity, ease: "easeInOut" },
					}}
				>
					<svg viewBox="0 0 200 200" fill="currentColor" className="size-full">
						<path d="M100 20C55.8 20 20 55.8 20 100c0 19.3 6.8 37 18.2 50.8l-15.6 27c-1.5 2.6.4 5.8 3.4 5.8h24.2l12.4-21.5c11.4 5.1 24.1 7.9 37.4 7.9 44.2 0 80-35.8 80-80S144.2 20 100 20zm0 135c-30.4 0-55-24.6-55-55s24.6-55 55-55 55 24.6 55 55-24.6 55-55 55z" />
					</svg>
				</motion.div>

				{/* Glowing ambient orb with low opacity */}
				<motion.div
					className="from-primary/8 via-accent/5 absolute -bottom-48 -left-48 size-[600px] rounded-full bg-gradient-to-tr to-transparent blur-3xl"
					animate={{
						x: [0, 40, -40, 0],
						y: [0, -40, 40, 0],
					}}
					transition={{
						duration: 25,
						repeat: Infinity,
						ease: "easeInOut",
					}}
				/>
			</div>

			{/* Main Content Area — avoid AnimatePresence mode="wait" (blocks Next.js route transitions) */}
			<main className={cn("flex flex-1 flex-col", fullBleedContent && "min-h-0 overflow-hidden")}>
				<div
					className={cn(
						fullBleedContent
							? "flex min-h-0 flex-1 flex-col overflow-hidden"
							: "mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
					)}
				>
					{isClientRole || isEnpRole ? (
						<EnotarizationPhNotice
							initiallyHidden={phNoticeHidden}
							className={cn("shrink-0", fullBleedContent ? "mx-4 mt-4" : "mb-4")}
						/>
					) : null}
					<motion.div
						key={pathname}
						initial={{ opacity: 0, y: 6 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ duration: 0.15, ease: "easeOut" }}
						className={cn(
							fullBleedContent ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "space-y-8"
						)}
					>
						{children}
					</motion.div>
				</div>
			</main>
		</div>
	)
}
