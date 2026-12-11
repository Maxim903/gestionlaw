import { NextRequest, NextResponse } from "next/server";

// Protection par mot de passe (HTTP Basic) activée dès que CONSOLE_PASSWORD
// est défini dans les variables d'environnement Vercel.
export function proxy(req: NextRequest) {
  const password = process.env.CONSOLE_PASSWORD;
  if (!password) return NextResponse.next();
  const user = process.env.CONSOLE_USER || "cabinet";
  const header = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const [u, ...rest] = atob(encoded).split(":");
    if (u === user && rest.join(":") === password) return NextResponse.next();
  }
  return new NextResponse("Authentification requise", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Console cabinet", charset="UTF-8"' },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
