export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-card" key={i}>
          <div className="sk" style={{ aspectRatio: "1 / 1", borderRadius: 0 }} />
          <div style={{ padding: "10px 12px" }}>
            <div className="sk sk-line" style={{ width: "80%" }} />
            <div className="sk sk-line mt8" style={{ width: "45%" }} />
            <div className="sk mt12" style={{ height: 22, width: "70%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="stack" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div className="sk" key={i} style={{ height: 94, borderRadius: 14 }} />
      ))}
    </div>
  );
}

export function ScreenSkeleton() {
  return (
    <div className="screen narrow" role="status" aria-label="Loading">
      <div className="pad" style={{ paddingTop: 22 }}>
        <div className="sk" style={{ height: 26, width: "45%" }} />
      </div>
      <ListSkeleton />
    </div>
  );
}
