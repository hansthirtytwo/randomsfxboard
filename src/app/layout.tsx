import type { Metadata } from "next"
// Fonts ship inside the `geist` package, so builds don't need to reach Google Fonts.
import { GeistMono } from "geist/font/mono"
import { GeistSans } from "geist/font/sans"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

export const metadata: Metadata = {
  title: "SFX Board",
  description: "A keyboard-driven sound effects board",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable} antialiased`}>
      <body>
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      </body>
    </html>
  )
}
