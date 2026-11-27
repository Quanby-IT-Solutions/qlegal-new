"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	Coupon01FreeIcons,
	HelpCircleFreeIcons,
	Logout01FreeIcons,
	Settings01FreeIcons,
	Shield01FreeIcons,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import {
	useSessionBootstrapQuery,
	useSwitchWorkspaceMutation,
} from "@/features/dashboard/api/dashboard.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	ENP_APPLY_COMING_SOON_MESSAGE,
	ENP_APPLY_TEMPORARILY_DISABLED,
} from "@/features/navigation/components/apply-as-enp-button"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"
import type { SiteRole } from "@/features/navigation/nav-config"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import {
	accountRoleBadgeLabel,
	isLawyerAccount,
	resolveProfileAccountRoleBadge,
} from "@/features/profile/lib/account-role-badge"
import { profilePathForSiteRole } from "@/features/profile/lib/profile-routes"
import { RedeemVoucherDialog } from "@/features/vouchers/components/redeem-voucher-dialog"

interface SidebarAccountMenuProps {
	user: { name: string; email: string; image?: string | null }
	profile?: UserProfile | SessionBootstrap | null
	role: Extract<SiteRole, "client" | "enp" | "attorney_enp">
}

function homePathForRole(role: SidebarAccountMenuProps["role"]): Route {
	if (role === "client") return "/document-reviews" as Route
	return "/appointments" as Route
}

const accountMenuItemClass =
	"hover:!bg-primary hover:!text-primary-foreground focus:!bg-primary focus:!text-primary-foreground data-highlighted:!bg-primary data-highlighted:!text-primary-foreground hover:[&_svg]:!text-primary-foreground focus:[&_svg]:!text-primary-foreground data-highlighted:[&_svg]:!text-primary-foreground dark:hover:!bg-accent dark:hover:!text-accent-foreground dark:focus:!bg-accent dark:focus:!text-accent-foreground dark:data-highlighted:!bg-accent dark:data-highlighted:!text-accent-foreground dark:hover:[&_svg]:!text-accent-foreground dark:focus:[&_svg]:!text-accent-foreground dark:data-highlighted:[&_svg]:!text-accent-foreground"

