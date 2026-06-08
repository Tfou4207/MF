import React from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;

  const safeTotal = Math.min(totalPages, 500); // TMDB hard-caps page at 500
  const go = (p) => {
    const np = Math.max(1, Math.min(safeTotal, p));
    if (np !== page) onChange(np);
  };

  // Window of 5 pages around current
  const start = Math.max(1, page - 2);
  const end = Math.min(safeTotal, start + 4);
  const adjStart = Math.max(1, end - 4);
  const pages = [];
  for (let i = adjStart; i <= end; i++) pages.push(i);

  return (
    <div className="pagination" data-testid="pagination">
      <button className="pag-btn" onClick={() => go(1)} disabled={page === 1} aria-label="Première" data-testid="pag-first">
        <ChevronsLeft size={14} />
      </button>
      <button className="pag-btn" onClick={() => go(page - 1)} disabled={page === 1} data-testid="pag-prev">
        <ChevronLeft size={14} /> Précédent
      </button>
      {adjStart > 1 && <span className="pag-ellipsis">…</span>}
      {pages.map((p) => (
        <button
          key={p}
          className={`pag-num ${p === page ? "active" : ""}`}
          onClick={() => go(p)}
          data-testid={`pag-${p}`}
        >
          {p}
        </button>
      ))}
      {end < safeTotal && <span className="pag-ellipsis">…</span>}
      <button className="pag-btn" onClick={() => go(page + 1)} disabled={page === safeTotal} data-testid="pag-next">
        Suivant <ChevronRight size={14} />
      </button>
      <button className="pag-btn" onClick={() => go(safeTotal)} disabled={page === safeTotal} aria-label="Dernière" data-testid="pag-last">
        <ChevronsRight size={14} />
      </button>
      <span className="pag-info">Page {page} / {safeTotal}</span>
    </div>
  );
}
