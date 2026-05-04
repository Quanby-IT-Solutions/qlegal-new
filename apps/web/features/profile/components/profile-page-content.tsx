"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Separator } from "@/core/components/ui/separator"

import { FIXTURE_ENP_PROFILE, type EnpProfile } from "@/features/onboarding/lib/fixtures"

import { EditableCard } from "./editable-card"

type FixtureRole = "enp-certified" | "enp-pending" | "client"

function ReadOnlyField({ label, value }: { label: string; value: string }) {
	return (
		<div className="space-y-1">
			<p className="text-muted-foreground text-xs font-medium">{label}</p>
			<p className="text-sm">{value || "—"}</p>
		</div>
	)
}

export function ProfilePageContent() {
	const [role, setRole] = React.useState<FixtureRole>("enp-certified")
	const [form, setForm] = React.useState<EnpProfile>(FIXTURE_ENP_PROFILE)

	function update(field: keyof EnpProfile, value: string) {
		setForm((prev) => ({ ...prev, [field]: value }))
	}

	const isEnp = role.startsWith("enp")
	const isCertified = role === "enp-certified"

	return (
		<div className="space-y-6">
			{/* Fixture toggle */}
			<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
				<CardHeader className="pb-2">
					<CardTitle className="flex items-center gap-2 text-sm">
						<Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
							Fixture
						</Badge>
						Profile View Mode
					</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="flex items-end gap-4">
						<div className="space-y-1.5">
							<Label className="text-xs">Role</Label>
							<Select
								value={role}
								onValueChange={(v) => setRole(v as FixtureRole)}
							>
								<SelectTrigger className="w-40">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="enp-certified">ENP (Certified)</SelectItem>
									<SelectItem value="enp-pending">ENP (Pending)</SelectItem>
									<SelectItem value="client">Client</SelectItem>
								</SelectContent>
							</Select>
						</div>
					</div>
				</CardContent>
			</Card>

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
