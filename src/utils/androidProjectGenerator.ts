import JSZip from 'jszip';
import {WALLPAPERS} from '../data/defaultApps';
import {AndroidApp, LauncherConfig, WallpaperId} from '../types/launcher';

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
  const defaultLockSaltKotlin = escapeKotlinString(config.settingsLockSalt || '');
  const defaultLockHashKotlin = escapeKotlinString(config.settingsLockHash || '');

  const defaultGroupsPayload = config.appGroups.map((g) => ({
    id: g.id.slice(0, 40),
    name: g.name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 30) || 'Folder',
    packages: g.appIds
      .filter((id) => !hiddenSet.has(id))
      .map((id) => appById.get(id)?.packageName)
      .filter((p): p is string => Boolean(p)),
  }));
  const defaultGroupsJsonKotlin = escapeKotlinString(JSON.stringify(defaultGroupsPayload));

  const validWallpaperId: WallpaperId =
    config.wallpaper in WALLPAPERS ? config.wallpaper : 'pastel_sage';
  const pastelWallpapersKotlin = (Object.keys(WALLPAPERS) as WallpaperId[])
    .map((id) => {
      const wp = WALLPAPERS[id];
      return `PastelWallpaperOption(id = "${escapeKotlinString(id)}", label = "${escapeKotlinString(wp.name)}", argbHex = ${wp.argbHex}L, isLight = ${wp.isLight})`;
    })
    .join(',\n            ');

  const files: GeneratedProjectFile[] = [
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Setup, cloud APK build, security notes, and Android Studio guide',
      content: `# ${appName}

> **Vibe-Coded Project Notice:** This Android launcher was **vibe coded** through conversational AI prototyping to help people spend less time on their phones. Expect direct, practical Kotlin + Jetpack Compose code built for simplicity and personal use.

A minimalist, offline-first single-screen Android launcher built with Kotlin and Jetpack Compose.

## Features Implemented
- **Two-Screen Pager Only**: Opens directly to the Home Screen. Swiping from **left to right** reveals the dedicated Widget Screen hosting widgets directly from your installed Android apps (\`AppWidgetHost\`, no built-in launcher widgets).
- **Two Home Screen Modes**:
  - **Icon Grid (6×4)**: 6 static apps pinned in the left column, with 3 scrollable columns (6 rows visible) on the right and optional App Groups.
  - **Names Only (No Icons)**: Minimalist text-only mode with remaining app names scrolling A–Z above and the 6 static app names pinned at the bottom.
- **2-Second Mindful Open Delay (On by Default)**: Tapping any app pauses for 2 seconds with a **Cancel** option before launching to curb impulse opens (toggleable in Settings).
- **Long-Press App Menu**: Press and hold any app for quick **App Info**, **Uninstall**, or **Hide App** actions.
- **Hidden Apps (Add Anytime · Password + Confirm to Remove)**: Tap any app to hide it anytime. Optionally set a **4–128 character password** (salted SHA-256) so removing an app from Hidden Apps requires your password and confirmation.
- **Greyscale & Solid Pastel Home + Photos Lock Screen**: Solid pastel colors on Home, monochrome Greyscale toggle, zero notification badges, and device Photos picker exclusively for the Lock Screen.
- **Offline & Private by Design**: Requests zero internet, location, or contacts permissions and sets \`android:allowBackup="false"\`.

## Option A: Open in Android Studio & Build an APK
1. Open Android Studio and choose **Open** on this extracted folder (containing \`settings.gradle.kts\` and \`app/\`).
2. Let Gradle sync finish (install Android SDK 35 if prompted).
3. Click **Build → Build App Bundle(s) / APK(s) → Build APK(s)** (or plug in your phone with USB debugging enabled and press **Run**).

## Option B: Build an Installable APK via GitHub Actions (No Android Studio Needed)
1. Upload all files from this folder to a GitHub repository.
2. Open the **Actions** tab and run **Build Debug APK** (or push to \`main\`).
3. Download the \`app-debug-apk\` artifact and install \`app-debug.apk\` on your Android phone.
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
      description: 'Registers the app as a private offline Home Launcher with Lock-Screen-only wallpaper permission',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Normal permission used only when the user picks an image for the Lock Screen -->
    <uses-permission android:name="android.permission.SET_WALLPAPER" />
    <!-- Allows launching Android's system uninstall prompt from the app long-press menu -->
    <uses-permission android:name="android.permission.REQUEST_DELETE_PACKAGES" />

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
      description: 'Solid pastel Home theme (keeps images off the Home Screen)',
      content: `<resources>
    <style name="Theme.RailLauncher" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowShowWallpaper">false</item>
        <item name="android:windowBackground">@android:color/black</item>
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

data class AppGroupRecord(
    val id: String,
    val name: String,
    val packages: List<String>
)

data class PastelWallpaperOption(
    val id: String,
    val label: String,
    val argbHex: Long,
    val isLight: Boolean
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
import ${pkg}.model.AppGroupRecord
import ${pkg}.model.PastelWallpaperOption
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom

private val Context.dataStore by preferencesDataStore(name = "rail_launcher_prefs")

data class LauncherPrefsState(
    val layoutMode: String,
    val staticPackages: List<String>,
    val hiddenPackages: Set<String>,
    val appGroups: List<AppGroupRecord>,
    val showLabels: Boolean,
    val excludeStaticFromScrollGrid: Boolean,
    val grayscaleMode: Boolean,
    val mindfulLaunchDelay: Boolean,
    val wallpaperId: String,
    val hasHiddenPassword: Boolean,
    val widgetIds: List<Int>
)

class LauncherPreferences(private val context: Context) {

    companion object {
        const val MODE_GRID_ICONS = "grid_icons"
        const val MODE_TEXT_ONLY = "text_only"

        private val KEY_LAYOUT_MODE = stringPreferencesKey("layout_mode")
        private val KEY_STATIC_ORDER = stringPreferencesKey("static_packages_ordered")
        private val KEY_HIDDEN_SET = stringSetPreferencesKey("hidden_packages")
        private val KEY_GROUPS_JSON = stringPreferencesKey("app_groups_json")
        private val KEY_SHOW_LABELS = booleanPreferencesKey("show_labels")
        private val KEY_EXCLUDE_STATIC = booleanPreferencesKey("exclude_static_from_scroll")
        private val KEY_GRAYSCALE_MODE = booleanPreferencesKey("grayscale_mode")
        private val KEY_MINDFUL_DELAY = booleanPreferencesKey("mindful_launch_delay")
        private val KEY_WALLPAPER_ID = stringPreferencesKey("wallpaper_id")
        private val KEY_HIDDEN_LOCK_SALT = stringPreferencesKey("hidden_lock_salt")
        private val KEY_HIDDEN_LOCK_HASH = stringPreferencesKey("hidden_lock_hash")
        private val KEY_WIDGET_IDS = stringPreferencesKey("app_widget_ids")

        val PASTEL_WALLPAPERS = listOf(
            ${pastelWallpapersKotlin}
        )

        const val DEFAULT_WALLPAPER_ID = "${escapeKotlinString(validWallpaperId)}"
        const val DEFAULT_GRAYSCALE_MODE = ${config.grayscaleMode}
        const val DEFAULT_MINDFUL_DELAY = ${config.mindfulLaunchDelayEnabled}
        private const val DEFAULT_HIDDEN_LOCK_SALT = "${defaultLockSaltKotlin}"
        private const val DEFAULT_HIDDEN_LOCK_HASH = "${defaultLockHashKotlin}"

        fun findWallpaper(id: String): PastelWallpaperOption {
            return PASTEL_WALLPAPERS.firstOrNull { it.id == id } ?: PASTEL_WALLPAPERS.first()
        }

        val DEFAULT_STATIC_PACKAGES = listOf(
            ${staticListKotlin || '"com.google.android.dialer"'}
        )

        val DEFAULT_HIDDEN_PACKAGES = setOf<String>(
            ${hiddenSetKotlin}
        )

        private const val DEFAULT_GROUPS_JSON = "${defaultGroupsJsonKotlin}"
    }

    private fun parseGroups(rawJson: String): List<AppGroupRecord> {
        return runCatching {
            val array = JSONArray(rawJson)
            val result = mutableListOf<AppGroupRecord>()
            for (i in 0 until array.length()) {
                val obj = array.optJSONObject(i) ?: continue
                val id = obj.optString("id").trim().take(40)
                val name = obj.optString("name").replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(30)
                if (id.isBlank() || name.isBlank()) continue
                val pkgArray = obj.optJSONArray("packages") ?: JSONArray()
                val pkgs = mutableListOf<String>()
                for (j in 0 until pkgArray.length()) {
                    val pkgName = pkgArray.optString(j).trim()
                    if (pkgName.isNotBlank() && !pkgs.contains(pkgName)) {
                        pkgs.add(pkgName)
                    }
                }
                result.add(AppGroupRecord(id = id, name = name, packages = pkgs))
            }
            result
        }.getOrDefault(emptyList())
    }

    private fun serializeGroups(groups: List<AppGroupRecord>): String {
        val array = JSONArray()
        groups.forEach { group ->
            val obj = JSONObject()
            obj.put("id", group.id.take(40))
            obj.put("name", group.name.take(30))
            val pkgArray = JSONArray()
            group.packages.distinct().forEach { pkgArray.put(it) }
            obj.put("packages", pkgArray)
            array.put(obj)
        }
        return array.toString()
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

        val groupsRaw = prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON
        val groups = parseGroups(groupsRaw)

        val widgetRaw = prefs[KEY_WIDGET_IDS].orEmpty()
        val widgetIds = widgetRaw.split(",").mapNotNull { it.toIntOrNull() }

        val rawWallpaperId = prefs[KEY_WALLPAPER_ID] ?: DEFAULT_WALLPAPER_ID
        val resolvedWallpaperId = findWallpaper(rawWallpaperId).id

        val lockSalt = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
        val lockHash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH

        LauncherPrefsState(
            layoutMode = layoutMode,
            staticPackages = staticList,
            hiddenPackages = hiddenSet,
            appGroups = groups,
            showLabels = prefs[KEY_SHOW_LABELS] ?: ${config.showAppLabels},
            excludeStaticFromScrollGrid = prefs[KEY_EXCLUDE_STATIC] ?: ${config.excludeStaticFromScrollGrid},
            grayscaleMode = prefs[KEY_GRAYSCALE_MODE] ?: DEFAULT_GRAYSCALE_MODE,
            mindfulLaunchDelay = prefs[KEY_MINDFUL_DELAY] ?: DEFAULT_MINDFUL_DELAY,
            wallpaperId = resolvedWallpaperId,
            hasHiddenPassword = lockSalt.isNotBlank() && lockHash.isNotBlank(),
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

    suspend fun createGroup(rawName: String) {
        val cleanName = rawName.replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(30)
        if (cleanName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON).toMutableList()
            val id = "group_\${System.currentTimeMillis()}"
            current.add(AppGroupRecord(id = id, name = cleanName, packages = emptyList()))
            prefs[KEY_GROUPS_JSON] = serializeGroups(current)
        }
    }

    suspend fun deleteGroup(groupId: String) {
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
                .filter { it.id != groupId }
            prefs[KEY_GROUPS_JSON] = serializeGroups(current)
        }
    }

    suspend fun togglePackageInGroup(groupId: String, packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
            val target = current.firstOrNull { it.id == groupId } ?: return@edit
            val alreadyInTarget = target.packages.contains(packageName)
            val updated = current.map { group ->
                when {
                    group.id == groupId -> {
                        val nextPkgs = if (alreadyInTarget) {
                            group.packages.filter { it != packageName }
                        } else {
                            group.packages + packageName
                        }
                        group.copy(packages = nextPkgs)
                    }
                    !alreadyInTarget -> group.copy(packages = group.packages.filter { it != packageName })
                    else -> group
                }
            }
            prefs[KEY_GROUPS_JSON] = serializeGroups(updated)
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

    suspend fun setGrayscaleMode(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_GRAYSCALE_MODE] = enabled
        }
    }

    suspend fun setMindfulLaunchDelay(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_MINDFUL_DELAY] = enabled
        }
    }

    suspend fun setWallpaperId(id: String) {
        val safeId = findWallpaper(id).id
        context.dataStore.edit { prefs ->
            prefs[KEY_WALLPAPER_ID] = safeId
        }
    }

    private fun sha256WithSalt(password: String, saltHex: String): ByteArray {
        val digest = MessageDigest.getInstance("SHA-256")
        val payload = (saltHex + ":" + password).toByteArray(Charsets.UTF_8)
        return digest.digest(payload)
    }

    private fun bytesToHex(bytes: ByteArray): String {
        return bytes.joinToString("") { "%02x".format(it) }
    }

    suspend fun setHiddenLockPassword(password: String) {
        if (password.trim().length < 4) return
        val saltBytes = ByteArray(16)
        SecureRandom().nextBytes(saltBytes)
        val saltHex = bytesToHex(saltBytes)
        val hashHex = bytesToHex(sha256WithSalt(password, saltHex))
        context.dataStore.edit { prefs ->
            prefs[KEY_HIDDEN_LOCK_SALT] = saltHex
            prefs[KEY_HIDDEN_LOCK_HASH] = hashHex
        }
    }

    suspend fun clearHiddenLockPassword() {
        context.dataStore.edit { prefs ->
            prefs[KEY_HIDDEN_LOCK_SALT] = ""
            prefs[KEY_HIDDEN_LOCK_HASH] = ""
        }
    }

    suspend fun verifyHiddenLockPassword(password: String): Boolean {
        val prefs = context.dataStore.data.first()
        val saltHex = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
        val storedHash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH
        if (saltHex.isBlank() || storedHash.isBlank()) return true
        val candidateHash = bytesToHex(sha256WithSalt(password, saltHex))
        return MessageDigest.isEqual(
            candidateHash.toByteArray(Charsets.UTF_8),
            storedHash.toByteArray(Charsets.UTF_8)
        )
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
import android.net.Uri
import android.provider.Settings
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

    fun openAppInfo(packageName: String) {
        if (packageName.isBlank()) return
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    fun uninstallApp(packageName: String) {
        if (packageName.isBlank() || packageName == context.packageName) return
        val intent = Intent(Intent.ACTION_DELETE).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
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
import ${pkg}.model.AppGroupRecord
import ${pkg}.model.AppInfo
import ${pkg}.model.PastelWallpaperOption
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class AppGroupUi(
    val id: String,
    val name: String,
    val apps: List<AppInfo>
)

data class LauncherUiState(
    val layoutMode: String = LauncherPreferences.MODE_GRID_ICONS,
    val allApps: List<AppInfo> = emptyList(),
    val nonHiddenApps: List<AppInfo> = emptyList(),
    val staticSlots: List<AppInfo?> = List(6) { null },
    val scrollableApps: List<AppInfo> = emptyList(),
    val appGroups: List<AppGroupRecord> = emptyList(),
    val visibleGroups: List<AppGroupUi> = emptyList(),
    val ungroupedGridApps: List<AppInfo> = emptyList(),
    val hiddenPackages: Set<String> = emptySet(),
    val showLabels: Boolean = true,
    val excludeStaticFromScrollGrid: Boolean = true,
    val grayscaleMode: Boolean = LauncherPreferences.DEFAULT_GRAYSCALE_MODE,
    val mindfulLaunchDelay: Boolean = LauncherPreferences.DEFAULT_MINDFUL_DELAY,
    val wallpaperOption: PastelWallpaperOption = LauncherPreferences.findWallpaper(LauncherPreferences.DEFAULT_WALLPAPER_ID),
    val hasHiddenPassword: Boolean = false,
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

        // Hidden apps never appear in Static 6, Scrollable apps, or Icon Mode groups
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

        val resolvedGroups = prefs.appGroups.mapNotNull { group ->
            val memberApps = group.packages
                .filter { pkgName ->
                    visibleAppMap.containsKey(pkgName) &&
                        (!prefs.excludeStaticFromScrollGrid || !staticSet.contains(pkgName))
                }
                .mapNotNull { visibleAppMap[it] }
                .sortedBy { it.label.lowercase() }
            if (memberApps.isEmpty()) null
            else AppGroupUi(id = group.id, name = group.name, apps = memberApps)
        }
        val groupedPackages = resolvedGroups.flatMap { g -> g.apps.map { it.packageName } }.toSet()
        val ungroupedGrid = scrollList.filter { !groupedPackages.contains(it.packageName) }

        LauncherUiState(
            layoutMode = prefs.layoutMode,
            allApps = allApps,
            nonHiddenApps = visibleApps,
            staticSlots = slots,
            scrollableApps = scrollList,
            appGroups = prefs.appGroups,
            visibleGroups = resolvedGroups,
            ungroupedGridApps = ungroupedGrid,
            hiddenPackages = prefs.hiddenPackages,
            showLabels = prefs.showLabels,
            excludeStaticFromScrollGrid = prefs.excludeStaticFromScrollGrid,
            grayscaleMode = prefs.grayscaleMode,
            mindfulLaunchDelay = prefs.mindfulLaunchDelay,
            wallpaperOption = LauncherPreferences.findWallpaper(prefs.wallpaperId),
            hasHiddenPassword = prefs.hasHiddenPassword,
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

    fun openAppInfo(packageName: String) {
        repository.openAppInfo(packageName)
    }

    fun uninstallApp(packageName: String) {
        repository.uninstallApp(packageName)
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

    fun createGroup(name: String) {
        viewModelScope.launch {
            preferences.createGroup(name)
        }
    }

    fun deleteGroup(groupId: String) {
        viewModelScope.launch {
            preferences.deleteGroup(groupId)
        }
    }

    fun toggleAppInGroup(groupId: String, packageName: String) {
        viewModelScope.launch {
            preferences.togglePackageInGroup(groupId, packageName)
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

    fun setGrayscaleMode(enabled: Boolean) {
        viewModelScope.launch {
            preferences.setGrayscaleMode(enabled)
        }
    }

    fun setMindfulLaunchDelay(enabled: Boolean) {
        viewModelScope.launch {
            preferences.setMindfulLaunchDelay(enabled)
        }
    }

    fun setWallpaperId(id: String) {
        viewModelScope.launch {
            preferences.setWallpaperId(id)
        }
    }

    fun setHiddenPassword(password: String) {
        viewModelScope.launch {
            preferences.setHiddenLockPassword(password)
        }
    }

    fun clearHiddenPassword() {
        viewModelScope.launch {
            preferences.clearHiddenLockPassword()
        }
    }

    fun verifyHiddenPassword(password: String, onResult: (Boolean) -> Unit) {
        viewModelScope.launch {
            onResult(preferences.verifyHiddenLockPassword(password))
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
import android.appwidget.AppWidgetProviderInfo
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import kotlinx.coroutines.launch

@Composable
fun LauncherRoot(
    viewModel: LauncherViewModel,
    appWidgetHost: AppWidgetHost,
    onRequestAddAppWidget: (AppWidgetProviderInfo) -> Unit,
    onRequestDeleteAppWidget: (Int) -> Unit,
    onRequestPickLockScreenImage: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var showSettings by remember { mutableStateOf(false) }

    // Page 0 = Widget Screen (on the left), Page 1 = Home Screen (main screen)
    // Swiping left-to-right from Home reveals Page 0 (Widget Screen).
    val pagerState = rememberPagerState(initialPage = 1, pageCount = { 2 })
    val scope = rememberCoroutineScope()

    val grayscalePaint = remember {
        Paint().apply {
            colorFilter = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })
        }
    }

    BackHandler(enabled = showSettings || pagerState.currentPage == 0) {
        when {
            showSettings -> showSettings = false
            pagerState.currentPage == 0 -> scope.launch { pagerState.animateScrollToPage(1) }
        }
    }

    val rootModifier = Modifier
        .fillMaxSize()
        .background(Color(uiState.wallpaperOption.argbHex))
        .let { base ->
            if (uiState.grayscaleMode) {
                base.drawWithContent {
                    drawIntoCanvas { canvas ->
                        canvas.saveLayer(Rect(0f, 0f, size.width, size.height), grayscalePaint)
                        drawContent()
                        canvas.restore()
                    }
                }
            } else {
                base
            }
        }

    Box(modifier = rootModifier) {
        if (showSettings) {
            SettingsScreen(
                uiState = uiState,
                onBack = { showSettings = false },
                onSelectLayoutMode = viewModel::setLayoutMode,
                onSelectStaticSlot = viewModel::setStaticSlot,
                onMoveStaticSlot = viewModel::moveStaticSlot,
                onCreateGroup = viewModel::createGroup,
                onDeleteGroup = viewModel::deleteGroup,
                onToggleAppInGroup = viewModel::toggleAppInGroup,
                onToggleHidden = viewModel::toggleHiddenApp,
                onSetHiddenPassword = viewModel::setHiddenPassword,
                onClearHiddenPassword = viewModel::clearHiddenPassword,
                onVerifyHiddenPassword = viewModel::verifyHiddenPassword,
                onSetShowLabels = viewModel::setShowLabels,
                onSetExcludeStatic = viewModel::setExcludeStaticFromScrollGrid,
                onSetGrayscaleMode = viewModel::setGrayscaleMode,
                onSetMindfulDelay = viewModel::setMindfulLaunchDelay,
                onSelectWallpaper = viewModel::setWallpaperId,
                onPickLockScreenImage = onRequestPickLockScreenImage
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
                        onRequestAddAppWidget = onRequestAddAppWidget,
                        onRemoveWidget = { widgetId ->
                            onRequestDeleteAppWidget(widgetId)
                            viewModel.removeWidgetId(widgetId)
                        },
                        onBackToHome = {
                            scope.launch { pagerState.animateScrollToPage(1) }
                        }
                    )
                    1 -> HomeScreen(
                        uiState = uiState,
                        onLaunchApp = viewModel::launchApp,
                        onOpenAppInfo = viewModel::openAppInfo,
                        onUninstallApp = viewModel::uninstallApp,
                        onHideApp = viewModel::toggleHiddenApp,
                        onOpenSettings = { showSettings = true }
                    )
                }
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
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.window.Dialog
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppInfo
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.ceil

private sealed interface GridCellItem {
    data class GroupItem(val group: AppGroupUi) : GridCellItem
    data class AppItem(val app: AppInfo) : GridCellItem
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun HomeScreen(
    uiState: LauncherUiState,
    onLaunchApp: (String) -> Unit,
    onOpenAppInfo: (String) -> Unit,
    onUninstallApp: (String) -> Unit,
    onHideApp: (String) -> Unit,
    onOpenSettings: () -> Unit
) {
    val dateLabel = SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(Date())
    val isLight = uiState.wallpaperOption.isLight
    val contentColor = if (isLight) Color(0xFF0F172A) else Color.White

    var pendingLaunchApp by remember { mutableStateOf<AppInfo?>(null) }
    var remainingMs by remember { mutableIntStateOf(2000) }
    var menuApp by remember { mutableStateOf<AppInfo?>(null) }

    LaunchedEffect(pendingLaunchApp?.packageName) {
        val target = pendingLaunchApp ?: return@LaunchedEffect
        var left = 2000
        remainingMs = left
        while (left > 0) {
            delay(50L)
            left = (left - 50).coerceAtLeast(0)
            remainingMs = left
        }
        pendingLaunchApp = null
        onLaunchApp(target.packageName)
    }

    val requestLaunch: (AppInfo) -> Unit = { app ->
        if (uiState.mindfulLaunchDelay) {
            pendingLaunchApp = app
        } else {
            onLaunchApp(app.packageName)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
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
                color = contentColor.copy(alpha = 0.92f),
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
                    tint = contentColor.copy(alpha = 0.85f),
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        if (uiState.layoutMode == LauncherPreferences.MODE_TEXT_ONLY) {
            TextOnlyHomeLayout(
                uiState = uiState,
                isLight = isLight,
                onAppClick = requestLaunch,
                onAppLongClick = { menuApp = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
        } else {
            IconGridHomeLayout(
                uiState = uiState,
                isLight = isLight,
                onAppClick = requestLaunch,
                onAppLongClick = { menuApp = it },
                onOpenSettings = onOpenSettings,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
        }
    }

    val delayedApp = pendingLaunchApp
    if (delayedApp != null) {
        val secondsLeft = ceil(remainingMs / 1000.0).toInt().coerceAtLeast(1)
        val progress = ((2000 - remainingMs) / 2000f).coerceIn(0f, 1f)
        Dialog(onDismissRequest = { pendingLaunchApp = null }) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 6.dp
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (delayedApp.icon != null) {
                        Image(
                            bitmap = delayedApp.icon,
                            contentDescription = delayedApp.label,
                            modifier = Modifier.size(52.dp)
                        )
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = "Opening \${delayedApp.label}",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Take a breath · \${secondsLeft}s",
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.height(14.dp))
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp))
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    OutlinedButton(
                        onClick = { pendingLaunchApp = null },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Cancel")
                    }
                }
            }
        }
    }

    val selectedMenuApp = menuApp
    if (selectedMenuApp != null) {
        AlertDialog(
            onDismissRequest = { menuApp = null },
            title = {
                Column {
                    Text(
                        text = selectedMenuApp.label,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = selectedMenuApp.packageName,
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val pkgName = selectedMenuApp.packageName
                                menuApp = null
                                onOpenAppInfo(pkgName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.Info, contentDescription = null)
                        Text("App Info", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val pkgName = selectedMenuApp.packageName
                                menuApp = null
                                onUninstallApp(pkgName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            Icons.Outlined.DeleteOutline,
                            contentDescription = null,
                            tint = Color(0xFFDC2626)
                        )
                        Text(
                            "Uninstall",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFFDC2626)
                        )
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val pkgName = selectedMenuApp.packageName
                                menuApp = null
                                onHideApp(pkgName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.VisibilityOff, contentDescription = null)
                        Text("Hide App", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { menuApp = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun IconGridHomeLayout(
    uiState: LauncherUiState,
    isLight: Boolean,
    onAppClick: (AppInfo) -> Unit,
    onAppLongClick: (AppInfo) -> Unit,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    var openGroupId by remember { mutableStateOf<String?>(null) }
    val gridItems = remember(uiState.visibleGroups, uiState.ungroupedGridApps) {
        uiState.visibleGroups.map { GridCellItem.GroupItem(it) } +
            uiState.ungroupedGridApps.map { GridCellItem.AppItem(it) }
    }
    val textColor = if (isLight) Color(0xFF0F172A) else Color.White
    val dividerColor = if (isLight) Color(0xFF0F172A).copy(alpha = 0.14f) else Color.White.copy(alpha = 0.16f)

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
                                textColor = textColor,
                                onClick = { onAppClick(app) },
                                onLongClick = { onAppLongClick(app) }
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
                    .background(dividerColor)
            )

            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                modifier = Modifier
                    .weight(3f)
                    .fillMaxHeight()
            ) {
                items(
                    items = gridItems,
                    key = { item ->
                        when (item) {
                            is GridCellItem.GroupItem -> "group_\${item.group.id}"
                            is GridCellItem.AppItem -> "app_\${item.app.packageName}"
                        }
                    }
                ) { item ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(rowHeight),
                        contentAlignment = Alignment.Center
                    ) {
                        when (item) {
                            is GridCellItem.GroupItem -> LauncherGroupTile(
                                group = item.group,
                                showLabel = uiState.showLabels,
                                isLight = isLight,
                                textColor = textColor,
                                onClick = { openGroupId = item.group.id },
                                onLongClick = onOpenSettings
                            )
                            is GridCellItem.AppItem -> LauncherAppTile(
                                app = item.app,
                                showLabel = uiState.showLabels,
                                textColor = textColor,
                                onClick = { onAppClick(item.app) },
                                onLongClick = { onAppLongClick(item.app) }
                            )
                        }
                    }
                }
            }
        }
    }

    val openGroup = uiState.visibleGroups.firstOrNull { it.id == openGroupId }
    if (openGroup != null) {
        Dialog(onDismissRequest = { openGroupId = null }) {
            Surface(
                shape = RoundedCornerShape(26.dp),
                color = Color(0xFF141824).copy(alpha = 0.95f),
                tonalElevation = 6.dp
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = openGroup.name,
                                color = Color.White,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "\${openGroup.apps.size} apps",
                                color = Color.White.copy(alpha = 0.65f),
                                fontSize = 12.sp
                            )
                        }
                        IconButton(onClick = { openGroupId = null }) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Close Folder",
                                tint = Color.White
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    LazyVerticalGrid(
                        columns = GridCells.Fixed(3),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 320.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(openGroup.apps, key = { it.packageName }) { app ->
                            Box(
                                modifier = Modifier.height(86.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                LauncherAppTile(
                                    app = app,
                                    showLabel = true,
                                    textColor = Color.White,
                                    onClick = {
                                        openGroupId = null
                                        onAppClick(app)
                                    },
                                    onLongClick = {
                                        openGroupId = null
                                        onAppLongClick(app)
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun LauncherGroupTile(
    group: AppGroupUi,
    showLabel: Boolean,
    isLight: Boolean,
    textColor: Color,
    onClick: () -> Unit,
    onLongClick: () -> Unit
) {
    val folderBg = if (isLight) Color(0xFF0F172A).copy(alpha = 0.10f) else Color.White.copy(alpha = 0.22f)
    val folderBorder = if (isLight) Color(0xFF0F172A).copy(alpha = 0.16f) else Color.White.copy(alpha = 0.25f)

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
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(folderBg)
                .border(1.dp, folderBorder, RoundedCornerShape(14.dp))
                .padding(5.dp)
        ) {
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                for (row in 0 until 2) {
                    Row(
                        modifier = Modifier.fillMaxWidth().weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        for (col in 0 until 2) {
                            val app = group.apps.getOrNull(row * 2 + col)
                            Box(
                                modifier = Modifier.weight(1f).fillMaxHeight(),
                                contentAlignment = Alignment.Center
                            ) {
                                if (app?.icon != null) {
                                    Image(
                                        bitmap = app.icon,
                                        contentDescription = null,
                                        modifier = Modifier
                                            .size(17.dp)
                                            .clip(RoundedCornerShape(5.dp))
                                    )
                                } else if (app != null) {
                                    Box(
                                        modifier = Modifier
                                            .size(17.dp)
                                            .clip(RoundedCornerShape(5.dp))
                                            .background(MaterialTheme.colorScheme.primaryContainer),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = app.label.take(1).uppercase(),
                                            color = Color.White,
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showLabel) {
            Spacer(modifier = Modifier.height(5.dp))
            Text(
                text = group.name,
                color = textColor,
                fontSize = 11.sp,
                lineHeight = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TextOnlyHomeLayout(
    uiState: LauncherUiState,
    isLight: Boolean,
    onAppClick: (AppInfo) -> Unit,
    onAppLongClick: (AppInfo) -> Unit,
    modifier: Modifier = Modifier
) {
    val textColor = if (isLight) Color(0xFF0F172A) else Color.White
    val rowDivider = if (isLight) Color(0xFF0F172A).copy(alpha = 0.12f) else Color.White.copy(alpha = 0.09f)
    val sectionDivider = if (isLight) Color(0xFF0F172A).copy(alpha = 0.28f) else Color.White.copy(alpha = 0.28f)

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
                        .combinedClickable(
                            onClick = { onAppClick(app) },
                            onLongClick = { onAppLongClick(app) }
                        )
                        .padding(horizontal = 8.dp, vertical = 10.dp)
                ) {
                    Text(
                        text = app.label,
                        color = textColor.copy(alpha = 0.94f),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                HorizontalDivider(color = rowDivider)
            }
        }

        HorizontalDivider(
            modifier = Modifier.padding(top = 6.dp, bottom = 2.dp),
            thickness = 1.5.dp,
            color = sectionDivider
        )

        // Pinned 6 static apps at the bottom using the exact same unboxed text-row styling
        Column(modifier = Modifier.fillMaxWidth()) {
            for (slotIndex in 0 until 6) {
                val app = uiState.staticSlots.getOrNull(slotIndex)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .combinedClickable(
                            enabled = app != null,
                            onClick = { if (app != null) onAppClick(app) },
                            onLongClick = { if (app != null) onAppLongClick(app) }
                        )
                        .padding(horizontal = 8.dp, vertical = 8.dp)
                ) {
                    Text(
                        text = app?.label ?: "Slot \${slotIndex + 1}",
                        color = textColor.copy(alpha = if (app != null) 0.94f else 0.42f),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (slotIndex < 5) {
                    HorizontalDivider(color = rowDivider)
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
    textColor: Color,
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
                color = textColor,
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
      description: 'Left-to-right swipe Widget Screen hosting widgets solely from installed Android apps via AppWidgetHost',
      content: `package ${pkg}.ui

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.view.ViewGroup
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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

@Composable
fun WidgetScreen(
    uiState: LauncherUiState,
    appWidgetHost: AppWidgetHost,
    onRequestAddAppWidget: (AppWidgetProviderInfo) -> Unit,
    onRemoveWidget: (Int) -> Unit,
    onBackToHome: () -> Unit
) {
    val context = LocalContext.current
    val pm = context.packageManager
    val appWidgetManager = remember { AppWidgetManager.getInstance(context) }
    val scrollState = rememberScrollState()
    var showPickerDialog by remember { mutableStateOf(false) }

    val availableProviders = remember(showPickerDialog) {
        if (!showPickerDialog) emptyList()
        else appWidgetManager.installedProviders.sortedBy { info ->
            val appName = runCatching {
                val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                pm.getApplicationLabel(appInfo).toString()
            }.getOrElse { info.provider.packageName }
            appName.lowercase()
        }
    }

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
            Column {
                Text(
                    text = "App Widgets",
                    color = Color.White,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Widgets hosted from your installed apps",
                    color = Color.White.copy(alpha = 0.72f),
                    fontSize = 12.sp
                )
            }
            TextButton(onClick = onBackToHome) {
                Text("Home", color = Color.White)
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                    contentDescription = "Back to Home",
                    tint = Color.White
                )
            }
        }

        if (uiState.widgetIds.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.12f)),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No app widgets added yet. Tap Add Widget from Your Apps below to pick a widget from your own installed apps.",
                    color = Color.White.copy(alpha = 0.85f),
                    fontSize = 13.sp,
                    modifier = Modifier.padding(18.dp)
                )
            }
        }

        // Hosted Widgets Provided Strictly by Installed Apps
        uiState.widgetIds.forEach { widgetId ->
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            if (info != null) {
                val sourceAppLabel = remember(info.provider.packageName) {
                    runCatching {
                        val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                        pm.getApplicationLabel(appInfo).toString()
                    }.getOrNull()
                }
                val widgetTitle = info.loadLabel(pm)
                val widgetHeightDp = (info.minHeight.takeIf { it > 0 } ?: 180).coerceIn(110, 320).dp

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
                                text = if (sourceAppLabel != null) "\$sourceAppLabel · \$widgetTitle" else widgetTitle,
                                color = Color.White.copy(alpha = 0.88f),
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(onClick = { onRemoveWidget(widgetId) }) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = "Remove Widget",
                                    tint = Color.White.copy(alpha = 0.78f)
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
                                .height(widgetHeightDp)
                        )
                    }
                }
            }
        }

        Button(
            onClick = { showPickerDialog = true },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp)
        ) {
            Icon(imageVector = Icons.Outlined.Add, contentDescription = null)
            Text(text = " Add Widget from Your Apps", modifier = Modifier.padding(vertical = 4.dp))
        }
    }

    if (showPickerDialog) {
        AlertDialog(
            onDismissRequest = { showPickerDialog = false },
            title = { Text("Choose App Widget") },
            text = {
                LazyColumn(modifier = Modifier.height(380.dp)) {
                    items(availableProviders, key = { "\${it.provider.packageName}/\${it.provider.className}" }) { info ->
                        val appLabel = runCatching {
                            val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                            pm.getApplicationLabel(appInfo).toString()
                        }.getOrElse { info.provider.packageName }
                        val widgetLabel = info.loadLabel(pm)

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    showPickerDialog = false
                                    onRequestAddAppWidget(info)
                                }
                                .padding(vertical = 10.dp, horizontal = 6.dp)
                        ) {
                            Text(
                                text = widgetLabel,
                                fontWeight = FontWeight.Medium,
                                fontSize = 14.sp
                            )
                            Text(
                                text = appLabel,
                                fontSize = 12.sp
                            )
                        }
                        HorizontalDivider()
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showPickerDialog = false }) {
                    Text("Cancel")
                }
            }
        )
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
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppInfo

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    uiState: LauncherUiState,
    onBack: () -> Unit,
    onSelectLayoutMode: (String) -> Unit,
    onSelectStaticSlot: (Int, String) -> Unit,
    onMoveStaticSlot: (Int, Int) -> Unit,
    onCreateGroup: (String) -> Unit,
    onDeleteGroup: (String) -> Unit,
    onToggleAppInGroup: (String, String) -> Unit,
    onToggleHidden: (String) -> Unit,
    onSetHiddenPassword: (String) -> Unit,
    onClearHiddenPassword: () -> Unit,
    onVerifyHiddenPassword: (String, (Boolean) -> Unit) -> Unit,
    onSetShowLabels: (Boolean) -> Unit,
    onSetExcludeStatic: (Boolean) -> Unit,
    onSetGrayscaleMode: (Boolean) -> Unit,
    onSetMindfulDelay: (Boolean) -> Unit,
    onSelectWallpaper: (String) -> Unit,
    onPickLockScreenImage: () -> Unit
) {
    val context = LocalContext.current
    var pickingSlotIndex by remember { mutableIntStateOf(-1) }
    var editingGroupId by remember { mutableStateOf<String?>(null) }
    var newGroupName by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }
    var hiddenDialogMode by remember { mutableStateOf<String?>(null) }
    var targetUnhideApp by remember { mutableStateOf<AppInfo?>(null) }
    var currentPwdInput by remember { mutableStateOf("") }
    var newPwdInput by remember { mutableStateOf("") }
    var confirmPwdInput by remember { mutableStateOf("") }
    var passwordError by remember { mutableStateOf("") }

    fun closePasswordDialog() {
        hiddenDialogMode = null
        targetUnhideApp = null
        currentPwdInput = ""
        newPwdInput = ""
        confirmPwdInput = ""
        passwordError = ""
    }

    val isDefaultHomeApp = remember {
        runCatching {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME) }
            val resolved = context.packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            resolved?.activityInfo?.packageName == context.packageName
        }.getOrDefault(false)
    }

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
                    Text(
                        if (isDefaultHomeApp) "Default Phone Launcher (Active)"
                        else "Set as Default Phone Launcher"
                    )
                }
                Text(
                    text = "Tip: You can hide Android Settings in Hidden Apps and lock Hidden Apps with a password below.",
                    fontSize = 11.sp,
                    modifier = Modifier.padding(top = 4.dp)
                )
                Spacer(modifier = Modifier.height(6.dp))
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
                Text(
                    text = "App Groups (Icon Mode)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Group apps into folders in Icon Grid mode. Names-Only view stays ungrouped A–Z.",
                    fontSize = 12.sp
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newGroupName,
                        onValueChange = { newGroupName = it.take(30) },
                        label = { Text("New group name") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (newGroupName.isNotBlank()) {
                                onCreateGroup(newGroupName)
                                newGroupName = ""
                            }
                        }
                    ) {
                        Text("Add")
                    }
                }
            }

            items(uiState.appGroups, key = { it.id }) { group ->
                val visibleCount = group.packages.count { !uiState.hiddenPackages.contains(it) }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingGroupId = group.id }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(text = group.name, fontWeight = FontWeight.Medium)
                        Text(
                            text = "\$visibleCount apps · Tap to choose apps",
                            fontSize = 12.sp
                        )
                    }
                    IconButton(onClick = { onDeleteGroup(group.id) }) {
                        Icon(
                            imageVector = Icons.Outlined.DeleteOutline,
                            contentDescription = "Delete group"
                        )
                    }
                }
                HorizontalDivider()
            }

            item {
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("2-second delay before opening apps")
                    Switch(checked = uiState.mindfulLaunchDelay, onCheckedChange = onSetMindfulDelay)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Greyscale mode (monochrome)")
                    Switch(checked = uiState.grayscaleMode, onCheckedChange = onSetGrayscaleMode)
                }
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
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "Home Wallpaper (Solid Pastels)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Solid pastel colors only. Images are reserved for the Lock Screen.",
                    fontSize = 12.sp
                )
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(LauncherPreferences.PASTEL_WALLPAPERS, key = { it.id }) { wp ->
                        val selected = uiState.wallpaperOption.id == wp.id
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onSelectWallpaper(wp.id) }
                                .padding(4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(wp.argbHex))
                                    .border(
                                        width = if (selected) 2.5.dp else 1.dp,
                                        color = if (selected) Color(0xFF2563EB) else Color.Gray.copy(alpha = 0.35f),
                                        shape = RoundedCornerShape(12.dp)
                                    )
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(text = wp.label, fontSize = 11.sp)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedButton(
                    onClick = onPickLockScreenImage,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Choose Photo from Photos (Lock Screen Only)")
                }
                Text(
                    text = "Opens your Photos / Gallery to set an image on the Lock Screen only.",
                    fontSize = 11.sp
                )
                Spacer(modifier = Modifier.height(14.dp))
                Text(
                    text = "Hidden Apps",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Tap any app below to hide it at any time. Removing an app from Hidden Apps requires your password and confirmation when enabled.",
                    fontSize = 12.sp
                )
                Spacer(modifier = Modifier.height(8.dp))

                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Outlined.Lock, contentDescription = null)
                                Text(
                                    text = if (uiState.hasHiddenPassword) {
                                        "Password active to remove hidden apps"
                                    } else {
                                        "Protect removing hidden apps"
                                    },
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            if (!uiState.hasHiddenPassword) {
                                Button(
                                    onClick = {
                                        currentPwdInput = ""
                                        newPwdInput = ""
                                        confirmPwdInput = ""
                                        passwordError = ""
                                        hiddenDialogMode = "set"
                                    }
                                ) {
                                    Text("Set Password")
                                }
                            } else {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(
                                        onClick = {
                                            currentPwdInput = ""
                                            newPwdInput = ""
                                            confirmPwdInput = ""
                                            passwordError = ""
                                            hiddenDialogMode = "change"
                                        }
                                    ) {
                                        Text("Change")
                                    }
                                    TextButton(
                                        onClick = {
                                            currentPwdInput = ""
                                            newPwdInput = ""
                                            confirmPwdInput = ""
                                            passwordError = ""
                                            hiddenDialogMode = "remove_password"
                                        }
                                    ) {
                                        Text("Remove")
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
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
                val handleToggleHidden = {
                    if (!isHidden) {
                        onToggleHidden(app.packageName)
                    } else if (uiState.hasHiddenPassword) {
                        targetUnhideApp = app
                        currentPwdInput = ""
                        passwordError = ""
                        hiddenDialogMode = "unhide_password"
                    } else {
                        onToggleHidden(app.packageName)
                    }
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { handleToggleHidden() }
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
                        onCheckedChange = { handleToggleHidden() }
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

    val editingGroup = uiState.appGroups.firstOrNull { it.id == editingGroupId }
    if (editingGroup != null) {
        AlertDialog(
            onDismissRequest = { editingGroupId = null },
            title = { Text("\${editingGroup.name} Apps") },
            text = {
                LazyColumn(modifier = Modifier.height(340.dp)) {
                    items(uiState.nonHiddenApps, key = { it.packageName }) { app ->
                        val checked = editingGroup.packages.contains(app.packageName)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onToggleAppInGroup(editingGroup.id, app.packageName) }
                                .padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Checkbox(
                                checked = checked,
                                onCheckedChange = { onToggleAppInGroup(editingGroup.id, app.packageName) }
                            )
                            Text(
                                text = app.label,
                                modifier = Modifier.padding(start = 8.dp)
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { editingGroupId = null }) {
                    Text("Done")
                }
            }
        )
    }

    val dialogMode = hiddenDialogMode
    if (dialogMode != null) {
        val appToUnhide = targetUnhideApp
        AlertDialog(
            onDismissRequest = { closePasswordDialog() },
            title = {
                Text(
                    when (dialogMode) {
                        "set" -> "Set Hidden Apps Password"
                        "change" -> "Change Password"
                        "remove_password" -> "Remove Password"
                        "unhide_password" -> "Remove from Hidden Apps"
                        else -> "Confirm Removal"
                    }
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    when (dialogMode) {
                        "set" -> {
                            Text(
                                text = "Apps can still be hidden at any time. Removing an app from Hidden Apps will ask for this password and confirmation.",
                                fontSize = 13.sp
                            )
                            OutlinedTextField(
                                value = newPwdInput,
                                onValueChange = {
                                    newPwdInput = it.take(128)
                                    passwordError = ""
                                },
                                label = { Text("Password (min 4, up to 128 chars)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = confirmPwdInput,
                                onValueChange = {
                                    confirmPwdInput = it
                                    passwordError = ""
                                },
                                label = { Text("Confirm password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "change" -> {
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = {
                                    currentPwdInput = it
                                    passwordError = ""
                                },
                                label = { Text("Current password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = newPwdInput,
                                onValueChange = {
                                    newPwdInput = it.take(128)
                                    passwordError = ""
                                },
                                label = { Text("New password (min 4, up to 128 chars)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = confirmPwdInput,
                                onValueChange = {
                                    confirmPwdInput = it
                                    passwordError = ""
                                },
                                label = { Text("Confirm new password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "remove_password" -> {
                            Text(
                                text = "Enter your current password to turn off password protection for removing hidden apps.",
                                fontSize = 13.sp
                            )
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = {
                                    currentPwdInput = it
                                    passwordError = ""
                                },
                                label = { Text("Current password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "unhide_password" -> {
                            Text(
                                text = "Enter password to remove \${appToUnhide?.label ?: "this app"} from Hidden Apps.",
                                fontSize = 13.sp
                            )
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = {
                                    currentPwdInput = it
                                    passwordError = ""
                                },
                                label = { Text("Password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        else -> {
                            Text(
                                text = "Remove \${appToUnhide?.label ?: "this app"} from Hidden Apps? It will appear on your Home Screen again.",
                                fontSize = 13.sp
                            )
                        }
                    }
                    if (passwordError.isNotBlank()) {
                        Text(text = passwordError, color = Color(0xFFDC2626), fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (dialogMode) {
                            "set" -> {
                                val trimmed = newPwdInput.trim()
                                when {
                                    trimmed.length < 4 -> passwordError = "Minimum 4 characters"
                                    newPwdInput != confirmPwdInput -> passwordError = "Passwords do not match"
                                    else -> {
                                        onSetHiddenPassword(trimmed)
                                        closePasswordDialog()
                                    }
                                }
                            }
                            "change" -> {
                                val trimmed = newPwdInput.trim()
                                when {
                                    trimmed.length < 4 -> passwordError = "Minimum 4 characters"
                                    newPwdInput != confirmPwdInput -> passwordError = "New passwords do not match"
                                    else -> {
                                        onVerifyHiddenPassword(currentPwdInput) { ok ->
                                            if (ok) {
                                                onSetHiddenPassword(trimmed)
                                                closePasswordDialog()
                                            } else {
                                                passwordError = "Incorrect current password"
                                            }
                                        }
                                    }
                                }
                            }
                            "remove_password" -> {
                                onVerifyHiddenPassword(currentPwdInput) { ok ->
                                    if (ok) {
                                        onClearHiddenPassword()
                                        closePasswordDialog()
                                    } else {
                                        passwordError = "Incorrect password"
                                    }
                                }
                            }
                            "unhide_password" -> {
                                onVerifyHiddenPassword(currentPwdInput) { ok ->
                                    if (ok) {
                                        currentPwdInput = ""
                                        passwordError = ""
                                        hiddenDialogMode = "unhide_confirm"
                                    } else {
                                        passwordError = "Incorrect password"
                                    }
                                }
                            }
                            else -> {
                                appToUnhide?.let { onToggleHidden(it.packageName) }
                                closePasswordDialog()
                            }
                        }
                    }
                ) {
                    Text(
                        when (dialogMode) {
                            "set" -> "Save Password"
                            "change" -> "Update Password"
                            "remove_password" -> "Confirm Remove"
                            "unhide_password" -> "Next"
                            else -> "Confirm Remove"
                        }
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { closePasswordDialog() }) {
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
import android.app.WallpaperManager
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.lifecycle.lifecycleScope
import ${pkg}.ui.LauncherRoot
import ${pkg}.ui.LauncherViewModel
import ${pkg}.ui.theme.RailLauncherTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {

    private val viewModel: LauncherViewModel by viewModels()
    private lateinit var appWidgetHost: AppWidgetHost
    private lateinit var appWidgetManager: AppWidgetManager

    companion object {
        private const val APPWIDGET_HOST_ID = 1024
    }

    private val pickLockWallpaperLauncher = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@registerForActivityResult
        lifecycleScope.launch(Dispatchers.IO) {
            val ok = runCatching {
                contentResolver.openInputStream(uri)?.use { stream ->
                    WallpaperManager.getInstance(this@MainActivity)
                        .setStream(stream, null, true, WallpaperManager.FLAG_LOCK)
                } ?: throw IllegalStateException("Unable to read selected image")
            }.isSuccess
            withContext(Dispatchers.Main) {
                Toast.makeText(
                    this@MainActivity,
                    if (ok) "Lock screen photo updated" else "Could not update lock screen photo",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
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

    private val bindWidgetLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val widgetId = result.data?.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (result.resultCode == Activity.RESULT_OK && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            launchConfigureOrAddWidget(widgetId, info)
        } else if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            appWidgetHost.deleteAppWidgetId(widgetId)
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
                    onRequestAddAppWidget = { provider -> bindSelectedAppWidget(provider) },
                    onRequestDeleteAppWidget = { widgetId -> appWidgetHost.deleteAppWidgetId(widgetId) },
                    onRequestPickLockScreenImage = {
                        pickLockWallpaperLauncher.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                        )
                    }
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

    private fun bindSelectedAppWidget(provider: AppWidgetProviderInfo) {
        val widgetId = appWidgetHost.allocateAppWidgetId()
        val bound = appWidgetManager.bindAppWidgetIdIfAllowed(widgetId, provider.provider)
        if (bound) {
            launchConfigureOrAddWidget(widgetId, provider)
        } else {
            val bindIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_BIND).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, provider.provider)
            }
            bindWidgetLauncher.launch(bindIntent)
        }
    }

    private fun launchConfigureOrAddWidget(widgetId: Int, info: AppWidgetProviderInfo?) {
        if (info?.configure != null) {
            val configIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE).apply {
                component = info.configure
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            }
            val started = runCatching {
                configureWidgetLauncher.launch(configIntent)
            }.isSuccess
            if (!started) {
                viewModel.addWidgetId(widgetId)
            }
        } else {
            viewModel.addWidgetId(widgetId)
        }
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
