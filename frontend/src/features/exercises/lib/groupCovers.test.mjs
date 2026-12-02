import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const portadas = await import("./groupCovers.js");
const { GROUP_COVERS, groupCoverStyle } = portadas.default?.groupCoverStyle ? portadas.default : portadas;
const grupos = await import("./muscleGroups.js");
const { muscleGroups } = grupos.default?.muscleGroups ? grupos.default : grupos;
const publico = new URL("../../../../public", import.meta.url);

test("los 13 grupos de la pantalla tienen portada y cada archivo WebP existe", () => {
  const slugs = new Set(muscleGroups.map(({ slug }) => slug));
  assert.equal(slugs.size, 13);
  assert.deepEqual(Object.keys(GROUP_COVERS).sort(), [...slugs].sort(), "cada grupo debe tener su portada");
  for (const [slug, ruta] of Object.entries(GROUP_COVERS)) {
    assert.ok(slugs.has(slug), `${slug} no es un grupo de la pantalla`);
    assert.equal(ruta, `/images/grupos-musculares/${slug}.webp`);
    assert.ok(existsSync(fileURLToPath(new URL(`.${ruta}`, publico.href + "/"))), `falta ${ruta}`);
  }
});

test("cada portada se usa con el velo oscuro y la figura a la derecha; un grupo desconocido conserva el fondo actual", () => {
  for (const slug of Object.keys(GROUP_COVERS)) {
    const estilo = groupCoverStyle(slug);
    assert.match(estilo.backgroundImage, new RegExp(`^linear-gradient\\(90deg.*linear-gradient\\(0deg.*url\\("/images/grupos-musculares/${slug}\\.webp"\\)$`), slug);
    assert.equal(estilo.backgroundSize, "cover");
    assert.equal(estilo.backgroundPosition, "right center");
  }
  assert.equal(groupCoverStyle("no-existe"), undefined);
});
