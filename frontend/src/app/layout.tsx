import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
    <html lang="es">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {/* Apply the stored UI language before hydration so `lang` matches the rendered copy. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var l=localStorage.getItem('archetype_nba_lang');if(l==='en'||l==='es'){document.documentElement.lang=l;}}catch(e){}",
          }}
        />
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
