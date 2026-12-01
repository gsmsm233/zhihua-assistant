import { createRoot } from "react-dom/client";
import App from "../App";
import { ToastProvider } from "../components/Toast";
import "../styles.css";
import "./ipad.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <ToastProvider>
    <App ipad />
  </ToastProvider>,
);
