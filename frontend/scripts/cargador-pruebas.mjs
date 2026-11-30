// Cargador de las pruebas del frontend (npm test). node --test lo importa en
// cada proceso de prueba: indica a tsx el tsconfig de pruebas (JSX y alias @/)
// y registra tsx para módulos ESM y CommonJS.
import { fileURLToPath } from "node:url";

process.env.TSX_TSCONFIG_PATH = fileURLToPath(new URL("../tsconfig.test.json", import.meta.url));
await import("tsx");
