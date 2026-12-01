import { createRoot } from "react-dom/client";
import { StudioApp } from "./StudioApp";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(<StudioApp />);
