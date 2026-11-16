import { Calendar03Icon, Location01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { PublicProfile } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Card } from "@/core/components/ui/card"
import { accountRoleBadgeLabel } from "@/features/profile/lib/account-role-badge"

import { formatCommissionValidUntil, publicProfileInitials } from "../lib/public-profile-format"
import { PublicProfileActions } from "./public-profile-actions"

/**
 * Name, role, commission validity and status, city and presence. Never the commission number,
 * email, phone, address or any fee: the profile object this receives does not carry them.
 */
export function PublicProfileHeader({
	profile,
	isLoggedIn,
	isOwner,
}: {
	profile: PublicProfile
	isLoggedIn: boolean
	isOwner: boolean
}) {
	const validUntil = profile.commission
		? formatCommissionValidUntil(profile.commission.validUntil)
		: null

	return (
		<Card className="gap-0 py-0">
			<div
				role="presentation"
				className="from-primary/25 via-primary/10 to-destructive/15 h-28 bg-linear-to-br md:h-44"
			/>
			<div className="px-5 pb-5 md:px-8 md:pb-7">
				<Avatar
					role="img"
					aria-label={profile.displayName}
					className="ring-card -mt-11 size-22 ring-4 md:-mt-[60px] md:size-30"
				>
					{profile.photoUrl ? <AvatarImage src={profile.photoUrl} alt="" /> : null}
					<AvatarFallback className="text-2xl md:text-4xl">
						{publicProfileInitials(profile.displayName)}
					</AvatarFallback>
				</Avatar>

				<div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
					<div className="min-w-0 space-y-3">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
							<h1 className="text-[22px] font-bold [overflow-wrap:anywhere] md:text-[28px]">
								{profile.displayName}
							</h1>
							<Badge variant="secondary" className="h-6 text-[13px]">
								{accountRoleBadgeLabel(profile.kind)}
							</Badge>
						</div>

						{profile.commission && validUntil ? (
							<div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
								<span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800 dark:bg-green-900/20 dark:text-green-500">
									Commission active
								</span>
								<span className="text-muted-foreground inline-flex items-center gap-1.5">
									<HugeiconsIcon icon={Calendar03Icon} size={16} aria-hidden="true" />
									Valid until {validUntil}
								</span>
							</div>
						) : null}

						<div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
							{profile.city ? (
								<span className="inline-flex min-w-0 items-center gap-1.5">
									<HugeiconsIcon icon={Location01Icon} size={16} aria-hidden="true" />
									<span className="truncate" title={profile.city}>
										{profile.city}
									</span>
								</span>
							) : null}
							{profile.isOnline ? (
								<span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
									<span
										aria-hidden="true"
										className="size-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
									/>
									Online now
								</span>
							) : null}
						</div>
					</div>

					<PublicProfileActions
						profile={{ id: profile.id, displayName: profile.displayName, kind: profile.kind }}
						isLoggedIn={isLoggedIn}
						isOwner={isOwner}
					/>
				</div>
			</div>
		</Card>
	)
}
