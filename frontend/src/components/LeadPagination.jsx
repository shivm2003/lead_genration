import { useState, useEffect } from 'react';

function buildPageWindow(current, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('ellipsis-start');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis-end');
  pages.push(totalPages);
  return pages;
}

function LeadPagination({ pagination, loading, onPageChange }) {
  const { page = 1, total = 0, totalPages = 1, from = 0, to = 0, hasPrev = false, hasNext = false, pageSize = 50 } = pagination || {};
  const [jumpValue, setJumpValue] = useState(String(page));

  useEffect(() => {
    setJumpValue(String(page));
  }, [page]);

  if (total === 0) return null;

  const pageItems = buildPageWindow(page, totalPages);

  const handleJump = (e) => {
    e.preventDefault();
    const target = Number.parseInt(jumpValue, 10);
    if (!Number.isFinite(target)) return;
    const clamped = Math.min(Math.max(1, target), totalPages);
    if (clamped !== page) {
      onPageChange(clamped);
    } else {
      setJumpValue(String(page));
    }
  };

  return (
    <nav className="leads-pager" aria-label="Leads pagination">
      <div className="leads-pager-summary">
        Showing <strong>{from.toLocaleString('en-IN')}–{to.toLocaleString('en-IN')}</strong> of{' '}
        <strong>{total.toLocaleString('en-IN')}</strong> leads · <span>{pageSize} / page</span>
      </div>

      {totalPages > 1 && (
        <div className="leads-pager-controls">
          <button
            type="button"
            className="leads-page-btn"
            disabled={!hasPrev || loading}
            onClick={() => onPageChange(1)}
            aria-label="First page"
            title="First page"
          >
            «
          </button>
          <button
            type="button"
            className="leads-page-btn"
            disabled={!hasPrev || loading}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            ‹ Prev
          </button>

          <div className="leads-page-numbers">
            {pageItems.map((item) =>
              typeof item === 'string' ? (
                <span key={item} className="leads-page-ellipsis">…</span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`leads-page-btn ${item === page ? 'is-active' : ''}`}
                  disabled={loading}
                  aria-current={item === page ? 'page' : undefined}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            className="leads-page-btn"
            disabled={!hasNext || loading}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next ›
          </button>
          <button
            type="button"
            className="leads-page-btn"
            disabled={!hasNext || loading}
            onClick={() => onPageChange(totalPages)}
            aria-label="Last page"
            title="Last page"
          >
            »
          </button>

          <form onSubmit={handleJump} className="leads-page-jump">
            <label htmlFor="pager-jump-input">Go</label>
            <input
              id="pager-jump-input"
              type="number"
              min="1"
              max={totalPages}
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              disabled={loading}
            />
          </form>
        </div>
      )}
    </nav>
  );
}

export default LeadPagination;

