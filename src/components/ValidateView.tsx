import { useEffect, useState, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { SnapshotEntry, SnapshotStatus } from "../types";

interface ValidateViewProps {
  snapshots: SnapshotEntry[];
  statuses: Record<string, SnapshotStatus>;
  activeIndex: number;
  folderPath: string;
  onSelect: (index: number) => void;
  onExpandImage: (src: string, label: string) => void;
}

export function ValidateView({
  snapshots,
  statuses,
  activeIndex,
  folderPath,
  onSelect,
  onExpandImage,
}: ValidateViewProps) {
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [differenceUrl, setDifferenceUrl] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(260);
  const dragging = useRef(false);

  const activeSnapshot = snapshots[activeIndex];

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const newWidth = Math.max(160, Math.min(500, e.clientX));
      setSidebarWidth(newWidth);
    };
    const onMouseUp = () => {
      dragging.current = false;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, []);

  useEffect(() => {
    if (!activeSnapshot) return;

    let cancelled = false;
    setReferenceUrl(null);
    setDifferenceUrl(null);
    setCurrentUrl(null);
    setLoading(true);

    const loadImages = async () => {
      const filename = activeSnapshot.filename;
      const promises: Promise<void>[] = [];

      if (activeSnapshot.has_reference) {
        promises.push(
          invoke<string>("read_image_as_data_url", {
            path: `${folderPath}/reference/${filename}`,
          }).then((url) => { if (!cancelled) setReferenceUrl(url); })
        );
      }

      promises.push(
        invoke<string>("read_image_as_data_url", {
          path: `${folderPath}/difference/${filename}`,
        }).then((url) => { if (!cancelled) setDifferenceUrl(url); })
      );

      if (activeSnapshot.has_current) {
        promises.push(
          invoke<string>("read_image_as_data_url", {
            path: `${folderPath}/current/${filename}`,
          }).then((url) => { if (!cancelled) setCurrentUrl(url); })
        );
      }

      await Promise.all(promises);
      if (!cancelled) setLoading(false);
    };

    loadImages();
    return () => { cancelled = true; };
  }, [activeSnapshot, folderPath]);

  return (
    <>
      <aside className="sidebar" style={{ width: sidebarWidth, minWidth: sidebarWidth }}>
        <div className="sidebar-header">
          Snapshots ({snapshots.length})
        </div>
        <div className="sidebar-list">
          {snapshots.map((snapshot, i) => (
            <div
              key={snapshot.filename}
              className={`sidebar-item ${i === activeIndex ? "active" : ""}`}
              onClick={() => onSelect(i)}
            >
              <span className="sidebar-item-name" title={snapshot.filename}>
                {snapshot.filename}
              </span>
              <span className={`sidebar-item-status ${statuses[snapshot.filename] || "pending"}`}>
                {statuses[snapshot.filename] || "pending"}
              </span>
            </div>
          ))}
        </div>
        <div className="sidebar-resize-handle" onMouseDown={handleMouseDown} />
      </aside>

      <div className="validate-view">
        {loading && !referenceUrl && !differenceUrl && !currentUrl ? (
          <div className="loading-overlay">
            <div className="spinner" />
            <span className="loading-text">Loading snapshot…</span>
          </div>
        ) : (
          <div className="three-up">
            <div className="panel">
              <div className="panel-label">Master</div>
              <div className="panel-image-container">
                {referenceUrl ? (
                  <img
                    src={referenceUrl}
                    alt="Reference"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(referenceUrl, "Master")}
                  />
                ) : loading ? (
                  <div className="spinner" />
                ) : (
                  <span className="panel-placeholder">No reference</span>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-label">Difference</div>
              <div className="panel-image-container">
                {differenceUrl ? (
                  <img
                    src={differenceUrl}
                    alt="Difference"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(differenceUrl, "Difference")}
                  />
                ) : loading ? (
                  <div className="spinner" />
                ) : (
                  <span className="panel-placeholder">No difference</span>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-label">Pull Request</div>
              <div className="panel-image-container">
                {currentUrl ? (
                  <img
                    src={currentUrl}
                    alt="Current"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(currentUrl, "Pull Request")}
                  />
                ) : loading ? (
                  <div className="spinner" />
                ) : (
                  <span className="panel-placeholder">No current</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
