import JSZip from 'jszip';
import {AndroidApp, LauncherConfig} from '../types/launcher';

export interface GeneratedProjectFile {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'toml' | 'yaml' | 'markdown' | 'properties';
  content: string;
  description: string;
}

const KOTLIN_KEYWORDS = new Set([
  'package', 'as', 'typealias', 'class', 'this', 'super', 'val', 'var',
  'fun', 'for', 'null', 'true', 'false', 'is', 'in', 'throw', 'return',
  'break', 'continue', 'object', 'if', 'try', 'else', 'while', 'do',
  'when', 'interface', 'typeof', 'new', 'default', 'public', 'private',
]);

export function sanitizePackageId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  const parts = cleaned
    .split('.')
    .filter(Boolean)
    .map((segment) => {
      const safe = /^[a-z]/.test(segment) ? segment : `app${segment}`;
      return KOTLIN_KEYWORDS.has(safe) ? `${safe}app` : safe;
    });
  if (parts.length < 2) {
    return 'com.raillauncher.app';
  }
  return parts.join('.');
}

export function sanitizeLauncherName(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 40);
  return cleaned || 'RailLauncher';
}

function escapeKotlinString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateAndroidProjectFiles(
  config: LauncherConfig,
  apps: AndroidApp[],
): GeneratedProjectFile[] {
  const pkg = sanitizePackageId(config.packageId);
  const pkgPath = pkg.replace(/\./g, '/');
  const appName = sanitizeLauncherName(config.launcherName);

  const appById = new Map(apps.map((a) => [a.id, a]));
  const hiddenSet = new Set(config.hiddenAppIds);

  const staticPackages = config.staticAppIds
    .filter((id) => !hiddenSet.has(id))
    .map((id) => appById.get(id)?.packageName)
    .filter((v): v is string => Boolean(v));
  const hiddenPackages = config.hiddenAppIds
    .map((id) => appById.get(id)?.packageName)
    .filter((v): v is string => Boolean(v));

  const staticListKotlin = staticPackages
    .map((p) => `"${escapeKotlinString(p)}"`)
    .join(',\n            ');
  const hiddenSetKotlin = hiddenPackages
    .map((p) => `"${escapeKotlinString(p)}"`)
    .join(',\n            ');

  const layoutModeConst = config.layoutMode === 'text_only' ? 'text_only' : 'grid_icons';
  const safeQuickNoteKotlin = escapeKotlinString(config.quickNote.slice(0, 2000));

  const files: GeneratedProjectFile[] = [
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Setup, cloud APK build, security notes, and Android Studio guide',
      content: `# ${appName}

A minimalist, offline-first single-screen Android launcher built with Kotlin and Jetpack Compose.

## Features Implemented
- **Two-Screen Pager Only**: Opens directly to the Home Screen. Swiping from **left to right** reveals the dedicated Widget Screen.
- **Two Home Screen Modes**:
  - **Icon Grid (6×4)**: 6 static apps pinned in the left column, with 3 scrollable columns (6 rows visible) on the right.
  - **Names Only (No Icons)**: Minimalist text-only mode with remaining app names scrolling above and the 6 static app names pinned at the bottom.
- **Hidden Apps**: All installed apps are visible by default. Adding an app to **Hidden Apps** hides it from both scrollable apps and static 6 slots.
- **Offline & Private by Design**: Requests zero internet, location, or contacts permissions and sets \`android:allowBackup="false"\`.

## Option A: Build an Installable APK Without Installing Android Studio
This project includes a GitHub Actions workflow (\`.github/workflows/build-apk.yml\`).
1. Create a free GitHub repository and upload all files from this folder.
2. Open the **Actions** tab in your GitHub repository and run **Build Debug APK** (or push to \`main\`).
3. Download the \`app-debug-apk\` artifact and transfer \`app-debug.apk\` to your Android phone to install.

## Option B: Open Later in Android Studio
1. Install Android Studio (Ladybug or newer).
2. Choose **File → Open** and select this folder.
3. Let Gradle sync, then click **Run** to deploy to your phone via USB debugging.
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      language: 'yaml',
      description: 'Builds an Android APK in the cloud via GitHub Actions without Android Studio',
      content: `name: Build Debug APK

on:
  push:
    branches: [ "main", "master" ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Setup Gradle & Build Debug APK
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'
          arguments: assembleDebug

      - name: Upload Debug APK
        uses: actions/upload-artifact@v4
        with:
          name: app-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
    },
    {
      path: 'settings.gradle.kts',
      language: 'gradle',
      description: 'Gradle plugin management and root project definition',
      content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${appName.replace(/[^a-zA-Z0-9_-]/g, '') || 'RailLauncher'}"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      language: 'gradle',
      description: 'Top-level Gradle build configuration',
      content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
`,
    },
    {
      path: 'gradle.properties',
      language: 'properties',
      description: 'JVM and AndroidX build properties',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'gradle/libs.versions.toml',
      language: 'toml',
      description: 'Version catalog for Compose, Material 3, and DataStore',
      content: `[versions]
agp = "8.7.3"
kotlin = "2.0.21"
coreKtx = "1.15.0"
lifecycleRuntimeKtx = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
datastore = "1.1.1"
coroutines = "1.9.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycleRuntimeKtx" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycleRuntimeKtx" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
`,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'App module dependencies and Android SDK configuration',
      content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "${pkg}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      language: 'properties',
      description: 'R8 / ProGuard rules for release builds',
      content: `# Keep Compose and DataStore classes intact
-dontwarn java.lang.invoke.StringConcatFactory
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Registers the app as a private offline Home Launcher with zero sensitive permissions',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Required on Android 11+ to query installed launchable apps locally (no network permissions requested) -->
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.RailLauncher">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:clearTaskOnLaunch="true"
            android:stateNotNeeded="true"
            android:windowSoftInputMode="adjustNothing">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      language: 'xml',
      description: 'Launcher display name resource',
      content: `<resources>
    <string name="app_name">${escapeXmlText(appName)}</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      language: 'xml',
      description: 'Wallpaper-translucent Android theme so your phone wallpaper shows behind the launcher',
      content: `<resources>
    <style name="Theme.RailLauncher" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowShowWallpaper">true</item>
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:colorBackgroundCacheHint">@null</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/model/AppInfo.kt`,
      language: 'kotlin',
      description: 'Immutable app model representing an installed Android application',
      content: `package ${pkg}.model

import androidx.compose.ui.graphics.ImageBitmap

data class AppInfo(
    val packageName: String,
    val activityName: String,
    val label: String,
    val icon: ImageBitmap?
)
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/LauncherPreferences.kt`,
      language: 'kotlin',
      description: 'DataStore persistence for the 6 ordered static apps, hidden apps, and display toggles',
      content: `package ${pkg}.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "rail_launcher_prefs")

data class LauncherPrefsState(
    val layoutMode: String,
    val staticPackages: List<String>,
    val hiddenPackages: Set<String>,
    val showLabels: Boolean,
    val excludeStaticFromScrollGrid: Boolean,
    val quickNote: String,
    val widgetIds: List<Int>
)

class LauncherPreferences(private val context: Context) {

    companion object {
        const val MODE_GRID_ICONS = "grid_icons"
        const val MODE_TEXT_ONLY = "text_only"

        private val KEY_LAYOUT_MODE = stringPreferencesKey("layout_mode")
        private val KEY_STATIC_ORDER = stringPreferencesKey("static_packages_ordered")
        private val KEY_HIDDEN_SET = stringSetPreferencesKey("hidden_packages")
        private val KEY_SHOW_LABELS = booleanPreferencesKey("show_labels")
        private val KEY_EXCLUDE_STATIC = booleanPreferencesKey("exclude_static_from_scroll")
        private val KEY_QUICK_NOTE = stringPreferencesKey("quick_note")
        private val KEY_WIDGET_IDS = stringPreferencesKey("app_widget_ids")

        val DEFAULT_STATIC_PACKAGES = listOf(
            ${staticListKotlin || '"com.google.android.dialer"'}
        )

        val DEFAULT_HIDDEN_PACKAGES = setOf<String>(
            ${hiddenSetKotlin}
        )
    }

    val preferencesFlow: Flow<LauncherPrefsState> = context.dataStore.data.map { prefs ->
        val rawMode = prefs[KEY_LAYOUT_MODE] ?: "${layoutModeConst}"
        val layoutMode = if (rawMode == MODE_TEXT_ONLY) MODE_TEXT_ONLY else MODE_GRID_ICONS

        val hiddenSet = prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES
        val staticRaw = prefs[KEY_STATIC_ORDER]
        val staticList = (if (staticRaw != null) {
            staticRaw.split("|").filter { it.isNotBlank() }
        } else {
            DEFAULT_STATIC_PACKAGES
        })
            .filter { !hiddenSet.contains(it) }
            .take(6)

        val widgetRaw = prefs[KEY_WIDGET_IDS].orEmpty()
        val widgetIds = widgetRaw.split(",").mapNotNull { it.toIntOrNull() }

        LauncherPrefsState(
            layoutMode = layoutMode,
            staticPackages = staticList,
            hiddenPackages = hiddenSet,
            showLabels = prefs[KEY_SHOW_LABELS] ?: ${config.showAppLabels},
            excludeStaticFromScrollGrid = prefs[KEY_EXCLUDE_STATIC] ?: ${config.excludeStaticFromScrollGrid},
            quickNote = prefs[KEY_QUICK_NOTE] ?: "${safeQuickNoteKotlin}",
            widgetIds = widgetIds
        )
    }

    suspend fun setLayoutMode(mode: String) {
        val safeMode = if (mode == MODE_TEXT_ONLY) MODE_TEXT_ONLY else MODE_GRID_ICONS
        context.dataStore.edit { prefs ->
            prefs[KEY_LAYOUT_MODE] = safeMode
        }
    }

    suspend fun saveStaticPackages(packages: List<String>) {
        context.dataStore.edit { prefs ->
            val hidden = prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES
            val filtered = packages.filter { it.isNotBlank() && !hidden.contains(it) }.take(6)
            prefs[KEY_STATIC_ORDER] = filtered.joinToString("|")
        }
    }

    suspend fun toggleHiddenPackage(packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val currentHidden = (prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES).toMutableSet()
            val addedToHidden = currentHidden.add(packageName)
            if (!addedToHidden) {
                currentHidden.remove(packageName)
            }
            prefs[KEY_HIDDEN_SET] = currentHidden

            // Ensure hidden apps never remain inside Static 6
            if (addedToHidden) {
                val staticRaw = prefs[KEY_STATIC_ORDER]
                val currentStatic = if (staticRaw != null) {
                    staticRaw.split("|").filter { it.isNotBlank() }
                } else {
                    DEFAULT_STATIC_PACKAGES
                }
                prefs[KEY_STATIC_ORDER] = currentStatic
                    .filter { it != packageName }
                    .take(6)
                    .joinToString("|")
            }
        }
    }

    suspend fun setShowLabels(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_SHOW_LABELS] = enabled
        }
    }

    suspend fun setExcludeStaticFromScrollGrid(exclude: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_EXCLUDE_STATIC] = exclude
        }
    }

    suspend fun saveQuickNote(note: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_QUICK_NOTE] = note.take(2000)
        }
    }

    suspend fun addAppWidgetId(appWidgetId: Int) {
        context.dataStore.edit { prefs ->
            val current = prefs[KEY_WIDGET_IDS]
                .orEmpty()
                .split(",")
                .mapNotNull { it.toIntOrNull() }
                .toMutableList()
            if (!current.contains(appWidgetId)) {
                current.add(appWidgetId)
            }
            prefs[KEY_WIDGET_IDS] = current.joinToString(",")
        }
    }

    suspend fun removeAppWidgetId(appWidgetId: Int) {
        context.dataStore.edit { prefs ->
            val current = prefs[KEY_WIDGET_IDS]
                .orEmpty()
                .split(",")
                .mapNotNull { it.toIntOrNull() }
                .filter { it != appWidgetId }
            prefs[KEY_WIDGET_IDS] = current.joinToString(",")
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/AppRepository.kt`,
      language: 'kotlin',
      description: 'Queries installed apps via PackageManager and launches selected activities',
      content: `package ${pkg}.data

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import androidx.compose.ui.graphics.asImageBitmap
import ${pkg}.model.AppInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class AppRepository(private val context: Context) {

    suspend fun loadLaunchableApps(): List<AppInfo> = withContext(Dispatchers.IO) {
        val pm = context.packageManager
        val mainIntent = Intent(Intent.ACTION_MAIN, null).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }

        val resolveInfos = pm.queryIntentActivities(mainIntent, PackageManager.MATCH_ALL)
        val selfPackage = context.packageName

        resolveInfos
            .filter { it.activityInfo.packageName != selfPackage }
            .distinctBy { it.activityInfo.packageName }
            .map { info ->
                val pkgName = info.activityInfo.packageName
                val actName = info.activityInfo.name
                val label = info.loadLabel(pm).toString()
                val iconBitmap = runCatching {
                    drawableToBitmap(info.loadIcon(pm), 128).asImageBitmap()
                }.getOrNull()

                AppInfo(
                    packageName = pkgName,
                    activityName = actName,
                    label = label,
                    icon = iconBitmap
                )
            }
            .sortedBy { it.label.lowercase() }
    }

    fun launchApp(packageName: String) {
        if (packageName.isBlank()) return
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return
        val targetPackage = intent.component?.packageName ?: intent.\`package\`
        if (targetPackage != packageName) return

        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            // App was uninstalled or disabled
        } catch (_: SecurityException) {
            // Activity is no longer exported
        }
    }

    private fun drawableToBitmap(drawable: Drawable, sizePx: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        drawable.setBounds(0, 0, canvas.width, canvas.height)
        drawable.draw(canvas)
        return bitmap
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/LauncherViewModel.kt`,
      language: 'kotlin',
      description: 'Coordinates installed apps, ordered 6 static slots, hidden filter, and settings actions',
      content: `package ${pkg}.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import ${pkg}.data.AppRepository
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppInfo
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class LauncherUiState(
    val layoutMode: String = LauncherPreferences.MODE_GRID_ICONS,
    val allApps: List<AppInfo> = emptyList(),
    val nonHiddenApps: List<AppInfo> = emptyList(),
    val staticSlots: List<AppInfo?> = List(6) { null },
    val scrollableApps: List<AppInfo> = emptyList(),
    val hiddenPackages: Set<String> = emptySet(),
    val showLabels: Boolean = true,
    val excludeStaticFromScrollGrid: Boolean = true,
    val quickNote: String = "",
    val widgetIds: List<Int> = emptyList(),
    val isLoading: Boolean = true
)

class LauncherViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = AppRepository(application)
    private val preferences = LauncherPreferences(application)
    private val installedAppsFlow = MutableStateFlow<List<AppInfo>>(emptyList())

    val uiState: StateFlow<LauncherUiState> = combine(
        installedAppsFlow,
        preferences.preferencesFlow
    ) { allApps, prefs ->
        val visibleApps = allApps.filter { !prefs.hiddenPackages.contains(it.packageName) }
        val visibleAppMap = visibleApps.associateBy { it.packageName }

        // Hidden apps never appear in Static 6 or Scrollable apps
        val orderedStaticPackages = prefs.staticPackages
            .filter { visibleAppMap.containsKey(it) }
            .take(6)

        val slots = List(6) { idx ->
            orderedStaticPackages.getOrNull(idx)?.let { visibleAppMap[it] }
        }
        val staticSet = orderedStaticPackages.toSet()

        val scrollList = visibleApps
            .filter { app ->
                !prefs.excludeStaticFromScrollGrid || !staticSet.contains(app.packageName)
            }
            .sortedBy { it.label.lowercase() }

        LauncherUiState(
            layoutMode = prefs.layoutMode,
            allApps = allApps,
            nonHiddenApps = visibleApps,
            staticSlots = slots,
            scrollableApps = scrollList,
            hiddenPackages = prefs.hiddenPackages,
            showLabels = prefs.showLabels,
            excludeStaticFromScrollGrid = prefs.excludeStaticFromScrollGrid,
            quickNote = prefs.quickNote,
            widgetIds = prefs.widgetIds,
            isLoading = false
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = LauncherUiState()
    )

    init {
        refreshInstalledApps()
    }

    fun refreshInstalledApps() {
        viewModelScope.launch {
            installedAppsFlow.value = repository.loadLaunchableApps()
        }
    }

    fun launchApp(packageName: String) {
        repository.launchApp(packageName)
    }

    fun setLayoutMode(mode: String) {
        viewModelScope.launch {
            preferences.setLayoutMode(mode)
        }
    }

    fun setStaticSlot(slotIndex: Int, packageName: String) {
        if (slotIndex !in 0..5) return
        if (uiState.value.hiddenPackages.contains(packageName)) return
        viewModelScope.launch {
            val current = uiState.value.staticSlots
                .mapIndexed { idx, app ->
                    if (idx == slotIndex) packageName else app?.packageName.orEmpty()
                }
                .toMutableList()

            // If package already occupied another slot, swap cleanly
            val existingIdx = uiState.value.staticSlots.indexOfFirst { it?.packageName == packageName }
            if (existingIdx != -1 && existingIdx != slotIndex) {
                current[existingIdx] = uiState.value.staticSlots[slotIndex]?.packageName.orEmpty()
            }

            preferences.saveStaticPackages(current.filter { it.isNotBlank() })
        }
    }

    fun moveStaticSlot(fromIndex: Int, toIndex: Int) {
        if (fromIndex !in 0..5 || toIndex !in 0..5 || fromIndex == toIndex) return
        viewModelScope.launch {
            val current = uiState.value.staticSlots.map { it?.packageName.orEmpty() }.toMutableList()
            val item = current[fromIndex]
            current[fromIndex] = current[toIndex]
            current[toIndex] = item
            preferences.saveStaticPackages(current.filter { it.isNotBlank() })
        }
    }

    fun toggleHiddenApp(packageName: String) {
        viewModelScope.launch {
            preferences.toggleHiddenPackage(packageName)
        }
    }

    fun setShowLabels(enabled: Boolean) {
        viewModelScope.launch {
            preferences.setShowLabels(enabled)
        }
    }

    fun setExcludeStaticFromScrollGrid(exclude: Boolean) {
        viewModelScope.launch {
            preferences.setExcludeStaticFromScrollGrid(exclude)
        }
    }

    fun saveQuickNote(note: String) {
        viewModelScope.launch {
            preferences.saveQuickNote(note)
        }
    }

    fun addWidgetId(widgetId: Int) {
        viewModelScope.launch {
            preferences.addAppWidgetId(widgetId)
        }
    }

    fun removeWidgetId(widgetId: Int) {
        viewModelScope.launch {
            preferences.removeAppWidgetId(widgetId)
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/LauncherRoot.kt`,
      language: 'kotlin',
      description: 'Two-page horizontal pager: Page 0 is Widget Screen (swipe left-to-right), Page 1 is Home Screen',
      content: `package ${pkg}.ui

import android.appwidget.AppWidgetHost
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.coroutines.launch

@Composable
fun LauncherRoot(
    viewModel: LauncherViewModel,
    appWidgetHost: AppWidgetHost,
    onRequestPickWidget: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var showSettings by remember { mutableStateOf(false) }

    // Page 0 = Widget Screen (on the left), Page 1 = Home Screen (main screen)
    // Swiping left-to-right from Home reveals Page 0 (Widget Screen).
    val pagerState = rememberPagerState(initialPage = 1, pageCount = { 2 })
    val scope = rememberCoroutineScope()

    BackHandler(enabled = showSettings || pagerState.currentPage == 0) {
        when {
            showSettings -> showSettings = false
            pagerState.currentPage == 0 -> scope.launch { pagerState.animateScrollToPage(1) }
        }
    }

    if (showSettings) {
        SettingsScreen(
            uiState = uiState,
            onBack = { showSettings = false },
            onSelectLayoutMode = viewModel::setLayoutMode,
            onSelectStaticSlot = viewModel::setStaticSlot,
            onMoveStaticSlot = viewModel::moveStaticSlot,
            onToggleHidden = viewModel::toggleHiddenApp,
            onSetShowLabels = viewModel::setShowLabels,
            onSetExcludeStatic = viewModel::setExcludeStaticFromScrollGrid
        )
    } else {
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize()
        ) { page ->
            when (page) {
                0 -> WidgetScreen(
                    uiState = uiState,
                    appWidgetHost = appWidgetHost,
                    onRequestPickWidget = onRequestPickWidget,
                    onRemoveWidget = viewModel::removeWidgetId,
                    onSaveQuickNote = viewModel::saveQuickNote,
                    onBackToHome = {
                        scope.launch { pagerState.animateScrollToPage(1) }
                    }
                )
                1 -> HomeScreen(
                    uiState = uiState,
                    onLaunchApp = viewModel::launchApp,
                    onOpenSettings = { showSettings = true }
                )
            }
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/HomeScreen.kt`,
      language: 'kotlin',
      description: 'Home Screen supporting both 6x4 Icon Grid (static left) and Names-Only mode (static 6 at bottom)',
      content: `package ${pkg}.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppInfo
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun HomeScreen(
    uiState: LauncherUiState,
    onLaunchApp: (String) -> Unit,
    onOpenSettings: () -> Unit
) {
    val dateLabel = SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(Date())

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.28f))
            .statusBarsPadding()
            .navigationBarsPadding()
            .combinedClickable(
                onClick = {},
                onLongClick = onOpenSettings
            )
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = dateLabel,
                color = Color.White.copy(alpha = 0.92f),
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium
            )
            IconButton(
                onClick = onOpenSettings,
                modifier = Modifier.size(36.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Settings,
                    contentDescription = "Launcher Settings",
                    tint = Color.White.copy(alpha = 0.85f),
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        if (uiState.layoutMode == LauncherPreferences.MODE_TEXT_ONLY) {
            TextOnlyHomeLayout(
                uiState = uiState,
                onLaunchApp = onLaunchApp,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
        } else {
            IconGridHomeLayout(
                uiState = uiState,
                onLaunchApp = onLaunchApp,
                onOpenSettings = onOpenSettings,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
        }
    }
}

@Composable
private fun IconGridHomeLayout(
    uiState: LauncherUiState,
    onLaunchApp: (String) -> Unit,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    BoxWithConstraints(modifier = modifier) {
        val rowHeight: Dp = maxHeight / 6f

        Row(modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
            ) {
                for (slotIndex in 0 until 6) {
                    val app = uiState.staticSlots.getOrNull(slotIndex)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(rowHeight),
                        contentAlignment = Alignment.Center
                    ) {
                        if (app != null) {
                            LauncherAppTile(
                                app = app,
                                showLabel = uiState.showLabels,
                                onClick = { onLaunchApp(app.packageName) },
                                onLongClick = onOpenSettings
                            )
                        }
                    }
                }
            }

            Box(
                modifier = Modifier
                    .padding(vertical = 12.dp)
                    .width(1.dp)
                    .fillMaxHeight()
                    .background(Color.White.copy(alpha = 0.16f))
            )

            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                modifier = Modifier
                    .weight(3f)
                    .fillMaxHeight()
            ) {
                items(
                    items = uiState.scrollableApps,
                    key = { it.packageName }
                ) { app ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(rowHeight),
                        contentAlignment = Alignment.Center
                    ) {
                        LauncherAppTile(
                            app = app,
                            showLabel = uiState.showLabels,
                            onClick = { onLaunchApp(app.packageName) },
                            onLongClick = onOpenSettings
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TextOnlyHomeLayout(
    uiState: LauncherUiState,
    onLaunchApp: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier.padding(horizontal = 6.dp)) {
        // Scrollable A-Z app names above
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            items(
                items = uiState.scrollableApps,
                key = { it.packageName }
            ) { app ->
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onLaunchApp(app.packageName) }
                        .padding(horizontal = 8.dp, vertical = 10.dp)
                ) {
                    Text(
                        text = app.label,
                        color = Color.White.copy(alpha = 0.94f),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                HorizontalDivider(color = Color.White.copy(alpha = 0.09f))
            }
        }

        HorizontalDivider(
            modifier = Modifier.padding(top = 6.dp, bottom = 2.dp),
            thickness = 1.5.dp,
            color = Color.White.copy(alpha = 0.28f)
        )

        // Pinned 6 static apps at the bottom using the exact same unboxed text-row styling
        Column(modifier = Modifier.fillMaxWidth()) {
            for (slotIndex in 0 until 6) {
                val app = uiState.staticSlots.getOrNull(slotIndex)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(enabled = app != null) {
                            if (app != null) onLaunchApp(app.packageName)
                        }
                        .padding(horizontal = 8.dp, vertical = 8.dp)
                ) {
                    Text(
                        text = app?.label ?: "Slot \${slotIndex + 1}",
                        color = Color.White.copy(alpha = if (app != null) 0.94f else 0.4f),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (slotIndex < 5) {
                    HorizontalDivider(color = Color.White.copy(alpha = 0.09f))
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun LauncherAppTile(
    app: AppInfo,
    showLabel: Boolean,
    onClick: () -> Unit,
    onLongClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .clip(RoundedCornerShape(14.dp))
            .combinedClickable(
                onClick = onClick,
                onLongClick = onLongClick
            )
            .padding(horizontal = 4.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        if (app.icon != null) {
            Image(
                bitmap = app.icon,
                contentDescription = app.label,
                modifier = Modifier.size(48.dp)
            )
        } else {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(MaterialTheme.colorScheme.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = app.label.take(1).uppercase(),
                    color = Color.White,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        if (showLabel) {
            Spacer(modifier = Modifier.height(5.dp))
            Text(
                text = app.label,
                color = Color.White,
                fontSize = 11.sp,
                lineHeight = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/WidgetScreen.kt`,
      language: 'kotlin',
      description: 'Left-to-right swipe Widget Screen supporting built-in cards and native Android AppWidgetHost widgets',
      content: `package ${pkg}.ui

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.view.ViewGroup
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun WidgetScreen(
    uiState: LauncherUiState,
    appWidgetHost: AppWidgetHost,
    onRequestPickWidget: () -> Unit,
    onRemoveWidget: (Int) -> Unit,
    onSaveQuickNote: (String) -> Unit,
    onBackToHome: () -> Unit
) {
    val context = LocalContext.current
    val appWidgetManager = remember { AppWidgetManager.getInstance(context) }
    val scrollState = rememberScrollState()
    var noteDraft by remember(uiState.quickNote) { mutableStateOf(uiState.quickNote) }

    val timeString = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
    val dateString = SimpleDateFormat("EEEE, MMMM d", Locale.getDefault()).format(Date())

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.45f))
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(scrollState)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Widgets",
                color = Color.White,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold
            )
            TextButton(onClick = onBackToHome) {
                Text("Home", color = Color.White)
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                    contentDescription = "Back to Home",
                    tint = Color.White
                )
            }
        }

        // Built-in Clock Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.14f)),
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Text(
                    text = timeString,
                    color = Color.White,
                    fontSize = 42.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = dateString,
                    color = Color.White.copy(alpha = 0.8f),
                    fontSize = 14.sp
                )
            }
        }

        // Built-in Quick Scratchpad Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.14f)),
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(
                    text = "Quick Note",
                    color = Color.White,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = noteDraft,
                    onValueChange = {
                        noteDraft = it.take(2000)
                        onSaveQuickNote(noteDraft)
                    },
                    placeholder = { Text("Jot down a note...", color = Color.White.copy(alpha = 0.5f)) },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3
                )
            }
        }

        // Hosted Native Android Widgets
        uiState.widgetIds.forEach { widgetId ->
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            if (info != null) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.12f)),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = info.loadLabel(context.packageManager),
                                color = Color.White.copy(alpha = 0.85f),
                                fontSize = 12.sp
                            )
                            IconButton(onClick = { onRemoveWidget(widgetId) }) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = "Remove Widget",
                                    tint = Color.White.copy(alpha = 0.75f)
                                )
                            }
                        }

                        AndroidView(
                            factory = { ctx ->
                                appWidgetHost.createView(ctx, widgetId, info).apply {
                                    setAppWidget(widgetId, info)
                                    layoutParams = ViewGroup.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.WRAP_CONTENT
                                    )
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(180.dp)
                        )
                    }
                }
            }
        }

        Button(
            onClick = onRequestPickWidget,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp)
        ) {
            Icon(imageVector = Icons.Outlined.Add, contentDescription = null)
            Text(text = " Add Android Widget", modifier = Modifier.padding(vertical = 4.dp))
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/SettingsScreen.kt`,
      language: 'kotlin',
      description: 'On-device Settings menu to choose & reorder the 6 static apps and hide/unhide apps',
      content: `package ${pkg}.ui

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ${pkg}.data.LauncherPreferences

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    uiState: LauncherUiState,
    onBack: () -> Unit,
    onSelectLayoutMode: (String) -> Unit,
    onSelectStaticSlot: (Int, String) -> Unit,
    onMoveStaticSlot: (Int, Int) -> Unit,
    onToggleHidden: (String) -> Unit,
    onSetShowLabels: (Boolean) -> Unit,
    onSetExcludeStatic: (Boolean) -> Unit
) {
    val context = LocalContext.current
    var pickingSlotIndex by remember { mutableIntStateOf(-1) }
    var searchQuery by remember { mutableStateOf("") }

    val filteredApps = remember(uiState.allApps, searchQuery) {
        if (searchQuery.isBlank()) uiState.allApps
        else uiState.allApps.filter {
            it.label.contains(searchQuery, ignoreCase = true) ||
                it.packageName.contains(searchQuery, ignoreCase = true)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Launcher Settings") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item {
                Button(
                    onClick = {
                        context.startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Set as Default Phone Launcher")
                }
                Spacer(modifier = Modifier.height(8.dp))
            }

            item {
                Text(
                    text = "Home Screen View",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = uiState.layoutMode == LauncherPreferences.MODE_GRID_ICONS,
                        onClick = { onSelectLayoutMode(LauncherPreferences.MODE_GRID_ICONS) },
                        label = { Text("Icons Grid (6×4)") }
                    )
                    FilterChip(
                        selected = uiState.layoutMode == LauncherPreferences.MODE_TEXT_ONLY,
                        onClick = { onSelectLayoutMode(LauncherPreferences.MODE_TEXT_ONLY) },
                        label = { Text("Names Only (Bottom 6)") }
                    )
                }
                Spacer(modifier = Modifier.height(6.dp))
            }

            item {
                Text(
                    text = "Static 6 Apps & Order",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }

            items(6) { slotIndex ->
                val app = uiState.staticSlots.getOrNull(slotIndex)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { pickingSlotIndex = slotIndex }
                        .padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Slot \${slotIndex + 1}: \${app?.label ?: "Unassigned"}",
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "Tap to choose app",
                            fontSize = 12.sp
                        )
                    }
                    Row {
                        IconButton(
                            onClick = { onMoveStaticSlot(slotIndex, slotIndex - 1) },
                            enabled = slotIndex > 0
                        ) {
                            Icon(Icons.Outlined.ArrowUpward, contentDescription = "Move Up")
                        }
                        IconButton(
                            onClick = { onMoveStaticSlot(slotIndex, slotIndex + 1) },
                            enabled = slotIndex < 5
                        ) {
                            Icon(Icons.Outlined.ArrowDownward, contentDescription = "Move Down")
                        }
                    }
                }
                HorizontalDivider()
            }

            item {
                Spacer(modifier = Modifier.height(10.dp))
                if (uiState.layoutMode == LauncherPreferences.MODE_GRID_ICONS) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Show app labels")
                        Switch(checked = uiState.showLabels, onCheckedChange = onSetShowLabels)
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Keep static 6 out of scroll list")
                    Switch(
                        checked = uiState.excludeStaticFromScrollGrid,
                        onCheckedChange = onSetExcludeStatic
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "Hidden Apps",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Apps turned on below are hidden from both scrollable apps and static 6 slots.",
                    fontSize = 12.sp
                )
                Spacer(modifier = Modifier.height(6.dp))
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    label = { Text("Search installed apps") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
            }

            items(filteredApps, key = { it.packageName }) { app ->
                val isHidden = uiState.hiddenPackages.contains(app.packageName)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onToggleHidden(app.packageName) }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(text = app.label, fontWeight = FontWeight.Medium)
                        Text(text = app.packageName, fontSize = 12.sp)
                    }
                    Switch(
                        checked = isHidden,
                        onCheckedChange = { onToggleHidden(app.packageName) }
                    )
                }
            }
        }
    }

    if (pickingSlotIndex in 0..5) {
        AlertDialog(
            onDismissRequest = { pickingSlotIndex = -1 },
            title = { Text("Choose App for Slot \${pickingSlotIndex + 1}") },
            text = {
                LazyColumn(modifier = Modifier.height(340.dp)) {
                    items(uiState.nonHiddenApps, key = { it.packageName }) { app ->
                        Text(
                            text = app.label,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onSelectStaticSlot(pickingSlotIndex, app.packageName)
                                    pickingSlotIndex = -1
                                }
                                .padding(vertical = 12.dp, horizontal = 8.dp)
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { pickingSlotIndex = -1 }) {
                    Text("Cancel")
                }
            }
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/theme/Theme.kt`,
      language: 'kotlin',
      description: 'Material 3 dynamic color theme wrapper',
      content: `package ${pkg}.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext

@Composable
fun RailLauncherTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    val colorScheme = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> darkColorScheme()
        else -> lightColorScheme()
    }

    MaterialTheme(
        colorScheme = colorScheme,
        content = content
    )
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      language: 'kotlin',
      description: 'Launcher Activity entry point managing AppWidgetHost lifecycle and edge-to-edge rendering',
      content: `package ${pkg}

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import ${pkg}.ui.LauncherRoot
import ${pkg}.ui.LauncherViewModel
import ${pkg}.ui.theme.RailLauncherTheme

class MainActivity : ComponentActivity() {

    private val viewModel: LauncherViewModel by viewModels()
    private lateinit var appWidgetHost: AppWidgetHost
    private lateinit var appWidgetManager: AppWidgetManager

    companion object {
        private const val APPWIDGET_HOST_ID = 1024
    }

    private val configureWidgetLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val widgetId = result.data?.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (result.resultCode == Activity.RESULT_OK && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            viewModel.addWidgetId(widgetId)
        } else if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            appWidgetHost.deleteAppWidgetId(widgetId)
        }
    }

    private val pickWidgetLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val widgetId = result.data!!.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID
            )
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                val info = appWidgetManager.getAppWidgetInfo(widgetId)
                if (info?.configure != null) {
                    val configIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE).apply {
                        component = info.configure
                        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                    }
                    configureWidgetLauncher.launch(configIntent)
                } else {
                    viewModel.addWidgetId(widgetId)
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        appWidgetManager = AppWidgetManager.getInstance(this)
        appWidgetHost = AppWidgetHost(this, APPWIDGET_HOST_ID)

        setContent {
            RailLauncherTheme {
                LauncherRoot(
                    viewModel = viewModel,
                    appWidgetHost = appWidgetHost,
                    onRequestPickWidget = { launchWidgetPicker() }
                )
            }
        }
    }

    override fun onStart() {
        super.onStart()
        appWidgetHost.startListening()
    }

    override fun onStop() {
        super.onStop()
        appWidgetHost.stopListening()
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshInstalledApps()
    }

    private fun launchWidgetPicker() {
        val widgetId = appWidgetHost.allocateAppWidgetId()
        val pickIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_PICK).apply {
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
        }
        pickWidgetLauncher.launch(pickIntent)
    }
}
`,
    },
  ];

  return files;
}

export async function downloadAndroidProjectZip(
  config: LauncherConfig,
  apps: AndroidApp[],
): Promise<void> {
  const files = generateAndroidProjectFiles(config, apps);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({type: 'blob'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = sanitizeLauncherName(config.launcherName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.download = `${slug || 'raillauncher'}-android-project.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
