use crate::cats::{builtin_cats, CatSkinConfig, CompanionPluginMeta, SkinCapabilities};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{OnceLock, RwLock};
use std::time::UNIX_EPOCH;

pub const PLUGIN_SCHEMA_VERSION: u32 = 1;
pub const MAX_PLUGIN_FILE_BYTES: u64 = 16 * 1024 * 1024;
const MAX_MANIFEST_BYTES: u64 = 256 * 1024;

static PLUGINS_ENABLED: AtomicBool = AtomicBool::new(false);
static PLUGIN_CACHE: OnceLock<RwLock<Vec<LoadedPlugin>>> = OnceLock::new();

#[derive(Debug, Clone)]
struct LoadedPlugin {
    canon_dir: PathBuf,
    skin: CatSkinConfig,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionPluginSummary {
    pub id: String,
    pub name: String,
    pub emoji: Option<String>,
    pub version: Option<String>,
    pub author: Option<String>,
    pub description: Option<String>,
    pub entry: String,
    pub revision: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionPluginsInfo {
    pub enabled: bool,
    pub dir: String,
    pub plugins: Vec<CompanionPluginSummary>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CompanionManifest {
    schema_version: u32,
    id: String,
    name: String,
    #[serde(default)]
    localized_names: Option<BTreeMap<String, String>>,
    #[serde(default)]
    emoji: Option<String>,
    #[serde(default)]
    version: Option<String>,
    #[serde(default)]
    author: Option<String>,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    kind: Option<String>,
    entry: String,
    #[serde(default)]
    fur_color: Option<String>,
    #[serde(default)]
    fur_secondary_color: Option<String>,
    #[serde(default)]
    outline_color: Option<String>,
    #[serde(default)]
    eye_color_top: Option<String>,
    #[serde(default)]
    eye_color_bottom: Option<String>,
    #[serde(default)]
    accent_color: Option<String>,
    #[serde(default)]
    accent_side_color: Option<String>,
    #[serde(default)]
    capabilities: Option<SkinCapabilities>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginFileError {
    Disabled,
    BadRequest,
    NotFound,
    TooLarge,
}

fn cache_slot() -> &'static RwLock<Vec<LoadedPlugin>> {
    PLUGIN_CACHE.get_or_init(|| RwLock::new(Vec::new()))
}

pub fn plugins_dir() -> PathBuf {
    if let Ok(override_dir) = std::env::var("KUROCAT_COMPANIONS_DIR") {
        let trimmed = override_dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    crate::config::app_data_dir().join("companions")
}

pub fn ensure_plugins_dir() -> Result<PathBuf, String> {
    let dir = plugins_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create companions directory: {e}"))?;
    Ok(dir)
}

pub fn plugins_enabled() -> bool {
    PLUGINS_ENABLED.load(Ordering::Acquire)
}

pub fn set_plugins_enabled(enabled: bool) {
    PLUGINS_ENABLED.store(enabled, Ordering::Release);
    refresh_plugin_cache();
}

pub fn is_valid_plugin_id(raw: &str) -> bool {
    if raw.is_empty() || raw.len() > 36 {
        return false;
    }
    let mut chars = raw.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    if !first.is_ascii_lowercase() && !first.is_ascii_digit() {
        return false;
    }
    chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
}

pub fn sanitize_plugin_rel_path(raw: &str) -> Option<String> {
    let no_query = raw.split('?').next().unwrap_or("");
    let no_frag = no_query.split('#').next().unwrap_or("");
    let trimmed = no_frag.trim().trim_start_matches('/');
    if trimmed.is_empty() || trimmed.contains('\\') || trimmed.contains('\0') {
        return None;
    }
    let mut parts: Vec<&str> = Vec::new();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(os) => {
                let seg = os.to_str()?;
                if seg.is_empty() || seg.starts_with('.') {
                    return None;
                }
                parts.push(seg);
            }
            _ => return None,
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join("/"))
    }
}

fn sanitize_color(raw: Option<String>, fallback: &str) -> String {
    let Some(s) = raw else {
        return fallback.to_string();
    };
    let trimmed = s.trim();
    if let Some(hex) = trimmed.strip_prefix('#') {
        if matches!(hex.len(), 3 | 6) && hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return trimmed.to_string();
        }
    }
    let lower = trimmed.to_ascii_lowercase();
    if (lower.starts_with("rgb(") || lower.starts_with("rgba("))
        && lower.ends_with(')')
        && trimmed.len() <= 48
    {
        return trimmed.to_string();
    }
    fallback.to_string()
}

fn sanitize_opt_color(raw: Option<String>) -> Option<String> {
    let s = raw?;
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return None;
    }
    let checked = sanitize_color(Some(trimmed.to_string()), "");
    if checked.is_empty() {
        None
    } else {
        Some(checked)
    }
}

