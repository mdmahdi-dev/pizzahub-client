"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

// Applies the user's prefers-reduced-motion setting to every Motion
// animation in the app (transform and layout animations are skipped).
export default function MotionProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">{children}</MotionConfig>
  );
}
