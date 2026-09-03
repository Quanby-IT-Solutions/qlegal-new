/** HyperVerge Logs API is often empty right after SDK callback; retry before giving up. */
export const HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS = [0, 2000, 4000, 6000, 10000] as const

export const sleepMs = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