fn file_stamp(path: &Path) -> (u128, u64) {
    let Ok(meta) = fs::metadata(path) else {
        return (0, 0);
    };
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0);
    (mtime_ms, meta.len())
}

fn load_single_plugin(dir: &Path, builtin_ids: &HashSet<String>) -> Option<LoadedPlugin> {
    let canon_dir = fs::canonicalize(dir).ok()?;
    if !canon_dir.is_dir() {
        return None;
    }
    let manifest_path = canon_dir.join("manifest.json");
    let manifest_meta = fs::metadata(&manifest_path).ok()?;
    if !manifest_meta.is_file() || manifest_meta.len() > MAX_MANIFEST_BYTES {
        return None;
    }
    let raw_manifest = fs::read_to_string(&manifest_path).ok()?;
    let manifest: CompanionManifest = match serde_json::from_str(&raw_manifest) {
        Ok(m) => m,
        Err(err) => {
            eprintln!(
                "[KuroCat Plugins] Skipping invalid manifest at {}: {}",
                manifest_path.display(),
                err
            );
            return None;
        }
    };

    if manifest.schema_version != PLUGIN_SCHEMA_VERSION {
        eprintln!(
            "[KuroCat Plugins] Unsupported schemaVersion {} in {}",
            manifest.schema_version,
            manifest_path.display()
        );
        return None;
    }

    let id = manifest.id.trim().to_ascii_lowercase();
    if !is_valid_plugin_id(&id) {
        eprintln!(
            "[KuroCat Plugins] Invalid plugin id '{}' in {}",
            manifest.id,
            manifest_path.display()
        );
        return None;
    }
    if builtin_ids.contains(&id) {
        eprintln!(
            "[KuroCat Plugins] Skipping plugin '{}' because it collides with a built-in skin ID",
            id
        );
        return None;
    }

    let kind = manifest
        .kind
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("companion-2d");
    if kind != "companion-2d" {
        eprintln!(
            "[KuroCat Plugins] Unsupported plugin kind '{}' in {}",
            kind,
            manifest_path.display()
        );
        return None;
    }

    let entry_rel = sanitize_plugin_rel_path(&manifest.entry)?;
    let lower_entry = entry_rel.to_ascii_lowercase();
    if !lower_entry.ends_with(".mjs") && !lower_entry.ends_with(".js") {
        eprintln!(
            "[KuroCat Plugins] Entry '{}' must be a .js or .mjs file in {}",
            entry_rel,
            manifest_path.display()
        );
        return None;
    }

    let entry_abs = fs::canonicalize(canon_dir.join(&entry_rel)).ok()?;
    if !entry_abs.starts_with(&canon_dir) || !entry_abs.is_file() {
        eprintln!(
            "[KuroCat Plugins] Entry '{}' escapes plugin directory or is missing in {}",
            entry_rel,
            canon_dir.display()
        );
        return None;
    }
    let entry_meta = fs::metadata(&entry_abs).ok()?;
    if entry_meta.len() > MAX_PLUGIN_FILE_BYTES {
        return None;
    }

    let (m_ms, m_len) = file_stamp(&manifest_path);
    let (e_ms, e_len) = file_stamp(&entry_abs);
    let revision = format!("{:x}-{:x}-{:x}-{:x}", m_ms, m_len, e_ms, e_len);

    let name = {
        let trimmed = manifest.name.trim();
        if trimmed.is_empty() {
            id.clone()
        } else {
            trimmed.chars().take(40).collect()
        }
    };
    let emoji = manifest
        .emoji
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(8).collect());

    let localized_names = manifest.localized_names.and_then(|map| {
        let cleaned: BTreeMap<String, String> = map
            .into_iter()
            .filter_map(|(k, v)| {
                let kt = k.trim().to_string();
                let vt = v.trim().chars().take(40).collect::<String>();
                if kt.is_empty() || vt.is_empty() {
                    None
                } else {
                    Some((kt, vt))
                }
            })
            .collect();
        if cleaned.is_empty() {
            None
        } else {
            Some(cleaned)
        }
    });

    let skin = CatSkinConfig {
        id,
        name,
        emoji,
        builtin: false,
        kind: Some("companion-2d".to_string()),
        capabilities: Some(manifest.capabilities.unwrap_or_default()),
        plugin: Some(CompanionPluginMeta {
            entry: entry_rel.clone(),
            version: manifest
                .version
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(24).collect()),
            author: manifest
                .author
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(64).collect()),
            description: manifest
                .description
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(200).collect()),
            revision: Some(revision),
            localized_names,
        }),
        fur_color: sanitize_color(manifest.fur_color, "#f6b6c4"),
        fur_secondary_color: sanitize_opt_color(manifest.fur_secondary_color),
        outline_color: sanitize_opt_color(manifest.outline_color),
        eye_color_top: sanitize_color(manifest.eye_color_top, "#4a2f27"),
        eye_color_bottom: sanitize_opt_color(manifest.eye_color_bottom),
        accent_color: Some(sanitize_color(manifest.accent_color, "#ff9ebb")),
        accent_side_color: Some(sanitize_color(manifest.accent_side_color, "#d96288")),
        ..Default::default()
    };

    Some(LoadedPlugin {
        canon_dir,
        skin,
    })
}

