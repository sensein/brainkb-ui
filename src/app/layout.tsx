import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import SessionProvider from "./components/auth/SessionProvider";
import SessionExpiryWatcher from "./components/auth/SessionExpiryWatcher";
import dynamic from "next/dynamic"; // Required for Client Component import
// Dynamically import the BrainKB Assistant client component
// import BrainKBAssistantClient from "./components/assistant/BrainKBAssistantClient";
import BrainKBAssistantWrapper from "./components/assistant/BrainKBAssistantClient";
import AssistantInitializer from "./components/assistant/AssistantInitializer";
// TanStack Query client — used by SynthScholar (and any future page that wants
// react-query primitives). Mounted high so all client subtrees share one cache.
import QueryProvider from "./components/synth-scholar/QueryProvider";

// Dynamically import SiteChrome (client component — decides Navbar/Footer vs.
// standalone marketing pages based on route; see its own doc comment)
const SiteChrome = dynamic(() => import("./components/layout/SiteChrome"), { ssr: false });
// Dynamically import the CookieConsentBanner (client component)
const CookieConsentBanner = dynamic(() => import("./components/layout/CookieConsent"), { ssr: false
});

const inter = Inter({ subsets: ["latin"] });


export const metadata: Metadata = {
  title: {
    default: "BrainKB",
    template: "%s | BrainKB",
  },
  description: "A large-scale Neuroscience Knowledge Graph Infrastructure",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

// Viewport meta — REQUIRED for mobile responsiveness. Without
// `width=device-width`, mobile browsers fall back to a ~980px layout viewport,
// so every `@media (max-width: ...)` rule (and all our responsive layouts)
// would be ignored and the site would render desktop-width and scaled down.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#101D49",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // authOptions is required: without it NextAuth renders with an empty config, so
  // the session handed to the client has only name/email — no backendToken, roles
  // or error. SessionProvider trusts this initial session and skips its own fetch,
  // so after every full page load the UI ran signed-in but tokenless (roles empty,
  // every gated tool "disabled") until the next refetch or tab focus.
  const session = await getServerSession(authOptions);

  return (
    <html lang="en">
      <head>

        <meta httpEquiv="Content-Security-Policy" content="upgrade-insecure-requests" />
      </head>
      <body className={inter.className}>
      {/* No <noscript> Tag Manager fallback: without JavaScript a visitor can't
          accept the cookie banner, and analytics load only after consent. */}
      <SessionProvider session={session}>
          {/* One place that reacts to an expired backend credential, instead of
              every feature reporting its own "please sign in" failure. */}
          <SessionExpiryWatcher/>
          <QueryProvider>
              <SiteChrome>{children}</SiteChrome>
          </QueryProvider>
      </SessionProvider>
      {/*<div className="assistant">*/}
      {/*    <BrainKBAssistantWrapper/>*/}
      {/*    <AssistantInitializer/>*/}
      {/*</div>*/}
      {/* Client-side Cookie Consent Banner */}
      <CookieConsentBanner/>


      </body>
    </html>
  );
}
