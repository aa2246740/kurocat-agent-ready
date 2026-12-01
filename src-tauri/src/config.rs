use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};

fn default_cat_breed() -> String {
    "black".to_string()
}

fn default_lao_wu_handover() -> bool {
    true
}

fn default_mcp_enabled() -> bool {
    true
}

fn default_privacy_password_guard() -> bool {
    true
}

fn default_expression_hotkeys() -> bool {
    true
}

pub fn default_pause_hotkey() -> String {
    "Alt+Shift+P".to_string()
}

/// Canonicalizes a user-configured global Pause/Resume hotkey string (e.g. `"Ctrl+Alt+P"`,
/// `"Alt+Shift+P"`, `"F9"`, or `""` when disabled). Returns `""` if disabled or invalid.
pub fn normalize_pause_hotkey(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.eq_ignore_ascii_case("none")
        || trimmed.eq_ignore_ascii_case("off")
    {
        return String::new();
    }
    let mut has_ctrl = false;
    let mut has_alt = false;
    let mut has_shift = false;
    let mut key: Option<String> = None;

    for part in trimmed.split('+') {
        let token = part.trim();
        if token.is_empty() {
            continue;
        }
        let lower = token.to_ascii_lowercase();
        match lower.as_str() {
            "ctrl" | "control" | "cmd" | "command" | "meta" | "super" => {
                has_ctrl = true;
                continue;
            }
            "alt" | "option" | "opt" => {
                has_alt = true;
                continue;
            }
            "shift" => {
                has_shift = true;
                continue;
            }
            _ => {}
        }
        if key.is_some() {
            return String::new();
        }
        let canonical = canonicalize_hotkey_key(&lower);
        if canonical.is_none() {
            return String::new();
        }
        key = canonical;
    }

    let Some(k) = key else {
        return String::new();
    };
    let is_standalone_safe = matches!(
        k.as_str(),
        "F1" | "F2"
            | "F3"
            | "F4"
            | "F5"
            | "F6"
            | "F7"
            | "F8"
            | "F9"
            | "F10"
            | "F11"
            | "F12"
            | "Pause"
            | "ScrollLock"
    );
    if !is_standalone_safe && !has_ctrl && !has_alt && !has_shift {
        return String::new();
    }

    let mut out: Vec<&str> = Vec::with_capacity(4);
    if has_ctrl {
        out.push("Ctrl");
    }
    if has_alt {
        out.push("Alt");
    }
    if has_shift {
        out.push("Shift");
    }
    out.push(&k);
    out.join("+")
}

fn canonicalize_hotkey_key(lower: &str) -> Option<String> {
    if lower.len() == 1 {
        let ch = lower.chars().next()?;
        if ch.is_ascii_alphabetic() {
            return Some(ch.to_ascii_uppercase().to_string());
        }
        if ch.is_ascii_digit() {
            return Some(ch.to_string());
        }
    }
    if let Some(rest) = lower.strip_prefix("key") {
        if rest.len() == 1 && rest.chars().next()?.is_ascii_alphabetic() {
            return Some(rest.to_ascii_uppercase());
        }
    }
    if let Some(rest) = lower.strip_prefix("digit") {
        if rest.len() == 1 && rest.chars().next()?.is_ascii_digit() {
            return Some(rest.to_string());
        }
    }
    if let Some(rest) = lower.strip_prefix('f') {
        if let Ok(n) = rest.parse::<u8>() {
            if (1..=12).contains(&n) {
                return Some(format!("F{n}"));
            }
        }
    }
    let named = match lower {
        "pause" => "Pause",
        "scrolllock" | "scroll" => "ScrollLock",
        "insert" | "ins" => "Insert",
        "delete" | "del" => "Delete",
        "home" => "Home",
        "end" => "End",
        "pageup" | "pgup" => "PageUp",
        "pagedown" | "pgdn" => "PageDown",
        "space" | "spacebar" => "Space",
        "backquote" | "`" | "~" => "Backquote",
        "minus" | "-" => "Minus",
        "equal" | "=" => "Equal",
        "bracketleft" | "[" => "BracketLeft",
        "bracketright" | "]" => "BracketRight",
        "semicolon" | ";" => "Semicolon",
        "quote" | "'" => "Quote",
        "comma" | "," => "Comma",
        "period" | "." => "Period",
        "slash" | "/" => "Slash",
        "backslash" | "\\" => "Backslash",
        _ => return None,
    };
    Some(named.to_string())
}

/// Parses a normalized hotkey spec into `(ctrl, alt, shift, win_vk)` for OS registration & matching.
pub fn parse_pause_hotkey_vk(raw: &str) -> Option<(bool, bool, bool, u32)> {
    let norm = normalize_pause_hotkey(raw);
    if norm.is_empty() {
        return None;
    }
    let mut ctrl = false;
    let mut alt = false;
    let mut shift = false;
    let mut vk: Option<u32> = None;
    for part in norm.split('+') {
        match part {
            "Ctrl" => ctrl = true,
            "Alt" => alt = true,
            "Shift" => shift = true,
            k => {
                vk = hotkey_key_to_win_vk(k);
            }
        }
    }
    Some((ctrl, alt, shift, vk?))
}

fn hotkey_key_to_win_vk(key: &str) -> Option<u32> {
    if key.len() == 1 {
        let b = key.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            return Some(u32::from(b));
        }
    }
    if let Some(rest) = key.strip_prefix('F') {
        if let Ok(n) = rest.parse::<u32>() {
            if (1..=12).contains(&n) {
                return Some(0x70 + (n - 1));
            }
        }
    }
    let code = match key {
        "Pause" => 0x13,
        "ScrollLock" => 0x91,
        "Insert" => 0x2D,
        "Delete" => 0x2E,
        "Home" => 0x24,
        "End" => 0x23,
        "PageUp" => 0x21,
        "PageDown" => 0x22,
        "Space" => 0x20,
        "Backquote" => 0xC0,
        "Minus" => 0xBD,
        "Equal" => 0xBB,
        "BracketLeft" => 0xDB,
        "BracketRight" => 0xDD,
        "Semicolon" => 0xBA,
        "Quote" => 0xDE,
        "Comma" => 0xBC,
        "Period" => 0xBE,
        "Slash" => 0xBF,
        "Backslash" => 0xDC,
        _ => return None,
    };
    Some(code)
}

fn default_autostart() -> bool {
    true
}

fn default_mcp_port() -> u16 {
    27420
}

fn default_obs_enabled() -> bool {
    false
}

fn default_obs_port() -> u16 {
    27421
}

fn default_obs_hide_pet() -> bool {
    false
}

pub fn default_opacity() -> f64 {
    1.0
}

pub fn normalize_opacity(raw: f64) -> f64 {
    if !raw.is_finite() {
        return default_opacity();
    }
    let normalized = if raw >= 10.0 && raw <= 100.0 {
        raw / 100.0
    } else {
        raw
    };
    normalized.clamp(0.20, 1.0)
}

pub fn default_sound_volume() -> f64 {
    1.0
}

pub fn normalize_sound_volume(raw: f64) -> f64 {
    if !raw.is_finite() {
        return default_sound_volume();
    }
    let normalized = if raw >= 10.0 && raw <= 100.0 {
        raw / 100.0
    } else {
        raw
    };
    normalized.clamp(0.0, 1.0)
}

fn default_live_chroma_color() -> String {
    "blue".to_string()
}

pub fn normalize_live_chroma_color(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "green" => "green".to_string(),
        "magenta" => "magenta".to_string(),
        _ => "blue".to_string(),
    }
}

pub fn default_render_mode() -> String {
    "3d".to_string()
}

pub fn normalize_render_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "2d" => "2d".to_string(),
        _ => "3d".to_string(),
    }
}

pub fn default_collar_color() -> String {
    "none".to_string()
}

pub fn normalize_collar_color(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "red" => "red".to_string(),
        "blue" => "blue".to_string(),
        "pink" => "pink".to_string(),
        "green" => "green".to_string(),
        _ => "none".to_string(),
    }
}

pub fn default_cat_tag_name_for_locale(cat_id: &str, locale: &str) -> &'static str {
    let is_zh = locale
        .trim()
        .replace('_', "-")
        .to_ascii_lowercase()
        .split('-')
        .next()
        .is_some_and(|primary| primary == "zh");
    if is_zh {
        match cat_id {
            "black" => "Kuro",
            "ragdoll" => "朵朵",
            "orange-tabby" => "大橘",
            "calico" => "花卷",
            "tuxedo" => "奥利奥",
            "siamese" => "煤球",
            _ => "",
        }
    } else {
        match cat_id {
            "black" => "Kuro",
            "ragdoll" => "Latte",
            "orange-tabby" => "Mango",
            "calico" => "Mochi",
            "tuxedo" => "Oreo",
            "siamese" => "Mocha",
            _ => "",
        }
    }
}

#[allow(dead_code)]
pub fn default_cat_tag_name(cat_id: &str) -> &'static str {
    default_cat_tag_name_for_locale(cat_id, "zh-CN")
}

pub fn normalize_name_tag_text(raw: &str) -> String {
    let collapsed = raw
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    collapsed.chars().take(8).collect()
}

pub fn default_name_tag_material() -> String {
    "silver".to_string()
}

