"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

import type { LobbyState } from "../lib/fixtures"
import { LOBBY_STATE_CONFIG } from "../lib/fixtures"

interface SessionLobbyProps {
	lobbyState: LobbyState
	onJoin: () => void
	onRetry: () => void
	onChangeLobbyState: (state: LobbyState) => void
}

const LOBBY_STATES: LobbyState[] = [
	"preparing",
	"ready",
	"expired_invite",
	"failed_verification",
	"no_permission",
	"network_issue",
]

export function SessionLobby({ lobbyState, onJoin, onRetry, onChangeLobbyState }: SessionLobbyProps) {
	const config = LOBBY_STATE_CONFIG[lobbyState]
	const isError = ["expired_invite", "failed_verification", "no_permission", "network_issue"].includes(
		lobbyState
	)

	return (
		<div className="mx-auto max-w-md space-y-6 py-10">
			<Card>
				<CardContent className="space-y-4 py-8 text-center">
					{lobbyState === "preparing" && (
						<div className="text-muted-foreground mx-auto size-10 animate-spin rounded-full border-4 border-current border-t-transparent" />
					)}
					{lobbyState === "ready" && <div className="text-primary text-4xl">●</div>}
					{isError && <div className="text-destructive text-4xl">⚠</div>}

					<h2 className="text-lg font-semibold">{config.title}</h2>
					<p className="text-muted-foreground text-sm">{config.description}</p>

					<div className="flex justify-center gap-2 pt-2">
						{config.actionLabel && (
							<Button onClick={onJoin}>{config.actionLabel}</Button>
						)}
						{config.canRetry && (
							<Button variant="outline" onClick={onRetry}>
								Retry
							</Button>
						)}
					</div>
				</CardContent>
			</Card>

			{/* Fixture controls for cycling lobby states */}
			<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
				<CardContent className="space-y-2 py-3">
					<div className="flex items-center gap-2">
						<Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
							Fixture
						</Badge>
						<span className="text-xs font-medium">Lobby State</span>
					</div>
					<div className="flex flex-wrap gap-1">
						{LOBBY_STATES.map((s) => (
							<Button
								key={s}
								size="xs"
								variant={s === lobbyState ? "default" : "outline"}
								onClick={() => onChangeLobbyState(s)}
							>
								{s.replace(/_/g, " ")}
							</Button>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
