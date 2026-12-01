use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::fs;
use std::path::PathBuf;

use crate::config;

pub const LAYOUTS_SCHEMA: u32 = 1;
pub const MAX_KEYS: usize = 128;
pub const MAX_LAYOUTS: usize = 20;
pub const MAX_FILE_BYTES: u64 = 1024 * 1024;

/// Serializes read-modify-write cycles from the editor, watcher and MCP paths.
static LAYOUTS_WRITE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Kylin builds have no editor or layout broadcast, so they stay preset-only.
static CUSTOM_LAYOUTS_ENABLED: AtomicBool = AtomicBool::new(true);

pub fn set_custom_layouts_enabled(enabled: bool) {
    CUSTOM_LAYOUTS_ENABLED.store(enabled, Ordering::Relaxed);
}

pub fn custom_layouts_enabled() -> bool {
    CUSTOM_LAYOUTS_ENABLED.load(Ordering::Relaxed)
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct KeySpecJson {
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub bubble: String,
    #[serde(default)]
    pub row: f64,
    #[serde(default)]
    pub row_y: Option<f64>,
    #[serde(default)]
    pub row_span: Option<f64>,
    pub u_start: f64,
    pub u_width: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accent: Option<String>,
    #[serde(default)]
    pub vk_codes: Vec<u32>,
}

impl KeySpecJson {
    fn row_start(&self) -> f64 {
        self.row_y.unwrap_or(self.row)
    }

    fn height(&self) -> f64 {
        self.row_span.unwrap_or(1.0)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomLayout {
    #[serde(default = "default_schema")]
    pub schema: u32,
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub revision: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub base: Option<String>,
    #[serde(default)]
    pub keys: Vec<KeySpecJson>,
}

impl Default for CustomLayout {
    fn default() -> Self {
        Self {
            schema: LAYOUTS_SCHEMA,
            id: String::new(),
            name: String::new(),
            revision: 0,
            base: None,
            keys: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LayoutsFile {
    pub schema: u32,
    pub layouts: Vec<CustomLayout>,
}

impl Default for LayoutsFile {
    fn default() -> Self {
        Self {
            schema: LAYOUTS_SCHEMA,
            layouts: Vec::new(),
        }
    }
}

fn default_schema() -> u32 {
    LAYOUTS_SCHEMA
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SilhouetteMetrics {
    pub cat_cx: f64,
    pub cat_rx: f64,
    pub cat_cy: f64,
    pub cat_ry: f64,
    pub tail_x0: f64,
    pub tail_x1: f64,
    pub tail_y0: f64,
    pub tail_y1: f64,
    pub desk_x0: f64,
    pub desk_x1: f64,
    pub desk_y0: f64,
    pub desk_y1: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct LayoutMetrics {
    pub units: f64,
    pub rows: f64,
    pub window_w: f64,
    pub window_h: f64,
    pub silhouette: SilhouetteMetrics,
}

pub fn layouts_path() -> PathBuf {
    config::app_data_dir().join("keyboard-layouts.json")
}

fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

fn axis_factors(units: f64, rows: f64) -> (f64, f64) {
    let tu = ((units - 15.0) / (22.7 - 15.0)).max(0.0);
    let tr = ((rows - 5.0) / (6.25 - 5.0)).max(0.0);
    (tu, tr)
}

/// Sparse hand-tuned stage data carried by built-in presets only.
#[derive(Clone, Copy, Debug)]
pub struct StageProfile {
    pub axis: Option<(f64, f64)>,
    pub window: Option<(f64, f64)>,
    pub silhouette: Option<SilhouetteMetrics>,
}

/// Native half of a built-in preset, shared with `src/builtinStages.json`.
#[derive(Clone, Debug, Deserialize)]
struct NativePreset {
    units: f64,
    rows: f64,
    #[serde(default)]
    axis: Option<(f64, f64)>,
    #[serde(default)]
    window: Option<(f64, f64)>,
    #[serde(default)]
    silhouette: Option<SilhouetteMetrics>,
}

impl NativePreset {
    fn stage(&self) -> Option<StageProfile> {
        if self.axis.is_none() && self.window.is_none() && self.silhouette.is_none() {
            return None;
        }
        Some(StageProfile {
            axis: self.axis,
            window: self.window,
            silhouette: self.silhouette,
        })
    }
}

static BUILTIN_PRESETS: std::sync::LazyLock<HashMap<String, NativePreset>> =
    std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!("../../src/builtinStages.json"))
            .expect("builtinStages.json is invalid")
    });

fn builtin_preset(id: &str) -> Option<&'static NativePreset> {
    BUILTIN_PRESETS.get(id)
}

pub fn metrics_from_bounds(total_units: f64, total_rows: f64) -> LayoutMetrics {
    metrics_with_stage(total_units, total_rows, None)
}

/// Generic stage geometry; only trusted built-in presets pass sparse overrides.
pub fn metrics_with_stage(
    total_units: f64,
    total_rows: f64,
    stage: Option<&StageProfile>,
) -> LayoutMetrics {
    let units = total_units.clamp(1.0, 24.0);
    let rows = total_rows.clamp(1.0, 8.0);
    let (tu, tr) = stage
        .and_then(|profile| profile.axis)
        .unwrap_or_else(|| axis_factors(units, rows));
    let kb_width = lerp(266.0, 398.0, tu);
    let kb_height = lerp(74.0, 96.0, tr);
    let mut window_w = lerp(420.0, 540.0, tu).max(kb_width + 142.0).round();
    let mut window_h = lerp(440.0, 456.0, tr).round();
    let kb_center_y = lerp(353.0, 356.0, tr);
    let mut metrics = LayoutMetrics {
        units,
        rows,
        window_w,
        window_h,
        silhouette: SilhouetteMetrics {
            cat_cx: lerp(0.48, 0.51, tu),
            cat_rx: lerp(0.25, 0.21, tu),
            cat_cy: 0.49,
            cat_ry: 0.27,
            tail_x0: 0.6,
            tail_x1: lerp(0.96, 0.92, tu),
            tail_y0: 0.38,
            tail_y1: 0.75,
            desk_x0: lerp(0.06, 0.04, tu),
            desk_x1: lerp(0.95, 0.96, tu),
            desk_y0: 0.65f64.min((kb_center_y - kb_height * 0.5) / window_h - 0.02),
            desk_y1: lerp(0.94, 0.95, tr),
        },
    };
    if let Some(profile) = stage {
        if let Some((width, height)) = profile.window {
            window_w = width;
            window_h = height;
        }
        if let Some(silhouette) = profile.silhouette {
            metrics.silhouette = silhouette;
        }
    }
    metrics.window_w = window_w;
    metrics.window_h = window_h;
    metrics
}

pub fn layouts_file_stamp() -> u64 {
    if !custom_layouts_enabled() {
        return 0;
    }
    fs::metadata(layouts_path())
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn derive_bounds(keys: &[KeySpecJson]) -> (f64, f64) {
    let mut units: f64 = 0.0;
    let mut rows: f64 = 0.0;
    for key in keys {
        units = units.max(key.u_start + key.u_width);
        rows = rows.max(key.row_start() + key.height());
    }
    (quantize(units), quantize(rows))
}

fn quantize(value: f64) -> f64 {
    (value * 20.0).round() / 20.0
}

pub fn is_custom_layout_id(raw: &str) -> bool {
    config::is_custom_keyboard_layout_id(raw)
}

/// Tolerant read for rendering/window sizing: bad entries are skipped, but a
/// corrupt whole file still falls back to presets.
pub fn load_layouts() -> LayoutsFile {
    if !custom_layouts_enabled() {
        return LayoutsFile::default();
    }
    let path = layouts_path();
    let Ok(meta) = fs::metadata(&path) else {
        return LayoutsFile::default();
    };
    if meta.len() > MAX_FILE_BYTES {
        return LayoutsFile::default();
    }
    let Ok(text) = fs::read_to_string(&path) else {
        return LayoutsFile::default();
    };
    if text.len() as u64 > MAX_FILE_BYTES {
        return LayoutsFile::default();
    }
    let Ok(raw) = serde_json::from_str::<serde_json::Value>(&text) else {
        return LayoutsFile::default();
    };
    if raw.get("schema").and_then(|value| value.as_u64()) != Some(u64::from(LAYOUTS_SCHEMA)) {
        return LayoutsFile::default();
    }
    let mut layouts = Vec::new();
    let mut seen = HashSet::new();
    if let Some(entries) = raw.get("layouts").and_then(|value| value.as_array()) {
        for entry in entries.iter().take(MAX_LAYOUTS) {
            let Ok(layout) = serde_json::from_value::<CustomLayout>(entry.clone()) else {
                continue;
            };
            if let Ok(normalized) = normalize_layout(layout) {
                if seen.insert(normalized.id.clone()) {
                    layouts.push(normalized);
                }
            }
        }
    }
    LayoutsFile {
        schema: LAYOUTS_SCHEMA,
        layouts,
    }
}

/// Strict read for writes: an unreadable or partially invalid library must never
/// be replaced by a freshly written one, or every other layout is lost.
fn load_layouts_for_write() -> Result<LayoutsFile, String> {
    Ok(read_layouts_file()?.unwrap_or_default())
}

fn read_layouts_file() -> Result<Option<LayoutsFile>, String> {
    read_layouts_file_at(&layouts_path())
}

fn read_layouts_file_at(path: &std::path::Path) -> Result<Option<LayoutsFile>, String> {
    let meta = match fs::metadata(path) {
        Ok(meta) => meta,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("cannot read keyboard layouts: {error}")),
    };
    if meta.len() > MAX_FILE_BYTES {
        return Err("keyboard layout library exceeds the 1 MiB limit".to_string());
    }
    let text = fs::read_to_string(path).map_err(|error| format!("cannot read keyboard layouts: {error}"))?;
    if text.len() as u64 > MAX_FILE_BYTES {
        return Err("keyboard layout library exceeds the 1 MiB limit".to_string());
    }
    let raw: LayoutsFile = serde_json::from_str(&text)
        .map_err(|error| format!("keyboard layouts are corrupt: {error}"))?;
    if raw.schema != LAYOUTS_SCHEMA {
        return Err(format!("unsupported keyboard layout schema {}", raw.schema));
    }
    if raw.layouts.len() > MAX_LAYOUTS {
        return Err(format!("at most {} custom layouts are supported", MAX_LAYOUTS));
    }
    let mut layouts = Vec::new();
    let mut seen = HashSet::new();
    for layout in raw.layouts {
        let invalid_id = layout.id.clone();
        let normalized = normalize_layout(layout)
            .map_err(|error| format!("layout '{}' is invalid: {}", invalid_id, error))?;
        if !seen.insert(normalized.id.clone()) {
            return Err(format!("duplicate layout id '{}'", normalized.id));
        }
        layouts.push(normalized);
    }
    Ok(Some(LayoutsFile {
        schema: LAYOUTS_SCHEMA,
        layouts,
    }))
}

pub fn try_save_layouts(file: &LayoutsFile) -> std::io::Result<()> {
    try_save_layouts_at(&layouts_path(), file)
}

fn try_save_layouts_at(path: &std::path::Path, file: &LayoutsFile) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(file).map_err(std::io::Error::other)?;
    if json.len() as u64 > MAX_FILE_BYTES {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "keyboard layout library exceeds the 1 MiB limit",
        ));
    }
    if path.exists() {
        let _ = fs::copy(path, path.with_extension("json.bak"));
    }
    let temporary = path.with_extension(format!("json.{}.tmp", std::process::id()));
    let result = fs::write(&temporary, json).and_then(|()| fs::rename(&temporary, path));
    if result.is_err() {
        let _ = fs::remove_file(temporary);
    }
    result
}

pub fn upsert_layout(
    layout: CustomLayout,
    expected_revision: Option<u64>,
    expected_hash: Option<String>,
) -> Result<LayoutsFile, String> {
    let _guard = LAYOUTS_WRITE_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let mut file = load_layouts_for_write()?;
    let normalized = normalize_layout(layout)?;
    let existing = file.layouts.iter().position(|item| item.id == normalized.id);
    let mut next = normalized;
    match existing {
        Some(index) => {
            if let Some(expected) = expected_revision {
                if expected != file.layouts[index].revision {
                    return Err("layout was changed elsewhere; reload before saving".to_string());
                }
            }
            if let Some(expected) = expected_hash {
                if expected != layout_hash(&file.layouts[index]) {
                    return Err("layout was changed elsewhere; reload before saving".to_string());
                }
            }
            next.revision = file.layouts[index].revision.saturating_add(1);
            file.layouts[index] = next;
        }
        None => {
            if let Some(expected) = expected_revision {
                if expected > 0 {
                    return Err("layout was deleted elsewhere; reload before saving".to_string());
                }
            }
            if file.layouts.len() >= MAX_LAYOUTS {
                return Err(format!("at most {} custom layouts are supported", MAX_LAYOUTS));
            }
            next.revision = 1;
            file.layouts.push(next);
        }
    }
    try_save_layouts(&file).map_err(|error| format!("failed to save keyboard layouts: {error}"))?;
    Ok(file)
}

/// Strict read of the custom layout ids, or `None` when the file is unreadable
/// (so callers never prune saved skins because of a transient read failure).
pub fn layout_ids_if_readable() -> Option<Vec<String>> {
    match read_layouts_file() {
        Ok(Some(file)) => Some(file.layouts.into_iter().map(|layout| layout.id).collect()),
        // A missing or unreadable file is not proof that the layout is gone.
        _ => None,
    }
}

/// Restores `previous` only when the current file is still exactly `expected`,
/// under the same lock. Preserves revision numbers and ordering.
pub fn restore_snapshot_if_unchanged(
    expected: &LayoutsFile,
    previous: LayoutsFile,
) -> Result<bool, String> {
    let _guard = LAYOUTS_WRITE_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let current = read_layouts_file()?
        .ok_or_else(|| "keyboard layouts file is missing".to_string())?;
    if &current != expected {
        return Ok(false);
    }
    try_save_layouts(&previous)
        .map_err(|error| format!("failed to save keyboard layouts: {error}"))?;
    Ok(true)
}

/// Deletes a layout and returns both the pre-delete snapshot and the new file
/// from one locked read/write, so callers can roll back without a second read.
pub fn delete_layout_with_snapshot(
    id: &str,
    expected_revision: Option<u64>,
    expected_hash: Option<String>,
) -> Result<(LayoutsFile, LayoutsFile), String> {
    let _guard = LAYOUTS_WRITE_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let mut file = load_layouts_for_write()?;
    let Some(index) = file.layouts.iter().position(|layout| layout.id == id) else {
        return Err(format!("layout '{}' was not found", id));
    };
    if let Some(expected) = expected_revision {
        if expected != file.layouts[index].revision {
            return Err("layout was changed elsewhere; reload before deleting".to_string());
        }
    }
    if let Some(expected) = expected_hash {
        if expected != layout_hash(&file.layouts[index]) {
            return Err("layout was changed elsewhere; reload before deleting".to_string());
        }
    }
    let previous = file.clone();
    file.layouts.remove(index);
    try_save_layouts(&file).map_err(|error| format!("failed to save keyboard layouts: {error}"))?;
    Ok((previous, file))
}

pub fn layout_exists(id: &str) -> bool {
    if config::is_builtin_keyboard_layout_id(id) {
        return true;
    }
    custom_layouts_enabled() && load_layouts().layouts.iter().any(|layout| layout.id == id)
}

/// Validates an explicit user/MCP selection; unknown ids are an error, not a silent fallback.
pub fn resolve_requested_layout_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if config::is_builtin_keyboard_layout_id(trimmed) {
        return Ok(trimmed.to_string());
    }
    let normalized = config::normalize_keyboard_layout(trimmed);
    if custom_layouts_enabled() && normalized == trimmed && layout_exists(&normalized) {
        Ok(normalized)
    } else {
        Err(format!("unknown keyboard layout '{}'", raw))
    }
}