pub fn normalize_name_tag_material(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "gold" => "gold".to_string(),
        "silver" => "silver".to_string(),
        "rose" => "rose".to_string(),
        "cobalt" => "cobalt".to_string(),
        "obsidian" => "obsidian".to_string(),
        "cream" => "cream".to_string(),
        "crimson" => "crimson".to_string(),
        _ => "silver".to_string(),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardSkinCustom {
    #[serde(default = "default_skin_keycap")]
    pub keycap: String,
    #[serde(default = "default_skin_modifier")]
    pub modifier: String,
    #[serde(default = "default_skin_accent")]
    pub accent: String,
    #[serde(default = "default_skin_legend")]
    pub legend: String,
    #[serde(default = "default_skin_plate")]
    pub plate: String,
    #[serde(default = "default_skin_shell")]
    pub shell: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bezel: Option<String>,
}

impl Default for KeyboardSkinCustom {
    fn default() -> Self {
        Self {
            keycap: default_skin_keycap(),
            modifier: default_skin_modifier(),
            accent: default_skin_accent(),
            legend: default_skin_legend(),
            plate: default_skin_plate(),
            shell: default_skin_shell(),
            bezel: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardSkinSettings {
    #[serde(default = "default_keyboard_skin_preset")]
    pub preset: String,
    #[serde(default)]
    pub custom: KeyboardSkinCustom,
    #[serde(default = "default_keyboard_case_preset")]
    pub case_preset: String,
    /// MacBook silver finish for `auto`; explicit macbook presets ignore it.
    #[serde(default)]
    pub white_keyboard: bool,
    #[serde(default)]
    pub key_overrides: BTreeMap<String, String>,
    #[serde(default = "default_keycap_height")]
    pub keycap_height: f64,
}

impl Default for KeyboardSkinSettings {
    fn default() -> Self {
        Self {
            preset: default_keyboard_skin_preset(),
            custom: KeyboardSkinCustom::default(),
            case_preset: default_keyboard_case_preset(),
            white_keyboard: false,
            key_overrides: BTreeMap::new(),
            keycap_height: default_keycap_height(),
        }
    }
}

pub const MAX_KEYBOARD_SKIN_LAYOUTS: usize = 32;
pub const MAX_KEYBOARD_SKINS_PER_LAYOUT: usize = 16;
pub const MAX_KEYBOARD_SKIN_NAME_CHARS: usize = 24;

/// One saved keyboard skin (keycaps + shell) inside a layout's library.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NamedKeyboardSkin {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default, deserialize_with = "deserialize_keyboard_skin")]
    pub skin: KeyboardSkinSettings,
}

/// The named skins owned by one keyboard layout, plus the selected entry.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LayoutKeyboardSkins {
    #[serde(default)]
    pub active_id: String,
    #[serde(default)]
    pub skins: Vec<NamedKeyboardSkin>,
}

impl LayoutKeyboardSkins {
    pub fn default_entry() -> Self {
        Self {
            active_id: "default".to_string(),
            skins: vec![NamedKeyboardSkin {
                id: "default".to_string(),
                name: String::new(),
                skin: KeyboardSkinSettings::default(),
            }],
        }
    }

    fn active_entry(&self) -> Option<&NamedKeyboardSkin> {
        self.skins
            .iter()
            .find(|entry| entry.id == self.active_id)
            .or_else(|| self.skins.first())
    }

}

/// Per-layout skin libraries, keyed by the settings-level layout id.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(transparent)]
pub struct KeyboardSkinLibrary(pub BTreeMap<String, LayoutKeyboardSkins>);

impl KeyboardSkinLibrary {
    /// Resolves the selected skin of `layout_id`, falling back to the first
    /// entry and finally to the built-in default without materializing a record.
    pub fn active_skin(&self, layout_id: &str) -> KeyboardSkinSettings {
        self.0
            .get(layout_id)
            .and_then(LayoutKeyboardSkins::active_entry)
            .map(|entry| entry.skin.clone())
            .unwrap_or_default()
    }

    pub fn ensure_layout(&mut self, layout_id: &str) -> &mut LayoutKeyboardSkins {
        self.0
            .entry(layout_id.to_string())
            .or_insert_with(LayoutKeyboardSkins::default_entry)
    }

    pub fn active_skin_id(&self, layout_id: &str) -> Option<String> {
        self.0
            .get(layout_id)
            .and_then(LayoutKeyboardSkins::active_entry)
            .map(|entry| entry.id.clone())
    }

    pub fn remove_layout(&mut self, layout_id: &str) -> bool {
        self.0.remove(layout_id).is_some()
    }
}

/// One atomic mutation of a layout's skin library.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum KeyboardSkinOp {
    Patch {
        skin_id: String,
        patch: serde_json::Value,
    },
    Select {
        skin_id: String,
    },
    Create {
        name: String,
        #[serde(default)]
        source_skin_id: Option<String>,
    },
    Rename {
        skin_id: String,
        name: String,
    },
    Delete {
        skin_id: String,
    },
}

fn normalize_skin_name(raw: &str) -> String {
    let cleaned: String = raw.chars().filter(|c| !c.is_control()).collect();
    let mut out = String::new();
    for word in cleaned.split_whitespace() {
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(word);
        if out.chars().count() >= MAX_KEYBOARD_SKIN_NAME_CHARS {
            break;
        }
    }
    out.chars().take(MAX_KEYBOARD_SKIN_NAME_CHARS).collect()
}

fn normalize_skin_entry_id(raw: &str) -> Option<String> {
    let id = raw.trim().to_ascii_lowercase();
    if id.is_empty() || id.len() > 24 {
        return None;
    }
    if id == "__proto__" || id == "constructor" || id == "prototype" {
        return None;
    }
    if !id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return None;
    }
    Some(id)
}

fn next_skin_id(store: &LayoutKeyboardSkins) -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_nanos() as u64)
        .unwrap_or(0);
    let mut salt = 0u64;
    loop {
        let id = format!("s_{:08x}", (nanos.wrapping_mul(0x9e37_79b9) ^ salt) & 0xffff_ffff);
        if !store.skins.iter().any(|entry| entry.id == id) {
            return id;
        }
        salt = salt.wrapping_add(1);
    }
}

fn normalize_layout_skins(mut store: LayoutKeyboardSkins) -> Option<LayoutKeyboardSkins> {
    let mut skins = Vec::with_capacity(store.skins.len().min(MAX_KEYBOARD_SKINS_PER_LAYOUT));
    let mut seen = std::collections::BTreeSet::new();
    for entry in std::mem::take(&mut store.skins) {
        if skins.len() >= MAX_KEYBOARD_SKINS_PER_LAYOUT {
            break;
        }
        let Some(id) = normalize_skin_entry_id(&entry.id) else {
            continue;
        };
        if !seen.insert(id.clone()) {
            continue;
        }
        skins.push(NamedKeyboardSkin {
            id,
            name: normalize_skin_name(&entry.name),
            skin: normalize_keyboard_skin(entry.skin),
        });
    }
    if skins.is_empty() {
        return None;
    }
    let active_id = normalize_skin_entry_id(&store.active_id)
        .filter(|id| skins.iter().any(|entry| &entry.id == id))
        .unwrap_or_else(|| skins[0].id.clone());
    Some(LayoutKeyboardSkins { active_id, skins })
}

/// Normalizes a whole library, dropping malformed or over-capacity entries
/// without ever failing the settings parse.
pub fn normalize_keyboard_skins(raw: KeyboardSkinLibrary) -> KeyboardSkinLibrary {
    let mut layouts = BTreeMap::new();
    for (key, store) in raw.0 {
        if layouts.len() >= MAX_KEYBOARD_SKIN_LAYOUTS {
            break;
        }
        let key = key.trim().to_string();
        if !(is_builtin_keyboard_layout_id(&key) || is_custom_keyboard_layout_id(&key)) {
            continue;
        }
        if let Some(store) = normalize_layout_skins(store) {
            layouts.insert(key, store);
        }
    }
    KeyboardSkinLibrary(layouts)
}

/// Applies one skin operation atomically to a layout's library. Callers must
/// persist only when this returns `Ok`.
pub fn apply_keyboard_skin_op(
    library: &mut KeyboardSkinLibrary,
    layout_id: &str,
    op: &KeyboardSkinOp,
) -> Result<(), String> {
    let layout_id = layout_id.trim();
    if !(is_builtin_keyboard_layout_id(layout_id) || is_custom_keyboard_layout_id(layout_id)) {
        return Err(format!("Unknown keyboard layout: {layout_id}"));
    }
    let exists = library.0.contains_key(layout_id);
    if !exists
        && !matches!(op, KeyboardSkinOp::Delete { .. })
        && library.0.len() >= MAX_KEYBOARD_SKIN_LAYOUTS
    {
        return Err("Too many keyboard layout skin libraries".to_string());
    }
    let layout_id = layout_id.to_string();
    match op {
        KeyboardSkinOp::Patch { skin_id, patch } => {
            if !exists {
                // The UI edits the synthesized default; materialize it only
                // after the patch validates, so a rejected edit cannot consume
                // a layout slot.
                if skin_id != "default" {
                    return Err(format!("Unknown keyboard skin: {skin_id}"));
                }
                let skin = merge_keyboard_skin(&KeyboardSkinSettings::default(), patch)?;
                library.0.insert(
                    layout_id,
                    LayoutKeyboardSkins {
                        active_id: "default".to_string(),
                        skins: vec![NamedKeyboardSkin {
                            id: "default".to_string(),
                            name: String::new(),
                            skin,
                        }],
                    },
                );
                return Ok(());
            }
            let store = library.0.get_mut(&layout_id).expect("layout exists");
            let Some(entry) = store.skins.iter_mut().find(|entry| entry.id == *skin_id) else {
                return Err(format!("Unknown keyboard skin: {skin_id}"));
            };
            entry.skin = merge_keyboard_skin(&entry.skin, patch)?;
        }
        KeyboardSkinOp::Select { skin_id } => {
            if !exists {
                // Selecting the synthesized default is a no-op, not a write.
                if skin_id == "default" {
                    return Ok(());
                }
                return Err(format!("Unknown keyboard skin: {skin_id}"));
            }
            let store = library.0.get_mut(&layout_id).expect("layout exists");
            if !store.skins.iter().any(|entry| entry.id == *skin_id) {
                return Err(format!("Unknown keyboard skin: {skin_id}"));
            }
            store.active_id = skin_id.clone();
        }
        KeyboardSkinOp::Create {
            name,
            source_skin_id,
        } => {
            let name = normalize_skin_name(name);
            if name.is_empty() {
                return Err("Keyboard skin name is required".to_string());
            }
            let source_skin = match source_skin_id {
                Some(id) => {
                    if !exists {
                        if id == "default" {
                            KeyboardSkinSettings::default()
                        } else {
                            return Err(format!("Unknown keyboard skin: {id}"));
                        }
                    } else {
                        library.0[&layout_id]
                            .skins
                            .iter()
                            .find(|entry| entry.id == *id)
                            .map(|entry| entry.skin.clone())
                            .ok_or_else(|| format!("Unknown keyboard skin: {id}"))?
                    }
                }
                None => KeyboardSkinSettings::default(),
            };
            let store = library.ensure_layout(&layout_id);
            if store.skins.len() >= MAX_KEYBOARD_SKINS_PER_LAYOUT {
                return Err("Too many keyboard skins for this layout".to_string());
            }
            let id = next_skin_id(store);
            store.skins.push(NamedKeyboardSkin {
                id: id.clone(),
                name,
                skin: source_skin,
            });
            store.active_id = id;
        }
        KeyboardSkinOp::Rename { skin_id, name } => {
            let name = normalize_skin_name(name);
            if name.is_empty() {
                return Err("Keyboard skin name is required".to_string());
            }
            if !exists {
                if skin_id != "default" {
                    return Err(format!("Unknown keyboard skin: {skin_id}"));
                }
                library
                    .0
                    .insert(layout_id.clone(), LayoutKeyboardSkins::default_entry());
            }
            let store = library.0.get_mut(&layout_id).expect("layout exists");
            let Some(entry) = store.skins.iter_mut().find(|entry| entry.id == *skin_id) else {
                return Err(format!("Unknown keyboard skin: {skin_id}"));
            };
            entry.name = name;
        }
        KeyboardSkinOp::Delete { skin_id } => {
            let store = library
                .0
                .get_mut(&layout_id)
                .ok_or_else(|| format!("Unknown keyboard layout: {layout_id}"))?;
            if store.skins.len() <= 1 {
                return Err("Cannot delete the last keyboard skin".to_string());
            }
            let Some(index) = store.skins.iter().position(|entry| entry.id == *skin_id) else {
                return Err(format!("Unknown keyboard skin: {skin_id}"));
            };
            let was_active = store.active_id == *skin_id;
            store.skins.remove(index);
            if was_active {
                store.active_id = store.skins[0].id.clone();
            }
        }
    }
    Ok(())
}