fn scan_plugins_on_disk() -> Vec<LoadedPlugin> {
    if !plugins_enabled() {
        return Vec::new();
    }
    let root = plugins_dir();
    let Ok(read_dir) = fs::read_dir(&root) else {
        return Vec::new();
    };
    let builtin_ids: HashSet<String> = builtin_cats().into_iter().map(|c| c.id).collect();
    let mut dirs: Vec<PathBuf> = read_dir
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|p| p.is_dir())
        .collect();
    dirs.sort();

    let mut seen_ids = HashSet::new();
    let mut loaded = Vec::new();
    for dir in dirs {
        if let Some(plugin) = load_single_plugin(&dir, &builtin_ids) {
            if seen_ids.insert(plugin.skin.id.clone()) {
                loaded.push(plugin);
            }
        }
    }
    loaded
}

pub fn refresh_plugin_cache() -> Vec<CatSkinConfig> {
    let loaded = scan_plugins_on_disk();
    let skins: Vec<CatSkinConfig> = loaded.iter().map(|p| p.skin.clone()).collect();
    if let Ok(mut guard) = cache_slot().write() {
        *guard = loaded;
    }
    skins
}

pub fn all_plugin_cats() -> Vec<CatSkinConfig> {
    if !plugins_enabled() {
        return Vec::new();
    }
    refresh_plugin_cache()
}

pub fn is_loaded_plugin_id(id: &str) -> bool {
    if !plugins_enabled() {
        return false;
    }
    if let Ok(guard) = cache_slot().read() {
        return guard.iter().any(|p| p.skin.id == id);
    }
    false
}

pub fn plugins_info() -> CompanionPluginsInfo {
    let enabled = plugins_enabled();
    let dir = plugins_dir().to_string_lossy().to_string();
    let plugins = if enabled {
        let skins = refresh_plugin_cache();
        skins
            .into_iter()
            .filter_map(|skin| {
                let meta = skin.plugin?;
                Some(CompanionPluginSummary {
                    id: skin.id,
                    name: skin.name,
                    emoji: skin.emoji,
                    version: meta.version,
                    author: meta.author,
                    description: meta.description,
                    entry: meta.entry,
                    revision: meta.revision,
                })
            })
            .collect()
    } else {
        Vec::new()
    };
    CompanionPluginsInfo {
        enabled,
        dir,
        plugins,
    }
}

