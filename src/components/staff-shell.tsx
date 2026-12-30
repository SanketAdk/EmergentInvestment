import type { ReactNode } from "react";
import { staffGate } from "@/lib/auth/session";
import { isManagerRole, type StaffArea } from "@/lib/auth/types";
import { PrivateShell, staffMenu } from "./private-shell";

type Props = {
  area: string;
  /** The menu item that is open: its address. */
  current: string;
  logOutTo: StaffArea;
  children: ReactNode;
};

/**
 * The frame of /admin and /investors. The page itself has checked the caller. The
 * role is read again only for the menu, which is no protection.
 */
export async function StaffShell(props: Props) {
  const gate = await staffGate();
  const isManager = gate.step === "ready" && isManagerRole(gate.caller.role);
  return <PrivateShell {...props} menu={staffMenu(isManager)} />;
}