fn default_skin_keycap() -> String {
    "#f8f8f5".to_string()
}

fn default_skin_modifier() -> String {
    "#efefeb".to_string()
}

fn default_skin_accent() -> String {
    "#f4a524".to_string()
}

fn default_skin_legend() -> String {
    "#2c2f36".to_string()
}

fn default_skin_plate() -> String {
    "#d4d6d1".to_string()
}

fn default_skin_shell() -> String {
    "#24262c".to_string()
}

fn default_keyboard_skin_preset() -> String {
    "auto".to_string()
}

fn default_keyboard_case_preset() -> String {
    "follow".to_string()
}

fn default_keycap_height() -> f64 {
    1.0
}

const MIN_KEYCAP_HEIGHT: f64 = 0.6;
const MAX_KEYCAP_HEIGHT: f64 = 1.6;
const MAX_KEY_OVERRIDES: usize = 256;

fn normalize_keycap_height(raw: f64) -> f64 {
    if !raw.is_finite() {
        return default_keycap_height();
    }
    ((raw.clamp(MIN_KEYCAP_HEIGHT, MAX_KEYCAP_HEIGHT) * 100.0).round()) / 100.0
}

fn normalize_case_preset(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "graphite" => "graphite".to_string(),
        "silver" => "silver".to_string(),
        "midnight" => "midnight".to_string(),
        "sakura" => "sakura".to_string(),
        "custom" => "custom".to_string(),
        _ => "follow".to_string(),
    }
}

fn normalize_key_id(raw: &str) -> Option<String> {
    let id = raw.trim().to_ascii_lowercase();
    if id.is_empty()
        || id.len() > 24
        || id == "__proto__"
        || id == "constructor"
        || id == "prototype"
        || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return None;
    }
    Some(id)
}

fn normalize_key_overrides(
    raw: BTreeMap<String, String>,
) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    for (key, value) in raw {
        if out.len() >= MAX_KEY_OVERRIDES {
            break;
        }
        let Some(id) = normalize_key_id(&key) else {
            continue;
        };
        let Some(hex) = parse_skin_hex(&value) else {
            continue;
        };
        out.insert(id, hex);
    }
    out
}

pub fn parse_skin_hex(raw: &str) -> Option<String> {
    let value = raw.trim().to_ascii_lowercase();
    let candidate = value.strip_prefix('#').unwrap_or(&value);
    if candidate.len() == 6 && candidate.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(format!("#{candidate}"))
    } else {
        None
    }
}

fn normalize_skin_hex(raw: &str, fallback: &str) -> String {
    parse_skin_hex(raw).unwrap_or_else(|| fallback.to_string())
}

/// Applies an MCP/partial patch onto the saved skin without resetting fields
/// the caller did not supply.
pub fn merge_keyboard_skin(
    base: &KeyboardSkinSettings,
    patch: &serde_json::Value,
) -> Result<KeyboardSkinSettings, String> {
    let object = patch
        .as_object()
        .ok_or_else(|| "keyboardSkin must be an object".to_string())?;
    if let Some(key) = object.keys().find(|key| {
        !matches!(
            key.as_str(),
            "preset"
                | "custom"
                | "casePreset"
                | "whiteKeyboard"
                | "keyOverrides"
                | "keycapHeight"
        )
    }) {
        return Err(format!("Unknown keyboardSkin field: {key}"));
    }
    let mut skin = base.clone();
    if let Some(preset) = object.get("preset") {
        let raw = preset
            .as_str()
            .ok_or_else(|| "keyboardSkin.preset must be a string".to_string())?;
        skin.preset = match raw.trim().to_ascii_lowercase().as_str() {
            "auto" => "auto".to_string(),
            "mechanical" => "mechanical".to_string(),
            "macbookblack" => "macbookBlack".to_string(),
            "macbookwhite" => "macbookWhite".to_string(),
            "custom" => "custom".to_string(),
            _ => return Err(format!("Unknown keyboardSkin preset: {raw}")),
        };
    }
    if let Some(case_preset) = object.get("casePreset") {
        let raw = case_preset
            .as_str()
            .ok_or_else(|| "keyboardSkin.casePreset must be a string".to_string())?;
        let normalized = normalize_case_preset(raw);
        if normalized == "follow" && raw.trim().to_ascii_lowercase() != "follow" {
            return Err(format!("Unknown keyboardSkin casePreset: {raw}"));
        }
        skin.case_preset = normalized;
    }
    if let Some(white) = object.get("whiteKeyboard") {
        skin.white_keyboard = white
            .as_bool()
            .ok_or_else(|| "keyboardSkin.whiteKeyboard must be a boolean".to_string())?;
    }
    if let Some(height) = object.get("keycapHeight") {
        let raw = height
            .as_f64()
            .ok_or_else(|| "keyboardSkin.keycapHeight must be a number".to_string())?;
        skin.keycap_height = normalize_keycap_height(raw);
    }
    if let Some(overrides) = object.get("keyOverrides") {
        if overrides.is_null() {
            skin.key_overrides.clear();
        } else {
            let fields = overrides
                .as_object()
                .ok_or_else(|| "keyboardSkin.keyOverrides must be an object or null".to_string())?;
            let mut next = skin.key_overrides.clone();
            for (key, value) in fields {
                let id = normalize_key_id(key)
                    .ok_or_else(|| format!("Invalid keyboardSkin.keyOverrides id: {key}"))?;
                if value.is_null() {
                    next.remove(&id);
                    continue;
                }
                let raw = value.as_str().ok_or_else(|| {
                    format!("keyboardSkin.keyOverrides.{key} must be a string or null")
                })?;
                let hex = parse_skin_hex(raw)
                    .ok_or_else(|| format!("Invalid keyboardSkin.keyOverrides.{key}: {raw}"))?;
                next.insert(id, hex);
            }
            if next.len() > MAX_KEY_OVERRIDES {
                return Err("Too many keyboardSkin.keyOverrides entries".to_string());
            }
            skin.key_overrides = next;
        }
    }
    if let Some(custom) = object.get("custom") {
        let fields = custom
            .as_object()
            .ok_or_else(|| "keyboardSkin.custom must be an object".to_string())?;
        for (key, value) in fields {
            if key == "bezel" {
                if value.is_null() {
                    skin.custom.bezel = None;
                    continue;
                }
                let raw = value
                    .as_str()
                    .ok_or_else(|| "keyboardSkin.custom.bezel must be a string or null".to_string())?;
                skin.custom.bezel = Some(
                    parse_skin_hex(raw)
                        .ok_or_else(|| format!("Invalid keyboardSkin.custom.bezel: {raw}"))?,
                );
                continue;
            }
            let raw = value
                .as_str()
                .ok_or_else(|| format!("keyboardSkin.custom.{key} must be a string"))?;
            let hex = parse_skin_hex(raw)
                .ok_or_else(|| format!("Invalid keyboardSkin.custom.{key}: {raw}"))?;
            match key.as_str() {
                "keycap" => skin.custom.keycap = hex,
                "modifier" => skin.custom.modifier = hex,
                "accent" => skin.custom.accent = hex,
                "legend" => skin.custom.legend = hex,
                "plate" => skin.custom.plate = hex,
                "shell" => skin.custom.shell = hex,
                _ => return Err(format!("Unknown keyboardSkin.custom field: {key}")),
            }
        }
    }
    Ok(normalize_keyboard_skin(skin))
}

pub fn normalize_keyboard_skin(mut skin: KeyboardSkinSettings) -> KeyboardSkinSettings {
    skin.preset = match skin.preset.trim().to_ascii_lowercase().as_str() {
        "mechanical" => "mechanical".to_string(),
        "macbookblack" => "macbookBlack".to_string(),
        "macbookwhite" => "macbookWhite".to_string(),
        "custom" => "custom".to_string(),
        _ => "auto".to_string(),
    };
    let defaults = KeyboardSkinCustom::default();
    skin.custom.keycap = normalize_skin_hex(&skin.custom.keycap, &defaults.keycap);
    skin.custom.modifier = normalize_skin_hex(&skin.custom.modifier, &defaults.modifier);
    skin.custom.accent = normalize_skin_hex(&skin.custom.accent, &defaults.accent);
    skin.custom.legend = normalize_skin_hex(&skin.custom.legend, &defaults.legend);
    skin.custom.plate = normalize_skin_hex(&skin.custom.plate, &defaults.plate);
    skin.custom.shell = normalize_skin_hex(&skin.custom.shell, &defaults.shell);
    skin.custom.bezel = skin
        .custom
        .bezel
        .as_deref()
        .and_then(parse_skin_hex);
    skin.case_preset = normalize_case_preset(&skin.case_preset);
    skin.key_overrides = normalize_key_overrides(std::mem::take(&mut skin.key_overrides));
    skin.keycap_height = normalize_keycap_height(skin.keycap_height);
    skin
}

