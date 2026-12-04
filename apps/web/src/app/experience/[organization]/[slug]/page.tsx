import { notFound } from "next/navigation";
import Viewer from "./viewer";

export default async function ExperiencePage({ params }: { params: Promise<{ organization: string; slug: string }> }) {
  const { organization, slug } = await params;
  const base = process.env.EXPERIENCE_API_URL;
  if (!base) return <main>Serviço de experiências não configurado.</main>;
  const response = await fetch(new URL("/experiences/" + encodeURIComponent(organization) + "/" + encodeURIComponent(slug), base), { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Experience unavailable");
  return <Viewer experience={await response.json()} />;
}
