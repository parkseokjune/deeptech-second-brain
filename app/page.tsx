"use client";

import { useState } from "react";
import CaptureForm from "./components/CaptureForm";
import Library from "./components/Library";
import Search from "./components/Search";
import Review from "./components/Review";
import Graph from "./components/Graph";

const TABS = ["Capture", "Library", "Search", "Review", "Graph"] as const;
type Tab = (typeof TABS)[number];

export default function Home() {
  const [tab, setTab] = useState<Tab>("Capture");
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <main className="container">
      <div className="brand">
        <span className="dot" /> Deep Tech Second Brain
      </div>
      <div className="tagline">
        과학 문헌을 위한 로컬 우선 AI 지식관리 · You read it, you own it, you remember it.
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t}
            className={`tab ${tab === t ? "active" : ""}`}
            data-testid={`tab-${t}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Capture" && (
        <CaptureForm onCaptured={() => setRefreshKey((k) => k + 1)} />
      )}
      {tab === "Library" && <Library refreshKey={refreshKey} />}
      {tab === "Search" && <Search />}
      {tab === "Review" && <Review />}
      {tab === "Graph" && <Graph />}
    </main>
  );
}
