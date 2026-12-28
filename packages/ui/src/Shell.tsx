import localFont from "next/font/local";
import { ThemeProvider } from "./Theme";

const hypatia = localFont({ src: "./fonts/HypatiaSansPro-SemiBold.woff2", weight: "600", variable: "--font-hypatia", display: "swap" });
const archivo = localFont({
  src: [
    { path: "./fonts/ArchivoExpanded-Regular.woff2", weight: "400" },
    { path: "./fonts/ArchivoExpanded-SemiBold.woff2", weight: "600" },
  ],
  variable: "--font-archivo",
  display: "swap",
});

// As on the landing site: the header's scrolled look, and the theme chosen there (a cookie on the whole domain).
const SCROLL_STATE_SCRIPT = `(function(){var d=document.documentElement;function u(){d.toggleAttribute("data-scrolled",window.scrollY>40)}u();window.addEventListener("scroll",u,{passive:true})})()`;
const THEME_FROM_COOKIE_SCRIPT = `try{var m=document.cookie.match(/(?:^|; )theme=(light|dark)/);if(m)localStorage.setItem("theme",m[1])}catch(e){}`;
const themeInit = (theme: string) => `(function(){try{var d=document.documentElement,s=localStorage.getItem("theme")||"${theme}",t=s==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):s;d.setAttribute("data-theme",t);d.style.colorScheme=t}catch(e){}})()`;

/** The document every app shares: fonts, light/dark theme, and the Tavaro band on top of anything printed or saved as a PDF
    (`paper` is what the band says beside the logo). `theme` is for whoever hasn't chosen one. Each app's layout imports globals.css first. */
export function Shell({ paper, theme = "system", children }: { paper: React.ReactNode; theme?: "system" | "light"; children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${hypatia.variable} ${archivo.variable}`} suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        {/* Plain, not next/script: that one waits for the page's code, and until then a slow page is drawn in the wrong theme. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `${SCROLL_STATE_SCRIPT};${THEME_FROM_COOKIE_SCRIPT};${themeInit(theme)}` }} />
      </head>
      <body>
        <ThemeProvider defaultTheme={theme}>
          <div className="paper-band">
            <span className="logo-art" role="img" aria-label="Tavaro" />
            <p>{paper}</p>
          </div>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
