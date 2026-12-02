import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/gates")({
  component: GateLayout,
});

function GateLayout() {
  return <Outlet />;
}
