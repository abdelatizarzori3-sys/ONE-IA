import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  // API handlers enforce their own session and authorization checks.
  // Let them return JSON instead of middleware redirecting fetch() to HTML.
  publicRoutes: ["/", "/api", "/auth/sign-in"],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
