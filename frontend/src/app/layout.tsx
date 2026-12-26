import type { Metadata } from "next";
import { Geist, Geist_Mono, Sofia_Sans_Semi_Condensed } from "next/font/google";
import { PreferencesProvider } from "@/context/PreferencesContext";
import { AppShell } from "@/components/layout/AppShell";
import { AppBackground } from "@/components/background/AppBackground";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Only the bet tracking pages use it, so the laboratory does not preload it.
const bettingSans = Sofia_Sans_Semi_Condensed({
  variable: "--font-betting",
  subsets: ["latin", "latin-ext"],
  preload: false,
});

export const metadata: Metadata = {
  title: "ArchetypeNBA — Sports Science & Tactical Scouting",
  description: "Plataforma de scouting avanzado, clustering K-Means multitemporada, radares 7D y métricas de impacto en la NBA.",
  icons: {
    icon: "/archetypenba-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Apply stored UI language and theme before first paint to prevent hydration flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var l=localStorage.getItem('archetype_nba_lang');if(l==='en'||l==='es'){document.documentElement.lang=l;}var t=localStorage.getItem('archetype_nba_theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}",
          }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${bettingSans.variable} antialiased`}>
        <AppBackground />
        <div className="app-content-layer">
          <PreferencesProvider>
            <AppShell>{children}</AppShell>
          </PreferencesProvider>
        </div>
      </body>
    </html>
  );
}
