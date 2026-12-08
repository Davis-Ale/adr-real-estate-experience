import { Suspense } from "react";
import { Experience } from "@/experience/experience";

export default function Page({ params, searchParams }: PageProps<"/experience/[organization]/[slug]">) {
  return <Suspense fallback={<main>Carregando experiência</main>}><PublishedExperience params={params} searchParams={searchParams} /></Suspense>;
}

async function PublishedExperience({ params, searchParams }: PageProps<"/experience/[organization]/[slug]">) {
  const { organization, slug } = await params;
  const query = await searchParams;
  return <Experience slug={slug} org={organization} visita={typeof query.visita === "string" ? query.visita : undefined} />;
}
