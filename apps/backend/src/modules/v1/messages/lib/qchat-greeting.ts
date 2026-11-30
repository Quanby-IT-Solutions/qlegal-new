import type { DmParticipantKind } from "./client-ena-dm"

const QCHAT_GREETING_BODY = [
	"Thank you for messaging. We have received your query and our team will assist you shortly.",
	"",
	"In the meantime, feel free to leave any details, document links, or specific questions here so we can assist you right away when we reply.",
	"",
	"Thank you for your patience!",
].join("\n")

/**
 * Automated support-desk greeting posted when a user opens a QLegal team/desk thread.
 * Generated at send time (stored as a normal DM after that). Only effective ENPs are
 * addressed as "Attorney"; clients and every other role get a role-neutral "Hello!".
 */
export function qChatGreetingSalutation(kind: DmParticipantKind | null | undefined): string {
	return kind === "enp" ? "Hello, Attorney!" : "Hello!"
}

export function qChatGreetingFor(kind: DmParticipantKind | null | undefined): string {
	return `${qChatGreetingSalutation(kind)} ${QCHAT_GREETING_BODY}`
}

