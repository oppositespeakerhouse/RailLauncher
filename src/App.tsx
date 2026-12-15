import {useEffect, useState} from 'react';
import {Download} from 'lucide-react';
import {BuildGuidePanel} from './components/BuildGuidePanel';
import {CodeExplorerPanel} from './components/CodeExplorerPanel';
import {ConfigPanel} from './components/ConfigPanel';
import {PhoneSimulator} from './components/PhoneSimulator';
import {
  DEFAULT_APPS,
  DEFAULT_LAUNCHER_CONFIG,
  INSTALLED_APP_WIDGETS,
  LOCK_SCREEN_WALLPAPERS,
  WALLPAPERS,
} from './data/defaultApps';
import {
  AppGroup,
  LauncherConfig,
  LauncherLayoutMode,
  LockScreenWallpaperId,
  WallpaperId,
  WidgetId,
} from './types/launcher';
import {
  downloadAndroidProjectZip,
  sanitizeLauncherName,
  sanitizePackageId,
} from './utils/androidProjectGenerator';

const STORAGE_KEY = 'raillauncher_config_v2';

type WorkspaceTab = 'configure' | 'code' | 'guide';

const VALID_APP_IDS = new Set(DEFAULT_APPS.map((a) => a.id));
const VALID_WALLPAPERS = new Set<WallpaperId>(Object.keys(WALLPAPERS) as WallpaperId[]);
const VALID_LOCK_WALLPAPERS = new Set<LockScreenWallpaperId>([
  ...(Object.keys(LOCK_SCREEN_WALLPAPERS) as LockScreenWallpaperId[]),
  'custom_photo',
]);
const VALID_LAYOUT_MODES = new Set<LauncherLayoutMode>(['grid_icons', 'text_only']);
const VALID_WIDGET_IDS = new Set<WidgetId>(INSTALLED_APP_WIDGETS.map((w) => w.id));

