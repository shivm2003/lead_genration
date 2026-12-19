import { useState, useEffect } from 'react';

const COLUMN_CATALOG = [
  { key: 'id', label: 'Lead ID' },
  { key: 'source', label: 'Source' },
  { key: 'fullName', label: 'Full Name' },
  { key: 'phone', label: 'Mobile' },
  { key: 'email', label: 'Email' },
  { key: 'purpose', label: 'Loan Type' },
  { key: 'loanAmount', label: 'Loan Amount (₹)' },
  { key: 'employment', label: 'Employment' },
  { key: 'address', label: 'Address / City' },
  { key: 'pincode', label: 'Pincode' },
  { key: 'promoCode', label: 'Promo Code' },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'assignedTo', label: 'Assigned To' },
  { key: 'lenderPartner', label: 'Lender Partner' },
  { key: 'cibilScore', label: 'CIBIL Score' },
  { key: 'monthlyIncome', label: 'Monthly Income (₹)' },
  { key: 'nextFollowUpAt', label: 'Next Follow-Up' },
  { key: 'nextAction', label: 'Next Action' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'telegramStatus', label: 'Telegram Status' },
  { key: 'createdAt', label: 'Created At' },
  { key: 'updatedAt', label: 'Updated At' }
];

const PRESETS = {
  all: COLUMN_CATALOG.map((c) => c.key),
  calling: [
    'id', 'fullName', 'phone', 'purpose', 'loanAmount', 'address', 'pincode',
    'status', 'priority', 'assignedTo', 'nextFollowUpAt', 'nextAction', 'remarks'
  ],
  partner: [
    'id', 'fullName', 'phone', 'email', 'purpose', 'loanAmount',
    'employment', 'address', 'pincode', 'cibilScore', 'monthlyIncome', 'createdAt'
  ]
};

function LeadExportModal({
  open,
  onClose,
  selectedCount,
  filteredTotal,
  activeFilterLabels,
  exporting,
  onExport
}) {
  const [mode, setMode] = useState(selectedCount > 0 ? 'selected' : 'filtered');
  const [format, setFormat] = useState('xlsx');
  const [selectedCols, setSelectedCols] = useState(() => new Set(PRESETS.all));

  useEffect(() => {
    if (open) {
      setMode(selectedCount > 0 ? 'selected' : 'filtered');
    }
  }, [open, selectedCount]);

  if (!open) return null;

  const toggleColumn = (key) => {
    setSelectedCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const applyPreset = (presetKey) => {
    setSelectedCols(new Set(PRESETS[presetKey]));
  };

  const handleSubmit = () => {
    onExport({
      mode,
      format,
      columns: COLUMN_CATALOG.map((c) => c.key).filter((k) => selectedCols.has(k))
    });
  };

  const exportCount = mode === 'selected' ? selectedCount : filteredTotal;
  const isFilteredOverCap = mode === 'filtered' && filteredTotal > 10000;

  return (
    <div className="leads-modal-overlay" onClick={onClose}>
      <div className="leads-modal leads-export-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="leads-modal-head">
          <div>
            <span className="leads-eyebrow">Export Leads</span>
            <h2>Download CSV or Excel</h2>
          </div>
          <button type="button" className="leads-modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Export Mode */}
        <div className="leads-export-group">
          <label className="leads-export-label">Which leads to export?</label>
          <div className="leads-export-radio-grid">
            <button
              type="button"
              className={`leads-export-choice ${mode === 'filtered' ? 'is-active' : ''}`}
              onClick={() => setMode('filtered')}
            >
              <strong>All matching filters ({filteredTotal.toLocaleString('en-IN')})</strong>
              <span>Exports across all pages, not just the current 50.</span>
            </button>
            <button
              type="button"
              className={`leads-export-choice ${mode === 'selected' ? 'is-active' : ''}`}
              disabled={selectedCount === 0}
              onClick={() => setMode('selected')}
            >
              <strong>Selected leads only ({selectedCount.toLocaleString('en-IN')})</strong>
              <span>
                {selectedCount > 0
                  ? 'Includes selections across multiple pages.'
                  : 'Check one or more rows first.'}
              </span>
            </button>
          </div>
          {mode === 'filtered' && activeFilterLabels.length > 0 && (
            <div className="leads-filter-chips">
              {activeFilterLabels.map((lbl) => (
                <span key={lbl} className="leads-chip">{lbl}</span>
              ))}
            </div>
          )}
          {isFilteredOverCap && (
            <div className="leads-error-box">
              Filter matches more than 10,000 leads. Please narrow your date range or filters before exporting.
            </div>
          )}
        </div>

        {/* Format */}
        <div className="leads-export-group">
          <label className="leads-export-label">File format</label>
          <div className="leads-export-radio-grid">
            <button
              type="button"
              className={`leads-export-choice ${format === 'xlsx' ? 'is-active' : ''}`}
              onClick={() => setFormat('xlsx')}
            >
              <strong>Excel (.xlsx)</strong>
              <span>Styled headers, ₹ currency formatting, frozen row &amp; Summary sheet.</span>
            </button>
            <button
              type="button"
              className={`leads-export-choice ${format === 'csv' ? 'is-active' : ''}`}
              onClick={() => setFormat('csv')}
            >
              <strong>CSV (.csv)</strong>
              <span>UTF-8 with BOM (Excel-safe), formula-injection protected.</span>
            </button>
          </div>
        </div>

        {/* Column Picker */}
        <div className="leads-export-group">
          <div className="leads-template-header">
            <label className="leads-export-label">Columns ({selectedCols.size}/{COLUMN_CATALOG.length})</label>
            <div className="leads-template-tabs">
              <button type="button" className="leads-tab-btn" onClick={() => applyPreset('all')}>All CRM</button>
              <button type="button" className="leads-tab-btn" onClick={() => applyPreset('calling')}>Calling Sheet</button>
              <button type="button" className="leads-tab-btn" onClick={() => applyPreset('partner')}>Partner Brief</button>
            </div>
          </div>
          <div className="leads-col-grid">
            {COLUMN_CATALOG.map((col) => (
              <label key={col.key} className="leads-col-check">
                <input
                  type="checkbox"
                  checked={selectedCols.has(col.key)}
                  onChange={() => toggleColumn(col.key)}
                />
                <span>{col.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="leads-export-footer">
          <button type="button" className="leads-btn leads-btn--outline" onClick={onClose} disabled={exporting}>
            Cancel
          </button>
          <button
            type="button"
            className="leads-btn leads-btn--primary"
            disabled={exporting || exportCount === 0 || isFilteredOverCap}
            onClick={handleSubmit}
          >
            {exporting
              ? 'Preparing file…'
              : `⬇ Export ${exportCount.toLocaleString('en-IN')} lead${exportCount === 1 ? '' : 's'} (.${format})`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LeadExportModal;

