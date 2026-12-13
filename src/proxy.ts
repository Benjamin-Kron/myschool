import { NextResponse, type NextRequest } from "next/server";

/**
 * Vérification optimiste : sans cookie de session, on renvoie tout de suite vers la connexion.
 * La vérification réelle (session valide, compte actif) se fait dans la DAL à chaque requête.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("ms_session")) {
    return NextResponse.redirect(new URL("/connexion", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/accueil/:path*",
    "/eleves/:path*",
    "/classes/:path*",
    "/journal/:path*",
    "/emploi-du-temps/:path*",
    "/appel/:path*",
    "/vie-scolaire/:path*",
  ],
};
