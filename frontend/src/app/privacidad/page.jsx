import LegalDocument from "@/src/features/legal/LegalDocument";
import { privacidad } from "@/src/features/legal/content.mjs";

export const metadata = {
  title: privacidad.titulo,
  description: privacidad.descripcion,
  alternates: { canonical: "/privacidad" },
  robots: { index: true, follow: true },
};

export default function Page() {
  return <LegalDocument documento={privacidad} />;
}
