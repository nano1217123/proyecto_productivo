import LegalDocument from "@/src/features/legal/LegalDocument";
import { terminos } from "@/src/features/legal/content.mjs";

export const metadata = {
  title: terminos.titulo,
  description: terminos.descripcion,
  alternates: { canonical: "/terminos" },
  robots: { index: true, follow: true },
};

export default function Page() {
  return <LegalDocument documento={terminos} />;
}
