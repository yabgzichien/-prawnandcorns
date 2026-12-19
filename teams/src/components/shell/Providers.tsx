"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { PwaRegistration } from "./PwaInstall";
import { RoomLink } from "./RoomLink";
import { AppProvider } from "@/lib/state";
import { CampusProvider } from "@/lib/sync/CampusProvider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <RoomLink />
      <PwaRegistration />
      <CampusProvider>
        <AppProvider>{children}</AppProvider>
      </CampusProvider>
    </MotionConfig>
  );
}
