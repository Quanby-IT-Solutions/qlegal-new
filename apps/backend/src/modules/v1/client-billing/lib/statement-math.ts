/** Platform amount due on every billing statement. The arrangement is paid outside QLegal. */
export const PLATFORM_DUE_PHP = 0 as const

export function arrangementTotalPhp(amounts: number[]): number {
	return amounts.reduce((sum, amount) => sum + amount, 0)
}
