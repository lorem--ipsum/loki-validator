import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { SnapshotEntry, SnapshotStatus } from "../types";

interface SummaryViewProps {
  snapshots: SnapshotEntry[];
  statuses: Record<string, SnapshotStatus>;
  folderPath: string;
  onExpandImage: (src: string, label: string) => void;
}

interface ImageCache {
  [key: string]: string;
}

export function SummaryView({ snapshots, statuses, folderPath, onExpandImage }: SummaryViewProps) {
  const [imageCache, setImageCache] = useState<ImageCache>({});
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setProgress(0);
    setImageCache({});

    const loadAll = async () => {
      const cache: ImageCache = {};
      const tasks: Promise<void>[] = [];
      let loaded = 0;
      const total = snapshots.length * 3;

      for (const snapshot of snapshots) {
        const { filename } = snapshot;

        if (snapshot.has_reference) {
          tasks.push(
            invoke<string>("read_image_as_data_url", {
              path: `${folderPath}/reference/${filename}`,
            }).then((url) => {
              cache[`reference/${filename}`] = url;
              loaded++;
              if (!cancelled) setProgress(Math.round((loaded / total) * 100));
            })
          );
        } else {
          loaded++;
        }

        tasks.push(
          invoke<string>("read_image_as_data_url", {
            path: `${folderPath}/difference/${filename}`,
          }).then((url) => {
            cache[`difference/${filename}`] = url;
            loaded++;
            if (!cancelled) setProgress(Math.round((loaded / total) * 100));
          })
        );

        if (snapshot.has_current) {
          tasks.push(
            invoke<string>("read_image_as_data_url", {
              path: `${folderPath}/current/${filename}`,
            }).then((url) => {
              cache[`current/${filename}`] = url;
              loaded++;
              if (!cancelled) setProgress(Math.round((loaded / total) * 100));
            })
          );
        } else {
          loaded++;
        }
      }

      await Promise.all(tasks);
      if (!cancelled) {
        setImageCache(cache);
        setLoading(false);
      }
    };

    loadAll();
    return () => { cancelled = true; };
  }, [snapshots, folderPath]);

  if (loading) {
    return (
      <div className="loading-overlay">
        <div className="spinner" />
        <span className="loading-text">Loading snapshots… {progress}%</span>
      </div>
    );
  }

  return (
    <div className="summary-view">
      {snapshots.map((snapshot) => {
        const status = statuses[snapshot.filename] || "pending";
        const refSrc = imageCache[`reference/${snapshot.filename}`];
        const diffSrc = imageCache[`difference/${snapshot.filename}`];
        const curSrc = imageCache[`current/${snapshot.filename}`];
        return (
          <div key={snapshot.filename} className="summary-strip">
            <div className="summary-strip-header">
              <span className="summary-strip-name">{snapshot.filename}</span>
              <span className={`sidebar-item-status ${status}`}>{status}</span>
            </div>
            <div className="summary-three-up">
              <div className="summary-panel">
                <div className="summary-panel-label">Master</div>
                {refSrc ? (
                  <img
                    src={refSrc}
                    alt="Reference"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(refSrc, `Master — ${snapshot.filename}`)}
                  />
                ) : (
                  <span className="panel-placeholder">No reference</span>
                )}
              </div>
              <div className="summary-panel">
                <div className="summary-panel-label">Difference</div>
                {diffSrc && (
                  <img
                    src={diffSrc}
                    alt="Difference"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(diffSrc, `Difference — ${snapshot.filename}`)}
                  />
                )}
              </div>
              <div className="summary-panel">
                <div className="summary-panel-label">Pull Request</div>
                {curSrc ? (
                  <img
                    src={curSrc}
                    alt="Current"
                    className="panel-image-clickable"
                    onClick={() => onExpandImage(curSrc, `Pull Request — ${snapshot.filename}`)}
                  />
                ) : (
                  <span className="panel-placeholder">No current</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