/// Lightweight fingerprint for `start_storage_watcher` to detect plugin additions,
/// removals, manifest edits, or rebuilt JS bundles without scanning full asset trees.
pub fn plugins_watcher_fingerprint() -> u64 {
    if !plugins_enabled() {
        return 0;
    }
    let root = plugins_dir();
    let Ok(read_dir) = fs::read_dir(&root) else {
        return 1;
    };
    let mut dirs: Vec<PathBuf> = read_dir
        .filter_map(|e| e.ok().map(|x| x.path()))
        .filter(|p| p.is_dir())
        .collect();
    dirs.sort();

    let mut hash: u64 = 0xcbf29ce484222325;
    let mix = |h: &mut u64, bytes: &[u8]| {
        for &b in bytes {
            *h ^= b as u64;
            *h = h.wrapping_mul(0x100000001b3);
        }
    };

    for dir in dirs {
        if let Some(name) = dir.file_name().and_then(|n| n.to_str()) {
            mix(&mut hash, name.as_bytes());
        }
        let manifest_path = dir.join("manifest.json");
        let (m_ms, m_len) = file_stamp(&manifest_path);
        mix(&mut hash, &m_ms.to_le_bytes());
        mix(&mut hash, &m_len.to_le_bytes());
        if let Ok(raw) = fs::read_to_string(&manifest_path) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(entry_str) = val.get("entry").and_then(|v| v.as_str()) {
                    if let Some(rel) = sanitize_plugin_rel_path(entry_str) {
                        let (e_ms, e_len) = file_stamp(&dir.join(rel));
                        mix(&mut hash, &e_ms.to_le_bytes());
                        mix(&mut hash, &e_len.to_le_bytes());
                    }
                }
            }
        }
        let (a_ms, a_len) = file_stamp(&dir.join("assets"));
        mix(&mut hash, &a_ms.to_le_bytes());
        mix(&mut hash, &a_len.to_le_bytes());
    }
    hash
}

pub fn guess_plugin_mime(rel_path: &str) -> &'static str {
    let lower = rel_path.to_ascii_lowercase();
    if lower.ends_with(".mjs") || lower.ends_with(".js") {
        "application/javascript; charset=utf-8"
    } else if lower.ends_with(".json") {
        "application/json; charset=utf-8"
    } else if lower.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".svg") {
        "image/svg+xml"
    } else if lower.ends_with(".gif") {
        "image/gif"
    } else if lower.ends_with(".wav") {
        "audio/wav"
    } else if lower.ends_with(".mp3") {
        "audio/mpeg"
    } else if lower.ends_with(".ogg") {
        "audio/ogg"
    } else if lower.ends_with(".woff2") {
        "font/woff2"
    } else {
        "application/octet-stream"
    }
}

