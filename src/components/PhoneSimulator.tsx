import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  Calendar as CalendarIcon,
  Check,
  ChevronRight,
  CloudSun,
  Eye,
  EyeOff,
  Pause,
  Play,
  Search,
  Settings,
  Signal,
  SkipForward,
  Wifi,
  X,
} from 'lucide-react';
import {WALLPAPERS} from '../data/defaultApps';
import {
  AndroidApp,
  LauncherConfig,
  LauncherLayoutMode,
  WallpaperId,
  WidgetId,
} from '../types/launcher';
import {AppIconGlyph} from './AppIconGlyph';

interface PhoneSimulatorProps {
  config: LauncherConfig;
  apps: AndroidApp[];
  onChangeConfig: (updater: (prev: LauncherConfig) => LauncherConfig) => void;
}

type PhonePage = 'widgets' | 'home';
type PhoneSettingsTab = 'static' | 'hidden' | 'display';

const TRACKS = [
  {title: 'Midnight Telemetry', artist: 'Kiasmos'},
  {title: 'Weightless Horizon', artist: 'Nils Frahm'},
  {title: 'Paper Planes (Ambient)', artist: 'Olafur Arnalds'},
];

export const PhoneSimulator: React.FC<PhoneSimulatorProps> = ({
  config,
  apps,
  onChangeConfig,
}) => {
  const [activePage, setActivePage] = useState<PhonePage>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<PhoneSettingsTab>('static');
  const [pickingSlotIndex, setPickingSlotIndex] = useState<number | null>(null);
  const [hiddenSearch, setHiddenSearch] = useState('');
  const [launchedApp, setLaunchedApp] = useState<AndroidApp | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);

  // Measure exact 6-row height so 6 rows down x 4 columns across fit cleanly in Grid mode
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [rowHeight, setRowHeight] = useState<number>(82);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = el.clientHeight;
      if (h > 100) {
        setRowHeight(Math.floor(h / 6));
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [config.layoutMode]);

  // Horizontal swipe state (left-to-right reveals Widget Screen)
  const dragStartRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    lockedHorizontal: boolean;
  } | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const wallpaper = WALLPAPERS[config.wallpaper];
  const isLightWallpaper = wallpaper.isLight;

  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const hiddenSet = useMemo(() => new Set(config.hiddenAppIds), [config.hiddenAppIds]);

  // Hidden apps are NEVER shown in static apps or scroll apps
  const staticApps = useMemo(() => {
    const visibleStaticIds = config.staticAppIds.filter((id) => !hiddenSet.has(id));
    return Array.from({length: 6}, (_, idx) => {
      const id = visibleStaticIds[idx];
      return id ? appById.get(id) ?? null : null;
    });
  }, [config.staticAppIds, hiddenSet, appById]);

  const scrollableApps = useMemo(() => {
    const visibleStaticSet = new Set(
      config.staticAppIds.filter((id) => !hiddenSet.has(id)).slice(0, 6),
    );
    return apps
      .filter((app) => {
        if (hiddenSet.has(app.id)) return false;
        if (config.excludeStaticFromScrollGrid && visibleStaticSet.has(app.id)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}));
  }, [apps, hiddenSet, config.staticAppIds, config.excludeStaticFromScrollGrid]);

  const nonHiddenApps = useMemo(
    () =>
      apps
        .filter((app) => !hiddenSet.has(app.id))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'})),
    [apps, hiddenSet],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (settingsOpen || launchedApp) return;
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button')) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      lockedHorizontal: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStartRef.current;
    if (!state || !state.active) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;

    if (!state.lockedHorizontal) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        dragStartRef.current = null;
        setDragOffsetPx(0);
        setIsDragging(false);
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.lockedHorizontal = true;
        setIsDragging(true);
      }
    }

    if (state.lockedHorizontal) {
      if (activePage === 'home') {
        setDragOffsetPx(Math.max(0, Math.min(dx, 320)));
      } else {
        setDragOffsetPx(Math.min(0, Math.max(dx, -320)));
      }
    }
  };

  const handlePointerEnd = () => {
    const state = dragStartRef.current;
    if (!state) return;

    if (state.lockedHorizontal) {
      if (activePage === 'home' && dragOffsetPx > 60) {
        setActivePage('widgets');
      } else if (activePage === 'widgets' && dragOffsetPx < -60) {
        setActivePage('home');
      }
    }

    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const longPressTimerRef = useRef<number | null>(null);
  const startLongPress = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    longPressTimerRef.current = window.setTimeout(() => {
      setSettingsOpen(true);
    }, 550);
  };
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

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
    setPickingSlotIndex(null);
  };

  const toggleHidden = (appId: string) => {
    onChangeConfig((prev) => {
      const exists = prev.hiddenAppIds.includes(appId);
      const nextHidden = exists
        ? prev.hiddenAppIds.filter((id) => id !== appId)
        : [...prev.hiddenAppIds, appId];
      // If adding to Hidden Apps, also remove it from staticAppIds so hidden apps never show in Static 6
      const nextStatic = exists
        ? prev.staticAppIds
        : prev.staticAppIds.filter((id) => id !== appId);
      return {
        ...prev,
        hiddenAppIds: nextHidden,
        staticAppIds: nextStatic,
      };
    });
  };

  const toggleWidget = (widgetId: WidgetId) => {
    onChangeConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) =>
        w.id === widgetId ? {...w, enabled: !w.enabled} : w,
      ),
    }));
  };

  const setLayoutMode = (mode: LauncherLayoutMode) => {
    onChangeConfig((prev) => ({...prev, layoutMode: mode}));
  };

  const filteredSettingsApps = useMemo(() => {
    const q = hiddenSearch.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q),
    );
  }, [apps, hiddenSearch]);

  const now = new Date();
  const timeText = now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', hour12: false});
  const dateText = now.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});

  const baseTranslatePct = activePage === 'widgets' ? 0 : -50;
  const textTone = isLightWallpaper && activePage === 'home' ? 'text-slate-900' : 'text-white';
  const mutedTone = isLightWallpaper && activePage === 'home' ? 'text-slate-700' : 'text-white/75';
  const dividerColor =
    isLightWallpaper && activePage === 'home' ? 'border-slate-900/15' : 'border-white/15';

  return (
    <div className="flex flex-col items-center select-none">
      {/* Quick Simulator Controls Above Phone */}
      <div className="flex items-center justify-between w-full max-w-[356px] mb-2.5 px-1">
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setLaunchedApp(null);
              setActivePage('widgets');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'widgets' && !settingsOpen
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Widget Screen
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setLaunchedApp(null);
              setActivePage('home');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'home' && !settingsOpen
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Home Screen
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setLaunchedApp(null);
            setSettingsOpen((prev) => !prev);
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            settingsOpen
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          {settingsOpen ? 'Close Settings' : 'Launcher Settings'}
        </button>
      </div>

      {/* Home Layout View Switcher */}
      <div className="flex items-center justify-between w-full max-w-[356px] mb-3 px-1">
        <span className="text-xs text-slate-500">Home View</span>
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => setLayoutMode('grid_icons')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              config.layoutMode === 'grid_icons'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Icons Grid (6×4)
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('text_only')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              config.layoutMode === 'text_only'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Names Only (Bottom 6)
          </button>
        </div>
      </div>

      {/* Realistic Android Hardware Bezel */}
      <div className="relative w-[356px] h-[724px] rounded-[46px] bg-slate-900 p-[11px] shadow-2xl shadow-slate-900/20 ring-1 ring-slate-800">
        {/* Camera Punch Hole */}
        <div className="pointer-events-none absolute top-[21px] left-1/2 -translate-x-1/2 z-40 w-3.5 h-3.5 rounded-full bg-slate-950 ring-1 ring-slate-800" />

        {/* Inner Screen */}
        <div
          className="relative w-full h-full rounded-[36px] overflow-hidden bg-slate-950 flex flex-col"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {/* Wallpaper Layer */}
          {wallpaper.image ? (
            <img
              src={wallpaper.image}
              alt={`${wallpaper.name} wallpaper`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{backgroundColor: wallpaper.swatch}}
            />
          )}

          {/* Readability Scrim */}
          <div
            className={`absolute inset-0 pointer-events-none transition-colors duration-200 ${
              activePage === 'widgets'
                ? 'bg-slate-950/55 backdrop-blur-[2px]'
                : isLightWallpaper
                  ? 'bg-white/25'
                  : 'bg-slate-950/32'
            }`}
          />

          {/* Android Status Bar */}
          <div
            className={`relative z-30 flex items-center justify-between px-6 pt-3 pb-1.5 text-[11px] font-medium tabular-nums ${
              settingsOpen || launchedApp ? 'text-slate-900' : textTone
            }`}
          >
            <span>{timeText}</span>
            <div className="flex items-center gap-1.5">
              <Signal className="w-3 h-3" />
              <Wifi className="w-3 h-3" />
              <BatteryCharging className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 2-Screen Horizontal Pager Viewport (Page 0 = Widget Screen, Page 1 = Home Screen) */}
          <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
            <div
              className={`flex w-[200%] h-full ${
                isDragging ? '' : 'transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
              }`}
              style={{
                transform: `translateX(calc(${baseTranslatePct}% + ${dragOffsetPx}px))`,
              }}
            >
              {/* PAGE 0 (LEFT): WIDGET SCREEN */}
              <div className="w-1/2 h-full flex flex-col px-4 pt-2 pb-3 overflow-y-auto launcher-scroll">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-base font-semibold text-white tracking-tight">
                      Widgets
                    </h2>
                    <p className="text-[11px] text-white/65">
                      Swipe left to return home
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('home')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors"
                  >
                    Home
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3 pb-3">
                  {config.widgets.filter((w) => w.enabled).length === 0 && (
                    <div className="rounded-2xl bg-white/10 p-5 text-center text-white/80 text-xs">
                      No widgets enabled. Open Launcher Settings to turn widgets back on.
                    </div>
                  )}

                  {config.widgets.find((w) => w.id === 'clock_weather')?.enabled && (
                    <div className="rounded-2xl bg-white/12 backdrop-blur-md p-4 text-white border border-white/10">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-4xl font-semibold tracking-tight tabular-nums leading-none">
                            {timeText}
                          </div>
                          <div className="text-xs text-white/75 mt-1.5">{dateText}</div>
                        </div>
                        <div className="flex items-center gap-2 text-right">
                          <CloudSun className="w-5 h-5 text-amber-300" />
                          <div>
                            <div className="text-sm font-semibold tabular-nums">19°C</div>
                            <div className="text-[10px] text-white/70">Clear</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {config.widgets.find((w) => w.id === 'calendar')?.enabled && (
                    <div className="rounded-2xl bg-white/12 backdrop-blur-md p-4 text-white border border-white/10">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white/90 mb-2.5">
                        <CalendarIcon className="w-3.5 h-3.5 text-sky-300" />
                        <span>Today Agenda</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-white/90 truncate pr-2">Design review</span>
                          <span className="text-white/60 tabular-nums shrink-0">14:30</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-white/90 truncate pr-2">Gym session</span>
                          <span className="text-white/60 tabular-nums shrink-0">18:00</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {config.widgets.find((w) => w.id === 'media')?.enabled && (
                    <div className="rounded-2xl bg-white/12 backdrop-blur-md p-4 text-white border border-white/10">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {TRACKS[trackIndex].title}
                          </div>
                          <div className="text-[11px] text-white/70 truncate">
                            {TRACKS[trackIndex].artist}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setIsPlaying((p) => !p)}
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                          >
                            {isPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrackIndex((i) => (i + 1) % TRACKS.length)}
                            aria-label="Next track"
                            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
                          >
                            <SkipForward className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {config.widgets.find((w) => w.id === 'notes')?.enabled && (
                    <div className="rounded-2xl bg-white/12 backdrop-blur-md p-3.5 text-white border border-white/10">
                      <div className="text-xs font-semibold text-white/90 mb-1.5">
                        Quick Note
                      </div>
                      <textarea
                        value={config.quickNote}
                        maxLength={2000}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            quickNote: e.target.value.slice(0, 2000),
                          }))
                        }
                        rows={3}
                        placeholder="Type a quick reminder..."
                        className="w-full bg-black/20 rounded-xl p-2.5 text-xs text-white placeholder:text-white/45 focus:outline-none focus:ring-1 focus:ring-white/40 resize-none"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSettingsTab('display');
                      setSettingsOpen(true);
                    }}
                    className="w-full py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-medium transition-colors"
                  >
                    Manage Widgets in Settings
                  </button>
                </div>
              </div>

              {/* PAGE 1 (RIGHT / DEFAULT): SINGLE HOME SCREEN */}
              <div
                className="w-1/2 h-full flex flex-col px-2.5 pt-1 pb-2"
                onPointerDown={startLongPress}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
              >
                {/* Compact Home Top Strip */}
                <div className="flex items-center justify-between px-2 py-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActivePage('widgets')}
                    className={`flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-100 opacity-85 ${textTone}`}
                    title="Swipe right or click to open Widgets"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 opacity-70" />
                    <span>{dateText}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open Launcher Settings"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                      isLightWallpaper
                        ? 'hover:bg-slate-900/10 text-slate-800'
                        : 'hover:bg-white/15 text-white/85'
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>

                {config.layoutMode === 'grid_icons' ? (
                  /* MODE 1: 6x4 ICON GRID (6 STATIC LEFT + 3 SCROLLABLE RIGHT) */
                  <div ref={gridContainerRef} className="flex-1 min-h-0 flex">
                    {/* LEFT COLUMN (1/4 width): 6 STATIC APPS (NEVER SCROLLS) */}
                    <div
                      className={`w-1/4 shrink-0 h-full grid grid-rows-6 border-r ${dividerColor} pr-1`}
                    >
                      {staticApps.map((app, slotIdx) => (
                        <div
                          key={`static-${slotIdx}`}
                          style={{height: `${rowHeight}px`}}
                          className="flex items-center justify-center"
                        >
                          {app ? (
                            <button
                              type="button"
                              onClick={() => setLaunchedApp(app)}
                              className="w-full h-full flex flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10 active:scale-95 transition-all px-0.5"
                            >
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="md"
                              />
                              {config.showAppLabels && (
                                <span
                                  className={`text-[10px] leading-tight font-medium truncate max-w-[68px] ${textTone}`}
                                >
                                  {app.name}
                                </span>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab('static');
                                setSettingsOpen(true);
                              }}
                              className={`w-11 h-11 rounded-[14px] border border-dashed ${dividerColor} flex items-center justify-center text-[10px] ${mutedTone}`}
                            >
                              +{slotIdx + 1}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* RIGHT 3 COLUMNS (3/4 width): SCROLLABLE GRID (6 ROWS VISIBLE AT ONCE) */}
                    <div className="w-3/4 h-full overflow-y-auto launcher-scroll pl-1">
                      <div
                        className="grid grid-cols-3"
                        style={{gridAutoRows: `${rowHeight}px`}}
                      >
                        {scrollableApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => setLaunchedApp(app)}
                            className="w-full h-full flex flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10 active:scale-95 transition-all px-0.5"
                          >
                            <AppIconGlyph
                              iconKey={app.iconKey}
                              accentColor={app.accentColor}
                              surfaceColor={app.surfaceColor}
                              size="md"
                            />
                            {config.showAppLabels && (
                              <span
                                className={`text-[10px] leading-tight font-medium truncate max-w-[68px] ${textTone}`}
                              >
                                {app.name}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>

                      {scrollableApps.length === 0 && (
                        <div className={`h-full flex items-center justify-center text-center px-4 text-xs ${mutedTone}`}>
                          All remaining apps are in Hidden Apps.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* MODE 2: TEXT-ONLY MODE (NAMES ONLY, NO ICONS — SCROLLABLE A-Z ABOVE, 6 STATIC AT BOTTOM) */
                  <div className="flex-1 min-h-0 flex flex-col px-2">
                    {/* Scrollable App Names (A-Z) Above */}
                    <div className="flex-1 min-h-0 overflow-y-auto launcher-scroll pr-1">
                      <div className={`divide-y ${dividerColor}`}>
                        {scrollableApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => setLaunchedApp(app)}
                            className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left rounded-lg hover:bg-white/10 active:scale-[0.99] transition-all ${textTone}`}
                          >
                            <span className="text-[15px] font-medium tracking-tight truncate">
                              {app.name}
                            </span>
                          </button>
                        ))}
                      </div>

                      {scrollableApps.length === 0 && (
                        <div className={`h-full flex items-center justify-center text-center px-4 text-xs ${mutedTone}`}>
                          All remaining apps are in Hidden Apps.
                        </div>
                      )}
                    </div>

                    {/* Pinned Bottom Static 6 Apps (Same unboxed name-only style, never scrolls) */}
                    <div
                      className={`shrink-0 border-t-2 pt-1 pb-0.5 mt-1 ${
                        isLightWallpaper ? 'border-slate-900/25' : 'border-white/30'
                      }`}
                    >
                      <div className={`divide-y ${dividerColor}`}>
                        {staticApps.map((app, slotIdx) =>
                          app ? (
                            <button
                              key={`text-static-${slotIdx}`}
                              type="button"
                              onClick={() => setLaunchedApp(app)}
                              className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left rounded-lg hover:bg-white/10 active:scale-[0.99] transition-all ${textTone}`}
                            >
                              <span className="text-[15px] font-medium tracking-tight truncate">
                                {app.name}
                              </span>
                            </button>
                          ) : (
                            <button
                              key={`text-static-${slotIdx}`}
                              type="button"
                              onClick={() => {
                                setSettingsTab('static');
                                setSettingsOpen(true);
                              }}
                              className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left rounded-lg hover:bg-white/10 transition-all ${mutedTone}`}
                            >
                              <span className="text-[15px] font-medium tracking-tight truncate opacity-60">
                                Unassigned slot {slotIdx + 1}
                              </span>
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Page Indicator + Android Gesture Pill */}
          <div className="relative z-30 flex flex-col items-center pb-2 pt-1 shrink-0">
            <div className="flex items-center gap-2 mb-1.5">
              <button
                type="button"
                aria-label="Widget screen indicator"
                onClick={() => setActivePage('widgets')}
                className={`h-1.5 rounded-full transition-all ${
                  activePage === 'widgets'
                    ? 'w-4 bg-white'
                    : isLightWallpaper
                      ? 'w-1.5 bg-slate-800/35'
                      : 'w-1.5 bg-white/40'
                }`}
              />
              <button
                type="button"
                aria-label="Home screen indicator"
                onClick={() => setActivePage('home')}
                className={`h-1.5 rounded-full transition-all ${
                  activePage === 'home'
                    ? isLightWallpaper
                      ? 'w-4 bg-slate-900'
                      : 'w-4 bg-white'
                    : 'w-1.5 bg-white/40'
                }`}
              />
            </div>
            <button
              type="button"
              aria-label="Home gesture bar"
              onClick={() => {
                setLaunchedApp(null);
                setSettingsOpen(false);
                setActivePage('home');
              }}
              className={`w-24 h-1 rounded-full transition-colors ${
                settingsOpen || launchedApp
                  ? 'bg-slate-400'
                  : isLightWallpaper && activePage === 'home'
                    ? 'bg-slate-900/60'
                    : 'bg-white/75'
              }`}
            />
          </div>

          {/* IN-PHONE LAUNCHER SETTINGS OVERLAY */}
          {settingsOpen && (
            <div className="absolute inset-0 top-8 z-30 bg-slate-50 text-slate-900 flex flex-col rounded-t-[28px] shadow-xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickingSlotIndex(null);
                      setSettingsOpen(false);
                    }}
                    className="w-8 h-8 rounded-full hover:bg-slate-200/70 flex items-center justify-center"
                    aria-label="Close Settings"
                  >
                    <ArrowLeft className="w-4 h-4 text-slate-700" />
                  </button>
                  <span className="text-sm font-semibold">Launcher Settings</span>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {config.hiddenAppIds.length} hidden
                </span>
              </div>

              {/* Settings Sub-Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1.5 mx-3 mt-2.5 bg-slate-200/75 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsTab('static')}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    settingsTab === 'static'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Static 6
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('hidden')}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    settingsTab === 'hidden'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Hidden Apps
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('display')}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    settingsTab === 'display'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Display
                </button>
              </div>

              {/* Settings Body */}
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2 pb-10">
                {settingsTab === 'static' && (
                  <>
                    <p className="text-[11px] text-slate-500 mb-2">
                      {config.layoutMode === 'text_only'
                        ? 'Choose and order the 6 static apps pinned at the bottom of your screen.'
                        : 'Choose and order the 6 static apps pinned in your left column.'}
                    </p>
                    {Array.from({length: 6}, (_, idx) => {
                      const app = staticApps[idx];
                      return (
                        <div
                          key={`phone-slot-${idx}`}
                          className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-2.5 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => setPickingSlotIndex(idx)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                          >
                            <span className="text-[11px] font-mono text-slate-400 w-4 shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            {app ? (
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-dashed border-slate-300" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {app ? app.name : 'Choose app'}
                              </div>
                              <div className="text-[10px] text-slate-500">Tap to change</div>
                            </div>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveStaticSlot(idx, idx - 1)}
                              aria-label="Move slot up"
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === 5}
                              onClick={() => moveStaticSlot(idx, idx + 1)}
                              aria-label="Move slot down"
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}

                {settingsTab === 'hidden' && (
                  <>
                    <p className="text-[11px] text-slate-500 mb-2">
                      All installed apps are visible by default. Apps added here are hidden from both scrollable and static slots.
                    </p>
                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={hiddenSearch}
                        onChange={(e) => setHiddenSearch(e.target.value)}
                        placeholder="Search installed apps..."
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      {filteredSettingsApps.map((app) => {
                        const isHidden = hiddenSet.has(app.id);
                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => toggleHidden(app.id)}
                            className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 truncate">
                                  {app.name}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {isHidden ? 'Hidden from Home screen' : 'Visible'}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                                isHidden ? 'text-amber-700' : 'text-slate-500'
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
                                  Show
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {settingsTab === 'display' && (
                  <div className="space-y-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        Home Layout Mode
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setLayoutMode('grid_icons')}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            config.layoutMode === 'grid_icons'
                              ? 'border-blue-600 bg-blue-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            Icons Grid (6×4)
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            6 static left · 3 scroll cols
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutMode('text_only')}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            config.layoutMode === 'text_only'
                              ? 'border-blue-600 bg-blue-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            Names Only
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Scroll list · 6 static bottom
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                      {config.layoutMode === 'grid_icons' && (
                        <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                          <span className="text-xs font-medium text-slate-800">
                            Show app labels
                          </span>
                          <input
                            type="checkbox"
                            checked={config.showAppLabels}
                            onChange={(e) =>
                              onChangeConfig((prev) => ({
                                ...prev,
                                showAppLabels: e.target.checked,
                              }))
                            }
                            className="accent-blue-600 w-4 h-4"
                          />
                        </label>
                      )}
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Exclude static 6 from scroll list
                        </span>
                        <input
                          type="checkbox"
                          checked={config.excludeStaticFromScrollGrid}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              excludeStaticFromScrollGrid: e.target.checked,
                            }))
                          }
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        Wallpaper
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(Object.keys(WALLPAPERS) as WallpaperId[]).map((wpId) => {
                          const wp = WALLPAPERS[wpId];
                          const active = config.wallpaper === wpId;
                          return (
                            <button
                              key={wpId}
                              type="button"
                              onClick={() =>
                                onChangeConfig((prev) => ({...prev, wallpaper: wpId}))
                              }
                              className={`p-1.5 rounded-lg border text-center transition-colors ${
                                active
                                  ? 'border-blue-600 bg-blue-50/50'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div
                                className="w-full h-10 rounded-md mb-1 bg-cover bg-center"
                                style={{
                                  backgroundColor: wp.swatch,
                                  backgroundImage: wp.image ? `url(${wp.image})` : undefined,
                                }}
                              />
                              <div className="text-[10px] font-medium text-slate-700 truncate">
                                {wp.name}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                      <div className="px-3 py-2 text-xs font-semibold text-slate-800">
                        Widget Screen Cards
                      </div>
                      {config.widgets.map((widget) => (
                        <label
                          key={widget.id}
                          className="flex items-center justify-between px-3 py-2.5 cursor-pointer"
                        >
                          <span className="text-xs text-slate-700">{widget.title}</span>
                          <input
                            type="checkbox"
                            checked={widget.enabled}
                            onChange={() => toggleWidget(widget.id)}
                            className="accent-blue-600 w-4 h-4"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Slot App Picker Modal inside Phone (excludes Hidden Apps) */}
              {pickingSlotIndex !== null && (
                <div className="absolute inset-0 z-40 bg-slate-900/40 flex items-end">
                  <div className="w-full h-[78%] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                      <span className="text-xs font-semibold text-slate-900">
                        Select App for Static Slot {pickingSlotIndex + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickingSlotIndex(null)}
                        className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center"
                      >
                        <X className="w-4 h-4 text-slate-600" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-2">
                      {nonHiddenApps.map((app) => {
                        const selected =
                          config.staticAppIds[pickingSlotIndex] === app.id;
                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => assignStaticSlot(pickingSlotIndex, app.id)}
                            className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-slate-50 rounded-lg"
                          >
                            <div className="flex items-center gap-2.5">
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                              <span className="text-xs font-medium text-slate-900">
                                {app.name}
                              </span>
                            </div>
                            {selected ? (
                              <Check className="w-4 h-4 text-blue-600" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-300" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SIMULATED APP LAUNCH SPLASH */}
          {launchedApp && (
            <div className="absolute inset-0 top-8 z-30 bg-white text-slate-900 flex flex-col items-center justify-between p-6 rounded-t-[28px] animate-in fade-in duration-150">
              <div />
              <div className="flex flex-col items-center text-center">
                <AppIconGlyph
                  iconKey={launchedApp.iconKey}
                  accentColor={launchedApp.accentColor}
                  surfaceColor={launchedApp.surfaceColor}
                  size="lg"
                />
                <h3 className="text-lg font-semibold text-slate-900 mt-4">
                  {launchedApp.name}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  {launchedApp.packageName}
                </p>
                <p className="text-xs text-slate-500 mt-4 max-w-[220px]">
                  On Android, tapping this app calls getLaunchIntentForPackage() to open {launchedApp.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLaunchedApp(null)}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors mb-4"
              >
                Return to Launcher Home
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Gesture Tip Underneath Phone */}
      <p className="text-xs text-slate-500 mt-3 text-center max-w-[330px]">
        {config.layoutMode === 'text_only'
          ? 'Names-only view: scroll app names above, tap your 6 static apps pinned at the bottom, or swipe right for Widgets.'
          : 'Grid view: drag left-to-right for Widgets, or scroll the right 3 columns independently from the 6 static left apps.'}
      </p>
    </div>
  );
};
