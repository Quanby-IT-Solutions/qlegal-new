/**
 * Tests assume Philippine local time. Setting TZ in a per-file setup is too late under the
 * Windows thread pool, so pin it once before any worker starts.
 */
export default function setup() {
	process.env.TZ = "Asia/Manila"
}
