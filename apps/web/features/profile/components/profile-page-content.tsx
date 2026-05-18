"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Separator } from "@/core/components/ui/separator"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { FIXTURE_ENP_PROFILE, type EnpProfile } from "@/features/onboarding/lib/fixtures"
import { orpc } from "@/services/orpc/client"

import { EditableCard } from "./editable-card"
import { IdentityVerificationCard } from "./identity-verification-card"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function roleDisplayLabel(role: string): string {
	switch (role) {
		case "enp":
			return "Attorney / ENP"
		case "client":
			return "Client"
		case "admin":
			return "Platform admin"
		case "sub_org_admin":
			return "Organization admin"
		default:
			return role
	}
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
	return (
		<div className="space-y-1">
			<p className="text-muted-foreground text-xs font-medium">{label}</p>
			<p className="text-sm">{value || "—"}</p>
		</div>
	)
}

export function ProfilePageContent() {
	const searchParams = useSearchParams()
	const queryClient = useQueryClient()
	const { data: profileData, isPending, isError, refetch } = useAuthProfileMeQuery()
	const profile = profileData as UserProfile | undefined
	const [form, setForm] = React.useState<EnpProfile>(FIXTURE_ENP_PROFILE)

	React.useEffect(() => {
		if (searchParams.get("focus") !== "kyc") return
		requestAnimationFrame(() => {
			document.getElementById("profile-kyc-verification")?.scrollIntoView({
				behavior: "smooth",
				block: "start",
			})
		})
	}, [searchParams])

	function refetchProfile() {
		void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		void refetch()
	}

	function update(field: keyof EnpProfile, value: string) {
		setForm((prev) => ({ ...prev, [field]: value }))
	}

	React.useEffect(() => {
		if (!profile) return
		const parts = profile.name.trim().split(/\s+/).filter(Boolean)
		setForm((prev) => ({
			...prev,
			firstName: parts[0] ?? prev.firstName,
			lastName: parts.length > 1 ? parts.slice(1).join(" ") : prev.lastName,
			email: profile.email,
			phone: profile.phone ?? prev.phone,
		}))
	}, [profile])

	if (isPending) {
		return <p className="text-muted-foreground text-sm">Loading profile…</p>
	}
	if (isError || !profile) {
		return <p className="text-destructive text-sm">Could not load your profile.</p>
	}

	const isEnp = profile.role === "enp"
	const isEnpLike = profile.role === "enp" || profile.role === "admin" || profile.role === "sub_org_admin"
	const isCertified = isEnp && profile.certificateStatus === "active"

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="pb-2">
					<CardTitle className="text-base">Account type</CardTitle>
				</CardHeader>
				<CardContent>
					<ReadOnlyField label="Role" value={roleDisplayLabel(profile.role)} />
				</CardContent>
			</Card>

			{profile.role === "client" || isEnpLike ? (
				<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
			) : null}

			{/* Personal information */}
			<EditableCard title="Personal Information">
				{(editing) =>
					editing ? (
						<div className="grid gap-4 sm:grid-cols-3">
							<div className="space-y-1.5">
								<Label htmlFor="p-fn">First Name</Label>
								<Input
									id="p-fn"
									value={form.firstName}
									onChange={(e) => update("firstName", e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-mn">Middle Name</Label>
								<Input
									id="p-mn"
									value={form.middleName}
									onChange={(e) => update("middleName", e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-ln">Last Name</Label>
								<Input
									id="p-ln"
									value={form.lastName}
									onChange={(e) => update("lastName", e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-email">Email</Label>
								<Input
									id="p-email"
									type="email"
									value={form.email}
									onChange={(e) => update("email", e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-phone">Phone</Label>
								<Input
									id="p-phone"
									value={form.phone}
									onChange={(e) => update("phone", e.target.value)}
								/>
							</div>
						</div>
					) : (
						<div className="grid gap-4 sm:grid-cols-3">
							<ReadOnlyField label="First Name" value={form.firstName} />
							<ReadOnlyField label="Middle Name" value={form.middleName} />
							<ReadOnlyField label="Last Name" value={form.lastName} />
							<ReadOnlyField label="Email" value={form.email} />
							<ReadOnlyField label="Phone" value={form.phone} />
						</div>
					)
				}
			</EditableCard>

			{/* Notarial credentials — ENP only */}
			{isEnp && (
				<EditableCard title="Notarial Credentials">
					{(editing) =>
						editing ? (
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="nc-roll">Roll Number</Label>
									<Input
										id="nc-roll"
										value={form.rollNumber}
										onChange={(e) => update("rollNumber", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="nc-npn">NPN</Label>
									<Input
										id="nc-npn"
										value={form.npn}
										onChange={(e) => update("npn", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="nc-ptr">PTR Number</Label>
									<Input
										id="nc-ptr"
										value={form.ptrNumber}
										onChange={(e) => update("ptrNumber", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="nc-ibp">IBP Number</Label>
									<Input
										id="nc-ibp"
										value={form.ibpNumber}
										onChange={(e) => update("ibpNumber", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="nc-mcle">MCLE Number</Label>
									<Input
										id="nc-mcle"
										value={form.mcleNumber}
										onChange={(e) => update("mcleNumber", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="nc-office">Office Address</Label>
									<Input
										id="nc-office"
										value={form.officeAddress}
										onChange={(e) => update("officeAddress", e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="nc-res">Residential Address</Label>
									<Input
										id="nc-res"
										value={form.residentialAddress}
										onChange={(e) =>
											update("residentialAddress", e.target.value)
										}
									/>
								</div>
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="nc-commission">Commission Area</Label>
									<Input
										id="nc-commission"
										value={form.commissionArea}
										onChange={(e) => update("commissionArea", e.target.value)}
									/>
								</div>
							</div>
						) : (
							<div className="grid gap-4 sm:grid-cols-2">
								<ReadOnlyField label="Roll Number" value={form.rollNumber} />
								<ReadOnlyField label="NPN" value={form.npn} />
								<ReadOnlyField label="PTR Number" value={form.ptrNumber} />
								<ReadOnlyField label="IBP Number" value={form.ibpNumber} />
								<ReadOnlyField label="MCLE Number" value={form.mcleNumber} />
								<ReadOnlyField label="Office Address" value={form.officeAddress} />
								<ReadOnlyField
									label="Residential Address"
									value={form.residentialAddress}
								/>
								<ReadOnlyField
									label="Commission Area"
									value={form.commissionArea}
								/>
							</div>
						)
					}
				</EditableCard>
			)}

			{/* Download certificate — for certified ENPs */}
			{isCertified && (
				<>
					<Separator />
					<Card>
						<CardHeader>
							<CardTitle>Certificate</CardTitle>
						</CardHeader>
						<CardContent className="flex items-center gap-3">
							<p className="text-muted-foreground flex-1 text-sm">
								Your ENP certificate is available for download.
							</p>
							<Button
								variant="outline"
								onClick={() => alert("Download PDF (fixture)")}
							>
								Download my certificate
							</Button>
						</CardContent>
					</Card>
				</>
			)}
		</div>
	)
}