pub fn metrics_for_id(layout_id: &str) -> LayoutMetrics {
    if let Some(preset) = builtin_preset(layout_id) {
        let stage = preset.stage();
        return metrics_with_stage(preset.units, preset.rows, stage.as_ref());
    }
    if !custom_layouts_enabled() || !is_custom_layout_id(layout_id) {
        return metrics_from_bounds(15.0, 5.0);
    }
    let file = load_layouts();
    if let Some(layout) = file.layouts.iter().find(|layout| layout.id == layout_id) {
        let (units, rows) = derive_bounds(&layout.keys);
        return metrics_from_bounds(units, rows);
    }
    metrics_from_bounds(15.0, 5.0)
}

fn is_supported_vk(vk: u32) -> bool {
    (1..=0xfe).contains(&vk) || vk == 0x10d || (0x13f..=0x145).contains(&vk)
}

pub fn normalize_layout(mut layout: CustomLayout) -> Result<CustomLayout, String> {
    if layout.schema != LAYOUTS_SCHEMA {
        return Err(format!("unsupported schema {}", layout.schema));
    }
    let id = layout.id.trim().to_ascii_lowercase();
    if !is_custom_layout_id(&id) {
        return Err("layout id must look like u_xxxxxxxx".to_string());
    }
    layout.id = id;
    layout.name = sanitize_text(&layout.name, 40).trim().to_string();
    if layout.name.is_empty() {
        layout.name = "Custom layout".to_string();
    }
    if layout.keys.is_empty() {
        return Err("layout needs at least one key".to_string());
    }
    if layout.keys.len() > MAX_KEYS {
        return Err(format!("too many keys (max {})", MAX_KEYS));
    }
    let next_base = layout.base.as_deref().and_then(|base| {
        let trimmed = base.trim();
        let valid = (1..=24).contains(&trimmed.len())
            && trimmed
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_');
        valid.then(|| trimmed.to_string())
    });
    layout.base = next_base;

    let mut ids = HashSet::new();
    let mut vks = HashSet::new();
    for key in layout.keys.iter_mut() {
        let key_id = key.id.trim().to_ascii_lowercase();
        if key_id.is_empty()
            || key_id.len() > 24
            || !key_id
                .chars()
                .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_')
        {
            return Err(format!("invalid key id '{}'", key.id));
        }
        if key_id == "__proto__" || key_id == "constructor" || key_id == "prototype" {
            return Err(format!("reserved key id '{}'", key_id));
        }
        if !ids.insert(key_id.clone()) {
            return Err(format!("duplicate key id '{}'", key_id));
        }
        key.id = key_id;
        key.label = sanitize_text(&key.label, 12);
        key.bubble = sanitize_text(&key.bubble, 12);
        if !key.u_start.is_finite()
            || !key.u_width.is_finite()
            || !key.row_start().is_finite()
            || !key.height().is_finite()
        {
            return Err(format!("key '{}' has non-finite coordinates", key.id));
        }
        key.u_start = quantize(key.u_start);
        key.u_width = quantize(key.u_width);
        let row_y = quantize(key.row_start());
        let row_span = quantize(key.height());
        key.row_y = Some(row_y);
        key.row_span = Some(row_span);
        key.row = row_y.floor();
        if key.u_start < 0.0
            || key.u_start > 24.0
            || row_y < 0.0
            || row_y > 8.0
            || key.u_width < 0.25
            || key.u_width > 10.0
            || row_span < 0.25
            || row_span > 4.0
        {
            return Err(format!("key '{}' is outside the 24x8U board", key.id));
        }
        if key.u_start + key.u_width > 24.001 || row_y + row_span > 8.001 {
            return Err(format!("key '{}' exceeds the 24x8U board", key.id));
        }
        if let Some(accent) = key.accent.as_deref() {
            if accent != "orange" && accent != "mod" && accent != "normal" {
                return Err(format!("key '{}' has an invalid accent", key.id));
            }
        }
        if key.vk_codes.len() > 8 {
            return Err(format!("key '{}' has too many VK aliases", key.id));
        }
        let before_dedup = key.vk_codes.len();
        key.vk_codes.sort_unstable();
        key.vk_codes.dedup();
        if key.vk_codes.len() != before_dedup {
            return Err(format!("key '{}' repeats a VK alias", key.id));
        }
        for vk in &key.vk_codes {
            if !is_supported_vk(*vk) {
                return Err(format!("key '{}' has unsupported VK 0x{:x}", key.id, vk));
            }
            if !vks.insert(*vk) {
                return Err(format!("VK 0x{:x} is bound more than once", vk));
            }
        }
    }

    for i in 0..layout.keys.len() {
        for j in (i + 1)..layout.keys.len() {
            let a = &layout.keys[i];
            let b = &layout.keys[j];
            let overlap = a.u_start < b.u_start + b.u_width - 0.001
                && b.u_start < a.u_start + a.u_width - 0.001
                && a.row_start() < b.row_start() + b.height() - 0.001
                && b.row_start() < a.row_start() + a.height() - 0.001;
            if overlap {
                return Err(format!("keys '{}' and '{}' overlap", a.id, b.id));
            }
        }
    }

    let (units, rows) = derive_bounds(&layout.keys);
    if units > 24.001 {
        return Err("layout is wider than 24U".to_string());
    }
    if rows > 8.001 {
        return Err("layout is taller than 8 rows".to_string());
    }
    Ok(layout)
}

