import "@uranus/design/styles.css";
import "@uranus/shared/base.css";
import { UpdatePrompt } from "@uranus/shared/components/UpdatePrompt";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>,
);
