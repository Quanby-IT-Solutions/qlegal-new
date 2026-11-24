/**
 * Tests assume Philippine local time. Setting TZ in a per-file setup is too late under the
 * Windows thread pool, so pin it once before any worker starts.
 */
export default function setup() {
	// eslint-disable-next-line no-restricted-properties
	process.env.TZ = "Asia/Manila"
}
