"use client"

import * as React from "react"
import {
	CreditCardIcon,
	Delete02Icon,
	Key01Icon,
	UserAdd01Icon,
	UserGroupIcon,
	UserRemove01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AdminUser, SubOrg } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
import { Skeleton } from "@/core/components/ui/skeleton"
import { Switch } from "@/core/components/ui/switch"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useAddDoconchainMemberMutation,
	useAdminSubOrgsQuery,
	useAdminUsersQuery,
	useCreateAdminSubOrgMutation,
	useDoconchainOrgCreditsQuery,
	useDoconchainSubOrgMembersQuery,
	useMoveDoconchainMemberToParentMutation,
	useSoftDeleteAdminSubOrgMutation,
	useTransferDoconchainCreditsMutation,
	useUpdateAdminSubOrgMutation,
} from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

const KIND_LABELS: Record<SubOrg["kind"], string> = {
	personal: "Personal",
	firm: "Law firm",
}

function formatCreatedAt(value: SubOrg["createdAt"]): string {
	const d = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
	return d.toISOString().slice(0, 10)
}

function DoconchainParentCreditsCard() {
	const creditsQ = useDoconchainOrgCreditsQuery({ enabled: true })
	const data = creditsQ.data as
		| {
				totalCredits: number
				usedCredits: number
				remainingCredits: number
				configured: boolean
				error?: string | null
				subOrganizations?: Array<{
					uuid: string
					name?: string
					totalCredits: number
					remainingCredits: number
				}>
		  }
		| undefined

	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-base">DocOnChain parent credits</CardTitle>
				<CardDescription>
					Signing credits on the main DocOnChain organization (not Quanby platform fees).
				</CardDescription>
			</CardHeader>
			<CardContent>
				{creditsQ.isLoading ? <Skeleton className="h-16 w-full" /> : null}
				{!creditsQ.isLoading && creditsQ.isError ? (
					<div className="space-y-2">
						<p className="text-destructive text-sm">
							{getOrpcMutationErrorMessage(creditsQ.error) ??
								"Could not load DocOnChain parent credits."}
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => void creditsQ.refetch()}
						>
							Retry
						</Button>
					</div>
				) : null}
				{data && !data.configured ? (
					<p className="text-muted-foreground text-sm">
						{data.error ?? "DocOnChain is not configured in this environment."}
					</p>
				) : null}
				{data?.configured && data.error ? (
					<div className="space-y-2">
						<p className="text-destructive text-sm">{data.error}</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => void creditsQ.refetch()}
						>
							Retry
						</Button>
					</div>
				) : null}
				{data?.configured && !data.error ? (
					<div className="grid gap-3 sm:grid-cols-3">
						<div>
							<p className="text-muted-foreground text-xs">Remaining</p>
							<p className="text-2xl font-semibold tabular-nums">
								{data.remainingCredits.toLocaleString()}
							</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs">Used</p>
							<p className="text-xl font-medium tabular-nums">
								{data.usedCredits.toLocaleString()}
							</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs">Total</p>
							<p className="text-xl font-medium tabular-nums">
								{data.totalCredits.toLocaleString()}
							</p>
						</div>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

function useDoconchainSubOrgCreditsByUuid(enabled: boolean) {
	const creditsQ = useDoconchainOrgCreditsQuery({ enabled })
	return React.useMemo(() => {
		const map = new Map<string, { remainingCredits: number; totalCredits: number }>()
		const data = creditsQ.data as
			| {
					subOrganizations?: Array<{
						uuid: string
						totalCredits: number
						remainingCredits: number
					}>
			  }
			| undefined
		for (const row of data?.subOrganizations ?? []) {
			if (!row?.uuid) continue
			map.set(row.uuid, {
				remainingCredits: row.remainingCredits,
				totalCredits: row.totalCredits,
			})
		}
		return {
			map,
			isLoading: creditsQ.isLoading,
			isError: creditsQ.isError,
			isFetching: creditsQ.isFetching,
		}
	}, [creditsQ.data, creditsQ.isLoading, creditsQ.isError, creditsQ.isFetching])
}

export function AdminSubOrgsContent() {
	const profileQ = useAuthProfileMeQuery()
	const canManageSubOrgLifecycle = profileQ.data?.role === "super_admin"
	const canManageDoconchainCredentials =
		profileQ.data?.role === "super_admin" || profileQ.data?.role === "admin"
	const isGorricetaAdmin = profileQ.data?.role === "admin"

	const { data: allOrgs = [], isPending, isError, error, refetch } = useAdminSubOrgsQuery()
	/** Personal workspaces belong under Users & Roles — this page is firm tenancy only. */
	const orgs = allOrgs.filter(o => o.kind === "firm")
	const usersQ = useAdminUsersQuery({ enabled: canManageSubOrgLifecycle })
	const createOrg = useCreateAdminSubOrgMutation()
	const updateOrg = useUpdateAdminSubOrgMutation()
	const transferCredits = useTransferDoconchainCreditsMutation()
	const addMember = useAddDoconchainMemberMutation()
	const moveToParent = useMoveDoconchainMemberToParentMutation()
	const softDeleteOrg = useSoftDeleteAdminSubOrgMutation()
	const {
		map: dcCreditsByUuid,
		isLoading: dcCreditsLoading,
		isError: dcCreditsError,
	} = useDoconchainSubOrgCreditsByUuid(canManageSubOrgLifecycle)
	const [createOpen, setCreateOpen] = React.useState(false)
	const [transferOpen, setTransferOpen] = React.useState(false)
	const [transferTarget, setTransferTarget] = React.useState<SubOrg | null>(null)
	const [memberOpen, setMemberOpen] = React.useState(false)
	const [memberTarget, setMemberTarget] = React.useState<SubOrg | null>(null)
	const [membersListOpen, setMembersListOpen] = React.useState(false)
	const [membersListTarget, setMembersListTarget] = React.useState<SubOrg | null>(null)
	const [credsOpen, setCredsOpen] = React.useState(false)
	const [credsTarget, setCredsTarget] = React.useState<SubOrg | null>(null)
	const [credsKey, setCredsKey] = React.useState("")
	const [credsSecret, setCredsSecret] = React.useState("")
	const [revealCreds, setRevealCreds] = React.useState(false)
	const [deleteTarget, setDeleteTarget] = React.useState<SubOrg | null>(null)

	const [name, setName] = React.useState("Gorriceta")
	const [ownerUserId, setOwnerUserId] = React.useState("")
	const [createOnDoconchain, setCreateOnDoconchain] = React.useState(true)
	const [address, setAddress] = React.useState("")
	const [typeName, setTypeName] = React.useState("Department")
	const [linkUuid, setLinkUuid] = React.useState("")
	const [photoFile, setPhotoFile] = React.useState<File | null>(null)
	const [photoPreviewUrl, setPhotoPreviewUrl] = React.useState<string | null>(null)
	const photoInputRef = React.useRef<HTMLInputElement>(null)

	const [transferAmount, setTransferAmount] = React.useState("20")

	const [memberEmail, setMemberEmail] = React.useState("")
	const [memberFirstName, setMemberFirstName] = React.useState("")
	const [memberLastName, setMemberLastName] = React.useState("")
	const [memberRole, setMemberRole] = React.useState<"Member" | "Admin">("Member")

	const membersQ = useDoconchainSubOrgMembersQuery(
		membersListOpen && membersListTarget?.doconchainSubOrgUuid ? membersListTarget.id : null
	)
	const existingMembers = membersQ.data?.members ?? []

	const users = (usersQ.data ?? []) as AdminUser[]
	const adminOwners = users.filter(
		u => u.role === "admin" || u.role === "super_admin" || u.role === "sub_org_admin"
	)

	React.useEffect(() => {
		if (!ownerUserId && adminOwners[0]?.id) setOwnerUserId(adminOwners[0].id)
	}, [adminOwners, ownerUserId])

	React.useEffect(() => {
		if (!photoFile) {
			setPhotoPreviewUrl(null)
			return
		}
		const url = URL.createObjectURL(photoFile)
		setPhotoPreviewUrl(url)
		return () => URL.revokeObjectURL(url)
	}, [photoFile])

	function clearPhotoSelection() {
		setPhotoFile(null)
		if (photoInputRef.current) photoInputRef.current.value = ""
	}

	async function readPhotoForUpload(
		file: File
	): Promise<{ base64: string; fileName: string; mimeType: string }> {
		const maxBytes = 5 * 1024 * 1024
		if (file.size > maxBytes) {
			throw new Error("Branding photo must be 5MB or smaller")
		}
		if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
			throw new Error("Branding photo must be PNG, JPEG, WebP, or GIF")
		}
		const buffer = await file.arrayBuffer()
		const bytes = new Uint8Array(buffer)
		let binary = ""
		for (let i = 0; i < bytes.length; i++) {
			binary += String.fromCharCode(bytes[i]!)
		}
		return {
			base64: btoa(binary),
			fileName: file.name || "logo.png",
			mimeType: file.type || "image/png",
		}
	}

	async function onCreate() {
		if (!name.trim() || !ownerUserId) {
			toast.error("Name and owner are required")
			return
		}
		try {
			const creatingOnDoconchain = createOnDoconchain && !linkUuid.trim()
			let photo: { base64: string; fileName: string; mimeType: string } | undefined
			if (creatingOnDoconchain && photoFile) {
				photo = await readPhotoForUpload(photoFile)
			}
			await createOrg.mutateAsync({
				name: name.trim(),
				kind: "firm",
				ownerUserId,
				createOnDoconchain: creatingOnDoconchain,
				address: creatingOnDoconchain ? address.trim() : undefined,
				subOrganizationTypeName: typeName.trim() || "Department",
				doconchainSubOrgUuid: linkUuid.trim() || undefined,
				photo,
			})
			toast.success(
				creatingOnDoconchain ? "Firm sub-org created (local + DocOnChain)" : "Sub-org created"
			)
			setCreateOpen(false)
			setAddress("")
			setLinkUuid("")
			clearPhotoSelection()
		} catch (e) {
			toast.error(
				e instanceof Error && e.message.includes("Branding photo")
					? e.message
					: (getOrpcMutationErrorMessage(e) ?? "Could not create sub-org")
			)
		}
	}

	async function onTransfer() {
		if (!transferTarget) return
		const credits = Math.floor(Number(transferAmount))
		if (!Number.isFinite(credits) || credits <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			const result = await transferCredits.mutateAsync({
				subOrgId: transferTarget.id,
				credits,
			})
			toast.success(
				`Transferred ${result.transferredCredits} DocOnChain credits` +
					(result.remainingParentCredits != null
						? ` · parent remaining ${result.remainingParentCredits}`
						: "")
			)
			setTransferOpen(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Transfer failed")
		}
	}

	async function onAddMember() {
		if (!memberTarget) return
		if (!memberEmail.trim() || !memberFirstName.trim() || !memberLastName.trim()) {
			toast.error("Email, first name, and last name are required")
			return
		}
		try {
			const result = await addMember.mutateAsync({
				subOrgId: memberTarget.id,
				email: memberEmail.trim(),
				firstName: memberFirstName.trim(),
				lastName: memberLastName.trim(),
				role: memberRole,
			})
			toast.success(
				result.message ??
					(result.action === "moved"
						? `Moved ${result.email} into this sub-org`
						: result.action === "joined"
							? `Added ${result.email} to this sub-org`
							: `Invitation sent to ${result.email}`)
			)
			setMemberOpen(false)
			setMemberEmail("")
			setMemberFirstName("")
			setMemberLastName("")
			setMemberRole("Member")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not add member")
		}
	}

	async function onDelete() {
		if (!deleteTarget) return
		try {
			await softDeleteOrg.mutateAsync({ subOrgId: deleteTarget.id })
			toast.success(
				deleteTarget.doconchainSubOrgUuid
					? `Deleted ${deleteTarget.name} (local + DocOnChain)`
					: `Deleted ${deleteTarget.name}`
			)
			setDeleteTarget(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not delete sub-org")
		}
	}

	function openCredsDialog(org: SubOrg) {
		setCredsTarget(org)
		setCredsKey(org.doconchainClientKey?.trim() ?? "")
		setCredsSecret(org.doconchainClientSecret?.trim() ?? "")
		setRevealCreds(false)
		setCredsOpen(true)
	}

	async function onSaveCreds() {
		if (!credsTarget) return
		const key = credsKey.trim()
		const secret = credsSecret.trim()
		if (!key || !secret) {
			toast.error("Both client key and client secret are required")
			return
		}
		try {
			await updateOrg.mutateAsync({
				id: credsTarget.id,
				doconchainClientKey: key,
				doconchainClientSecret: secret,
			})
			toast.success("DocOnChain API credentials saved")
			setCredsOpen(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not save credentials")
		}
	}

	async function onMoveMemberToParent(member: { id: string | null; name: string; email: string }) {
		if (!membersListTarget) return
		if (!member.id?.trim()) {
			toast.error("This member has no DocOnChain member id — cannot move.")
			return
		}
		try {
			const result = await moveToParent.mutateAsync({
				subOrgId: membersListTarget.id,
				memberId: member.id.trim(),
				role: "Member",
			})
			toast.success(
				result.message ?? `Moved ${member.email || member.name} back to the parent organization`
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not move member to parent")
		}
	}

	return (
		<div className="space-y-6">
			{canManageSubOrgLifecycle ? <DoconchainParentCreditsCard /> : null}

			<Card>
				<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
					<div>
						<CardTitle>{isGorricetaAdmin ? "Firm members" : "Sub-Organizations"}</CardTitle>
						<CardDescription>
							{isGorricetaAdmin
								? "Add ENPs as DocOnChain members and manage firm DocOnChain API credentials. Firm create, credit transfers, and delete remain Super Admin only."
								: "Law firm tenancy only (e.g. Gorriceta). Add ENPs here as DocOnChain members so finished appointments debit this firm’s platform credits. Do not delete/recreate the billing firm casually. Personal workspaces stay under Users & Roles."}
						</CardDescription>
					</div>
					{canManageSubOrgLifecycle ? (
						<Button type="button" onClick={() => setCreateOpen(true)}>
							Create sub-org
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{isError && (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>
								{error instanceof Error ? error.message : "Failed to load sub-organizations"}
							</span>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								Retry
							</Button>
						</div>
					)}

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Owner</TableHead>
								<TableHead>DocOnChain</TableHead>
								{canManageSubOrgLifecycle ? (
									<TableHead className="text-right">DC credits</TableHead>
								) : null}
								<TableHead>DC members</TableHead>
								<TableHead>Created</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{isPending && (
								<TableRow>
									<TableCell
										colSpan={canManageSubOrgLifecycle ? 9 : 8}
										className="text-muted-foreground text-center"
									>
										Loading sub-organizations…
									</TableCell>
								</TableRow>
							)}
							{!isPending && orgs.length === 0 ? (
								<TableRow>
									<TableCell
										colSpan={canManageSubOrgLifecycle ? 9 : 8}
										className="text-muted-foreground text-center"
									>
										{isGorricetaAdmin
											? "No law firms yet. Ask Super Admin to create the firm sub-organization."
											: "No sub-organizations yet. Create a Law firm for Gorriceta."}
									</TableCell>
								</TableRow>
							) : null}
							{!isPending &&
								orgs.map(org => {
									const dcUuid = org.doconchainSubOrgUuid?.trim()
									const dcBalance = dcUuid ? dcCreditsByUuid.get(dcUuid) : undefined
									return (
										<TableRow key={org.id}>
											<TableCell className="font-medium">{org.name}</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{KIND_LABELS[org.kind]}
											</TableCell>
											<TableCell className="text-sm">{org.ownerName}</TableCell>
											<TableCell className="font-mono text-xs">
												{dcUuid ? (
													<span title={dcUuid}>{dcUuid.slice(0, 8)}…</span>
												) : (
													<span className="text-muted-foreground">—</span>
												)}
											</TableCell>
											{canManageSubOrgLifecycle ? (
												<TableCell className="text-right text-sm tabular-nums">
													{!dcUuid ? (
														<span className="text-muted-foreground">—</span>
													) : dcCreditsLoading && !dcBalance ? (
														<span className="text-muted-foreground">…</span>
													) : dcBalance ? (
														<span title={`Total ${dcBalance.totalCredits.toLocaleString()}`}>
															{dcBalance.remainingCredits.toLocaleString()}
														</span>
													) : dcCreditsError ? (
														<span
															className="text-muted-foreground"
															title="Could not load DocOnChain credits"
														>
															—
														</span>
													) : (
														<span className="text-muted-foreground">0</span>
													)}
												</TableCell>
											) : null}
											<TableCell className="text-sm tabular-nums">
												{org.doconchainSubOrgUuid ? (
													<span title="DocOnChain sub-organization members">{org.memberCount}</span>
												) : (
													<span className="text-muted-foreground" title="Local tenancy members">
														{org.memberCount}
													</span>
												)}
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{formatCreatedAt(org.createdAt)}
											</TableCell>
											<TableCell>
												<Badge variant={org.isActive ? "default" : "secondary"}>
													{org.isActive ? "active" : "deleted"}
												</Badge>
											</TableCell>
											<TableCell className="text-right">
												<div className="flex items-center justify-end gap-0.5">
													{org.kind === "firm" && dcUuid ? (
														<>
															<Tooltip>
																<TooltipTrigger
																	render={
																		<Button
																			type="button"
																			variant="ghost"
																			size="icon-sm"
																			aria-label={`View members of ${org.name}`}
																			onClick={() => {
																				setMembersListTarget(org)
																				setMembersListOpen(true)
																			}}
																		/>
																	}
																>
																	<HugeiconsIcon
																		icon={UserGroupIcon}
																		className="size-4"
																		strokeWidth={2}
																	/>
																</TooltipTrigger>
																<TooltipContent>View members</TooltipContent>
															</Tooltip>
															<Tooltip>
																<TooltipTrigger
																	render={
																		<Button
																			type="button"
																			variant="ghost"
																			size="icon-sm"
																			aria-label={`Add member to ${org.name}`}
																			onClick={() => {
																				setMemberTarget(org)
																				setMemberOpen(true)
																			}}
																		/>
																	}
																>
																	<HugeiconsIcon
																		icon={UserAdd01Icon}
																		className="size-4"
																		strokeWidth={2}
																	/>
																</TooltipTrigger>
																<TooltipContent>Add member</TooltipContent>
															</Tooltip>
															{canManageDoconchainCredentials ? (
																<Tooltip>
																	<TooltipTrigger
																		render={
																			<Button
																				type="button"
																				variant="ghost"
																				size="icon-sm"
																				aria-label={`DocOnChain API credentials for ${org.name}`}
																				onClick={() => openCredsDialog(org)}
																			/>
																		}
																	>
																		<HugeiconsIcon
																			icon={Key01Icon}
																			className={cn(
																				"size-4",
																				org.hasDoconchainApiCredentials
																					? "text-foreground"
																					: "text-muted-foreground"
																			)}
																			strokeWidth={2}
																		/>
																	</TooltipTrigger>
																	<TooltipContent>
																		{org.hasDoconchainApiCredentials
																			? "View / edit DC API credentials"
																			: "Paste DC API credentials"}
																	</TooltipContent>
																</Tooltip>
															) : null}
															{canManageSubOrgLifecycle ? (
																<>
																	<Tooltip>
																		<TooltipTrigger
																			render={
																				<Button
																					type="button"
																					variant="ghost"
																					size="icon-sm"
																					aria-label={`Transfer DocOnChain credits to ${org.name}`}
																					onClick={() => {
																						setTransferTarget(org)
																						setTransferOpen(true)
																					}}
																				/>
																			}
																		>
																			<HugeiconsIcon
																				icon={CreditCardIcon}
																				className="size-4"
																				strokeWidth={2}
																			/>
																		</TooltipTrigger>
																		<TooltipContent>Transfer DC credits</TooltipContent>
																	</Tooltip>
																</>
															) : null}
														</>
													) : null}
													{canManageSubOrgLifecycle ? (
														<Tooltip>
															<TooltipTrigger
																render={
																	<Button
																		type="button"
																		variant="ghost"
																		size="icon-sm"
																		className="text-muted-foreground hover:text-destructive"
																		aria-label={`Delete ${org.name}`}
																		onClick={() => setDeleteTarget(org)}
																	/>
																}
															>
																<HugeiconsIcon
																	icon={Delete02Icon}
																	className="size-4"
																	strokeWidth={2}
																/>
															</TooltipTrigger>
															<TooltipContent>Delete</TooltipContent>
														</Tooltip>
													) : null}
												</div>
											</TableCell>
										</TableRow>
									)
								})}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			{canManageSubOrgLifecycle ? (
				<>
					<Dialog
						open={createOpen}
						onOpenChange={open => {
							setCreateOpen(open)
							if (!open) clearPhotoSelection()
						}}
					>
				<DialogContent className="flex max-h-[min(90dvh,40rem)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
					<DialogHeader className="shrink-0 space-y-1.5 border-b px-6 py-4 pr-12 text-left">
						<DialogTitle>Create sub-organization</DialogTitle>
						<DialogDescription>
							Choose <strong>Law firm</strong> for Gorriceta billing. You can also create or link a
							DocOnChain sub-org for signing credits.
						</DialogDescription>
					</DialogHeader>

					<div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-4">
						<section className="space-y-3">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Local tenancy
							</p>
							<div className="space-y-3">
								<div className="space-y-2">
									<Label htmlFor="suborg-name">Name</Label>
									<Input
										id="suborg-name"
										value={name}
										onChange={e => setName(e.target.value)}
										placeholder="e.g. Gorriceta"
										autoComplete="organization"
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor="suborg-owner">Owner</Label>
									<Select
										value={ownerUserId || undefined}
										onValueChange={v => {
											if (v) setOwnerUserId(v)
										}}
									>
										<SelectTrigger id="suborg-owner" className="w-full">
											<SelectValue>
												{adminOwners.find(u => u.id === ownerUserId)?.name ?? "Select owner"}
											</SelectValue>
										</SelectTrigger>
										<SelectContent className="min-w-[var(--anchor-width)]">
											{adminOwners.map(u => (
												<SelectItem key={u.id} value={u.id}>
													{u.name} · {u.email}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									{ownerUserId ? (
										<p className="text-muted-foreground truncate text-xs">
											{adminOwners.find(u => u.id === ownerUserId)?.email} ·{" "}
											<span className="text-foreground font-medium">
												{adminOwners.find(u => u.id === ownerUserId)?.role}
											</span>
										</p>
									) : null}
									<p className="text-muted-foreground text-xs">
										Creates a law firm sub-organization (platform credits + DocOnChain signing).
									</p>
								</div>
							</div>
						</section>

						<Separator />

						<section className="space-y-3">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								DocOnChain (optional)
							</p>

							<div
								className={cn(
									"flex items-start justify-between gap-4 rounded-lg border p-3",
									linkUuid.trim() && "opacity-60"
								)}
							>
								<div className="min-w-0 space-y-1 pr-2">
									<Label htmlFor="suborg-dc" className="text-sm font-medium">
										Create on DocOnChain
									</Label>
									<p className="text-muted-foreground text-xs leading-relaxed">
										Creates a matching sub-org so you can transfer signing credits.
									</p>
								</div>
								<Switch
									id="suborg-dc"
									checked={createOnDoconchain && !linkUuid.trim()}
									onCheckedChange={checked => setCreateOnDoconchain(checked)}
									disabled={Boolean(linkUuid.trim())}
									className="mt-0.5 shrink-0"
								/>
							</div>

							{createOnDoconchain && !linkUuid.trim() ? (
								<div className="bg-muted/40 space-y-3 rounded-lg border border-dashed p-3">
									<div className="space-y-2">
										<Label htmlFor="suborg-address">Address / contact</Label>
										<Input
											id="suborg-address"
											value={address}
											onChange={e => setAddress(e.target.value)}
											placeholder="Makati City, Philippines"
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="suborg-type">DocOnChain type</Label>
										<Input
											id="suborg-type"
											value={typeName}
											onChange={e => setTypeName(e.target.value)}
											placeholder="Department"
										/>
										<p className="text-muted-foreground text-xs">Usually Department or Client.</p>
									</div>
									<div className="space-y-2">
										<Label htmlFor="suborg-photo">Branding photo</Label>
										<Input
											ref={photoInputRef}
											id="suborg-photo"
											type="file"
											accept="image/png,image/jpeg,image/webp,image/gif"
											onChange={e => {
												const file = e.target.files?.[0] ?? null
												setPhotoFile(file)
											}}
										/>
										<p className="text-muted-foreground text-xs">
											Optional logo shown on DocOnChain emails and the signing page (PNG/JPEG, max
											5MB).
										</p>
										{photoFile && photoPreviewUrl ? (
											<div className="bg-background flex items-center gap-3 rounded-md border p-2">
												{/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
												<img
													src={photoPreviewUrl}
													alt="Branding preview"
													className="size-12 rounded object-contain"
												/>
												<div className="min-w-0 flex-1">
													<p className="truncate text-sm font-medium">{photoFile.name}</p>
													<p className="text-muted-foreground text-xs">
														{(photoFile.size / 1024).toFixed(1)} KB
													</p>
												</div>
												<Button
													type="button"
													variant="ghost"
													size="sm"
													onClick={clearPhotoSelection}
												>
													Remove
												</Button>
											</div>
										) : null}
									</div>
								</div>
							) : null}

							<div className="relative py-1">
								<div className="absolute inset-0 flex items-center" aria-hidden>
									<span className="w-full border-t" />
								</div>
								<div className="relative flex justify-center text-xs uppercase">
									<span className="bg-popover text-muted-foreground px-2">or link existing</span>
								</div>
							</div>

							<div className="space-y-2">
								<Label htmlFor="suborg-link">DocOnChain sub-org UUID</Label>
								<Input
									id="suborg-link"
									value={linkUuid}
									onChange={e => setLinkUuid(e.target.value)}
									placeholder="Paste UUID to skip DocOnChain create"
									className="font-mono text-xs"
								/>
								<p className="text-muted-foreground text-xs">
									If set, local create only links this UUID — DocOnChain create is skipped.
								</p>
							</div>
						</section>
					</div>

					<DialogFooter className="bg-popover mx-0 mb-0 shrink-0 rounded-none border-t px-6 py-3 sm:justify-end">
						<Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onCreate()} disabled={createOrg.isPending}>
							{createOrg.isPending ? "Creating…" : "Create sub-org"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={transferOpen} onOpenChange={setTransferOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Transfer DocOnChain credits</DialogTitle>
						<DialogDescription>
							Move signing credits from the parent DocOnChain org to{" "}
							<strong>{transferTarget?.name}</strong>.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5 py-2">
						<Label htmlFor="dc-transfer-credits">Credits</Label>
						<Input
							id="dc-transfer-credits"
							type="number"
							min={1}
							value={transferAmount}
							onChange={e => setTransferAmount(e.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => void onTransfer()}
							disabled={transferCredits.isPending}
						>
							{transferCredits.isPending ? "Transferring…" : "Transfer"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
				</>
			) : null}

			<Dialog
				open={memberOpen}
				onOpenChange={open => {
					setMemberOpen(open)
					if (!open) setMemberTarget(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Add DocOnChain member</DialogTitle>
						<DialogDescription>
							Add someone to <strong>{memberTarget?.name}</strong>. Existing Quanby users are
							usually already on the parent org from login — we move them into this sub-org
							automatically. New DocOnChain emails may receive an invite.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-1">
						<div className="space-y-2">
							<Label htmlFor="dc-member-email">Email</Label>
							<Input
								id="dc-member-email"
								type="email"
								value={memberEmail}
								onChange={e => setMemberEmail(e.target.value)}
								placeholder="colleague@firm.com"
								autoComplete="email"
							/>
						</div>
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="dc-member-first">First name</Label>
								<Input
									id="dc-member-first"
									value={memberFirstName}
									onChange={e => setMemberFirstName(e.target.value)}
									placeholder="Juan"
									autoComplete="given-name"
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="dc-member-last">Last name</Label>
								<Input
									id="dc-member-last"
									value={memberLastName}
									onChange={e => setMemberLastName(e.target.value)}
									placeholder="Dela Cruz"
									autoComplete="family-name"
								/>
							</div>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-member-role">Role</Label>
							<Select
								value={memberRole}
								onValueChange={v => {
									if (v === "Member" || v === "Admin") setMemberRole(v)
								}}
							>
								<SelectTrigger id="dc-member-role" className="w-full">
									<SelectValue>{memberRole}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="Member">Member</SelectItem>
									<SelectItem value="Admin">Admin</SelectItem>
								</SelectContent>
							</Select>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setMemberOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onAddMember()} disabled={addMember.isPending}>
							{addMember.isPending ? "Adding…" : "Add member"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={membersListOpen}
				onOpenChange={open => {
					setMembersListOpen(open)
					if (!open) setMembersListTarget(null)
				}}
			>
				<DialogContent className="flex max-h-[min(90dvh,36rem)] w-full flex-col gap-3 overflow-hidden sm:max-w-2xl">
					<DialogHeader className="min-w-0 shrink-0 pr-8">
						<DialogTitle>DocOnChain members</DialogTitle>
						<DialogDescription className="text-balance">
							Members currently in <strong>{membersListTarget?.name}</strong>. Use{" "}
							<strong>Move to parent</strong> to return someone to the main DocOnChain organization
							(Quanby).
						</DialogDescription>
					</DialogHeader>
					<div className="min-h-0 min-w-0 flex-1 overflow-hidden py-0">
						{membersQ.isLoading ? <Skeleton className="h-28 w-full" /> : null}
						{membersQ.isError ? (
							<p className="text-destructive text-sm">
								{getOrpcMutationErrorMessage(membersQ.error) ??
									"Could not load DocOnChain members."}
							</p>
						) : null}
						{!membersQ.isLoading && !membersQ.isError ? (
							existingMembers.length === 0 ? (
								<p className="text-muted-foreground text-sm">No members yet on this sub-org.</p>
							) : (
								<div className="border-border max-h-72 min-w-0 overflow-x-auto overflow-y-auto rounded-md border">
									<Table className="w-full min-w-[36rem] table-fixed">
										<TableHeader>
											<TableRow>
												<TableHead className="w-[22%]">Name</TableHead>
												<TableHead className="w-[36%]">Email</TableHead>
												<TableHead className="w-[14%]">Role</TableHead>
												<TableHead className="w-[14%]">Status</TableHead>
												<TableHead className="w-[14%] text-right">Actions</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{existingMembers.map(member => (
												<TableRow key={member.id ?? `${member.email}-${member.role}`}>
													<TableCell className="truncate font-medium" title={member.name}>
														{member.name}
													</TableCell>
													<TableCell
														className="text-muted-foreground truncate text-sm"
														title={member.email}
													>
														{member.email}
													</TableCell>
													<TableCell>
														<Badge variant="outline" className="text-[10px] capitalize">
															{member.role}
														</Badge>
													</TableCell>
													<TableCell className="text-muted-foreground truncate text-sm">
														{member.status ?? "—"}
													</TableCell>
													<TableCell className="text-right">
														<Tooltip>
															<TooltipTrigger
																render={
																	<Button
																		type="button"
																		variant="ghost"
																		size="icon-sm"
																		disabled={!member.id || moveToParent.isPending}
																		aria-label={`Move ${member.email || member.name} to parent organization`}
																		onClick={() => void onMoveMemberToParent(member)}
																	/>
																}
															>
																<HugeiconsIcon
																	icon={UserRemove01Icon}
																	className="size-4"
																	strokeWidth={2}
																/>
															</TooltipTrigger>
															<TooltipContent>Move to parent</TooltipContent>
														</Tooltip>
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							)
						) : null}
					</div>
					<DialogFooter className="mx-0 mb-0 w-full min-w-0 shrink-0">
						<Button type="button" variant="outline" onClick={() => setMembersListOpen(false)}>
							Close
						</Button>
						<Button
							type="button"
							onClick={() => {
								if (!membersListTarget) return
								setMemberTarget(membersListTarget)
								setMembersListOpen(false)
								setMemberOpen(true)
							}}
						>
							Add member
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{canManageDoconchainCredentials ? (
				<Dialog
					open={credsOpen}
					onOpenChange={open => {
						setCredsOpen(open)
						if (!open) {
							setCredsTarget(null)
							setRevealCreds(false)
						}
					}}
				>
					<DialogContent className="sm:max-w-lg">
						<DialogHeader>
							<DialogTitle>DocOnChain API credentials</DialogTitle>
							<DialogDescription>
								From DocOnChain create-sub-org response (<code>data.client_key</code> /{" "}
								<code>data.client_secret</code>). Used to mint ENP Bearers for{" "}
								<strong>{credsTarget?.name}</strong>. Parent org credentials stay in backend env.
							</DialogDescription>
						</DialogHeader>
						<div className="grid gap-3 py-1">
							<div className="grid gap-1.5">
								<Label htmlFor="dc-client-key">Client key</Label>
								<Input
									id="dc-client-key"
									type={revealCreds ? "text" : "password"}
									autoComplete="off"
									value={credsKey}
									onChange={e => setCredsKey(e.target.value)}
									placeholder="U2FsdGVkX1+…"
									className="font-mono text-xs"
								/>
							</div>
							<div className="grid gap-1.5">
								<Label htmlFor="dc-client-secret">Client secret</Label>
								<Input
									id="dc-client-secret"
									type={revealCreds ? "text" : "password"}
									autoComplete="off"
									value={credsSecret}
									onChange={e => setCredsSecret(e.target.value)}
									placeholder="••••••••"
									className="font-mono text-xs"
								/>
							</div>
							<label className="flex items-center gap-2 text-sm">
								<input
									type="checkbox"
									checked={revealCreds}
									onChange={e => setRevealCreds(e.target.checked)}
								/>
								Reveal values
							</label>
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setCredsOpen(false)}>
								Cancel
							</Button>
							<Button type="button" onClick={() => void onSaveCreds()} disabled={updateOrg.isPending}>
								{updateOrg.isPending ? "Saving…" : "Save credentials"}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			) : null}

			{canManageSubOrgLifecycle ? (
				<AlertDialog
					open={Boolean(deleteTarget)}
					onOpenChange={open => {
						if (!open) setDeleteTarget(null)
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
							<AlertDialogDescription>
								This removes the local sub-organization
								{deleteTarget?.doconchainSubOrgUuid
									? " and deletes the linked DocOnChain sub-org (only if it has no members)."
									: "."}{" "}
								This cannot be undone.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={softDeleteOrg.isPending}>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={softDeleteOrg.isPending}
								onClick={e => {
									e.preventDefault()
									void onDelete()
								}}
							>
								{softDeleteOrg.isPending ? "Deleting…" : "Delete"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}
		</div>
	)
}
