import { createFileRoute, redirect } from "@tanstack/react-router";
import { generateProfileId } from "~/lib/profileId";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    // Generate a new 8-character profile ID and redirect.
    const profileId = generateProfileId(8);
    throw redirect({ to: "/$profileId", params: { profileId } });
  },
  component: () => null,
});
