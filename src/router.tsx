import { createRouter } from "@tanstack/react-router";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
  if (!convexUrl) {
    console.error("missing envar VITE_CONVEX_URL");
  }
  const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

  const router = createRouter({
    routeTree,
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultErrorComponent: (err) => (
      <p>{err.error instanceof Error ? err.error.stack : String(err.error)}</p>
    ),
    defaultNotFoundComponent: () => <p>not found</p>,
    Wrap: ({ children }) =>
      convex ? (
        <ConvexProvider client={convex}>{children}</ConvexProvider>
      ) : (
        <>{children}</>
      ),
  });

  return router;
}