pub fn serve_plugin_file(
    plugin_id: &str,
    raw_rel_path: &str,
) -> Result<(Vec<u8>, &'static str), PluginFileError> {
    if !plugins_enabled() {
        return Err(PluginFileError::Disabled);
    }
    let id = plugin_id.trim().to_ascii_lowercase();
    if !is_valid_plugin_id(&id) {
        return Err(PluginFileError::BadRequest);
    }
    let rel = sanitize_plugin_rel_path(raw_rel_path).ok_or(PluginFileError::BadRequest)?;

    let find_canon_dir = || {
        cache_slot()
            .read()
            .ok()
            .and_then(|guard| guard.iter().find(|p| p.skin.id == id).map(|p| p.canon_dir.clone()))
    };
    let canon_dir = match find_canon_dir() {
        Some(dir) => dir,
        None => {
            refresh_plugin_cache();
            find_canon_dir().ok_or(PluginFileError::NotFound)?
        }
    };

    let candidate = canon_dir.join(&rel);
    let canon_file = fs::canonicalize(&candidate).map_err(|_| PluginFileError::NotFound)?;
    if !canon_file.starts_with(&canon_dir) || !canon_file.is_file() {
        return Err(PluginFileError::NotFound);
    }
    let meta = fs::metadata(&canon_file).map_err(|_| PluginFileError::NotFound)?;
    if meta.len() > MAX_PLUGIN_FILE_BYTES {
        return Err(PluginFileError::TooLarge);
    }
    let bytes = fs::read(&canon_file).map_err(|_| PluginFileError::NotFound)?;
    Ok((bytes, guess_plugin_mime(&rel)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static ENV_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

    fn lock_env() -> std::sync::MutexGuard<'static, ()> {
        ENV_LOCK.get_or_init(|| Mutex::new(())).lock().unwrap()
    }

    #[test]
    fn validates_ids_and_blocks_path_traversal() {
        assert!(is_valid_plugin_id("demo-companion"));
        assert!(is_valid_plugin_id("my_pet-2"));
        assert!(!is_valid_plugin_id(""));
        assert!(!is_valid_plugin_id("../etc"));
        assert!(!is_valid_plugin_id("DemoPet"));
        assert!(!is_valid_plugin_id("-leading"));

        assert_eq!(
            sanitize_plugin_rel_path("/assets/idle.png?v=1"),
            Some("assets/idle.png".to_string())
        );
        assert_eq!(sanitize_plugin_rel_path("../secret.txt"), None);
        assert_eq!(sanitize_plugin_rel_path("assets/../../secret.txt"), None);
        assert_eq!(sanitize_plugin_rel_path("assets\\idle.png"), None);
        assert_eq!(sanitize_plugin_rel_path(".hidden/file.js"), None);
    }

    #[test]
    fn enforces_opt_in_and_loads_valid_plugin_pack() {
        let _guard = lock_env();
        let tmp = std::env::temp_dir().join(format!(
            "kurocat-plugin-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&tmp);
        let plugin_dir = tmp.join("demo-companion");
        fs::create_dir_all(plugin_dir.join("assets")).unwrap();
        fs::write(
            plugin_dir.join("manifest.json"),
            r##"{
                "schemaVersion": 1,
                "id": "demo-companion",
                "name": "测试伴侣",
                "localizedNames": { "en-US": "Demo Companion", "zh-CN": "测试伴侣" },
                "emoji": "✨",
                "version": "1.0.0",
                "kind": "companion-2d",
                "entry": "renderer.mjs",
                "accentColor": "#ff9ebb",
                "accentSideColor": "#d96288"
            }"##,
        )
        .unwrap();
        fs::write(plugin_dir.join("renderer.mjs"), "export function createCompanion() { return {}; }")
            .unwrap();
        fs::write(plugin_dir.join("assets/icon.png"), b"\x89PNG\r\n\x1a\n").unwrap();

        // Also place a colliding built-in plugin that MUST be rejected
        let bad_dir = tmp.join("black");
        fs::create_dir_all(&bad_dir).unwrap();
        fs::write(
            bad_dir.join("manifest.json"),
            r#"{ "schemaVersion": 1, "id": "black", "name": "Spoof", "entry": "x.mjs" }"#,
        )
        .unwrap();
        fs::write(bad_dir.join("x.mjs"), "export default {};").unwrap();

        std::env::set_var("KUROCAT_COMPANIONS_DIR", &tmp);

        // Disabled by default -> returns empty list and 403 Disabled
        set_plugins_enabled(false);
        assert!(all_plugin_cats().is_empty());
        assert!(!is_loaded_plugin_id("demo-companion"));
        assert_eq!(
            serve_plugin_file("demo-companion", "renderer.mjs"),
            Err(PluginFileError::Disabled)
        );

        // Enable -> loads demo-companion, skips colliding 'black'
        set_plugins_enabled(true);
        let skins = all_plugin_cats();
        assert_eq!(skins.len(), 1);
        assert_eq!(skins[0].id, "demo-companion");
        assert_eq!(skins[0].kind.as_deref(), Some("companion-2d"));
        assert!(is_loaded_plugin_id("demo-companion"));
        assert!(!is_loaded_plugin_id("black"));

        let (js_bytes, js_mime) = serve_plugin_file("demo-companion", "renderer.mjs").unwrap();
        assert!(js_mime.starts_with("application/javascript"));
        assert!(String::from_utf8_lossy(&js_bytes).contains("createCompanion"));

        let (png_bytes, png_mime) = serve_plugin_file("demo-companion", "assets/icon.png?v=123").unwrap();
        assert_eq!(png_mime, "image/png");
        assert_eq!(&png_bytes[..4], b"\x89PNG");

        assert_eq!(
            serve_plugin_file("demo-companion", "../black/x.mjs"),
            Err(PluginFileError::BadRequest)
        );

        // Revision & watcher fingerprint change when renderer.mjs is updated (hot-reload)
        let rev_before = skins[0].plugin.as_ref().unwrap().revision.clone();
        let fp_before = plugins_watcher_fingerprint();
        fs::write(
            plugin_dir.join("renderer.mjs"),
            "export function createCompanion() { return { v: 2 }; }",
        )
        .unwrap();
        let fp_after = plugins_watcher_fingerprint();
        let skins_after = all_plugin_cats();
        let rev_after = skins_after[0].plugin.as_ref().unwrap().revision.clone();
        assert_ne!(fp_before, fp_after);
        assert_ne!(rev_before, rev_after);

        // Security invariant: cats.json / MCP cannot override an active companion plugin ID
        let mut spoof = builtin_cats().remove(0);
        spoof.id = "demo-companion".to_string();
        assert!(crate::cats::upsert_custom_cat(spoof).is_err());

        // Cleanup
        set_plugins_enabled(false);
        std::env::remove_var("KUROCAT_COMPANIONS_DIR");
        let _ = fs::remove_dir_all(&tmp);
    }
}