fn keyboard_skin_from_value(value: Option<&serde_json::Value>) -> KeyboardSkinSettings {
    let mut skin = KeyboardSkinSettings::default();
    if let Some(object) = value.and_then(|raw| raw.as_object()) {
        if let Some(preset) = object.get("preset").and_then(|raw| raw.as_str()) {
            skin.preset = preset.to_string();
        }
        if let Some(case_preset) = object.get("casePreset").and_then(|raw| raw.as_str()) {
            skin.case_preset = case_preset.to_string();
        }
        if let Some(white) = object.get("whiteKeyboard").and_then(|raw| raw.as_bool()) {
            skin.white_keyboard = white;
        }
        if let Some(height) = object.get("keycapHeight").and_then(|raw| raw.as_f64()) {
            skin.keycap_height = height;
        }
        if let Some(overrides) = object.get("keyOverrides").and_then(|raw| raw.as_object()) {
            let mut map = BTreeMap::new();
            for (key, value) in overrides {
                if let Some(raw) = value.as_str() {
                    map.insert(key.clone(), raw.to_string());
                }
            }
            skin.key_overrides = map;
        }
        if let Some(custom) = object.get("custom").and_then(|raw| raw.as_object()) {
            let defaults = KeyboardSkinCustom::default();
            let read = |key: &str, fallback: &str| {
                custom
                    .get(key)
                    .and_then(|raw| raw.as_str())
                    .and_then(parse_skin_hex)
                    .unwrap_or_else(|| fallback.to_string())
            };
            skin.custom = KeyboardSkinCustom {
                keycap: read("keycap", &defaults.keycap),
                modifier: read("modifier", &defaults.modifier),
                accent: read("accent", &defaults.accent),
                legend: read("legend", &defaults.legend),
                plate: read("plate", &defaults.plate),
                shell: read("shell", &defaults.shell),
                bezel: custom
                    .get("bezel")
                    .and_then(|raw| raw.as_str())
                    .and_then(parse_skin_hex),
            };
        }
    }
    normalize_keyboard_skin(skin)
}

fn deserialize_keyboard_skin<'de, D>(deserializer: D) -> Result<KeyboardSkinSettings, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(keyboard_skin_from_value(value.as_ref()))
}

fn deserialize_keyboard_skins<'de, D>(
    deserializer: D,
) -> Result<KeyboardSkinLibrary, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    let mut layouts = BTreeMap::new();
    if let Some(object) = value.as_ref().and_then(|raw| raw.as_object()) {
        for (key, raw) in object {
            // Read each layout entry and each skin leniently so one malformed
            // name/id cannot discard a whole saved library.
            let Some(store) = raw.as_object() else {
                continue;
            };
            let active_id = store
                .get("activeId")
                .and_then(|value| value.as_str())
                .unwrap_or("")
                .to_string();
            let mut skins = Vec::new();
            if let Some(items) = store.get("skins").and_then(|value| value.as_array()) {
                for item in items {
                    let Some(item) = item.as_object() else {
                        continue;
                    };
                    let id = item
                        .get("id")
                        .and_then(|value| value.as_str())
                        .unwrap_or("")
                        .to_string();
                    let name = item
                        .get("name")
                        .and_then(|value| value.as_str())
                        .unwrap_or("")
                        .to_string();
                    skins.push(NamedKeyboardSkin {
                        id,
                        name,
                        skin: keyboard_skin_from_value(item.get("skin")),
                    });
                }
            }
            layouts.insert(key.clone(), LayoutKeyboardSkins { active_id, skins });
        }
    }
    Ok(normalize_keyboard_skins(KeyboardSkinLibrary(layouts)))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CatNameTagEntry {
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub name: String,
    #[serde(default = "default_name_tag_material")]
    pub material: String,
}

pub fn normalize_cat_name_tags(
    raw: BTreeMap<String, CatNameTagEntry>,
) -> BTreeMap<String, CatNameTagEntry> {
    let mut out = BTreeMap::new();
    for (k, v) in raw {
        if out.len() >= 128 {
            break;
        }
        let id = k.trim().to_string();
        if id.is_empty() || id == "dafeiyu" {
            continue;
        }
        out.insert(
            id,
            CatNameTagEntry {
                hidden: v.hidden,
                name: normalize_name_tag_text(&v.name),
                material: normalize_name_tag_material(&v.material),
            },
        );
    }
    out
}

pub fn default_headphone_mode() -> String {
    "off".to_string()
}

pub fn normalize_headphone_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "auto" => "auto".to_string(),
        "on" => "on".to_string(),
        _ => "off".to_string(),
    }
}

pub fn default_tablet_mode() -> String {
    "auto".to_string()
}

pub fn normalize_tablet_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "mouse" => "mouse".to_string(),
        "tablet" => "tablet".to_string(),
        _ => "auto".to_string(),
    }
}

pub fn default_gamepad_mode() -> String {
    "auto".to_string()
}

pub fn normalize_gamepad_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "off" => "off".to_string(),
        "on" => "on".to_string(),
        _ => "auto".to_string(),
    }
}

pub fn default_eye_gaze_mode() -> String {
    "screen".to_string()
}

pub fn normalize_eye_gaze_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "window" => "window".to_string(),
        _ => "screen".to_string(),
    }
}

pub fn default_fps_cap() -> u16 {
    0
}

pub fn normalize_fps_cap(raw: u16) -> u16 {
    match raw {
        30 => 30,
        60 => 60,
        _ => 0,
    }
}

pub fn default_language() -> String {
    "auto".to_string()
}

pub fn default_treat_flavor() -> String {
    "tuna".to_string()
}

pub fn normalize_treat_flavor(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "chicken" => "chicken".to_string(),
        "salmon" => "salmon".to_string(),
        "bonito" => "bonito".to_string(),
        _ => "tuna".to_string(),
    }
}

pub fn normalize_language(raw: &str) -> String {
    crate::i18n::normalize_language_setting(raw)
}

pub fn default_keyboard_layout() -> String {
    if cfg!(feature = "layout-108") {
        "108".to_string()
    } else if cfg!(target_os = "macos") {
        "macbook".to_string()
    } else {
        "65".to_string()
    }
}

/// Built-in layout ids. Kept as data so preset lookups never branch per preset.
pub const BUILTIN_KEYBOARD_LAYOUTS: [&str; 4] = ["65", "98", "108", "macbook"];

pub fn is_builtin_keyboard_layout_id(raw: &str) -> bool {
    BUILTIN_KEYBOARD_LAYOUTS.contains(&raw)
}

pub fn is_custom_keyboard_layout_id(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    bytes.len() == 10
        && bytes.starts_with(b"u_")
        && bytes[2..]
            .iter()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}

pub fn normalize_keyboard_layout(raw: &str) -> String {
    let trimmed = raw.trim();
    if is_builtin_keyboard_layout_id(trimmed) || is_custom_keyboard_layout_id(trimmed) {
        trimmed.to_string()
    } else {
        "65".to_string()
    }
}

pub fn default_keyboard_orientation() -> String {
    "cat".to_string()
}

pub fn normalize_keyboard_orientation(raw: &str) -> String {
    if raw.trim() == "viewer" {
        "viewer".to_string()
    } else {
        "cat".to_string()
    }
}

pub fn default_tail_key_mode() -> String {
    "smart".to_string()
}

pub fn normalize_tail_key_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "custom" => "custom".to_string(),
        "edge" => "edge".to_string(),
        "off" => "off".to_string(),
        _ => "smart".to_string(),
    }
}

pub fn default_tail_key_ids() -> Vec<String> {
    vec![
        "enter".to_string(),
        "space".to_string(),
        "bs".to_string(),
        "esc".to_string(),
    ]
}

pub fn normalize_tail_key_ids(raw: &[String]) -> Vec<String> {
    let mut out = Vec::with_capacity(raw.len().min(120));
    for item in raw {
        let clean: String = item
            .trim()
            .to_ascii_lowercase()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
            .take(24)
            .collect();
        if !clean.is_empty() && !out.contains(&clean) {
            out.push(clean);
            if out.len() >= 120 {
                break;
            }
        }
    }
    out
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub x: Option<i32>,
    pub y: Option<i32>,
    #[cfg(any(target_os = "macos", test))]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mac_origin_x: Option<f64>,
    #[cfg(any(target_os = "macos", test))]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mac_origin_y: Option<f64>,
    #[cfg(target_os = "macos")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_id: Option<String>,
    #[cfg(windows)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub windows_display_id: Option<String>,
    pub scale: f64,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    pub always_on_top: bool,
    #[serde(default)]
    pub yield_on_fullscreen: bool,
    pub click_through_locked: bool,
    pub show_key_bubbles: bool,
    pub sound_enabled: bool,
    #[serde(default)]
    pub idle_purr_enabled: bool,
    #[serde(default)]
    pub typing_sound_enabled: bool,
    #[serde(default = "default_sound_volume")]
    pub sound_volume: f64,
    #[serde(default)]
    pub sound_muted: bool,
    #[serde(default = "default_expression_hotkeys")]
    pub expression_hotkeys: bool,
    #[serde(default = "default_pause_hotkey")]
    pub pause_hotkey: String,
    #[serde(default = "default_autostart")]
    pub autostart: bool,
    #[serde(default)]
    pub autostart_admin: bool,
    #[serde(default = "default_cat_breed")]
    pub cat_breed: String,
    #[serde(default = "default_lao_wu_handover")]
    pub lao_wu_handover: bool,
    #[serde(default = "default_mcp_enabled")]
    pub mcp_enabled: bool,
    #[serde(default = "default_mcp_port")]
    pub mcp_port: u16,
    #[serde(default = "default_keyboard_layout")]
    pub keyboard_layout: String,
    #[serde(default)]
    pub trackpad_enabled: bool,
    #[serde(default, deserialize_with = "deserialize_keyboard_skins")]
    pub keyboard_skins: KeyboardSkinLibrary,
    #[serde(default = "default_keyboard_orientation")]
    pub keyboard_orientation: String,
    #[serde(default = "default_privacy_password_guard")]
    pub privacy_password_guard: bool,
    #[serde(default = "default_tail_key_mode")]
    pub tail_key_mode: String,
    #[serde(default = "default_tail_key_ids")]
    pub tail_key_ids: Vec<String>,
    #[serde(default = "default_obs_enabled")]
    pub obs_enabled: bool,
    #[serde(default = "default_obs_port")]
    pub obs_port: u16,
    #[serde(default = "default_obs_hide_pet")]
    pub obs_hide_pet: bool,
    #[serde(default)]
    pub live_capture_enabled: bool,
    #[serde(default = "default_live_chroma_color")]
    pub live_chroma_color: String,
    #[serde(default)]
    pub live_hide_pet: bool,
    #[serde(default = "default_render_mode")]
    pub render_mode: String,
    #[serde(default = "default_collar_color")]
    pub collar_color: String,
    #[serde(default)]
    pub cat_name_tags: BTreeMap<String, CatNameTagEntry>,
    #[serde(default = "default_headphone_mode")]
    pub headphone_mode: String,
    #[serde(default = "default_tablet_mode")]
    pub tablet_mode: String,
    #[serde(default = "default_gamepad_mode")]
    pub gamepad_mode: String,
    #[serde(default = "default_eye_gaze_mode")]
    pub eye_gaze_mode: String,
    #[serde(default = "default_fps_cap")]
    pub fps_cap: u16,
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default = "default_treat_flavor")]
    pub treat_flavor: String,
    #[serde(default)]
    pub treat_fed_count: u32,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            x: None,
            y: None,
            #[cfg(any(target_os = "macos", test))]
            mac_origin_x: None,
            #[cfg(any(target_os = "macos", test))]
            mac_origin_y: None,
            #[cfg(target_os = "macos")]
            display_id: None,
            #[cfg(windows)]
            windows_display_id: None,
            scale: 1.0,
            opacity: default_opacity(),
            always_on_top: true,
            yield_on_fullscreen: false,
            click_through_locked: false,
            show_key_bubbles: true,
            sound_enabled: true,
            idle_purr_enabled: false,
            typing_sound_enabled: false,
            sound_volume: default_sound_volume(),
            sound_muted: false,
            expression_hotkeys: default_expression_hotkeys(),
            pause_hotkey: default_pause_hotkey(),
            autostart: default_autostart(),
            autostart_admin: false,
            cat_breed: default_cat_breed(),
            lao_wu_handover: default_lao_wu_handover(),
            mcp_enabled: default_mcp_enabled(),
            mcp_port: default_mcp_port(),
            keyboard_layout: default_keyboard_layout(),
            trackpad_enabled: false,
            keyboard_skins: KeyboardSkinLibrary::default(),
            keyboard_orientation: default_keyboard_orientation(),
            privacy_password_guard: default_privacy_password_guard(),
            tail_key_mode: default_tail_key_mode(),
            tail_key_ids: default_tail_key_ids(),
            obs_enabled: default_obs_enabled(),
            obs_port: default_obs_port(),
            obs_hide_pet: default_obs_hide_pet(),
            live_capture_enabled: false,
            live_chroma_color: default_live_chroma_color(),
            live_hide_pet: false,
            render_mode: default_render_mode(),
            collar_color: default_collar_color(),
            cat_name_tags: BTreeMap::new(),
            headphone_mode: default_headphone_mode(),
            tablet_mode: default_tablet_mode(),
            gamepad_mode: default_gamepad_mode(),
            eye_gaze_mode: default_eye_gaze_mode(),
            fps_cap: default_fps_cap(),
            language: default_language(),
            treat_flavor: default_treat_flavor(),
            treat_fed_count: 0,
        }
    }
}

