import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { renderSheet } from "./sheet";

const q = new URLSearchParams(location.search);
const root = document.getElementById("root")!;
if (q.has("sheet")) {
  renderSheet(root, Number(q.get("sheet")) || 0, q.get("part") || "buildings");
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
