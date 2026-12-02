import NutritionPage from "@/src/features/nutrition/views/NutritionPage";

export const metadata = { title: "Mi nutrición" };

export default async function Page({ searchParams }) {
  const { gym, modo, vista } = await searchParams;
  return <NutritionPage gym={gym} modo={modo} initialView={vista === "alimentos" ? "catalog" : "overview"} />;
}
