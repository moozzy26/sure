import Daybook from "../app/components/Daybook";
import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/page";
import "../app/globals.css";
createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).get("tab") === "work" ? <Daybook /> : <Home />);
