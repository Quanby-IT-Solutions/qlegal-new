"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useEnpOnboardingSubOrgsQuery } from "@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks"
import {
	defaultEnpOnboardingSubOrgId,
	EnpOnboardingSubOrgSelect,
} from "@/features/enp-onboarding/components/enp-onboarding-sub-org-select"
import {
	getStoredEnpOnboardingSubOrgId,
	isEnpOnboardingSubOrgLocked,
	setEnpOnboardingSubOrgCookie,
} from "@/features/enp-onboarding/lib/enp-onboarding-sub-org-cookie"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

function resolveInitialSubOrgId(profile: UserProfile): string {
	if (profile.subOrgName && profile.subOrgId) return profile.subOrgId
	const stored = getStoredEnpOnboardingSubOrgId()
	return stored ?? ""
}

export function EnpOnboardingPartnerCard({ profile }: { profile: UserProfile }) {
	const bootstrap = useBootstrapRoleMutation()
	const subOrgsQ = useEnpOnboardingSubOrgsQuery()
	const firmSubOrgIds = React.useMemo(
		() => new Set((subOrgsQ.data?.items ?? []).map(item => item.id)),
		[subOrgsQ.data?.items]
	)
	const defaultSubOrgId = defaultEnpOnboardingSubOrgId(subOrgsQ.data?.items ?? [])

	const locked = Boolean(profile.enpOnboardingSubOrgLocked) || isEnpOnboardingSubOrgLocked()

	const [subOrgId, setSubOrgId] = React.useState(() => resolveInitialSubOrgId(profile))
	const [dirty, setDirty] = React.useState(false)

	React.useEffect(() => {
		setSubOrgId(resolveInitialSubOrgId(profile))
		setDirty(false)
	}, [profile.subOrgId, profile.subOrgName])

	const selectedName =
		profile.subOrgName ?? subOrgsQ.data?.items.find(item => item.id === subOrgId)?.name ?? null

	const onChange = (next: string) => {
		setSubOrgId(next)
		setDirty(
			next !== (profile.subOrgId && firmSubOrgIds.has(profile.subOrgId) ? profile.subOrgId : "")
		)
	}

	const savePartner = () => {
		const id = subOrgId.trim() || defaultSubOrgId
		if (!id) {
			toast.error(`${brand.shortName} partner group is not available. Try again later.`)
			return
		}
		void bootstrap
			.mutateAsync({
				role: "enp",
				enpOnboardingSubOrgId: id,
				enpOnboardingSubOrgLocked: locked,
			})
			.then(() => {
				setEnpOnboardingSubOrgCookie(id, locked)
				setDirty(false)
				toast.success("Partner group saved")
			})
			.catch(error =>
				toast.error(getOrpcMutationErrorMessage(error, "Could not save partner group"))
			)
	}

	return (
		<Card className="border-border/80 w-full shadow-sm">
			<CardHeader className="space-y-1 pb-3">
				<CardTitle className="text-base">Partner group</CardTitle>
				<CardDescription>
					{brand.shortName} is the ENP onboarding hub. Select a referring partner, or continue with
					no partner group.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{selectedName && !dirty ? (
					<p className="text-sm">
						Currently assigned to{" "}
						<span className="text-foreground font-medium">{selectedName}</span>
						{locked ? (
							<span className="text-muted-foreground"> (locked via invite link)</span>
						) : null}
					</p>
				) : null}
				<EnpOnboardingSubOrgSelect
					value={subOrgId}
					onChange={onChange}
					locked={locked}
					required={false}
					allowNoPartner
				/>
				{!locked && dirty ? (
					<div className="flex justify-end">
						<Button type="button" size="sm" disabled={bootstrap.isPending} onClick={savePartner}>
							{bootstrap.isPending ? "Saving…" : "Save partner group"}
						</Button>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
