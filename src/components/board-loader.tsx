"use client"

import dynamic from "next/dynamic"

// The board reads browser-only storage and audio APIs, so it renders on the client only.
export const BoardLoader = dynamic(
  () => import("@/components/sfx-board").then((m) => m.SfxBoard),
  { ssr: false, loading: () => <div className="h-dvh w-full" /> }
)