pub fn app_data_dir() -> PathBuf {
    #[cfg(windows)]
    {
        let base = std::env::var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        base.join("kuro-cat-pet")
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        home.join("Library")
            .join("Application Support")
            .join("kuro-cat-pet")
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let home = std::env::var("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        home.join(".config").join("kuro-cat-pet")
    }
}

pub fn config_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

fn reconcile_stale_custom_layout(parsed: &mut AppSettings, readable_ids: Option<Vec<String>>) {
    let Some(ids) = readable_ids else {
        return;
    };
    if is_custom_keyboard_layout_id(&parsed.keyboard_layout)
        && !ids.iter().any(|id| id == &parsed.keyboard_layout)
    {
        parsed.keyboard_layout = "65".to_string();
    }
}

pub fn load_settings() -> AppSettings {
    let path = config_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<AppSettings>(&content) {
            #[cfg(any(target_os = "macos", test))]
            {
                if parsed.mac_origin_x.is_some_and(|v| !v.is_finite()) {
                    parsed.mac_origin_x = None;
                }
                if parsed.mac_origin_y.is_some_and(|v| !v.is_finite()) {
                    parsed.mac_origin_y = None;
                }
            }
            parsed.scale = parsed.scale.clamp(0.20, 1.50);
            parsed.opacity = normalize_opacity(parsed.opacity);
            parsed.sound_volume = normalize_sound_volume(parsed.sound_volume);
            parsed.keyboard_layout = normalize_keyboard_layout(&parsed.keyboard_layout);
            parsed.keyboard_skins = normalize_keyboard_skins(parsed.keyboard_skins);
            // Heal a stale custom layout selection left by a partial deletion.
            // The saved skin library is intentionally kept: a restored or
            // re-added layout must recover its skins, and an unused entry is
            // harmless. Missing/unreadable layout files are never treated as
            // proof that the layout is gone.
            if is_custom_keyboard_layout_id(&parsed.keyboard_layout)
                && crate::layouts::custom_layouts_enabled()
            {
                reconcile_stale_custom_layout(
                    &mut parsed,
                    crate::layouts::layout_ids_if_readable(),
                );
            }
            parsed.tail_key_mode = normalize_tail_key_mode(&parsed.tail_key_mode);
            parsed.tail_key_ids = normalize_tail_key_ids(&parsed.tail_key_ids);
            parsed.render_mode = normalize_render_mode(&parsed.render_mode);
            parsed.live_chroma_color = normalize_live_chroma_color(&parsed.live_chroma_color);
            parsed.collar_color = normalize_collar_color(&parsed.collar_color);
            parsed.cat_name_tags = normalize_cat_name_tags(parsed.cat_name_tags);
            parsed.headphone_mode = normalize_headphone_mode(&parsed.headphone_mode);
            parsed.tablet_mode = normalize_tablet_mode(&parsed.tablet_mode);
            parsed.gamepad_mode = normalize_gamepad_mode(&parsed.gamepad_mode);
            parsed.eye_gaze_mode = normalize_eye_gaze_mode(&parsed.eye_gaze_mode);
            parsed.fps_cap = normalize_fps_cap(parsed.fps_cap);
            parsed.language = normalize_language(&parsed.language);
            parsed.pause_hotkey = normalize_pause_hotkey(&parsed.pause_hotkey);
            parsed.treat_flavor = normalize_treat_flavor(&parsed.treat_flavor);
            return parsed;
        }
    }
    AppSettings::default()
}

pub fn save_settings(settings: &AppSettings) {
    let _ = try_save_settings(settings);
}

static SETTINGS_IO_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Serializes read-modify-write cycles that touch settings.json across the
/// desktop app state and the in-process MCP server.
pub fn settings_io_lock() -> std::sync::MutexGuard<'static, ()> {
    SETTINGS_IO_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn try_save_settings(settings: &AppSettings) -> std::io::Result<()> {
    static NEXT_WRITE: AtomicUsize = AtomicUsize::new(0);
    let path = config_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(std::io::Error::other)?;
    let write_id = NEXT_WRITE.fetch_add(1, Ordering::Relaxed);
    let temporary_path = path.with_extension(format!("json.{}.{write_id}.tmp", std::process::id()));
    let result = fs::write(&temporary_path, json).and_then(|()| fs::rename(&temporary_path, path));
    if result.is_err() {
        let _ = fs::remove_file(temporary_path);
    }
    result
}

#[cfg(windows)]
pub fn set_windows_autostart(enabled: bool) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    let subkey = to_wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let value_name = to_wide("KuroCat");
    let legacy_value_name = to_wide("KuroCatPet");

    unsafe {
        let mut hkey: HKEY = std::ptr::null_mut();
        let status = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        );
        if status != 0 {
            return Err(format!("RegOpenKeyExW failed with code {}", status));
        }

        // Clean up legacy autostart key so users upgrading from <=v4.2 never run two copies
        let _ = RegDeleteValueW(hkey, legacy_value_name.as_ptr());

        let result = if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| e.to_string())?
                .to_string_lossy()
                .to_string();
            let quoted = format!("\"{}\"", exe);
            let data = to_wide(&quoted);
            let byte_len = (data.len() * std::mem::size_of::<u16>()) as u32;
            let st = RegSetValueExW(
                hkey,
                value_name.as_ptr(),
                0,
                REG_SZ,
                data.as_ptr() as *const u8,
                byte_len,
            );
            if st == 0 {
                Ok(())
            } else {
                Err(format!("RegSetValueExW failed with code {}", st))
            }
        } else {
            let _ = RegDeleteValueW(hkey, value_name.as_ptr());
            Ok(())
        };

        RegCloseKey(hkey);
        result
    }
}

#[cfg(target_os = "macos")]
pub fn set_windows_autostart(enabled: bool) -> Result<(), String> {
    let home = std::env::var("HOME").map_err(|e| e.to_string())?;
    let agents_dir = PathBuf::from(home).join("Library").join("LaunchAgents");
    let plist_path = agents_dir.join("com.kurocat.pet.plist");

    if enabled {
        fs::create_dir_all(&agents_dir).map_err(|e| e.to_string())?;
        let exe = std::env::current_exe()
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .to_string();
        let plist = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.kurocat.pet</string>
    <key>ProgramArguments</key>
    <array>
        <string>{}</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
</dict>
</plist>
"#,
            exe
        );
        fs::write(plist_path, plist).map_err(|e| e.to_string())
    } else {
        if plist_path.exists() {
            let _ = fs::remove_file(plist_path);
        }
        Ok(())
    }
}

#[cfg(all(not(windows), not(target_os = "macos")))]
pub fn set_windows_autostart(enabled: bool) -> Result<(), String> {
    let config_root = std::env::var("XDG_CONFIG_HOME")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
            PathBuf::from(home).join(".config")
        });
    let autostart_dir = config_root.join("autostart");
    let desktop_path = autostart_dir.join("kurocat.desktop");

    if enabled {
        fs::create_dir_all(&autostart_dir).map_err(|e| e.to_string())?;
        let exe = std::env::current_exe()
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .to_string();
        let entry = format!(
            "[Desktop Entry]\n\
             Type=Application\n\
             Name=KuroCat\n\
             Comment=Minimalist desktop cat typing & mouse companion\n\
             Exec=\"{exe}\"\n\
             Icon=KuroCat\n\
             Terminal=false\n\
             X-GNOME-Autostart-enabled=true\n",
            exe = exe.replace('"', "\\\"")
        );
        fs::write(desktop_path, entry).map_err(|e| e.to_string())
    } else {
        if desktop_path.exists() {
            let _ = fs::remove_file(desktop_path);
        }
        Ok(())
    }
}

#[cfg(windows)]
pub fn create_desktop_shortcut() -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let work_dir = exe_path
        .parent()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();

    let script = format!(
        "$desktop = [Environment]::GetFolderPath('Desktop'); \
         $lnk = Join-Path $desktop 'KuroCat.lnk'; \
         $ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut($lnk); \
         $s.TargetPath = '{exe}'; \
         $s.WorkingDirectory = '{wd}'; \
         $s.IconLocation = '{exe},0'; \
         $s.Description = 'KuroCat Desktop Companion'; \
         $s.Save(); \
         Write-Output $lnk",
        exe = exe_str,
        wd = work_dir,
    );

    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Failed to invoke PowerShell: {}", e))?;

    if output.status.success() {
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(path)
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if err.is_empty() {
            "Failed to create desktop shortcut".to_string()
        } else {
            err
        })
    }
}

