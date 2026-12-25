import {
  Link,
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";
import { memo, useEffect, useState } from "react";
import {
  Package,
  ShoppingCart,
  Store,
  UtensilsCrossed,
} from "~/components/Icons";
import { ProfileProvider } from "~/contexts/ProfileContext";

const NAV_ITEMS = [
  { to: "/$profileId", icon: ShoppingCart, label: "List" },
  { to: "/$profileId/dishes", icon: UtensilsCrossed, label: "Dishes" },
  { to: "/$profileId/ingredients", icon: Package, label: "Ingredients" },
  { to: "/$profileId/stores", icon: Store, label: "Stores" },
] as const;

// Detect when the virtual keyboard is open by comparing visual viewport to window height.
function useIsKeyboardOpen() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const threshold = 100;
    const onResize = () => {
      setIsOpen(window.innerHeight - viewport.height > threshold);
    };

    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  return isOpen;
}

export const Route = createFileRoute("/$profileId")({
  component: ProfileLayout,
});

function ProfileLayout() {
  const { profileId } = Route.useParams();

  return (
    <ProfileProvider profileId={profileId}>
      <Outlet />
      <BottomNav profileId={profileId} />
    </ProfileProvider>
  );
}

const BottomNav = memo(function BottomNavComponent({
  profileId,
}: {
  profileId: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const keyboardOpen = useIsKeyboardOpen();

  if (keyboardOpen) return null;

  return (
    <nav className="bottom-nav">
      {NAV_ITEMS.map((item) => {
        const itemPath = item.to.replace("$profileId", profileId);
        const isActive =
          item.to === "/$profileId"
            ? pathname === `/${profileId}` || pathname === `/${profileId}/`
            : pathname.startsWith(itemPath);
        return (
          <Link
            key={item.to}
            to={item.to}
            params={{ profileId }}
            className={`bottom-nav-item ${isActive ? "bottom-nav-item-active" : ""}`}
          >
            <item.icon className="w-6 h-6" />
            <span className="text-xs font-medium">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
});
