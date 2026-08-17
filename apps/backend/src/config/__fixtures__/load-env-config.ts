// Importing for its side effect: `createEnv(...)` in ../env.config validates `process.env`
// at module load time and throws synchronously if a required field is missing/invalid. Run via
// `tsx` from production-env-contract.spec.ts so a missing var produces a real non-zero exit,
// exactly like the compiled backend would fail to boot.
import "../env.config"