#[cfg(not(windows))]
pub fn create_desktop_shortcut() -> Result<String, String> {
    Ok("Desktop shortcut is managed via Applications on this OS".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tail_key_mode_normalizes_safely() {
        assert_eq!(normalize_tail_key_mode("smart"), "smart");
        assert_eq!(normalize_tail_key_mode(" CUSTOM "), "custom");
        assert_eq!(normalize_tail_key_mode("edge"), "edge");
        assert_eq!(normalize_tail_key_mode("OFF"), "off");
        assert_eq!(normalize_tail_key_mode("invalid"), "smart");
    }

    #[test]
    fn tail_key_ids_dedupes_and_sanitizes() {
        let raw = vec![
            "Enter".to_string(),
            " enter ".to_string(),
            "NP_0".to_string(),
            "bad-key!$".to_string(),
            "".to_string(),
        ];
        assert_eq!(
            normalize_tail_key_ids(&raw),
            vec!["enter".to_string(), "np_0".to_string(), "badkey".to_string()]
        );
    }

    #[test]
    fn legacy_settings_json_deserializes_with_tail_defaults() {
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert_eq!(parsed.tail_key_mode, "smart");
        assert_eq!(parsed.tail_key_ids, default_tail_key_ids());
        assert!(!parsed.typing_sound_enabled);
    }

    #[test]
    fn typing_sound_enabled_round_trips_camel_case() {
        let raw = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "typingSoundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(raw).expect("settings with typingSoundEnabled should parse");
        assert!(parsed.typing_sound_enabled);

        let serialized = serde_json::to_value(&parsed).expect("settings should serialize");
        assert_eq!(serialized.get("typingSoundEnabled").and_then(|v| v.as_bool()), Some(true));

        let round_tripped: AppSettings = serde_json::from_value(serialized).expect("round-trip should parse");
        assert!(round_tripped.typing_sound_enabled);
    }

    #[test]
    fn live_capture_defaults_normalize_and_round_trip() {
        // Legacy JSON missing liveCapture* fields deserializes with safe defaults
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert!(!parsed.live_capture_enabled);
        assert_eq!(parsed.live_chroma_color, "blue");
        assert!(!parsed.live_hide_pet);

        // Normalization accepts blue / green / magenta case-insensitively and defaults to blue
        assert_eq!(normalize_live_chroma_color("blue"), "blue");
        assert_eq!(normalize_live_chroma_color(" GREEN "), "green");
        assert_eq!(normalize_live_chroma_color("MaGeNtA"), "magenta");
        assert_eq!(normalize_live_chroma_color("red"), "blue");
        assert_eq!(normalize_live_chroma_color(""), "blue");

        // CamelCase round-trip
        let mut s = AppSettings::default();
        s.live_capture_enabled = true;
        s.live_chroma_color = normalize_live_chroma_color("MAGENTA");
        s.live_hide_pet = true;

        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(
            serialized.get("liveCaptureEnabled").and_then(|v| v.as_bool()),
            Some(true)
        );
        assert_eq!(
            serialized.get("liveChromaColor").and_then(|v| v.as_str()),
            Some("magenta")
        );
        assert_eq!(
            serialized.get("liveHidePet").and_then(|v| v.as_bool()),
            Some(true)
        );

        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert!(round_tripped.live_capture_enabled);
        assert_eq!(round_tripped.live_chroma_color, "magenta");
        assert!(round_tripped.live_hide_pet);
    }

    #[test]
    fn opacity_defaults_normalize_and_round_trip() {
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert!((parsed.opacity - 1.0).abs() < 1e-6);

        assert!((normalize_opacity(0.65) - 0.65).abs() < 1e-6);
        assert!((normalize_opacity(65.0) - 0.65).abs() < 1e-6);
        assert!((normalize_opacity(0.05) - 0.20).abs() < 1e-6);
        assert!((normalize_opacity(1.8) - 1.0).abs() < 1e-6);
        assert!((normalize_opacity(150.0) - 1.0).abs() < 1e-6);
        assert!((normalize_opacity(f64::NAN) - 1.0).abs() < 1e-6);

        let mut s = AppSettings::default();
        s.opacity = normalize_opacity(0.55);
        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(serialized.get("opacity").and_then(|v| v.as_f64()), Some(0.55));
        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert!((round_tripped.opacity - 0.55).abs() < 1e-6);
    }

    #[test]
    fn sound_volume_and_mute_defaults_normalize_and_round_trip() {
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert!((parsed.sound_volume - 1.0).abs() < 1e-6);
        assert!(!parsed.sound_muted);
        assert!(!parsed.idle_purr_enabled);

        assert!((normalize_sound_volume(0.0) - 0.0).abs() < 1e-6);
        assert!((normalize_sound_volume(0.65) - 0.65).abs() < 1e-6);
        assert!((normalize_sound_volume(65.0) - 0.65).abs() < 1e-6);
        assert!((normalize_sound_volume(-0.2) - 0.0).abs() < 1e-6);
        assert!((normalize_sound_volume(1.8) - 1.0).abs() < 1e-6);
        assert!((normalize_sound_volume(150.0) - 1.0).abs() < 1e-6);
        assert!((normalize_sound_volume(f64::NAN) - 1.0).abs() < 1e-6);

        let mut s = AppSettings::default();
        assert!(!s.idle_purr_enabled);
        s.idle_purr_enabled = true;
        s.sound_volume = normalize_sound_volume(0.42);
        s.sound_muted = true;
        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(serialized.get("idlePurrEnabled").and_then(|v| v.as_bool()), Some(true));
        assert_eq!(serialized.get("soundVolume").and_then(|v| v.as_f64()), Some(0.42));
        assert_eq!(serialized.get("soundMuted").and_then(|v| v.as_bool()), Some(true));
        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert!(round_tripped.idle_purr_enabled);
        assert!((round_tripped.sound_volume - 0.42).abs() < 1e-6);
        assert!(round_tripped.sound_muted);
    }

    #[test]
    fn layout_98_and_yield_on_fullscreen_round_trip() {
        assert_eq!(normalize_keyboard_layout("65"), "65");
        assert_eq!(normalize_keyboard_layout("98"), "98");
        assert_eq!(normalize_keyboard_layout(" 98 "), "98");
        assert_eq!(normalize_keyboard_layout("108"), "108");
        assert_eq!(normalize_keyboard_layout("unknown"), "65");

        let mut s = AppSettings::default();
        assert!(!s.yield_on_fullscreen);
        s.keyboard_layout = normalize_keyboard_layout("98");
        s.yield_on_fullscreen = true;
        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(
            serialized.get("keyboardLayout").and_then(|v| v.as_str()),
            Some("98")
        );
        assert_eq!(
            serialized.get("yieldOnFullscreen").and_then(|v| v.as_bool()),
            Some(true)
        );
        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert_eq!(round_tripped.keyboard_layout, "98");
        assert!(round_tripped.yield_on_fullscreen);
    }

    #[test]
    fn autostart_admin_defaults_false_and_round_trips() {
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": true
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert!(parsed.autostart);
        assert!(!parsed.autostart_admin);

        let mut s = AppSettings::default();
        assert!(s.autostart);
        assert!(!s.autostart_admin);
        // Existing user settings.json with explicit autostart=false must stay false across upgrades
        let existing_off = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed_off: AppSettings =
            serde_json::from_str(existing_off).expect("existing off json should parse");
        assert!(!parsed_off.autostart);
        s.autostart = true;
        s.autostart_admin = true;
        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(
            serialized.get("autostartAdmin").and_then(|v| v.as_bool()),
            Some(true)
        );
        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert!(round_tripped.autostart);
        assert!(round_tripped.autostart_admin);
    }

    #[test]
    fn treat_flavor_and_fed_count_defaults_and_round_trip() {
        assert_eq!(normalize_treat_flavor("tuna"), "tuna");
        assert_eq!(normalize_treat_flavor("CHICKEN"), "chicken");
        assert_eq!(normalize_treat_flavor(" salmon "), "salmon");
        assert_eq!(normalize_treat_flavor("bonito"), "bonito");
        assert_eq!(normalize_treat_flavor("invalid"), "tuna");

        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert_eq!(parsed.treat_flavor, "tuna");
        assert_eq!(parsed.treat_fed_count, 0);

        let mut s = AppSettings::default();
        s.treat_flavor = normalize_treat_flavor("salmon");
        s.treat_fed_count = 7;
        let serialized = serde_json::to_value(&s).expect("settings should serialize");
        assert_eq!(
            serialized.get("treatFlavor").and_then(|v| v.as_str()),
            Some("salmon")
        );
        assert_eq!(
            serialized.get("treatFedCount").and_then(|v| v.as_u64()),
            Some(7)
        );
        let round_tripped: AppSettings =
            serde_json::from_value(serialized).expect("round-trip should parse");
        assert_eq!(round_tripped.treat_flavor, "salmon");
        assert_eq!(round_tripped.treat_fed_count, 7);
    }

    #[test]
    fn lao_wu_handover_defaults_true_and_round_trips() {
        let fresh = AppSettings::default();
        assert!(fresh.lao_wu_handover);
        let mut legacy = serde_json::to_value(fresh).unwrap();
        legacy.as_object_mut().unwrap().remove("laoWuHandover");
        legacy["scale"] = serde_json::json!(0.8);
        for previous in [None, Some(false), Some(true)] {
            if let Some(previous) = previous {
                legacy["switchAnimation"] = serde_json::json!(previous);
            }
            let mut settings: AppSettings = serde_json::from_value(legacy.clone()).unwrap();
            assert!(settings.lao_wu_handover);
            for chosen in [false, true] {
                settings.lao_wu_handover = chosen;
                let saved = serde_json::to_value(&settings).unwrap();
                assert_eq!(saved["laoWuHandover"].as_bool(), Some(chosen));
                assert_eq!(
                    saved.get("switchAnimation").and_then(|v| v.as_bool()),
                    None
                );
                settings = serde_json::from_value(saved).unwrap();
                assert_eq!(settings.lao_wu_handover, chosen);
                assert_eq!(settings.scale, 0.8);
            }
        }
    }

    #[test]
    fn pause_hotkey_normalizes_parses_and_round_trips() {
        assert_eq!(default_pause_hotkey(), "Alt+Shift+P");
        assert_eq!(normalize_pause_hotkey("shift+alt+p"), "Alt+Shift+P");
        assert_eq!(normalize_pause_hotkey("ctrl + alt + KeyH"), "Ctrl+Alt+H");
        assert_eq!(normalize_pause_hotkey("f9"), "F9");
        assert_eq!(normalize_pause_hotkey("a"), "");
        assert_eq!(normalize_pause_hotkey("off"), "");
        assert_eq!(normalize_pause_hotkey(""), "");
        assert_eq!(parse_pause_hotkey_vk("Alt+Shift+P"), Some((false, true, true, 0x50)));
        assert_eq!(parse_pause_hotkey_vk("Ctrl+F9"), Some((true, false, false, 0x78)));
        assert_eq!(parse_pause_hotkey_vk(""), None);

        let mut s = AppSettings::default();
        assert_eq!(s.pause_hotkey, "Alt+Shift+P");
        s.pause_hotkey = normalize_pause_hotkey("ctrl+shift+k");
        let saved = serde_json::to_value(&s).unwrap();
        assert_eq!(saved["pauseHotkey"].as_str(), Some("Ctrl+Shift+K"));
        let back: AppSettings = serde_json::from_value(saved).unwrap();
        assert_eq!(back.pause_hotkey, "Ctrl+Shift+K");
    }

    #[test]
    fn eye_gaze_mode_defaults_screen_and_round_trips() {
        assert_eq!(default_eye_gaze_mode(), "screen");
        assert_eq!(normalize_eye_gaze_mode("window"), "window");
        assert_eq!(normalize_eye_gaze_mode(" WINDOW "), "window");
        assert_eq!(normalize_eye_gaze_mode("screen"), "screen");
        assert_eq!(normalize_eye_gaze_mode("unknown"), "screen");

        let mut s = AppSettings::default();
        assert_eq!(s.eye_gaze_mode, "screen");
        s.eye_gaze_mode = normalize_eye_gaze_mode("window");
        let saved = serde_json::to_value(&s).unwrap();
        assert_eq!(saved["eyeGazeMode"].as_str(), Some("window"));
        let back: AppSettings = serde_json::from_value(saved).unwrap();
        assert_eq!(back.eye_gaze_mode, "window");
    }

    #[test]
    fn default_keyboard_layout_uses_macbook_on_macos() {
        let expected = if cfg!(feature = "layout-108") {
            "108"
        } else if cfg!(target_os = "macos") {
            "macbook"
        } else {
            "65"
        };
        assert_eq!(default_keyboard_layout(), expected);
        assert_eq!(AppSettings::default().keyboard_layout, expected);
    }

    #[test]
    fn name_tag_normalizes_and_round_trips() {
        assert_eq!(default_collar_color(), "none");
        assert_eq!(default_name_tag_material(), "silver");
        assert_eq!(default_cat_tag_name("black"), "Kuro");
        assert_eq!(default_cat_tag_name("ragdoll"), "朵朵");
        assert_eq!(default_cat_tag_name("orange-tabby"), "大橘");
        assert_eq!(default_cat_tag_name("calico"), "花卷");
        assert_eq!(default_cat_tag_name("tuxedo"), "奥利奥");
        assert_eq!(default_cat_tag_name("siamese"), "煤球");
        assert_eq!(default_cat_tag_name("dafeiyu"), "");
        assert_eq!(default_cat_tag_name_for_locale("black", "en-US"), "Kuro");
        assert_eq!(default_cat_tag_name_for_locale("ragdoll", "en-US"), "Latte");
        assert_eq!(default_cat_tag_name_for_locale("orange-tabby", "en-US"), "Mango");
        assert_eq!(default_cat_tag_name_for_locale("calico", "en-US"), "Mochi");
        assert_eq!(default_cat_tag_name_for_locale("tuxedo", "ja-JP"), "Oreo");
        assert_eq!(default_cat_tag_name_for_locale("siamese", "de-DE"), "Mocha");
        assert_eq!(default_cat_tag_name_for_locale("ragdoll", "zh-TW"), "朵朵");
        assert_eq!(default_cat_tag_name_for_locale("dafeiyu", "en-US"), "");
        assert_eq!(normalize_name_tag_text("  小煤球  "), "小煤球");
        assert_eq!(normalize_name_tag_text("  Kuro   Cat  "), "Kuro Cat");
        assert_eq!(normalize_name_tag_text("一二三四五六七八九十"), "一二三四五六七八");
        assert_eq!(normalize_name_tag_material(" GOLD "), "gold");
        assert_eq!(normalize_name_tag_material("crimson"), "crimson");
        assert_eq!(normalize_name_tag_material("unknown"), "silver");

        let mut s = AppSettings::default();
        assert_eq!(s.collar_color, "none");
        assert!(s.cat_name_tags.is_empty());
        s.cat_name_tags.insert(
            "black".to_string(),
            CatNameTagEntry {
                hidden: true,
                name: normalize_name_tag_text(" Kuro "),
                material: normalize_name_tag_material("silver"),
            },
        );
        s.cat_name_tags.insert(
            "ragdoll".to_string(),
            CatNameTagEntry {
                hidden: false,
                name: normalize_name_tag_text(" 朵朵 "),
                material: normalize_name_tag_material("rose"),
            },
        );
        s.cat_name_tags.insert(
            "dafeiyu".to_string(),
            CatNameTagEntry {
                hidden: false,
                name: "ignored".to_string(),
                material: "gold".to_string(),
            },
        );
        s.cat_name_tags = normalize_cat_name_tags(s.cat_name_tags);
        assert!(!s.cat_name_tags.contains_key("dafeiyu"));
        let saved = serde_json::to_value(&s).unwrap();
        assert_eq!(saved["catNameTags"]["black"]["name"].as_str(), Some("Kuro"));
        assert_eq!(saved["catNameTags"]["ragdoll"]["material"].as_str(), Some("rose"));
        let back: AppSettings = serde_json::from_value(saved).unwrap();
        assert!(back.cat_name_tags["black"].hidden);
        let legacy: CatNameTagEntry = serde_json::from_str(r#"{"name":"Kuro"}"#).unwrap();
        assert!(!legacy.hidden);
        assert_eq!(back.cat_name_tags.get("black").unwrap().name, "Kuro");
        assert_eq!(back.cat_name_tags.get("ragdoll").unwrap().material, "rose");
    }

    #[test]
    fn keyboard_skin_defaults_tolerates_malformed_data_and_round_trips() {
        let legacy = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false
        }"#;
        let parsed: AppSettings = serde_json::from_str(legacy).expect("legacy json should parse");
        assert!(parsed.keyboard_skins.0.is_empty());
        let skin = parsed.keyboard_skins.active_skin("65");
        assert_eq!(skin.preset, "auto");
        assert_eq!(skin.custom.keycap, "#f8f8f5");
        assert_eq!(skin.case_preset, "follow");
        assert!(skin.key_overrides.is_empty());
        assert_eq!(skin.keycap_height, 1.0);

        let malformed = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false,
            "keyboardSkin": {"preset": "mechanical"},
            "keyboardSkins": "not-an-object"
        }"#;
        let parsed: AppSettings =
            serde_json::from_str(malformed).expect("malformed skin data must not reset settings");
        assert_eq!(parsed.scale, 1.0);
        assert!(parsed.keyboard_skins.0.is_empty());

        let partial = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false,
            "keyboardSkins": {
                "65": {
                    "activeId": "default",
                    "skins": [
                        {"id": "default", "name": "", "skin": {"preset": "CUSTOM", "custom": {"keycap": "ABCDEF", "legend": "bad"}}}
                    ]
                }
            }
        }"#;
        let parsed: AppSettings = serde_json::from_str(partial).expect("partial skin should parse");
        let skin = parsed.keyboard_skins.active_skin("65");
        assert_eq!(skin.preset, "custom");
        assert_eq!(skin.custom.keycap, "#abcdef");
        assert_eq!(skin.custom.legend, "#2c2f36");

        let rich = r##"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false,
            "keyboardSkins": {
                "65": {
                    "activeId": "default",
                    "skins": [
                        {"id": "default", "name": "", "skin": {
                            "casePreset": "silver",
                            "keycapHeight": 1.3,
                            "keyOverrides": {"w": "#ABCDEF", "bad id": "#112233"},
                            "custom": {"bezel": null}
                        }}
                    ]
                }
            }
        }"##;
        let parsed: AppSettings = serde_json::from_str(rich).expect("rich skin should parse");
        let skin = parsed.keyboard_skins.active_skin("65");
        assert_eq!(skin.case_preset, "silver");
        assert_eq!(skin.keycap_height, 1.3);
        assert_eq!(skin.key_overrides.get("w").map(String::as_str), Some("#abcdef"));
        assert_eq!(skin.key_overrides.len(), 1);
        assert_eq!(skin.custom.bezel, None);

        let saved = serde_json::to_value(&AppSettings::default()).unwrap();
        assert_eq!(
            saved["keyboardSkins"].as_object().map(|object| object.len()),
            Some(0)
        );
        assert!(saved.get("keyboardSkin").is_none());
    }

    #[test]
    fn keyboard_skin_library_ops_are_isolated_and_bounded() {
        let mut library = KeyboardSkinLibrary::default();
        // A layout with only the synthesized default must still accept a rename.
        apply_keyboard_skin_op(
            &mut library,
            "108",
            &KeyboardSkinOp::Rename {
                skin_id: "default".to_string(),
                name: "Named first".to_string(),
            },
        )
        .unwrap();
        assert_eq!(library.0["108"].skins[0].name, "Named first");

        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Patch {
                skin_id: "default".to_string(),
                patch: serde_json::json!({"preset": "mechanical"}),
            },
        )
        .unwrap();
        assert_eq!(library.active_skin("65").preset, "mechanical");
        assert_eq!(library.active_skin("98").preset, "auto");

        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Create {
                name: "  Night  ".to_string(),
                source_skin_id: Some("default".to_string()),
            },
        )
        .unwrap();
        let store = library.0.get("65").unwrap();
        assert_eq!(store.skins.len(), 2);
        let created_id = store.active_id.clone();
        let created = store
            .skins
            .iter()
            .find(|entry| entry.id == created_id)
            .unwrap();
        assert_eq!(created.name, "Night");
        assert_eq!(created.skin.preset, "mechanical");

        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Rename {
                skin_id: created_id.clone(),
                name: "Midnight".to_string(),
            },
        )
        .unwrap();
        assert_eq!(library.0["65"].skins[1].name, "Midnight");

        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Select {
                skin_id: "default".to_string(),
            },
        )
        .unwrap();
        assert_eq!(library.0["65"].active_id, "default");

        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Delete {
                skin_id: created_id.clone(),
            },
        )
        .unwrap();
        assert_eq!(library.0["65"].skins.len(), 1);
        assert!(apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Delete {
                skin_id: "default".to_string(),
            },
        )
        .is_err());
        assert!(apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Create {
                name: "Broken source".to_string(),
                source_skin_id: Some("missing".to_string()),
            },
        )
        .is_err());

        for index in 0..(MAX_KEYBOARD_SKINS_PER_LAYOUT - 1) {
            apply_keyboard_skin_op(
                &mut library,
                "98",
                &KeyboardSkinOp::Create {
                    name: format!("Skin {index}"),
                    source_skin_id: None,
                },
            )
            .unwrap();
        }
        assert!(apply_keyboard_skin_op(
            &mut library,
            "98",
            &KeyboardSkinOp::Create {
                name: "Overflow".to_string(),
                source_skin_id: None,
            },
        )
        .is_err());
    }

    #[test]
    fn keyboard_skin_library_drops_bad_entries_and_falls_back() {
        let raw = KeyboardSkinLibrary(
            [
                (
                    "not-a-layout".to_string(),
                    LayoutKeyboardSkins::default_entry(),
                ),
                (
                    "u_ab12cd34".to_string(),
                    LayoutKeyboardSkins {
                        active_id: "missing".to_string(),
                        skins: vec![
                            NamedKeyboardSkin {
                                id: "dup".to_string(),
                                name: "One".to_string(),
                                skin: KeyboardSkinSettings::default(),
                            },
                            NamedKeyboardSkin {
                                id: "dup".to_string(),
                                name: "Two".to_string(),
                                skin: KeyboardSkinSettings::default(),
                            },
                            NamedKeyboardSkin {
                                id: "bad id".to_string(),
                                name: "Bad".to_string(),
                                skin: KeyboardSkinSettings::default(),
                            },
                        ],
                    },
                ),
                (
                    "65".to_string(),
                    LayoutKeyboardSkins {
                        active_id: String::new(),
                        skins: Vec::new(),
                    },
                ),
            ]
            .into_iter()
            .collect(),
        );
        let normalized = normalize_keyboard_skins(raw);
        assert!(!normalized.0.contains_key("not-a-layout"));
        assert!(!normalized.0.contains_key("65"));
        let custom = &normalized.0["u_ab12cd34"];
        assert_eq!(custom.skins.len(), 1);
        assert_eq!(custom.skins[0].id, "dup");
        assert_eq!(custom.skins[0].name, "One");
        assert_eq!(custom.active_id, "dup");
    }

    #[test]
    fn keyboard_skin_partial_merge_preserves_other_fields() {
        let base = KeyboardSkinSettings {
            preset: "custom".to_string(),
            custom: KeyboardSkinCustom {
                keycap: "#112233".to_string(),
                modifier: "#223344".to_string(),
                accent: "#334455".to_string(),
                legend: "#445566".to_string(),
                plate: "#556677".to_string(),
                shell: "#667788".to_string(),
                bezel: None,
            },
            case_preset: "follow".to_string(),
            white_keyboard: false,
            key_overrides: BTreeMap::new(),
            keycap_height: 1.0,
        };

        let preset_only =
            merge_keyboard_skin(&base, &serde_json::json!({"preset": "mechanical"})).unwrap();
        assert_eq!(preset_only.preset, "mechanical");
        assert_eq!(preset_only.custom.keycap, "#112233");
        assert_eq!(preset_only.custom.shell, "#667788");

        let white =
            merge_keyboard_skin(&base, &serde_json::json!({"whiteKeyboard": true})).unwrap();
        assert!(white.white_keyboard);
        assert_eq!(white.preset, "custom");

        let one_colour = merge_keyboard_skin(
            &base,
            &serde_json::json!({"custom": {"keycap": "#ABCDEF"}}),
        )
        .unwrap();
        assert_eq!(one_colour.preset, "custom");
        assert_eq!(one_colour.custom.keycap, "#abcdef");
        assert_eq!(one_colour.custom.legend, "#445566");

        assert!(merge_keyboard_skin(&base, &serde_json::json!({"preset": "bogus"})).is_err());
        assert!(merge_keyboard_skin(&base, &serde_json::json!({"whiteKeyboard": "yes"})).is_err());
        assert!(merge_keyboard_skin(&base, &serde_json::json!({"custom": {"keycap": "no"}})).is_err());
        assert!(merge_keyboard_skin(&base, &serde_json::json!({"custom": {"keyCap": "#112233"}})).is_err());
        assert!(merge_keyboard_skin(&base, &serde_json::json!({"Preset": "custom"})).is_err());
        assert!(merge_keyboard_skin(&base, &serde_json::json!("nope")).is_err());
    }

    #[test]
    fn keyboard_skin_case_overrides_height_and_clears() {
        let mut base = KeyboardSkinSettings::default();
        base.key_overrides.insert("w".to_string(), "#111111".to_string());
        let merged = merge_keyboard_skin(
            &base,
            &serde_json::json!({
                "casePreset": "silver",
                "keycapHeight": 1.4,
                "keyOverrides": {"a": "#ABCDEF", "w": null},
                "custom": {"bezel": "#123456"}
            }),
        )
        .unwrap();
        assert_eq!(merged.case_preset, "silver");
        assert_eq!(merged.keycap_height, 1.4);
        assert_eq!(merged.key_overrides.get("a").map(String::as_str), Some("#abcdef"));
        assert!(!merged.key_overrides.contains_key("w"));
        assert_eq!(merged.custom.bezel.as_deref(), Some("#123456"));

        assert!(merge_keyboard_skin(&merged, &serde_json::json!({"keyOverrides": null}))
            .unwrap()
            .key_overrides
            .is_empty());
        assert_eq!(
            merge_keyboard_skin(&merged, &serde_json::json!({"custom": {"bezel": null}}))
                .unwrap()
                .custom
                .bezel,
            None
        );
        assert_eq!(
            merge_keyboard_skin(&merged, &serde_json::json!({"keycapHeight": 9}))
                .unwrap()
                .keycap_height,
            1.6
        );
        assert!(merge_keyboard_skin(&merged, &serde_json::json!({"casePreset": "bogus"})).is_err());
        assert!(
            merge_keyboard_skin(&merged, &serde_json::json!({"keyOverrides": {"bad id": "#111111"}}))
                .is_err()
        );
        assert!(
            merge_keyboard_skin(&merged, &serde_json::json!({"keyOverrides": {"a": "no"}})).is_err()
        );

        let mut full = KeyboardSkinSettings::default();
        for i in 0..MAX_KEY_OVERRIDES {
            full.key_overrides
                .insert(format!("k{i}"), "#111111".to_string());
        }
        let replaced = merge_keyboard_skin(
            &full,
            &serde_json::json!({"keyOverrides": {"k0": "#222222"}}),
        )
        .unwrap();
        assert_eq!(replaced.key_overrides.get("k0").map(String::as_str), Some("#222222"));
        assert_eq!(replaced.key_overrides.len(), MAX_KEY_OVERRIDES);
        let swapped = merge_keyboard_skin(
            &full,
            &serde_json::json!({"keyOverrides": {"extra": "#333333", "k0": null}}),
        )
        .unwrap();
        assert_eq!(swapped.key_overrides.get("extra").map(String::as_str), Some("#333333"));
        assert!(!swapped.key_overrides.contains_key("k0"));
        assert_eq!(swapped.key_overrides.len(), MAX_KEY_OVERRIDES);
        assert!(merge_keyboard_skin(
            &full,
            &serde_json::json!({"keyOverrides": {"extra": "#333333"}}),
        )
        .is_err());
    }
}

