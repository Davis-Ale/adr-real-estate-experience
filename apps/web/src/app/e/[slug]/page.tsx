import { Experience } from "@/experience/experience";
import { Suspense } from "react";

export default function Page({ params, searchParams }: PageProps<"/e/[slug]">) {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100dvh",
            display: "grid",
            placeItems: "center",
            background: "#121a16",
            color: "#f6f3ec",
          }}
        >
          <h1 style={{ fontFamily: "var(--font-display), serif", fontWeight: 460, fontSize: "3rem" }}>Campo Comprido</h1>
        </main>
      }
    >
      <ExperienceRoute params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ExperienceRoute({ params, searchParams }: PageProps<"/e/[slug]">) {
  const { slug } = await params;
  const query = await searchParams;
  const visita = typeof query.visita === "string" ? query.visita : undefined;
  return <Experience slug={slug} visita={visita} org={typeof query.org === "string" ? query.org : undefined} />;
}
