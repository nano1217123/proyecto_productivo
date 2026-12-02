import CentroReportes from "@/src/features/reports/CentroReportes";
import "@/src/features/reports/reports.css";

export const metadata = { title: "Centro de reportes" };

export default async function ReportesPage({ searchParams }) {
  const { gym, categoria } = await searchParams;
  return <CentroReportes gym={gym} categoria={categoria} />;
}
