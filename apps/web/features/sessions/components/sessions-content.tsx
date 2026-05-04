"use client"

import * as React from "react"

import { useMutation } from "@tanstack/react-query"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { orpcClient } from "@/services/orpc/client"

import type { DraftNotarialAct, LobbyState, SessionPhase, SidePanelTab } from "../lib/fixtures"
import { createInitialSessionState } from "../lib/fixtures"
import { DraftActForm } from "./draft-act-form"
import { SessionLobby } from "./session-lobby"
import { SessionRoom } from "./session-room"

const PHASES: { value: SessionPhase; label: string }[] = [
	{ value: "lobby", label: "Lobby" },
	{ value: "in_session", label: "In Session" },
	{ value: "draft_act", label: "Draft Act" },
	{ value: "finalized", label: "Finalized" },
]

export function SessionsContent() {
	const [state, setState] = React.useState(createInitialSessionState)

	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- OpenAPI client vs contract inference gap
	const client = orpcClient as any

	const finalizeDraft = useMutation({
		mutationFn: async (input: {
			appointmentId?: string
			draft: {
				documentTitle: string
				notarizationType: string
				parties: string
				pageNo: string
				bookNo: string
				fee: string
				description: string
			}
		}) => client.registry.finalizeSessionDraft(input) as Promise<{ id: string }>,
	})
	const bulkScSync = useMutation({
		mutationFn: async (input: { actIds: string[] }) => client.registry.bulkScSync(input),
	})

	function patch(updates: Partial<typeof state>) {
		setState((prev) => ({ ...prev, ...updates }))
	}

	async function persistDraftToRegistry() {
		const act = await finalizeDraft.mutateAsync({
			appointmentId: state.appointmentId,
			draft: {
				documentTitle: state.draftAct.documentTitle,
				notarizationType: state.draftAct.notarizationType,
				parties: state.draftAct.parties,
				pageNo: state.draftAct.pageNo,
				bookNo: state.draftAct.bookNo,
				fee: state.draftAct.fee,
				description: state.draftAct.description,
			},
		})
		patch({ registryActId: act.id, phase: "finalized" })
	}

	async function syncRegistryToSc(actId: string) {
		await bulkScSync.mutateAsync({ actIds: [actId] })
	}

	function handleJoinSession() {
		patch({ phase: "in_session" })
	}

	function handleRetry() {
		patch({ lobbyState: "preparing" })
		setTimeout(() => patch({ lobbyState: "ready" }), 1500)
	}

	function handleEndSession() {
		patch({ phase: "draft_act", registryActId: null })
	}

	function handleLeave() {
		patch({ phase: "lobby", lobbyState: "ready" })
	}

	function handleSendChat(text: string) {
		setState((prev) => ({
			...prev,
			chat: [
				...prev.chat,
				{
					id: `msg-${Date.now()}`,
					senderId: "p-enp",
					senderName: "Maria Cruz",
					text,
					timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
				},
			],
		}))
	}

	function handleUpdateDraft(updates: Partial<DraftNotarialAct>) {
		setState((prev) => ({
			...prev,
			draftAct: { ...prev.draftAct, ...updates },
		}))
	}

	const showDraftAct = state.phase === "draft_act" || state.phase === "finalized"

	return (
		<div className="space-y-4">
			{/* Fixture phase selector */}
			<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
				<CardContent className="py-3">
					<div className="flex flex-wrap items-end gap-4">
						<div className="flex items-center gap-2">
							<Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
								Fixture
							</Badge>
							<span className="text-xs font-medium">Phase</span>
						</div>
						<div className="space-y-1.5">
							<Select
								value={state.phase}
								onValueChange={(v) => patch({ phase: v as SessionPhase })}
							>
								<SelectTrigger className="w-40">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{PHASES.map((p) => (
										<SelectItem key={p.value} value={p.value}>
											{p.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<Button
							variant="outline"
							size="sm"
							onClick={() => setState(createInitialSessionState())}
						>
							Reset
						</Button>
					</div>
				</CardContent>
			</Card>

			{/* Phase content */}
			{state.phase === "lobby" && (
				<SessionLobby
					lobbyState={state.lobbyState}
					onJoin={handleJoinSession}
					onRetry={handleRetry}
					onChangeLobbyState={(s: LobbyState) => patch({ lobbyState: s })}
				/>
			)}

			{state.phase === "in_session" && (
				<SessionRoom
					participants={state.participants}
					documents={state.documents}
					chat={state.chat}
					isMicOn={state.isMicOn}
					isCameraOn={state.isCameraOn}
					sidePanelTab={state.sidePanelTab}
					showSignPanel={state.showSignPanel}
					isEnp={true}
					onToggleMic={() => patch({ isMicOn: !state.isMicOn })}
					onToggleCamera={() => patch({ isCameraOn: !state.isCameraOn })}
					onLeave={handleLeave}
					onOpenSignPanel={() => patch({ showSignPanel: !state.showSignPanel })}
					onEndSession={handleEndSession}
					onSidePanelTabChange={(tab: SidePanelTab) => patch({ sidePanelTab: tab })}
					onSendChat={handleSendChat}
				/>
			)}

			{showDraftAct && (
				<DraftActForm
					draft={state.draftAct}
					onUpdate={handleUpdateDraft}
					registryActId={state.registryActId}
					onFinalizeToRegistry={persistDraftToRegistry}
					onScSync={syncRegistryToSc}
				/>
			)}
		</div>
	)
}