#[cfg(test)]
mod keyboard_skin_library_parse_tests {
    use super::*;

    #[test]
    fn malformed_skin_fields_keep_the_rest_of_the_library() {
        let raw = r#"{
            "x": null,
            "y": null,
            "scale": 1.0,
            "alwaysOnTop": true,
            "clickThroughLocked": false,
            "showKeyBubbles": true,
            "soundEnabled": true,
            "autostart": false,
            "keyboardSkins": {
                "65": {
                    "activeId": null,
                    "skins": [
                        {"id": "first", "name": null, "skin": {"preset": null, "keycapHeight": "huge"}},
                        {"id": null, "name": "nameless", "skin": {}},
                        "not-an-object"
                    ]
                }
            }
        }"#;
        let parsed: AppSettings =
            serde_json::from_str(raw).expect("lenient library parse must not fail settings");
        let store = &parsed.keyboard_skins.0["65"];
        assert_eq!(store.active_id, "first");
        assert_eq!(store.skins.len(), 1);
        assert_eq!(store.skins[0].id, "first");
        assert_eq!(store.skins[0].name, "");
        assert_eq!(store.skins[0].skin.preset, "auto");
        assert_eq!(store.skins[0].skin.keycap_height, 1.0);
    }
}

#[cfg(test)]
mod keyboard_skin_atomic_tests {
    use super::*;

