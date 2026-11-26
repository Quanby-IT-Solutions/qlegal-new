"use client"

import type { ReactNode } from "react"
import {
	Calendar03Icon,
	Mail01Icon,
	ShieldUserIcon,
	SmartPhone01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { IdentityStatus, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import { ProfileSectionTabs } from "@/features/profile/components/profile-section-tabs"
import type { ProfileTabId } from "@/features/profile/lib/profile-tabs"

import { ProfileAvatarUploader } from "./profile-avatar-uploader"

const IDENTITY_TILE: Record<IdentityStatus, { label: string; tone: string }> = {
	verified: { label: "Verified", tone: "text-emerald-700 dark:text-emerald-300" },
	pending: { label: "Pending review", tone: "text-amber-700 dark:text-amber-300" },
	unverified: { label: "Not verified", tone: "text-muted-foreground" },
	rejected: { label: "Rejected", tone: "text-destructive" },
	expired: { label: "Expired", tone: "text-destructive" },
}

function formatMemberSince(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return "—"
	return date.toLocaleDateString("en-PH", { month: "short", year: "numeric" })
}

function SummaryTile({
	icon,
	label,
	value,
	valueClassName,
	href,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	label: string
	value: string
	valueClassName?: string
	href?: string
}): ReactNode {
	const body = (
		<>
			<span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
				<HugeiconsIcon icon={icon} strokeWidth={1.8} className="size-4.5" />
			</span>
			<span className="min-w-0">
				<span className="text-muted-foreground block text-xs font-medium">{label}</span>
				<span
					className={cn(
						"block truncate text-sm font-semibold [overflow-wrap:anywhere]",
						valueClassName
					)}
				>
					{value}
				</span>
			</span>
		</>
	)
	const tileClassName =
		"bg-background/70 border-border/70 flex min-w-0 items-center gap-3 rounded-xl border px-3.5 py-3 backdrop-blur-sm"

	if (href) {
		return (
			<a
				href={href}
				className={cn(
					tileClassName,
					"hover:border-primary/40 focus-visible:ring-ring transition-colors outline-none focus-visible:ring-2"
				)}
			>
				{body}
			</a>
		)
	}
	return <div className={tileClassName}>{body}</div>
}

/**
 * Client (principal) profile layout — hero with photo and at-a-glance status,
 * then tabbed details and verification.
 */
export function PrincipalProfileBento({
	profile,
	roleLabel,
	organizationName,
	personalInformationCard,
	identityCard,
	accountTypeCard,
	walletCard,
	signatureCard,
	sectionTabs,
	sectionTab,
	onSectionTabChange,
}: {
	profile: UserProfile
	roleLabel: string
	organizationName: string | null
	personalInformationCard: ReactNode
	identityCard?: ReactNode
	accountTypeCard: ReactNode
	walletCard?: ReactNode
	/** Saved notarization signature for this client or principal. */
	signatureCard?: ReactNode
	sectionTabs: readonly ProfileTabId[]
	sectionTab: ProfileTabId
	onSectionTabChange: (tab: ProfileTabId) => void
}) {
	const identity = IDENTITY_TILE[profile.identityStatus]

	return (
		<div className="flex flex-col gap-6">
			<header className="border-border/60 from-primary/[0.06] via-background to-background relative overflow-hidden rounded-2xl border bg-gradient-to-br px-5 py-6 sm:px-7 sm:py-7">
				<div
					className="pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-[0.07]"
					aria-hidden
					style={{
						backgroundImage:
							"radial-gradient(circle at 30% 40%, var(--primary) 0.9px, transparent 1px)",
						backgroundSize: "18px 18px",
					}}
				/>
				<div className="relative flex flex-col gap-6">
					<div className="flex min-w-0 flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
						<ProfileAvatarUploader
							name={profile.name}
							avatarUrl={profile.avatarUrl}
							className="size-28 text-3xl md:size-32 md:text-4xl"
						/>
						<div className="min-w-0 space-y-3">
							<div className="min-w-0">
								<p className="text-primary text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
									Your profile
								</p>
								<h2 className="font-poppins text-foreground mt-1 text-2xl font-semibold [overflow-wrap:anywhere] md:text-3xl">
									{profile.name}
								</h2>
								<p className="text-muted-foreground mt-1 text-sm">
									Click your photo to change it. PNG, JPG, or WEBP up to 5MB.
								</p>
							</div>
							<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
								<Badge variant="secondary" className="h-7 px-3 text-sm font-semibold">
									{roleLabel}
								</Badge>
								{organizationName ? (
									<Badge variant="outline" className="h-7 px-3 text-sm font-medium">
										{organizationName}
									</Badge>
								) : null}
							</div>
						</div>
					</div>

					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						<SummaryTile icon={Mail01Icon} label="Email" value={profile.email} />
						<SummaryTile
							icon={SmartPhone01Icon}
							label="Phone"
							value={profile.phone?.trim() || "Not set"}
							valueClassName={profile.phone?.trim() ? undefined : "text-muted-foreground"}
						/>
						<SummaryTile
							icon={ShieldUserIcon}
							label="Identity"
							value={identity.label}
							valueClassName={identity.tone}
							href={identityCard ? "?tab=your-details#profile-kyc-verification" : undefined}
						/>
						<SummaryTile
							icon={Calendar03Icon}
							label="Member since"
							value={formatMemberSince(profile.createdAt)}
						/>
					</div>
				</div>
			</header>

			{walletCard}

			<ProfileSectionTabs
				tabs={sectionTabs}
				value={sectionTab}
				onValueChange={onSectionTabChange}
				panels={{
					"overview": <p className="sr-only">Your profile overview.</p>,
					"your-details": (
						<div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-3">
							<div className="flex min-w-0 flex-col gap-4 lg:col-span-6 lg:gap-3 xl:col-span-7">
								{personalInformationCard}
								{signatureCard}
								{accountTypeCard}
							</div>
							<aside className="flex min-w-0 flex-col gap-4 lg:col-span-6 lg:gap-3 xl:col-span-5">
								{identityCard}
							</aside>
						</div>
					),
				}}
			/>
		</div>
	)
}