export function SidebarAccountMenu({
	user,
	profile: initialProfile,
	role,
}: SidebarAccountMenuProps) {
	const signOut = useSignOutMutation()
	const router = useRouter()
	const queryClient = useQueryClient()
	const bootstrap = useBootstrapRoleMutation()
	const switchWorkspace = useSwitchWorkspaceMutation()
	const [kycGateOpen, setKycGateOpen] = React.useState(false)
	const [voucherOpen, setVoucherOpen] = React.useState(false)
	const profileQ = useSessionBootstrapQuery(initialProfile ?? undefined)
	const profile = profileQ.data ?? initialProfile ?? null
	const accountName = profile?.name ?? user.name
	const accountEmail = profile?.email ?? user.email
	const accountImage = profile?.avatarUrl ?? user.image ?? null
	const isKycVerified = profile?.identityStatus === "verified"
	const profileSaysEnp = profile?.role === "enp"
	const isEnp = profileSaysEnp || role === "enp" || role === "attorney_enp"
	const isLawyer = isLawyerAccount(profile)
	// Certified ENP chrome — never show "Apply as ENP" when the live profile is already ENP.
	const showEnpCertified = isEnp && !isLawyer
	const accountBadge = resolveProfileAccountRoleBadge(profile ?? { role: isEnp ? "enp" : role })
	const accountBadgeLabel = accountRoleBadgeLabel(accountBadge)
	const activeContext = profile?.activeContext ?? "personal"
	const availableFirm = profile?.availableContexts?.firm ?? null
	const showWorkspaceSwitcher = Boolean(availableFirm)

	const enpSetupInProgress = Boolean(profile?.hasEnpProfile && shouldRedirectToOnboarding(profile))
	const hideApplyAsEnp =
		role === "client" || isEnp || (Boolean(profile?.hasEnpProfile) && !enpSetupInProgress)

	const continueEnpOnboarding = React.useCallback(() => {
		const run = enpSetupInProgress ? Promise.resolve() : bootstrap.mutateAsync({ role: "enp" })
		void run
			.then(() => router.push("/onboarding"))
			.catch(e => {
				const msg =
					e && typeof e === "object" && "message" in e && typeof e.message === "string"
						? e.message
						: "Could not start ENP setup. Try again."
				toast.error(msg)
			})
	}, [bootstrap, enpSetupInProgress, router])

	const startEnpOnboarding = () => {
		if (ENP_APPLY_TEMPORARILY_DISABLED) {
			toast.message("Coming soon", { description: ENP_APPLY_COMING_SOON_MESSAGE })
			return
		}
		if (!enpSetupInProgress && profile && !isProfileKycVerified(profile.identityStatus)) {
			setKycGateOpen(true)
			return
		}
		continueEnpOnboarding()
	}

	const onSwitchWorkspace = (context: "personal" | "firm") => {
		if (context === activeContext || switchWorkspace.isPending) return
		void switchWorkspace
			.mutateAsync({ context })
			.then(async () => {
				await queryClient.invalidateQueries()
				router.push(homePathForRole(role))
				router.refresh()
				toast.success(
					context === "firm"
						? `Switched to ${availableFirm?.name ?? "firm"} workspace`
						: "Switched to Personal workspace"
				)
			})
			.catch(e => {
				const msg =
					e && typeof e === "object" && "message" in e && typeof e.message === "string"
						? e.message
						: "Could not switch workspace"
				toast.error(msg)
			})
	}

	const accountLinks = [
		{
			href: profilePathForSiteRole(role),
			icon: UserCircleFreeIcons,
			label: "My Profile",
		},
		{
			href: "/settings" as Route,
			icon: Settings01FreeIcons,
			label: "Settings",
		},
		{
			href: profilePathForSiteRole(role, { focus: "kyc" }),
			icon: Shield01FreeIcons,
			label: "Compliance & Privacy",
		},
	]

	return (
		<>
			<div className="flex shrink-0 items-center gap-2">
				{showEnpCertified ? (
					<Badge
						variant="outline"
						className="border-primary/30 text-primary hidden h-8 px-3 text-xs font-semibold lg:inline-flex"
					>
						ENP Certified
					</Badge>
				) : isLawyer ? (
					<Badge
						variant="outline"
						className="hidden h-8 border-amber-600/40 px-3 text-xs font-semibold text-amber-800 lg:inline-flex dark:text-amber-300"
					>
						Lawyer
					</Badge>
				) : hideApplyAsEnp ? null : (
					<Tooltip>
						<TooltipTrigger
							render={
								<button
									type="button"
									id={tourAnchors.enpApplyBtn}
									onClick={startEnpOnboarding}
									disabled={ENP_APPLY_TEMPORARILY_DISABLED || bootstrap.isPending}
									className={cn(
										buttonVariants({ size: "sm" }),
										"hidden h-8 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-60 lg:inline-flex"
									)}
								/>
							}
						>
							{bootstrap.isPending
								? "Starting…"
								: enpSetupInProgress
									? "Continue ENP setup"
									: "Apply as ENP"}
						</TooltipTrigger>
						<TooltipContent
							side="bottom"
							align="end"
							className="max-w-64 flex-col items-start gap-1 p-3"
						>
							{ENP_APPLY_TEMPORARILY_DISABLED ? (
								<>
									<p className="font-semibold">Coming soon</p>
									<p className="text-background/80 leading-relaxed">
										{ENP_APPLY_COMING_SOON_MESSAGE}
									</p>
								</>
							) : (
								<>
									<p className="font-semibold">Apply as ENP</p>
									<p className="text-background/80 leading-relaxed">
										Offer notarization, manage appointments, and registry listing after
										certification.
									</p>
								</>
							)}
						</TooltipContent>
					</Tooltip>
				)}

				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<Button
								type="button"
								variant="outline"
								size="icon-lg"
								className="rounded-full p-0"
								aria-label="Open account menu"
							/>
						}
					>
						<Avatar className="size-8">
							{accountImage ? <AvatarImage src={accountImage} alt={accountName} /> : null}
							<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-xs font-semibold text-white">
								{getInitials(accountName)}
							</AvatarFallback>
						</Avatar>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-1rem))]">
						<div className="px-2 py-2.5">
							<div className="flex items-start gap-3">
								<Avatar className="border-border size-11 border">
									{accountImage ? <AvatarImage src={accountImage} alt={accountName} /> : null}
									<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-white">
										{getInitials(accountName)}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-semibold">{accountName}</p>
									<p className="text-muted-foreground truncate text-xs">{accountEmail}</p>
									<div className="mt-2 flex flex-wrap gap-1.5">
										<Badge className="bg-primary text-primary-foreground text-[0.625rem] font-semibold uppercase tracking-wide">
											{accountBadgeLabel}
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
											{isKycVerified ? "KYC verified" : "KYC not verified"}
										</Badge>
										{showWorkspaceSwitcher ? (
											<Badge
												variant="outline"
												className="text-muted-foreground text-[0.625rem] font-semibold"
											>
												{activeContext === "firm" ? (availableFirm?.name ?? "Firm") : "Personal"}
											</Badge>
										) : null}
									</div>
								</div>
							</div>
						</div>
						{showWorkspaceSwitcher ? (
							<>
								<DropdownMenuSeparator />
								<div className="text-muted-foreground px-2 py-1.5 text-[0.625rem] font-semibold uppercase tracking-wide">
									Workspace
								</div>
								<DropdownMenuItem
									className={accountMenuItemClass}
									disabled={switchWorkspace.isPending || activeContext === "personal"}
									onClick={() => onSwitchWorkspace("personal")}
								>
									Personal
									{activeContext === "personal" ? (
										<span className="text-muted-foreground ml-auto text-[0.625rem]">Active</span>
									) : null}
								</DropdownMenuItem>
								<DropdownMenuItem
									className={accountMenuItemClass}
									disabled={switchWorkspace.isPending || activeContext === "firm"}
									onClick={() => onSwitchWorkspace("firm")}
								>
									<span className="truncate">{availableFirm?.name ?? "Firm"}</span>
									{activeContext === "firm" ? (
										<span className="text-muted-foreground ml-auto text-[0.625rem]">Active</span>
									) : null}
								</DropdownMenuItem>
							</>
						) : null}
						<DropdownMenuSeparator />
						{accountLinks.map(item => (
							<DropdownMenuItem
								key={item.label}
								className={accountMenuItemClass}
								render={<Link href={item.href} className="gap-2" />}
							>
								<HugeiconsIcon icon={item.icon} className="size-4" strokeWidth={2} />
								{item.label}
							</DropdownMenuItem>
						))}
						<DropdownMenuItem
							className={accountMenuItemClass}
							render={
								<a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="gap-2" />
							}
						>
							<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
							Help & Support
						</DropdownMenuItem>
						{isEnp ? (
							<DropdownMenuItem
								className={cn(accountMenuItemClass, "gap-2")}
								onClick={() => setVoucherOpen(true)}
							>
								<HugeiconsIcon icon={Coupon01FreeIcons} className="size-4" strokeWidth={2} />
								Voucher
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
			</div>
			{profile && kycGateOpen ? (
				<ProfileKycRequiredDialog
					open={kycGateOpen}
					onOpenChange={setKycGateOpen}
					profile={profile}
					context="applyEnp"
					onVerified={continueEnpOnboarding}
				/>
			) : null}
			{isEnp ? <RedeemVoucherDialog open={voucherOpen} onOpenChange={setVoucherOpen} /> : null}
		</>
	)
}