    #[test]
    fn rejected_ops_do_not_materialize_a_layout_library() {
        let mut library = KeyboardSkinLibrary::default();
        assert!(apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Patch {
                skin_id: "default".to_string(),
                patch: serde_json::json!({"preset": "bogus"}),
            },
        )
        .is_err());
        assert!(!library.0.contains_key("65"));
        assert!(apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Select {
                skin_id: "other".to_string(),
            },
        )
        .is_err());
        assert!(!library.0.contains_key("65"));
        apply_keyboard_skin_op(
            &mut library,
            "65",
            &KeyboardSkinOp::Select {
                skin_id: "default".to_string(),
            },
        )
        .unwrap();
        assert!(!library.0.contains_key("65"));
    }
}

#[cfg(test)]
mod keyboard_skin_reconcile_tests {
    use super::*;

    fn custom_settings() -> AppSettings {
        let mut settings = AppSettings::default();
        settings.keyboard_layout = "u_ab12cd34".to_string();
        apply_keyboard_skin_op(
            &mut settings.keyboard_skins,
            "u_ab12cd34",
            &KeyboardSkinOp::Patch {
                skin_id: "default".to_string(),
                patch: serde_json::json!({"preset": "custom"}),
            },
        )
        .unwrap();
        settings
    }

    #[test]
    fn missing_layout_file_keeps_the_stored_selection_and_skins() {
        let mut settings = custom_settings();
        reconcile_stale_custom_layout(&mut settings, None);
        assert_eq!(settings.keyboard_layout, "u_ab12cd34");
        assert!(settings.keyboard_skins.0.contains_key("u_ab12cd34"));
    }

    #[test]
    fn readable_file_without_the_layout_switches_to_65_but_keeps_skins() {
        let mut settings = custom_settings();
        reconcile_stale_custom_layout(&mut settings, Some(vec!["65".to_string()]));
        assert_eq!(settings.keyboard_layout, "65");
        assert!(settings.keyboard_skins.0.contains_key("u_ab12cd34"));
    }
}
