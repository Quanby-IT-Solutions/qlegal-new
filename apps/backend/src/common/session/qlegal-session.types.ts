export type QlegalRole = "enp" | "client" | "none"

export interface QlegalSessionContext {
	userId: string
	role: QlegalRole
	subOrgIds: string[]
}
