export type WallpaperId =
  | 'pastel_sage'
  | 'pastel_sky'
  | 'pastel_lavender'
  | 'pastel_peach'
  | 'pastel_rose'
  | 'pastel_sand'
  | 'pastel_dusk';

export type LockScreenWallpaperId =
  | 'alpine_slate'
  | 'warm_stone'
  | 'match_home'
  | 'custom_photo';

export type LauncherLayoutMode = 'grid_icons' | 'text_only';

export type WidgetId =
  | 'weather_forecast'
  | 'calendar_agenda'
  | 'spotify_player'
  | 'keep_note'
  | 'tasks_list'
  | 'clock_world'
  | 'fitness_rings';

export interface AppWidgetCatalogItem {
  id: WidgetId;
  appId: string;
  widgetName: string;
  sizeLabel: string;
  description: string;
}

export interface WidgetConfig {
  id: WidgetId;
  enabled: boolean;
}

export interface AndroidApp {
  id: string;
  name: string;
  packageName: string;
  category: 'Communication' | 'Media' | 'Productivity' | 'Utilities' | 'System';
  iconKey: string;
  accentColor: string;
  surfaceColor: string;
}

export interface AppGroup {
  id: string;
  name: string;
  appIds: string[];
}

export interface LauncherConfig {
  launcherName: string;
  packageId: string;
  layoutMode: LauncherLayoutMode;
  staticAppIds: string[];
  hiddenAppIds: string[];
  appGroups: AppGroup[];
  excludeStaticFromScrollGrid: boolean;
  showAppLabels: boolean;
  grayscaleMode: boolean;
  mindfulLaunchDelayEnabled: boolean;
  wallpaper: WallpaperId;
  lockScreenWallpaper: LockScreenWallpaperId;
  customLockScreenPhoto: string;
  widgets: WidgetConfig[];
  settingsLockSalt: string;
  settingsLockHash: string;
}
