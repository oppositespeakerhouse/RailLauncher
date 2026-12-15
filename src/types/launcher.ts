export type WallpaperId = 'alpine_slate' | 'warm_stone' | 'obsidian';

export type LauncherLayoutMode = 'grid_icons' | 'text_only';

export type WidgetId = 'clock_weather' | 'calendar' | 'media' | 'notes';

export interface WidgetConfig {
  id: WidgetId;
  title: string;
  description: string;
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

export interface LauncherConfig {
  launcherName: string;
  packageId: string;
  layoutMode: LauncherLayoutMode;
  staticAppIds: string[];
  hiddenAppIds: string[];
  excludeStaticFromScrollGrid: boolean;
  showAppLabels: boolean;
  wallpaper: WallpaperId;
  widgets: WidgetConfig[];
  quickNote: string;
}
