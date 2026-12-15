import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
} from 'lucide-react';
import {DEFAULT_LAUNCHER_CONFIG, WALLPAPERS} from '../data/defaultApps';
import {
  AndroidApp,
  LauncherConfig,
  LauncherLayoutMode,
  WallpaperId,
} from '../types/launcher';
import {sanitizePackageId} from '../utils/androidProjectGenerator';
import {AppIconGlyph} from './AppIconGlyph';

interface ConfigPanelProps {
  config: LauncherConfig;
  apps: AndroidApp[];
  onChangeConfig: (updater: (prev: LauncherConfig) => LauncherConfig) => void;
  onResetDefaults: () => void;
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  config,
  apps,
  onChangeConfig,
  onResetDefaults,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const categories = ['All', 'Communication', 'Media', 'Productivity', 'Utilities', 'System'];
  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const hiddenSet = useMemo(() => new Set(config.hiddenAppIds), [config.hiddenAppIds]);

  // Static 6 options must never include hidden apps
  const selectableStaticApps = useMemo(
    () => apps.filter((app) => !hiddenSet.has(app.id)),
    [apps, hiddenSet],
  );

  const visibleStaticIds = useMemo(
    () => config.staticAppIds.filter((id) => !hiddenSet.has(id)),
    [config.staticAppIds, hiddenSet],
  );

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (categoryFilter !== 'All' && app.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, categoryFilter]);

  const moveStaticSlot = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx > 5 || fromIdx === toIdx) return;
    onChangeConfig((prev) => {
      const next = prev.staticAppIds.filter((id) => !prev.hiddenAppIds.includes(id));
      while (next.length < 6) next.push('');
      const temp = next[fromIdx];
      next[fromIdx] = next[toIdx];
      next[toIdx] = temp;
      return {...prev, staticAppIds: next.filter(Boolean)};
    });
  };

  const assignStaticSlot = (slotIdx: number, appId: string) => {
    onChangeConfig((prev) => {
      if (prev.hiddenAppIds.includes(appId)) return prev;
      const next = prev.staticAppIds.filter((id) => !prev.hiddenAppIds.includes(id));
      while (next.length < 6) next.push('');
      const existingIdx = next.indexOf(appId);
      const previousId = next[slotIdx];
      next[slotIdx] = appId;
      if (existingIdx !== -1 && existingIdx !== slotIdx) {
        next[existingIdx] = previousId;
      }
      return {...prev, staticAppIds: next.filter(Boolean)};
    });
  };

  const toggleHidden = (appId: string) => {
    onChangeConfig((prev) => {
      const isHidden = prev.hiddenAppIds.includes(appId);
      const nextHidden = isHidden
        ? prev.hiddenAppIds.filter((id) => id !== appId)
        : [...prev.hiddenAppIds, appId];
      // Removing from staticAppIds ensures hidden apps never appear in Static 6 or Scroll apps
      const nextStatic = isHidden
        ? prev.staticAppIds
        : prev.staticAppIds.filter((id) => id !== appId);
      return {
        ...prev,
        hiddenAppIds: nextHidden,
        staticAppIds: nextStatic,
      };
    });
  };

  const setLayoutMode = (mode: LauncherLayoutMode) => {
    onChangeConfig((prev) => ({...prev, layoutMode: mode}));
  };

  const visibleScrollCount = apps.filter((a) => {
    if (hiddenSet.has(a.id)) return false;
    if (config.excludeStaticFromScrollGrid && visibleStaticIds.includes(a.id)) {
      return false;
    }
    return true;
  }).length;

  return (
    <div className="space-y-8">
      {/* Launcher Identity & Mode */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Launcher Identity & Home Mode
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Switch between Icon Grid and Names-Only view. Changes sync live to the simulator and Android code.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        {/* Home Screen View Mode Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setLayoutMode('grid_icons')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              config.layoutMode === 'grid_icons'
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Icon Grid View (6×4)
            </div>
            <p className="text-xs text-slate-500 mt-1">
              6 static apps pinned in the left column, with 3 scrollable columns on the right.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLayoutMode('text_only')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              config.layoutMode === 'text_only'
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Names-Only View (No Icons)
            </div>
            <p className="text-xs text-slate-500 mt-1">
              6 static app names pinned at the bottom, with all remaining app names scrolling above.
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="launcher-name-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Launcher App Name
            </label>
            <input
              id="launcher-name-input"
              type="text"
              maxLength={40}
              value={config.launcherName}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  launcherName: e.target.value.replace(/[\r\n<>]/g, ''),
                }))
              }
              placeholder={DEFAULT_LAUNCHER_CONFIG.launcherName}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor="package-id-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Android Package ID
            </label>
            <input
              id="package-id-input"
              type="text"
              maxLength={80}
              value={config.packageId}
              onChange={(e) =>
                onChangeConfig((prev) => ({...prev, packageId: e.target.value}))
              }
              onBlur={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  packageId: sanitizePackageId(e.target.value),
                }))
              }
              placeholder="com.raillauncher.app"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-8 gap-y-3">
          {config.layoutMode === 'grid_icons' && (
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showAppLabels}
                onChange={(e) =>
                  onChangeConfig((prev) => ({...prev, showAppLabels: e.target.checked}))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Show app names below icons</span>
            </label>
          )}

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.excludeStaticFromScrollGrid}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  excludeStaticFromScrollGrid: e.target.checked,
                }))
              }
              className="w-4 h-4 accent-blue-600 rounded"
            />
            <span>Keep static 6 out of scrollable apps</span>
          </label>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-slate-500">Wallpaper:</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(Object.keys(WALLPAPERS) as WallpaperId[]).map((wpId) => (
                <button
                  key={wpId}
                  type="button"
                  onClick={() =>
                    onChangeConfig((prev) => ({...prev, wallpaper: wpId}))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    config.wallpaper === wpId
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {WALLPAPERS[wpId].name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6 Static Apps & Order */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Static 6 Apps & Order
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {config.layoutMode === 'text_only'
                ? 'Pinned at the bottom of the screen in Names-Only mode.'
                : 'Pinned from top to bottom on the left column in Icon Grid mode.'}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {visibleStaticIds.length} static · {visibleScrollCount} scrollable
          </span>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {Array.from({length: 6}, (_, idx) => {
            const currentId = visibleStaticIds[idx] ?? '';
            const currentApp = currentId ? appById.get(currentId) : undefined;
            return (
              <div
                key={`desktop-slot-${idx}`}
                className="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="text-xs font-mono text-slate-400 w-14 shrink-0 tabular-nums">
                    Slot {idx + 1}
                  </span>
                  {currentApp ? (
                    <AppIconGlyph
                      iconKey={currentApp.iconKey}
                      accentColor={currentApp.accentColor}
                      surfaceColor={currentApp.surfaceColor}
                      size="sm"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-dashed border-slate-300 shrink-0" />
                  )}
                  <select
                    aria-label={`Choose app for Slot ${idx + 1}`}
                    value={currentId}
                    onChange={(e) => assignStaticSlot(idx, e.target.value)}
                    className="flex-1 min-w-0 max-w-[260px] px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {!currentId && <option value="">Select an app...</option>}
                    {selectableStaticApps.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name} ({app.packageName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveStaticSlot(idx, idx - 1)}
                    aria-label={`Move slot ${idx + 1} up`}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 5}
                    onClick={() => moveStaticSlot(idx, idx + 1)}
                    aria-label={`Move slot ${idx + 1} down`}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Hidden Apps */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Hidden Apps
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              All installed apps are visible by default. Adding an app here removes it from both scrollable apps and static 6 slots.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {config.hiddenAppIds.length} hidden · {apps.length} total apps
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter installed apps by name or package ID..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[340px] overflow-y-auto studio-scroll divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
          {filteredApps.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-500">
              No apps match "{searchQuery}".
            </div>
          )}
          {filteredApps.map((app) => {
            const isHidden = hiddenSet.has(app.id);
            const isStatic = visibleStaticIds.slice(0, 6).includes(app.id);
            return (
              <div
                key={app.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AppIconGlyph
                    iconKey={app.iconKey}
                    accentColor={app.accentColor}
                    surfaceColor={app.surfaceColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {app.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      <span className="font-mono">{app.packageName}</span>
                      <span> · {app.category}</span>
                      {isStatic && <span> · In Static 6</span>}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleHidden(app.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isHidden
                      ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {isHidden ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Hidden
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Visible
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
