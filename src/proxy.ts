import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  // Keep the app's sign-in screen reachable before a session exists.
  publicRoutes: ["/", "/api", "/auth/sign-in"],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
