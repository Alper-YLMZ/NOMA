import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import "./styles.css";
import "./workspace.css";
import "./themes.css";
import "./polish.css";
import "./workbench.css";
import "./experience.css";
import "./reasoning.css";
import "./studio-activity.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
