"use client"

import * as React from "react"
import { toast } from "sonner"

import type { OnboardingPartner, OnboardingPartnerVolumeRow } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import {
	useAdminOnboardingPartnersQuery,
	useAdminOnboardingPartnerVolumeQuery,
	useCreateOnboardingPartnerMutation,
	useRotateOnboardingPartnerTokenMutation,
	useUpdateOnboardingPartnerMutation,
} from "@/features/onboarding-partners/api/onboarding-partners.hooks"

function volumeFor(
	volumeItems: OnboardingPartnerVolumeRow[] | undefined,
	id: string
): OnboardingPartnerVolumeRow | undefined {
	return volumeItems?.find(row => row.id === id)
}

export function AdminOnboardingPartnersContent() {
	const partnersQ = useAdminOnboardingPartnersQuery()
	const volumeQ = useAdminOnboardingPartnerVolumeQuery()
	const createM = useCreateOnboardingPartnerMutation()
	const updateM = useUpdateOnboardingPartnerMutation()
	const rotateM = useRotateOnboardingPartnerTokenMutation()

	const [slug, setSlug] = React.useState("")
	const [displayName, setDisplayName] = React.useState("")
	const [selectedId, setSelectedId] = React.useState<string | null>(null)

	const partners = partnersQ.data ?? []
	const selected = partners.find(p => p.id === selectedId) ?? partners[0] ?? null

	React.useEffect(() => {
		if (!selectedId && partners[0]) setSelectedId(partners[0].id)
	}, [partners, selectedId])

	async function onCreate(e: React.FormEvent) {
		e.preventDefault()
		try {
			const created = await createM.mutateAsync({
				slug: slug.trim(),
				displayName: displayName.trim(),
			})
			toast.success(`Created ${created.displayName}`)
			setSlug("")
			setDisplayName("")
			setSelectedId(created.id)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not create partner"))
		}
	}

	async function toggleActive(partner: OnboardingPartner) {
		try {
			await updateM.mutateAsync({ id: partner.id, isActive: !partner.isActive })
			toast.success(partner.isActive ? "Partner deactivated" : "Partner activated")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not update partner"))
		}
	}

	async function rotateToken(partner: OnboardingPartner) {
		try {
			const updated = await rotateM.mutateAsync({ id: partner.id })
			toast.success("Join token rotated — update printed QR materials")
			setSelectedId(updated.id)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not rotate token"))
		}
	}

	async function copyJoinUrl(url: string) {
		try {
			await navigator.clipboard.writeText(url)
			toast.success("Join URL copied")
		} catch {
			toast.error("Failed to copy URL")
		}
	}

	if (partnersQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-24 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		)
	}

	if (partnersQ.isError) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{partnersQ.error instanceof Error
					? partnersQ.error.message
					: "Could not load onboarding partners."}
			</p>
		)
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Add partner group</CardTitle>
				</CardHeader>
				<CardContent>
					<form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={onCreate}>
						<div className="space-y-1.5">
							<Label htmlFor="partner-slug">Slug</Label>
							<Input
								id="partner-slug"
								value={slug}
								onChange={e => setSlug(e.target.value)}
								placeholder="notario.ph"
								required
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="partner-name">Display name</Label>
							<Input
								id="partner-name"
								value={displayName}
								onChange={e => setDisplayName(e.target.value)}
								placeholder={brand.name}
								required
							/>
						</div>
						<div className="flex items-end">
							<Button type="submit" disabled={createM.isPending}>
								{createM.isPending ? "Creating…" : "Create"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>

			<div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Partners & volume</CardTitle>
					</CardHeader>
					<CardContent className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Partner</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">ENP signups</TableHead>
									<TableHead className="text-right">Applications</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{partners.map(partner => {
									const vol = volumeFor(volumeQ.data?.items, partner.id)
									const isSelected = selected?.id === partner.id
									return (
										<TableRow
											key={partner.id}
											className={isSelected ? "bg-muted/40" : undefined}
											onClick={() => setSelectedId(partner.id)}
										>
											<TableCell>
												<div className="font-medium">{partner.displayName}</div>
												<div className="text-muted-foreground font-mono text-xs">
													{partner.slug}
												</div>
											</TableCell>
											<TableCell>
												<Badge variant={partner.isActive ? "default" : "secondary"}>
													{partner.isActive ? "Active" : "Inactive"}
												</Badge>
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{vol?.enpSignupCount ?? "—"}
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{vol?.partnerApplicationCount ?? "—"}
											</TableCell>
											<TableCell className="text-right">
												<div className="flex justify-end gap-2">
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={e => {
															e.stopPropagation()
															void toggleActive(partner)
														}}
														disabled={updateM.isPending}
													>
														{partner.isActive ? "Deactivate" : "Activate"}
													</Button>
													<Button
														type="button"
														size="sm"
														variant="ghost"
														onClick={e => {
															e.stopPropagation()
															setSelectedId(partner.id)
														}}
													>
														QR
													</Button>
												</div>
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					</CardContent>
				</Card>

				{selected ? (
					<Card>
						<CardHeader>
							<CardTitle className="text-base">Promo QR — {selected.displayName}</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4">
							<p className="text-muted-foreground text-sm">
								Print this QR on partner materials. Scanners land on {brand.shortName} with this
								group already assigned and locked for Apply as ENP.
							</p>
							<div className="flex flex-col items-center gap-4">
								<MeetingPaymentQrCanvas
									payload={selected.joinUrl}
									label={`ENP partner QR for ${selected.displayName}`}
									width={220}
								/>
								<div className="w-full space-y-2">
									<Label htmlFor="partner-join-url">Join URL</Label>
									<div className="flex gap-2">
										<Input
											id="partner-join-url"
											readOnly
											value={selected.joinUrl}
											className="font-mono text-xs"
										/>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => void copyJoinUrl(selected.joinUrl)}
										>
											Copy
										</Button>
									</div>
								</div>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => void rotateToken(selected)}
									disabled={rotateM.isPending}
								>
									{rotateM.isPending ? "Rotating…" : "Rotate join token"}
								</Button>
							</div>
						</CardContent>
					</Card>
				) : null}
			</div>
		</div>
	)
}
