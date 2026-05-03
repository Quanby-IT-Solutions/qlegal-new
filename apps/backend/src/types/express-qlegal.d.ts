import type { QlegalSessionContext } from "../common/session/qlegal-session.types"

declare global {
	namespace Express {
		interface Request {
			qlegalSessionContext?: QlegalSessionContext | null
		}
	}
}

export {}
