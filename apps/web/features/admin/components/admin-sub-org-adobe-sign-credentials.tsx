"use client"

import * as React from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAdminAdobeSignSubOrgCredentialsQuery,
	useRevealAdminAdobeSignSubOrgSecretMutation,
	useSaveAdminAdobeSignSubOrgCredentialsMutation,
} from "../api/admin.hooks"

/**
 * Per-firm Adobe Acrobat Sign OAuth setup. Distinct from DocOnChain's per-sub-org
 * credentials — Adobe doesn't have a "create sub-org via API" step (the firm already
 * owns their Adobe account), so this is just: enter client id/secret/API base URL,
 * save, then click Connect to run the one-time consent flow.
 */
export function AdminSubOrgAdobeSignCredentials({
	subOrgId,
	subOrgName,
}: {
	subOrgId: string
	subOrgName: string
}) {
	const credentialsQ = useAdminAdobeSignSubOrgCredentialsQuery(subOrgId)
	const saveCredentials = useSaveAdminAdobeSignSubOrgCredentialsMutation()
	const revealSecret = useRevealAdminAdobeSignSubOrgSecretMutation()

	const [oauthClientId, setOauthClientId] = React.useState("")
	const [oauthClientSecret, setOauthClientSecret] = React.useState("")
	const [apiBaseUrl, setApiBaseUrl] = React.useState("")
	const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!credentialsQ.data) return
		setOauthClientId(prev => prev || credentialsQ.data.oauthClientId || "")
		setApiBaseUrl(prev => prev || credentialsQ.data.apiBaseUrl || "")
	}, [credentialsQ.data])

	async function handleSave() {
		const clientId = oauthClientId.trim()
		const clientSecret = oauthClientSecret.trim()
		const baseUrl = apiBaseUrl.trim()
		if (!clientId || !clientSecret || !baseUrl) {
			toast.error("Client ID, client secret, and API base URL are all required")
			return
		}
		try {
			await saveCredentials.mutateAsync({
				subOrgId,
				oauthClientId: clientId,
				oauthClientSecret: clientSecret,
				apiBaseUrl: baseUrl,
			})
			setOauthClientSecret("")
			toast.success(`Adobe Sign credentials saved for ${subOrgName}`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to save Adobe Sign credentials"))
		}
	}

	async function handleReveal() {
		try {
			const revealed = await revealSecret.mutateAsync({ subOrgId })
			setRevealedSecret(revealed.oauthClientSecret)
			toast.success("Client secret revealed")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to reveal client secret"))
		}
	}

	function handleConnect() {
		window.open(`/api/v1/adobe-sign/sub-org-oauth/authorize?subOrgId=${subOrgId}`, "_blank")
	}

	const isConnected = credentialsQ.data?.isConnected ?? false
	const hasClientSecret = credentialsQ.data?.hasOauthClientSecret ?? false
	// Credentials alone are not enough: without the one-time consent flow there is no
	// refresh token, so every Adobe Sign call for this firm fails.
	const needsConnect = hasClientSecret && !isConnected

	return (
		<div className="space-y-3 rounded-md border p-4">
			<div className="flex items-center justify-between">
				<h4 className="text-sm font-medium">Adobe Sign</h4>
				<span
					className={
						isConnected
							? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700"
							: "bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs"
					}
				>
					{isConnected ? "Connected" : "Not connected"}
				</span>
			</div>

			{needsConnect ? (
				<Alert variant="destructive">
					<AlertTitle>Credentials saved but not connected</AlertTitle>
					<AlertDescription>
						This firm&apos;s Adobe Sign will not work until you complete the Connect step below.
					</AlertDescription>
				</Alert>
			) : null}

			<div className="space-y-2">
				<Label htmlFor={`adobe-client-id-${subOrgId}`}>OAuth Client ID</Label>
				<Input
					id={`adobe-client-id-${subOrgId}`}
					value={oauthClientId}
					onChange={e => setOauthClientId(e.target.value)}
					placeholder="From the firm's Adobe Developer Console API application"
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`adobe-client-secret-${subOrgId}`}>OAuth Client Secret</Label>
				<Input
					id={`adobe-client-secret-${subOrgId}`}
					type="password"
					value={oauthClientSecret}
					onChange={e => setOauthClientSecret(e.target.value)}
					placeholder={
						credentialsQ.data?.hasOauthClientSecret
							? (credentialsQ.data.oauthClientSecretMasked ?? "Already saved — enter to replace")
							: "Enter the client secret"
					}
				/>
				{credentialsQ.data?.hasOauthClientSecret ? (
					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto p-0 text-xs"
						onClick={() => void handleReveal()}
						disabled={revealSecret.isPending}
					>
						{revealedSecret ? `Revealed: ${revealedSecret}` : "Reveal current secret"}
					</Button>
				) : null}
			</div>

			<div className="space-y-2">
				<Label htmlFor={`adobe-api-base-url-${subOrgId}`}>API Base URL</Label>
				<Input
					id={`adobe-api-base-url-${subOrgId}`}
					value={apiBaseUrl}
					onChange={e => setApiBaseUrl(e.target.value)}
					placeholder="https://api.na1.adobesign.com"
				/>
			</div>

			<div className="flex gap-2">
				<Button
					type="button"
					size="sm"
					onClick={() => void handleSave()}
					disabled={saveCredentials.isPending}
				>
					{saveCredentials.isPending ? "Saving…" : "Save"}
				</Button>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={handleConnect}
					disabled={!credentialsQ.data?.hasOauthClientSecret}
					title={
						credentialsQ.data?.hasOauthClientSecret
							? "Opens Adobe's consent screen in a new tab"
							: "Save client id/secret first"
					}
				>
					{isConnected ? "Reconnect Adobe Account" : "Connect Adobe Account"}
				</Button>
			</div>
		</div>
	)
}
