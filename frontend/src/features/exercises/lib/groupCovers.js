// Portadas locales de las tarjetas de grupos musculares (frontend/public).
// Solo se listan los grupos que tienen imagen: el resto conserva el fondo
// actual de la tarjeta y no se pide ningún archivo. Las imágenes de cada
// ejercicio siguen viniendo de Cloudinary.
export const GROUP_COVERS = {
  pecho: "/images/grupos-musculares/pecho.webp",
  espalda: "/images/grupos-musculares/espalda.webp",
  hombros: "/images/grupos-musculares/hombros.webp",
  biceps: "/images/grupos-musculares/biceps.webp",
  triceps: "/images/grupos-musculares/triceps.webp",
  brazos: "/images/grupos-musculares/brazos.webp",
  piernas: "/images/grupos-musculares/piernas.webp",
  muslos: "/images/grupos-musculares/muslos.webp",
  gluteos: "/images/grupos-musculares/gluteos.webp",
  pantorrillas: "/images/grupos-musculares/pantorrillas.webp",
  abdominales: "/images/grupos-musculares/abdominales.webp",
  cintura: "/images/grupos-musculares/cintura.webp",
  "espalda-baja": "/images/grupos-musculares/espalda-baja.webp",
};

// Degradado sobre la portada: refuerza el contraste solo donde van el número,
// el título y la flecha (izquierda y base). Las portadas ya tienen la mitad
// izquierda oscura, así que el velo se desvanece antes del músculo resaltado.
const VELO = "linear-gradient(90deg, rgba(23,24,23,.85) 0%, rgba(23,24,23,.45) 35%, rgba(23,24,23,0) 60%), "
  + "linear-gradient(0deg, rgba(23,24,23,.6) 0%, rgba(23,24,23,0) 32%)";

// Estilo de fondo de la tarjeta, o undefined si el grupo no tiene portada.
export function groupCoverStyle(slug) {
  const cover = GROUP_COVERS[slug];
  if (!cover) return undefined;
  return {
    backgroundImage: `${VELO}, url("${cover}")`,
    backgroundSize: "cover",
    backgroundPosition: "right center",
    backgroundRepeat: "no-repeat",
  };
}
