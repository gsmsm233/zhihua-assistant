import { createRoot } from "react-dom/client";
import App from "./App";
import { ToastProvider } from "./components/Toast";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

const params = new URLSearchParams(window.location.search);
const forceMobile = params.get("mobile") === "1";
const capacitor = (window as unknown as {
  Capacitor?: { isNativePlatform?: () => boolean };
}).Capacitor;
const isNative = Boolean(capacitor?.isNativePlatform?.());
const isIpad =
  /iPad/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

if (forceMobile) {
  try {
    sessionStorage.setItem("zhihua.forceMobile", "1");
  } catch {
    // Optional session storage.
  }
}

let manualMobile = forceMobile;
try {
  manualMobile = manualMobile || sessionStorage.getItem("zhihua.forceMobile") === "1";
} catch {
  // Optional session storage.
}

if (isIpad && !isNative && !manualMobile && window.location.pathname !== "/ipad") {
  window.location.replace("/ipad" + (window.location.search || ""));
}

createRoot(root).render(
  <ToastProvider>
    <App />
  </ToastProvider>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const capacitor = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  const isNative = Boolean(capacitor?.isNativePlatform?.());
  if (!isNative) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register(new URL("sw.js", document.baseURI).href)
        .catch(() => {
          // Offline support is optional; the app works without it.
        });
    });
  }
}
