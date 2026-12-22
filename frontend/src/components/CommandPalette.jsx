import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  BrainCircuit,
  ClipboardCheck,
  Database,
  FileText,
  Keyboard,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  Palette,
  PanelLeft,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  Users,
} from 'lucide-react';
import {
  ACCENTS,
  pushToast,
  selectAccent,
  setAccent,
  toggleSidebar,
} from '../store/uiSlice';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { formatNumber } from '../utils/format';
import '../styles/pages-polish.css';

/**
 * Ctrl/Cmd+K command palette. Mounted by AppShell, which owns the open state
 * and the global shortcut; this component owns filtering, keyboard navigation
 * and focus management. Every item performs a real navigation, dataset
 * selection or UI action.
 *
 * Props: { open, onClose, onOpenShortcuts? }
 */
export default function CommandPalette({ open, onClose, onOpenShortcuts }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const accent = useSelector(selectAccent);
  const { datasets, selectedDatasetId, selectDataset } = useDatasets();
  const { isAdmin, canEdit } = useAuth();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const previouslyFocused = useRef(null);

  const items = useMemo(() => {
    const go = (to) => () => navigate(to);
    const accentOptions = Array.isArray(ACCENTS) ? ACCENTS : [];

    // Real datasets from DatasetContext: selecting one switches the active
    // dataset everywhere and lands on the dashboard. Selected dataset first.
    const orderedDatasets = [...datasets].sort((a, b) => {
      if (a.id === selectedDatasetId) return -1;
      if (b.id === selectedDatasetId) return 1;
      return 0;
    });
    const datasetItems = orderedDatasets.length
      ? orderedDatasets.map((dataset) => {
          const isSelected = dataset.id === selectedDatasetId;
          const name = dataset.originalFileName || 'Untitled dataset';
          return {
            id: `dataset-${dataset.id}`,
            group: 'Datasets',
            label: name,
            hint: `${formatNumber(dataset.rowCount)} rows · ${
              isSelected ? 'Selected — open dashboard' : 'Select & open dashboard'
            }`,
            icon: Database,
            keywords: `dataset select switch open ${name}`,
            run: () => {
              selectDataset(dataset.id);
              navigate('/dashboard');
              if (!isSelected) {
                dispatch(pushToast({ type: 'info', message: `Dataset selected: ${name}` }));
              }
            },
          };
        })
      : [
          {
            id: 'dataset-none',
            group: 'Datasets',
            label: 'Upload data',
            hint: 'CSV / Excel',
            icon: UploadCloud,
            keywords: 'dataset upload csv excel import empty',
            run: go('/data'),
          },
        ];

    const allItems = [
      // Navigate
      { id: 'nav-dashboard', group: 'Navigate', label: 'Dashboard', hint: 'Overview & KPIs', icon: LayoutDashboard, keywords: 'home overview kpi', run: go('/dashboard') },
      { id: 'nav-customers', group: 'Navigate', label: 'Customers', hint: 'Segments, repeat customers, top products', icon: Users, keywords: 'customers segments repeat retention top products rfm', run: go('/customers') },
      { id: 'nav-data-quality', group: 'Navigate', label: 'Data quality', hint: 'Missing, duplicates, column mapping', icon: ClipboardCheck, keywords: 'data quality missing duplicates invalid mapping profiling clean', run: go('/data-quality') },
      { id: 'nav-data', group: 'Navigate', label: 'Data Management', hint: 'Datasets & uploads', icon: Database, keywords: 'datasets upload csv excel', run: go('/data') },
      { id: 'nav-ai', group: 'Navigate', label: 'AI Analyst', hint: 'Ask your data', icon: BrainCircuit, keywords: 'ai analyst chat question gemini', run: go('/ai') },
      { id: 'nav-forecast', group: 'Navigate', label: 'Forecasting', hint: 'Revenue outlook', icon: LineChart, keywords: 'forecast predict revenue future', run: go('/forecast') },
      { id: 'nav-anomalies', group: 'Navigate', label: 'Anomalies', hint: 'Outliers & alerts', icon: TriangleAlert, keywords: 'anomalies outliers alerts z-score', run: go('/anomalies') },
      { id: 'nav-recommendations', group: 'Navigate', label: 'Decision Studio', hint: 'Evidence-based actions', icon: Lightbulb, keywords: 'recommendations actions advice', run: go('/recommendations') },
      { id: 'nav-reports', group: 'Navigate', label: 'Reports', hint: 'Exports & PDF', icon: FileText, keywords: 'reports export csv pdf download', run: go('/reports') },
      { id: 'nav-settings', group: 'Navigate', label: 'Settings', hint: 'Profile & appearance', icon: Settings, keywords: 'settings profile theme appearance account', run: go('/settings') },
      ...(isAdmin
        ? [{ id: 'nav-admin', group: 'Navigate', label: 'Admin', hint: 'Users & activity log', icon: ShieldCheck, keywords: 'admin users roles activity log manage', run: go('/admin') }]
        : []),
      // Datasets (real, from context)
      ...datasetItems,
      // Actions
      { id: 'act-upload', group: 'Actions', label: 'Upload dataset', hint: 'CSV / Excel', icon: UploadCloud, keywords: 'upload dataset csv excel import', run: go('/data') },
      { id: 'act-ask-ai', group: 'Actions', label: 'Ask AI', hint: 'Plain-language question', icon: Sparkles, keywords: 'ask ai question analyst', run: go('/ai') },
      { id: 'act-forecast', group: 'Actions', label: 'Generate forecast', hint: 'From real history', icon: LineChart, keywords: 'generate forecast predict', run: go('/forecast') },
      { id: 'act-recommendations', group: 'Actions', label: 'Generate recommendations', hint: 'Prioritised actions', icon: Lightbulb, keywords: 'generate recommendations actions', run: go('/recommendations') },
      { id: 'act-report', group: 'Actions', label: 'Create report', hint: 'Executive / sales / revenue', icon: FileText, keywords: 'create report export pdf', run: go('/reports') },
      {
        id: 'act-sidebar',
        group: 'Actions',
        label: 'Toggle sidebar',
        hint: 'Collapse / expand',
        icon: PanelLeft,
        keywords: 'toggle sidebar collapse expand navigation',
        run: () => dispatch(toggleSidebar()),
      },
      ...(accentOptions.length
        ? [
            {
              id: 'act-accent-cycle',
              group: 'Actions',
              label: 'Cycle accent theme',
              hint: `Current: ${accent} · ${accentOptions.join(' / ')}`,
              icon: Palette,
              keywords: `cycle accent theme colour color appearance ${accentOptions.join(' ')}`,
              run: () => {
                const currentIndex = accentOptions.indexOf(accent);
                const next = accentOptions[(currentIndex + 1) % accentOptions.length];
                dispatch(setAccent(next));
                dispatch(pushToast({ type: 'info', message: `Accent theme: ${next}` }));
              },
            },
            ...accentOptions.map((option) => ({
              id: `act-accent-${option}`,
              group: 'Actions',
              label: `Use ${option} accent`,
              hint: option === accent ? 'Current accent' : 'Accent theme',
              icon: Palette,
              keywords: `accent theme colour color appearance ${option}`,
              run: () => {
                dispatch(setAccent(option));
                dispatch(pushToast({ type: 'info', message: `Accent theme: ${option}` }));
              },
            })),
          ]
        : []),
      ...(onOpenShortcuts
        ? [
            {
              id: 'act-shortcuts',
              group: 'Actions',
              label: 'Keyboard shortcuts',
              hint: 'Press ? anywhere',
              icon: Keyboard,
              keywords: 'keyboard shortcuts hotkeys help keys',
              run: onOpenShortcuts,
            },
          ]
        : []),
    ];
    if (canEdit) return allItems;
    const viewerHidden = new Set([
      'nav-ai', 'nav-forecast', 'nav-anomalies', 'nav-recommendations',
      'act-upload', 'act-ask-ai', 'act-forecast', 'act-recommendations', 'act-report',
    ]);
    return allItems.filter(
      (item) => !viewerHidden.has(item.id) && !item.id.startsWith('act-accent'),
    );
  }, [accent, canEdit, datasets, dispatch, isAdmin, navigate, onOpenShortcuts, selectDataset, selectedDatasetId]);

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return items;
    return items.filter((item) => {
      const haystack = `${item.group} ${item.label} ${item.hint} ${item.keywords}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [items, query]);

  const groups = useMemo(() => {
    const ordered = [];
    filtered.forEach((item, index) => {
      const entry = { ...item, index };
      const group = ordered.find((g) => g.name === item.group);
      if (group) group.entries.push(entry);
      else ordered.push({ name: item.group, entries: [entry] });
    });
    return ordered;
  }, [filtered]);

  // Reset + focus management on open/close.
  useEffect(() => {
    if (open) {
      previouslyFocused.current = document.activeElement;
      setQuery('');
      setActiveIndex(0);
      // Wait a tick so the input exists before focusing.
      const raf = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }
    if (previouslyFocused.current instanceof HTMLElement) {
      previouslyFocused.current.focus();
      previouslyFocused.current = null;
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep the active row visible while arrow-keying.
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector(`[data-palette-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  function runItem(item) {
    if (!item) return;
    onClose();
    item.run();
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, filtered.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runItem(filtered[activeIndex]);
    }
  }

  return (
    <div
      className="palette-overlay syn-palette-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="palette-panel premium-card syn-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleKeyDown}
        style={{
          background: '#181C25',
          border: '1px solid #232936',
          color: '#ECEEF2',
        }}
      >
        <div className="palette-search d-flex align-items-center gap-2">
          <Search size={18} aria-hidden="true" className="flex-shrink-0" style={{ color: '#2DD4BF' }} />
          <input
            ref={inputRef}
            type="text"
            className="palette-input form-control form-control-syn border-0 shadow-none"
            placeholder="Search pages, datasets, actions…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant={
              filtered[activeIndex] ? `palette-option-${filtered[activeIndex].id}` : undefined
            }
            aria-label="Search commands"
            autoComplete="off"
            style={{ color: '#ECEEF2' }}
          />
          <kbd className="kbd kbd-hint">esc</kbd>
        </div>

        <div ref={listRef} className="palette-list" id="command-palette-list" role="listbox" aria-label="Commands">
          {filtered.length === 0 && (
            <p className="palette-empty mb-0 px-3 py-4 text-center" style={{ color: '#9AA3B2' }}>
              No commands match “{query}”.
            </p>
          )}
          {groups.map((group) => (
            <div key={group.name} className="palette-group">
              <div
                className="palette-group-label nav-section-label"
                aria-hidden="true"
                style={{ color: '#9AA3B2' }}
              >
                {group.name}
              </div>
              {group.entries.map((item) => {
                const Icon = item.icon;
                const isActive = item.index === activeIndex;
                return (
                  <button
                    key={item.id}
                    id={`palette-option-${item.id}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-palette-index={item.index}
                    className={`palette-item${isActive ? ' active' : ''}`}
                    onMouseEnter={() => setActiveIndex(item.index)}
                    onClick={() => runItem(item)}
                    style={isActive ? { background: 'rgba(255, 106, 43, 0.16)', color: '#ECEEF2' } : undefined}
                  >
                    <span
                      className="palette-item-icon icon-chip"
                      aria-hidden="true"
                      style={{
                        background: '#12151C',
                        color: '#9AA3B2',
                        border: '1px solid #232936',
                        boxShadow: 'none',
                      }}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="palette-item-label text-truncate">{item.label}</span>
                    <span
                      className="palette-item-hint ms-auto text-truncate"
                      style={{ color: '#9AA3B2', maxWidth: '45%' }}
                    >
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="palette-footer d-flex gap-3" style={{ color: '#9AA3B2' }}>
          <span><kbd className="kbd kbd-hint">↑↓</kbd> navigate</span>
          <span><kbd className="kbd kbd-hint">↵</kbd> open</span>
          <span><kbd className="kbd kbd-hint">esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
