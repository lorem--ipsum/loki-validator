interface FooterProps {
  destination: string | null;
  onChangeDestination: () => void;
  approvedCount: number;
  totalCount: number;
  allReviewed: boolean;
  onWriteApproved: () => void;
  writing: boolean;
}

export function Footer({
  destination,
  onChangeDestination,
  approvedCount,
  totalCount,
  allReviewed,
  onWriteApproved,
  writing,
}: FooterProps) {
  return (
    <footer className="footer">
      <div className="footer-destination">
        <div className="footer-destination-row">
          <span>Project root (writes to .loki/reference/):</span>
          <span className="footer-destination-path">
            {destination || "Not set"}
          </span>
          <button className="footer-btn" onClick={onChangeDestination}>
            Change…
          </button>
        </div>
      </div>
      <div className="footer-actions">
        {totalCount > 0 && (
          <button
            className={`footer-btn footer-btn-primary ${!allReviewed || approvedCount === 0 ? "disabled" : ""}`}
            onClick={onWriteApproved}
            disabled={!allReviewed || approvedCount === 0 || writing}
          >
            {writing
              ? "Writing…"
              : `Write ${approvedCount} approved`}
          </button>
        )}
      </div>
    </footer>
  );
}
