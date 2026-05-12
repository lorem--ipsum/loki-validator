import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { listen } from "@tauri-apps/api/event";
import { ValidateView } from "./components/ValidateView";
import { SummaryView } from "./components/SummaryView";
import { DropZone } from "./components/DropZone";
import { Footer } from "./components/Footer";
import { Lightbox } from "./components/Lightbox";
import type { SnapshotEntry, SnapshotStatus } from "./types";

type View = "validate" | "summary";

function App() {
  const [view, setView] = useState<View>("validate");
  const [snapshots, setSnapshots] = useState<SnapshotEntry[]>([]);
  const [statuses, setStatuses] = useState<Record<string, SnapshotStatus>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxLabel, setLightboxLabel] = useState("");
  const [writeResult, setWriteResult] = useState<{ count: number; dest: string } | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    return (localStorage.getItem("theme") as "dark" | "light") || "dark";
  });
  const initialized = useRef(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const approvedCount = useMemo(
    () => Object.values(statuses).filter((s) => s === "approved").length,
    [statuses],
  );

  const allReviewed = useMemo(
    () =>
      snapshots.length > 0 &&
      snapshots.every((s) => statuses[s.filename] !== "pending"),
    [snapshots, statuses],
  );

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    invoke<string | null>("get_last_destination").then((dest) => {
      if (dest) setDestination(dest);
    });
    // Check if the app was launched by dropping a folder on the dock icon
    invoke<string | null>("take_pending_open").then((path) => {
      if (path) loadFolder(path);
    });
  }, []);

  useEffect(() => {
    const webview = getCurrentWebviewWindow();
    const unlisten = webview.onDragDropEvent((event) => {
      if (event.payload.type === "drop") {
        const paths = event.payload.paths;
        if (paths && paths.length > 0) {
          loadFolder(paths[0]);
        }
      }
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  // Listen for dock icon folder drops (RunEvent::Opened)
  useEffect(() => {
    const unlisten = listen<string>("open-folder", (event) => {
      loadFolder(event.payload);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const loadFolder = useCallback(async (path: string) => {
    try {
      const result = await invoke<{ snapshots: SnapshotEntry[]; folder_path: string }>(
        "scan_loki_folder",
        { path },
      );
      setSnapshots(result.snapshots);
      setFolderPath(result.folder_path);
      setActiveIndex(0);
      const initial: Record<string, SnapshotStatus> = {};
      result.snapshots.forEach((s) => {
        initial[s.filename] = "pending";
      });
      setStatuses(initial);
    } catch (e) {
      console.error("Failed to scan folder:", e);
    }
  }, []);

  const handleApprove = useCallback(() => {
    if (!snapshots[activeIndex] || !folderPath) return;
    const filename = snapshots[activeIndex].filename;
    setStatuses((prev) => ({ ...prev, [filename]: "approved" }));
    advanceToNext();
  }, [snapshots, activeIndex, folderPath]);

  const handleSkip = useCallback(() => {
    if (!snapshots[activeIndex]) return;
    const filename = snapshots[activeIndex].filename;
    setStatuses((prev) => ({ ...prev, [filename]: "skipped" }));
    advanceToNext();
  }, [snapshots, activeIndex]);

  const advanceToNext = useCallback(() => {
    setActiveIndex((prev) => {
      const next = prev + 1;
      return next < snapshots.length ? next : prev;
    });
  }, [snapshots.length]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => Math.min(prev + 1, snapshots.length - 1));
  }, [snapshots.length]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const handleExpandImage = useCallback((src: string, label: string) => {
    setLightboxSrc(src);
    setLightboxLabel(label);
  }, []);

  const handleCloseLightbox = useCallback(() => {
    setLightboxSrc(null);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === "Escape") {
        handleCloseLightbox();
        return;
      }

      if (lightboxSrc) return;
      if (view !== "validate" || snapshots.length === 0) return;

      switch (e.key) {
        case "a":
          handleApprove();
          break;
        case "s":
          handleSkip();
          break;
        case "j":
          handlePrev();
          break;
        case "k":
          handleNext();
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [view, snapshots, lightboxSrc, handleApprove, handleSkip, handleNext, handlePrev, handleCloseLightbox]);

  const handleBrowseFolder = useCallback(async () => {
    const picked = await invoke<string | null>("pick_destination");
    if (picked) {
      loadFolder(picked);
    }
  }, [loadFolder]);

  const handleChangeDestination = useCallback(async () => {
    const picked = await invoke<string | null>("pick_destination");
    if (picked) {
      setDestination(picked);
      await invoke("set_last_destination", { path: picked });
    }
  }, []);

  const handleWriteApproved = useCallback(async () => {
    if (!folderPath || approvedCount === 0) return;

    let dest = destination;
    if (!dest) {
      const picked = await invoke<string | null>("pick_destination");
      if (!picked) return;
      dest = picked;
      setDestination(dest);
      await invoke("set_last_destination", { path: dest });
    }

    const approved = snapshots
      .filter((s) => statuses[s.filename] === "approved")
      .map((s) => s.filename);

    setWriting(true);
    try {
      const count = await invoke<number>("write_approved", {
        filenames: approved,
        sourceFolder: folderPath,
        destination: dest,
      });
      setWriteResult({ count, dest: dest! });
    } catch (e) {
      console.error("Failed to write approved:", e);
    } finally {
      setWriting(false);
    }
  }, [folderPath, destination, snapshots, statuses, approvedCount]);

  const hasSnapshots = snapshots.length > 0;

  return (
    <div className="app-layout">
      <header className="header">
        <div className="header-tabs">
          <button
            className={`header-tab ${view === "validate" ? "active" : ""}`}
            onClick={() => setView("validate")}
          >
            Validate
          </button>
          <button
            className={`header-tab ${view === "summary" ? "active" : ""}`}
            onClick={() => setView("summary")}
          >
            Summary
          </button>
        </div>
        <div
          className="theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          <span className={`theme-toggle-icon ${theme === "light" ? "active" : ""}`}>&#9788;</span>
          <span className={`theme-toggle-icon ${theme === "dark" ? "active" : ""}`}>&#9790;</span>
        </div>
      </header>

      <div className="main-content">
        {!hasSnapshots ? (
          <DropZone onBrowse={handleBrowseFolder} />
        ) : view === "validate" ? (
          <ValidateView
            snapshots={snapshots}
            statuses={statuses}
            activeIndex={activeIndex}
            folderPath={folderPath!}
            onSelect={setActiveIndex}
            onExpandImage={handleExpandImage}
          />
        ) : (
          <SummaryView
            snapshots={snapshots}
            statuses={statuses}
            folderPath={folderPath!}
            onExpandImage={handleExpandImage}
          />
        )}
      </div>

      {hasSnapshots && view === "validate" && (
        <div className="keyboard-hints">
          <span className="kbd-hint">
            <span className="kbd">A</span> Approve
          </span>
          <span className="kbd-hint">
            <span className="kbd">S</span> Skip
          </span>
          <span className="kbd-hint">
            <span className="kbd">J</span> Prev
          </span>
          <span className="kbd-hint">
            <span className="kbd">K</span> Next
          </span>
          <span className="kbd-hint">Click image to expand</span>
        </div>
      )}

      <Footer
        destination={destination}
        onChangeDestination={handleChangeDestination}
        approvedCount={approvedCount}
        totalCount={snapshots.length}
        allReviewed={allReviewed}
        onWriteApproved={handleWriteApproved}
        writing={writing}
      />

      {lightboxSrc && (
        <Lightbox src={lightboxSrc} label={lightboxLabel} onClose={handleCloseLightbox} />
      )}

      {writeResult && (
        <div className="toast-backdrop" onClick={() => setWriteResult(null)}>
          <div className="toast" onClick={(e) => e.stopPropagation()}>
            <div className="toast-icon">&#10003;</div>
            <div className="toast-body">
              <div className="toast-title">References updated</div>
              <div className="toast-detail">
                Wrote {writeResult.count} file{writeResult.count !== 1 ? "s" : ""} to {writeResult.dest}/.loki/reference/
              </div>
            </div>
            <button className="toast-close" onClick={() => setWriteResult(null)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
