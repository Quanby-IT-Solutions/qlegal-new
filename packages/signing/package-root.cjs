const { join } = require("node:path")

/**
 * The @repo/signing package root.
 *
 * `__dirname` is this file's directory, so the path does not depend on
 * `process.cwd()`. A CommonJS file is what both Node ESM and Jest's loader
 * can share without `import.meta`.
 */
const packageRoot = __dirname

module.exports = {
	packageRoot,
	anchorsDirectory: join(packageRoot, "anchors"),
}