/// Mirrors `hashCustomLayout` in src/customLayout.ts byte-for-byte.
pub fn layout_canonical(layout: &CustomLayout) -> String {
    let tick = |value: f64| (value * 20.0).round() as i64;
    let keys: Vec<serde_json::Value> = layout
        .keys
        .iter()
        .map(|key| {
            let mut vks = key.vk_codes.clone();
            vks.sort_unstable();
            serde_json::json!([
                key.id,
                key.label,
                key.bubble,
                tick(key.u_start),
                tick(key.row_start()),
                tick(key.u_width),
                tick(key.height()),
                key.accent.clone().unwrap_or_else(|| "normal".to_string()),
                vks,
            ])
        })
        .collect();
    serde_json::to_string(&serde_json::json!({
        "id": layout.id,
        "name": layout.name,
        "base": layout.base.clone().unwrap_or_default(),
        "keys": keys,
    }))
    .unwrap_or_default()
}

pub fn layout_hash(layout: &CustomLayout) -> String {
    let canonical = layout_canonical(layout);
    let mut hash: u32 = 0x811c9dc5;
    for byte in canonical.bytes() {
        hash ^= byte as u32;
        hash = hash.wrapping_mul(0x01000193);
    }
    format!("{:08x}", hash)
}

fn sanitize_text(value: &str, max_chars: usize) -> String {
    value
        .chars()
        .filter(|ch| {
            let code = *ch as u32;
            if code <= 0x1f || (0x7f..=0x9f).contains(&code) {
                return false;
            }
            !(code == 0x200e
                || code == 0x200f
                || (0x202a..=0x202e).contains(&code))
        })
        .take(max_chars)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(id: &str, x: f64, y: f64, w: f64, h: f64, vk: u32) -> KeySpecJson {
        KeySpecJson {
            id: id.to_string(),
            label: id.to_string(),
            bubble: id.to_string(),
            row: y.floor(),
            row_y: Some(y),
            row_span: Some(h),
            u_start: x,
            u_width: w,
            accent: None,
            vk_codes: vec![vk],
        }
    }

    #[test]
    fn preset_metrics_match_stage_calibration() {
        let a = metrics_from_bounds(15.0, 5.0);
        assert_eq!((a.window_w, a.window_h), (420.0, 440.0));
        let b = metrics_from_bounds(22.7, 6.25);
        assert_eq!((b.window_w, b.window_h), (540.0, 456.0));
        assert!((a.silhouette.desk_x0 - 0.06).abs() < 1e-9);
        assert!((b.silhouette.desk_y1 - 0.95).abs() < 1e-9);

        let k98 = metrics_for_id("98");
        assert_eq!((k98.window_w, k98.window_h), (480.0, 450.0));
        assert!((k98.silhouette.cat_cx - 0.495).abs() < 1e-9);
        let mac = metrics_for_id("macbook");
        assert_eq!((mac.window_w, mac.window_h), (420.0, 440.0));
        assert!((mac.silhouette.tail_y0 - 0.38).abs() < 1e-9);
    }

    #[test]
    fn custom_bounds_drive_window_size() {
        let m = metrics_from_bounds(20.0, 6.0);
        assert!(m.window_w > 420.0 && m.window_w < 540.0);
        assert!(m.window_h > 440.0 && m.window_h < 456.0);
    }

    #[test]
    fn generic_bounds_match_the_typescript_stage() {
        let m = metrics_from_bounds(20.0, 6.0);
        assert_eq!((m.window_w, m.window_h), (498.0, 453.0));
        assert_eq!(
            (metrics_for_id("65").window_w, metrics_for_id("65").window_h),
            (420.0, 440.0)
        );
        assert_eq!(
            (metrics_for_id("98").window_w, metrics_for_id("98").window_h),
            (480.0, 450.0)
        );
        assert_eq!(
            (metrics_for_id("108").window_w, metrics_for_id("108").window_h),
            (540.0, 456.0)
        );
        assert_eq!(
            (metrics_for_id("macbook").window_w, metrics_for_id("macbook").window_h),
            (420.0, 440.0)
        );
    }

    #[test]
    fn builtin_stage_data_covers_every_builtin_id() {
        for id in config::BUILTIN_KEYBOARD_LAYOUTS {
            let preset = builtin_preset(id).unwrap_or_else(|| panic!("missing preset {id}"));
            assert!(preset.units > 0.0 && preset.rows > 0.0);
        }
        let k98 = builtin_preset("98").expect("98 preset");
        assert_eq!(k98.window, Some((480.0, 450.0)));
        assert!(k98.silhouette.is_some());
        let mac = builtin_preset("macbook").expect("macbook preset");
        assert_eq!(mac.axis, Some((0.0, 0.0)));
    }

    #[test]
    fn normalization_accepts_mac_aux_vks_on_grid_aligned_keys() {
        let mut first = key("f1", 1.5, 0.0, 1.05, 1.0, 0x70);
        first.label = "command".to_string();
        first.vk_codes = vec![0x70, 0x140];
        let mut second = key("f2", 2.55, 0.0, 1.0, 1.0, 0x71);
        second.vk_codes = vec![0x71, 0x141];
        let layout = CustomLayout {
            id: "u_0123abcf".to_string(),
            name: "mac row".to_string(),
            keys: vec![first, second],
            ..CustomLayout::default()
        };
        let normalized = normalize_layout(layout).expect("valid layout");
        let a = &normalized.keys[0];
        let b = &normalized.keys[1];
        assert!((a.u_start + a.u_width - b.u_start).abs() < 1e-9);
        assert_eq!(a.label, "command");
        assert_eq!(a.vk_codes, vec![0x70, 0x140]);

        let short = CustomLayout {
            id: "u_0123abd0".to_string(),
            name: "short span".to_string(),
            keys: vec![key("k", 0.03, 0.0, 0.24, 1.0, 0x41)],
            ..CustomLayout::default()
        };
        let short = normalize_layout(short).expect("valid layout");
        assert!((short.keys[0].u_width - 0.25).abs() < 1e-9);
    }

    #[test]
    fn normalization_accepts_the_macbook_function_row_shape() {
        let mut keys = vec![key("esc", 0.0, 0.0, 1.5, 1.0, 0x1b)];
        let mut start = 1.5;
        for index in 0..12 {
            let width = if index % 2 == 0 { 1.05 } else { 1.0 };
            keys.push(key(
                &format!("f{}", index + 1),
                start,
                0.0,
                width,
                1.0,
                0x70 + index as u32,
            ));
            start += width;
        }
        let mut touchid = key("touchid", start, 0.0, 15.0 - start, 1.0, 0);
        touchid.vk_codes.clear();
        keys.push(touchid);
        let layout = CustomLayout {
            id: "u_0123abd1".to_string(),
            name: "mac function row".to_string(),
            keys,
            ..CustomLayout::default()
        };
        let normalized = normalize_layout(layout).expect("macbook function row validates");
        for (index, pair) in normalized.keys.windows(2).enumerate() {
            let (a, b) = (&pair[0], &pair[1]);
            assert!(
                (a.u_start + a.u_width - b.u_start).abs() < 1e-9,
                "gap before key #{}",
                index + 1
            );
        }
        let last = normalized.keys.last().expect("keys");
        assert!((last.u_start + last.u_width - 15.0).abs() < 1e-9);
    }

    #[test]
    fn builtin_presets_are_data_and_base_is_descriptive() {
        assert!(config::is_builtin_keyboard_layout_id("65"));
        assert!(config::is_builtin_keyboard_layout_id("macbook"));
        assert!(!config::is_builtin_keyboard_layout_id("u_0123abcd"));

        let layout = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "from 98".to_string(),
            base: Some("98".to_string()),
            keys: vec![key("a", 0.0, 0.0, 1.0, 1.0, 0x41)],
            ..CustomLayout::default()
        };
        let normalized = normalize_layout(layout).expect("valid layout");
        assert_eq!(normalized.base.as_deref(), Some("98"));

        let invalid = CustomLayout {
            id: "u_0123abce".to_string(),
            name: "bad base".to_string(),
            base: Some("Not Valid!".to_string()),
            keys: vec![key("a", 0.0, 0.0, 1.0, 1.0, 0x41)],
            ..CustomLayout::default()
        };
        assert_eq!(normalize_layout(invalid).expect("valid layout").base, None);
    }

    #[test]
    fn wide_tall_boards_stay_inside_the_stage_and_desk_hitbox() {
        let m = metrics_from_bounds(24.0, 8.0);
        assert!(m.window_w >= 562.0);
        assert!(m.silhouette.desk_y0 < 0.65);
        assert!(m.silhouette.desk_y1 > 0.9);
    }

    #[test]
    fn normalization_rejects_overlap_and_duplicate_vk() {
        let overlap = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "bad".to_string(),
            keys: vec![
                key("a", 0.0, 0.0, 1.0, 1.0, 0x41),
                key("b", 0.5, 0.0, 1.0, 1.0, 0x42),
            ],
            ..CustomLayout::default()
        };
        assert!(normalize_layout(overlap).is_err());

        let dup = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "bad".to_string(),
            keys: vec![
                key("a", 0.0, 0.0, 1.0, 1.0, 0x41),
                key("b", 1.0, 0.0, 1.0, 1.0, 0x41),
            ],
            ..CustomLayout::default()
        };
        assert!(normalize_layout(dup).is_err());
    }

    #[test]
    fn normalization_quantizes_and_round_trips() {
        let layout = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "  My board  ".to_string(),
            keys: vec![key("a", 0.04, 0.06, 0.96, 0.97, 0x41)],
            ..CustomLayout::default()
        };
        let normalized = normalize_layout(layout).expect("valid layout");
        assert_eq!(normalized.name, "My board");
        let key = &normalized.keys[0];
        assert!((key.u_start - 0.05).abs() < 1e-9);
        assert!((key.u_width - 0.95).abs() < 1e-9);
        let json = serde_json::to_string(&normalized).expect("serialize");
        let back: CustomLayout = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(back.id, normalized.id);
        assert!((back.keys[0].row_y.unwrap_or(0.0) - 0.05).abs() < 1e-9);
    }

    #[test]
    fn content_hash_matches_the_typescript_fixture() {
        let mut spec = key("a", 0.0, 0.0, 1.0, 1.0, 0x41);
        spec.label = "A".to_string();
        spec.bubble = "A".to_string();
        let layout = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "x".to_string(),
            keys: vec![spec],
            ..CustomLayout::default()
        };
        assert_eq!(layout_hash(&layout), "2e66821f");
    }

    #[test]
    fn optional_fields_are_omitted_from_json() {
        let layout = CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "plain".to_string(),
            keys: vec![key("a", 0.0, 0.0, 1.0, 1.0, 0x41)],
            ..CustomLayout::default()
        };
        let normalized = normalize_layout(layout).expect("valid");
        let value = serde_json::to_value(&normalized).expect("serialize");
        assert!(value.get("base").is_none());
        assert!(value["keys"][0].get("accent").is_none());
    }

    #[test]
    fn atomic_write_keeps_a_backup() {
        let dir = std::env::temp_dir().join(format!("kurocat-layout-test-{}", std::process::id()));
        let path = dir.join("keyboard-layouts.json");
        let mut file = LayoutsFile::default();
        try_save_layouts_at(&path, &file).expect("first write");
        file.layouts.push(CustomLayout {
            id: "u_0123abcd".to_string(),
            name: "one".to_string(),
            keys: vec![key("a", 0.0, 0.0, 1.0, 1.0, 0x41)],
            ..CustomLayout::default()
        });
        try_save_layouts_at(&path, &file).expect("second write");
        assert!(path.with_extension("json.bak").exists());
        let raw = fs::read_to_string(&path).expect("read");
        assert!(raw.contains("u_0123abcd"));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn strict_read_rejects_corrupt_and_invalid_libraries() {
        let dir = std::env::temp_dir().join(format!("kurocat-layout-read-{}", std::process::id()));
        fs::create_dir_all(&dir).expect("temp dir");
        let path = dir.join("keyboard-layouts.json");

        fs::write(&path, "not json").expect("write corrupt");
        assert!(read_layouts_file_at(&path).is_err());

        fs::write(&path, r#"{ "schema": 999, "layouts": [] }"#).expect("write schema");
        assert!(read_layouts_file_at(&path).is_err());

        fs::write(&path, r#"{ "id": "u_0123abcd", "name": "single", "keys": [] }"#)
            .expect("write single");
        assert!(read_layouts_file_at(&path).is_err());

        let invalid = serde_json::json!({
            "schema": 1,
            "layouts": [{
                "id": "u_0123abcd",
                "name": "bad",
                "keys": [{
                    "id": "a", "label": "A", "bubble": "A",
                    "uStart": 0.0, "uWidth": 1.0, "vkCodes": [-1]
                }]
            }]
        });
        fs::write(&path, serde_json::to_string(&invalid).expect("serialize")).expect("write invalid");
        assert!(read_layouts_file_at(&path).is_err());

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn file_schema_and_limits() {
        let file = LayoutsFile::default();
        assert_eq!(file.schema, 1);
        assert!(is_custom_layout_id("u_0123abcd"));
        assert!(!is_custom_layout_id("u_123"));
        assert!(!is_custom_layout_id("custom"));
    }
}
