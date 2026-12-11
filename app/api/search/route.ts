import { NextRequest } from "next/server";
import { search } from "@/lib/search";

export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const list = (k: string) => p.getAll(k).filter(Boolean);
  const tri = p.get("tri");
  return Response.json(
    search({
      q: p.get("q") ?? "",
      type: list("type"),
      juridiction: list("juridiction"),
      affaire: list("affaire"),
      tri: tri === "montant" || tri === "nom" ? tri : "pertinence",
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
