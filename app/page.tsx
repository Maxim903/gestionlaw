import { Suspense } from "react";
import { documents } from "@/lib/search";
import Console from "./console";

export default function Page() {
  const affaires = new Set(documents.map((d) => d.affaire)).size;
  return (
    <Suspense>
      <Console corpus={documents.length} affaires={affaires} />
    </Suspense>
  );
}
