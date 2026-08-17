"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminFirmClientInvitesQuery,
	useInviteFirmClientMutation,
	useResendFirmClientInviteMutation,
} from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

function formatWhen(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString()
}

export function AdminFirmClientsContent() {
	const profileQ = useAuthProfileMeQuery()
	const subOrgId = profileQ.data?.firmBranding?.subOrgId ?? null
	const invitesQ = useAdminFirmClientInvitesQuery(subOrgId)
	const inviteM = useInviteFirmClientMutation()
	const resendM = useResendFirmClientInviteMutation()
	const [email, setEmail] = React.useState("")
	const [name, setName] = React.useState("")

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading clients…</p>
	}

	if (!subOrgId) {
		return (
			<p className="text-muted-foreground text-sm">
				Client invites are available after your law firm organization is set up.
			</p>
		)
	}

	async function handleInvite(e: React.FormEvent) {
		e.preventDefault()
		try {
			await inviteM.mutateAsync({
				subOrgId,
				email: email.trim(),
				name: name.trim() || undefined,
			})
			setEmail("")
			setName("")
			toast.success("Invite sent")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not send invite"))
		}
	}

	const invites = invitesQ.data ?? []

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Invite a client</CardTitle>
				</CardHeader>
				<CardContent>
					<form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={e => void handleInvite(e)}>
						<div className="space-y-2">
							<Label htmlFor="firm-client-email">Email</Label>
							<Input
								id="firm-client-email"
								type="email"
								required
								value={email}
								onChange={e => setEmail(e.target.value)}
								placeholder="client@firm.ph"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="firm-client-name">Name (optional)</Label>
							<Input
								id="firm-client-name"
								value={name}
								onChange={e => setName(e.target.value)}
								placeholder="Maria Santos"
							/>
						</div>
						<Button type="submit" disabled={inviteM.isPending}>
							{inviteM.isPending ? "Sending…" : "Send invite"}
						</Button>
					</form>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Invites</CardTitle>
				</CardHeader>
				<CardContent>
					{invitesQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading invites…</p>
					) : invites.length === 0 ? (
						<p className="text-muted-foreground text-sm">No client invites yet.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Email</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Sent</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{invites.map(invite => {
									const accepted = Boolean(invite.acceptedAt)
									return (
										<TableRow key={invite.id}>
											<TableCell>{invite.email}</TableCell>
											<TableCell>
												<Badge variant={accepted ? "secondary" : "outline"}>
													{accepted ? "Accepted" : "Pending"}
												</Badge>
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{formatWhen(invite.createdAt)}
											</TableCell>
											<TableCell className="text-right">
												{accepted ? null : (
													<Button
														variant="ghost"
														size="sm"
														disabled={resendM.isPending}
														onClick={() => {
															void resendM
																.mutateAsync(invite.id)
																.then(() => toast.success("Invite resent"))
																.catch(err =>
																	toast.error(
																		getOrpcMutationErrorMessage(err, "Could not resend invite")
																	)
																)
														}}
													>
														Resend
													</Button>
												)}
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
