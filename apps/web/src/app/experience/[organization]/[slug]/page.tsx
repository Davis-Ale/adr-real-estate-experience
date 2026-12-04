import { Suspense } from "react";
import { notFound } from "next/navigation";
import Viewer from "./viewer";

export default function Page({ params, searchParams }: PageProps<"/experience/[organization]/[slug]">) {
  return (
    <Suspense fallback={<main>Campo Comprido</main>}>
      <PublishedExperience params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PublishedExperience({ params }: PageProps<"/experience/[organization]/[slug]">) {
  const { organization, slug } = await params;
  const base = process.env.EXPERIENCE_API_URL;
  if (!base) {
    return <main>Serviço de experiências não configurado.</main>;
  }
  const response = await fetch(
    new URL(`/experiences/${encodeURIComponent(organization)}/${encodeURIComponent(slug)}`, base),
    { cache: "no-store" },
  );
  if (response.status === 404) {
    notFound();
  }
  if (!response.ok) {
    throw new Error("Experience unavailable");
  }
  return <Viewer experience={await response.json()} />;
}
