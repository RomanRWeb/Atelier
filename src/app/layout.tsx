import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Atelier 19",
  title: "Atelier 19 — конфигуратор кресла",
  description:
    "3D-конфигуратор кресла: материалы, обивка, цена и конфигурация по ссылке.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "Atelier 19",
    url: "/",
    title: "Atelier 19 — 3D-конфигуратор мебели",
    description:
      "Кресло на glTF и параметрический стол со схемой, спецификацией и печатной сметой — прямо в браузере.",
  },
  twitter: {
    card: "summary",
    title: "Atelier 19 — 3D-конфигуратор мебели",
    description:
      "Кресло на glTF и параметрический стол со схемой, спецификацией и печатной сметой — прямо в браузере.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(location.search.length>1)document.documentElement.setAttribute('data-url-pending','1')}catch(e){}",
          }}
        />
        <noscript>
          <style>{`html[data-url-pending] [data-app-layout]{visibility:visible!important}html[data-url-pending] [data-boot-message]{display:none!important}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