function loadInitialConfig(): LauncherConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LAUNCHER_CONFIG;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_LAUNCHER_CONFIG;
    }
    const obj = parsed as Record<string, unknown>;

    const hiddenAppIds = Array.isArray(obj.hiddenAppIds)
      ? Array.from(
          new Set(
            obj.hiddenAppIds.filter(
              (id): id is string => typeof id === 'string' && VALID_APP_IDS.has(id),
            ),
          ),
        )
      : DEFAULT_LAUNCHER_CONFIG.hiddenAppIds;

    const hiddenSet = new Set(hiddenAppIds);

    const staticAppIds = Array.isArray(obj.staticAppIds)
      ? Array.from(
          new Set(
            obj.staticAppIds.filter(
              (id): id is string =>
                typeof id === 'string' && VALID_APP_IDS.has(id) && !hiddenSet.has(id),
            ),
          ),
        ).slice(0, 6)
      : DEFAULT_LAUNCHER_CONFIG.staticAppIds;

    let appGroups: AppGroup[] = DEFAULT_LAUNCHER_CONFIG.appGroups;
    if (Array.isArray(obj.appGroups)) {
      const seenGroupIds = new Set<string>();
      const parsedGroups: AppGroup[] = [];
      for (const item of obj.appGroups) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const g = item as Record<string, unknown>;
        const id = typeof g.id === 'string' ? g.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
        const name =
          typeof g.name === 'string'
            ? g.name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 30)
            : '';
        if (!id || !name || seenGroupIds.has(id)) continue;
        seenGroupIds.add(id);
        const appIds = Array.isArray(g.appIds)
          ? Array.from(
              new Set(
                g.appIds.filter(
                  (appId): appId is string =>
                    typeof appId === 'string' && VALID_APP_IDS.has(appId),
                ),
              ),
            )
          : [];
        parsedGroups.push({id, name, appIds});
      }
      appGroups = parsedGroups;
    }

    const wallpaper =
      typeof obj.wallpaper === 'string' && VALID_WALLPAPERS.has(obj.wallpaper as WallpaperId)
        ? (obj.wallpaper as WallpaperId)
        : DEFAULT_LAUNCHER_CONFIG.wallpaper;

    const customLockScreenPhoto =
      typeof obj.customLockScreenPhoto === 'string' &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
        obj.customLockScreenPhoto,
      ) &&
      obj.customLockScreenPhoto.length <= 1_800_000
        ? obj.customLockScreenPhoto
        : '';

    const lockScreenWallpaper =
      typeof obj.lockScreenWallpaper === 'string' &&
      VALID_LOCK_WALLPAPERS.has(obj.lockScreenWallpaper as LockScreenWallpaperId) &&
      (obj.lockScreenWallpaper !== 'custom_photo' || customLockScreenPhoto.length > 0)
        ? (obj.lockScreenWallpaper as LockScreenWallpaperId)
        : DEFAULT_LAUNCHER_CONFIG.lockScreenWallpaper;

    const layoutMode =
      typeof obj.layoutMode === 'string' &&
      VALID_LAYOUT_MODES.has(obj.layoutMode as LauncherLayoutMode)
        ? (obj.layoutMode as LauncherLayoutMode)
        : DEFAULT_LAUNCHER_CONFIG.layoutMode;

    const widgetEnabledMap = new Map<WidgetId, boolean>();
    if (Array.isArray(obj.widgets)) {
      for (const item of obj.widgets) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as {id?: unknown}).id === 'string' &&
          VALID_WIDGET_IDS.has((item as {id: WidgetId}).id) &&
          typeof (item as {enabled?: unknown}).enabled === 'boolean'
        ) {
          widgetEnabledMap.set(
            (item as {id: WidgetId}).id,
            (item as {enabled: boolean}).enabled,
          );
        }
      }
    }

    const widgets = DEFAULT_LAUNCHER_CONFIG.widgets.map((w) => ({
      ...w,
      enabled: widgetEnabledMap.has(w.id) ? Boolean(widgetEnabledMap.get(w.id)) : w.enabled,
    }));

    const settingsLockSalt =
      typeof obj.settingsLockSalt === 'string' &&
      /^[a-f0-9]{16,64}$/.test(obj.settingsLockSalt)
        ? obj.settingsLockSalt
        : '';

    const settingsLockHash =
      settingsLockSalt &&
      typeof obj.settingsLockHash === 'string' &&
      /^[a-f0-9]{16,128}$/.test(obj.settingsLockHash)
        ? obj.settingsLockHash
        : '';

    return {
      launcherName:
        typeof obj.launcherName === 'string'
          ? sanitizeLauncherName(obj.launcherName)
          : DEFAULT_LAUNCHER_CONFIG.launcherName,
      packageId:
        typeof obj.packageId === 'string'
          ? sanitizePackageId(obj.packageId)
          : DEFAULT_LAUNCHER_CONFIG.packageId,
      layoutMode,
      staticAppIds,
      hiddenAppIds,
      appGroups,
      excludeStaticFromScrollGrid:
        typeof obj.excludeStaticFromScrollGrid === 'boolean'
          ? obj.excludeStaticFromScrollGrid
          : DEFAULT_LAUNCHER_CONFIG.excludeStaticFromScrollGrid,
      showAppLabels:
        typeof obj.showAppLabels === 'boolean'
          ? obj.showAppLabels
          : DEFAULT_LAUNCHER_CONFIG.showAppLabels,
      grayscaleMode:
        typeof obj.grayscaleMode === 'boolean'
          ? obj.grayscaleMode
          : DEFAULT_LAUNCHER_CONFIG.grayscaleMode,
      mindfulLaunchDelayEnabled:
        typeof obj.mindfulLaunchDelayEnabled === 'boolean'
          ? obj.mindfulLaunchDelayEnabled
          : DEFAULT_LAUNCHER_CONFIG.mindfulLaunchDelayEnabled,
      wallpaper,
      lockScreenWallpaper,
      customLockScreenPhoto,
      widgets,
      settingsLockSalt: settingsLockHash ? settingsLockSalt : '',
      settingsLockHash,
    };
  } catch {
    return DEFAULT_LAUNCHER_CONFIG;
  }
}

export default function App() {
  const [config, setConfig] = useState<LauncherConfig>(loadInitialConfig);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('configure');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      await downloadAndroidProjectZip(config, DEFAULT_APPS);
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_LAUNCHER_CONFIG);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('configure');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RailLauncher
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('configure')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'configure'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Static 6 & Hidden Apps
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'code'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Android Studio Code
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Build Guide
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportZip}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting ? 'Exporting...' : 'Export Android ZIP'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workspace */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Single-Screen Android Launcher Workbench
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5 leading-relaxed">
            Switch between the 6×4 Icon Grid and the Names-Only bottom-6 view, swipe left-to-right for Widgets, manage Hidden Apps, and export the complete Kotlin project.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-start gap-8">
          {/* Left Stage: Interactive Android Handset Simulator */}
          <div className="w-full lg:w-[380px] shrink-0 lg:sticky lg:top-24 flex justify-center">
            <PhoneSimulator
              config={config}
              apps={DEFAULT_APPS}
              onChangeConfig={setConfig}
            />
          </div>

          {/* Right Stage: Configurator, Generated Kotlin Code, and Cloud Build Guide */}
          <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit mb-6 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab('configure')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'configure'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Static 6 & Hidden Apps
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('code')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'code'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Android Studio Code
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('guide')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'guide'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Build Without Android Studio
              </button>
            </div>

            {activeTab === 'configure' && (
              <ConfigPanel
                config={config}
                apps={DEFAULT_APPS}
                onChangeConfig={setConfig}
                onResetDefaults={handleResetDefaults}
              />
            )}

            {activeTab === 'code' && (
              <CodeExplorerPanel config={config} apps={DEFAULT_APPS} />
            )}

            {activeTab === 'guide' && (
              <BuildGuidePanel config={config} apps={DEFAULT_APPS} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
