import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/jetbrains-mono";
import "@xyflow/react/dist/style.css";
import "./styles/app.css";
import "./core/enforcement";
import { Boot } from "./components/Boot";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Boot>
      <HashRouter>
        <App />
      </HashRouter>
    </Boot>
  </React.StrictMode>,
);
