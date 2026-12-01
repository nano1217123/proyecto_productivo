import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const portadas = await import("./groupCovers.js");
const { GROUP_COVERS, groupCoverStyle } = portadas.default?.groupCoverStyle ? portadas.default : portadas;
const grupos = await import("./muscleGroups.js");
const { muscleGroups } = grupos.default?.muscleGroups ? grupos.default : grupos;
const publico = new URL("../../../../public", import.meta.url);

test("cada portada corresponde a un grupo real y su archivo WebP existe", () => {
  const slugs = new Set(muscleGroups.map(({ slug }) => slug));
  assert.deepEqual(Object.keys(GROUP_COVERS).sort(), ["biceps", "espalda", "hombros", "pecho", "triceps"]);
  for (const [slug, ruta] of Object.entries(GROUP_COVERS)) {
    assert.ok(slugs.has(slug), `${slug} no es un grupo de la pantalla`);
    assert.equal(ruta, `/images/grupos-musculares/${slug}.webp`);
    assert.ok(existsSync(fileURLToPath(new URL(`.${ruta}`, publico.href + "/"))), `falta ${ruta}`);
  }
});

test("los grupos con portada la usan con un velo oscuro; los demás conservan el fondo actual", () => {
  const estilo = groupCoverStyle("pecho");
  assert.match(estilo.backgroundImage, /^linear-gradient\(90deg.*linear-gradient\(0deg.*url\("\/images\/grupos-musculares\/pecho\.webp"\)$/);
  assert.equal(estilo.backgroundSize, "cover");
  for (const slug of ["brazos", "piernas", "muslos", "gluteos", "pantorrillas", "abdominales", "cintura", "espalda-baja", "no-existe"]) {
    assert.equal(groupCoverStyle(slug), undefined, slug);
  }
});
