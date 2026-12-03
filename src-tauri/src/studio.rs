use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};

pub const MAX_STUDIO_PACK_BYTES: usize = 65_536;
pub const MAX_ACCESSORY_PRIMITIVES: usize = 24;
pub const MAX_RIPPLE_WAVES: usize = 12;
pub const MAX_VFX_PARTICLES: usize = 128;

pub const SPECIES_ARCHETYPES: &[&str] = &[
    "cat", "bunny", "bear", "shiba", "frog", "penguin", "robot",
];

pub const ACCESSORY_SLOTS: &[&str] = &[
    "head_top",
    "eyes",
    "neck",
    "desk_left",
    "desk_right",
];

pub const PRIMITIVE_KINDS: &[&str] = &["cylinder", "sphere", "box", "cone", "torus"];

pub const ACTION_CHANNELS: &[&str] = &[
    "bodyPosX",
    "bodyPosY",
    "bodyPosZ",
    "bodyRotX",
    "bodyRotY",
    "bodyRotZ",
    "headRotX",
    "headRotY",
    "headRotZ",
    "earLRotZ",
    "earRRotZ",
    "pawLPress",
    "pawRPress",
    "tailWag",
    "eyeSquint",
];

pub const ACTION_EASINGS: &[&str] = &["linear", "easeIn", "easeOut", "easeInOut"];
pub const ACTION_PARTICLES: &[&str] = &["heart", "sparkle", "steam", "anger-vein", "music-note"];
pub const ACTION_SOUNDS: &[&str] = &["chirp", "purr", "yowl", "tap"];

pub const RESERVED_BUILTIN_EMOTIONS: &[&str] = &[
    "happy", "pet", "angry", "boop", "chin", "dizzy", "curious", "sleep", "wake", "tail_pat",
];

pub const BUILTIN_ACTION_PRESETS: &[(&str, &str, u32)] = &[
    ("cheer-jump", "欢呼跃起", 1200),
    ("coffee-sip", "端杯抿咖啡", 2200),
    ("proud-nod", "得意点头", 1400),
    ("rage-typing", "暴风敲键", 600),
    ("wave-hello", "挥爪打招呼", 1600),
    ("headbang", "节奏摇滚", 720),
];

pub const BUILTIN_ACCESSORY_PRESETS: &[(&str, &str, &str)] = &[
    ("top-hat", "绅士礼帽", "head_top"),
    ("wizard-hat", "巫师帽", "head_top"),
    ("party-crown", "小皇冠", "head_top"),
    ("beret", "画家贝雷帽", "head_top"),
    ("propeller-cap", "竹蜻蜓帽", "head_top"),
    ("straw-hat", "草帽", "head_top"),
    ("round-glasses", "圆框眼镜", "eyes"),
    ("pixel-shades", "像素墨镜", "eyes"),
    ("cyber-visor", "赛博护目镜", "eyes"),
    ("monocle", "单片眼镜", "eyes"),
    ("heart-glasses", "爱心眼镜", "eyes"),
    ("bow-tie", "蝴蝶领结", "neck"),
    ("cozy-scarf", "暖绒围巾", "neck"),
    ("pearl-collar", "珍珠项圈", "neck"),
    ("coffee-mug", "冒热气咖啡杯", "desk_left"),
    ("boba-tea", "珍珠奶茶杯", "desk_right"),
    ("succulent-plant", "多肉小盆栽", "desk_left"),
    ("mini-bongo", "迷你邦戈鼓", "desk_right"),
    ("rubber-duck", "小黄鸭", "desk_right"),
];

pub const DUO_INTERACTION_MODES: &[&str] = &[
    "confrontation",
    "high-five",
    "sync-dance",
    "whisper",
    "buddy",
];

pub const KEYBOARD_LAYOUT_IDS: &[&str] = &[
    "65",
    "98",
    "108",
    "macbook",
    "split-ergo",
    "compact-40",
];

pub const KEYBOARD_PROFILES: &[&str] = &[
    "classic-mech",
    "low-chiclet",
    "retro-typewriter",
    "crystal-pudding",
    "split-ergo",
];

pub const KEYBOARD_VFX_IDS: &[&str] = &[
    "none",
    "ripple-shockwave",
    "sparkle-burst",
    "combo-heatmap",
];

fn default_ear_stiffness() -> f64 {
    1.8
}
fn default_ear_drag() -> f64 {
    0.45
}
fn default_ear_gravity() -> f64 {
    0.15
}
fn default_ear_center() -> String {
    "head".to_string()
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EarSpringConfig {
    #[serde(default = "default_ear_stiffness")]
    pub stiffness: f64,
    #[serde(default = "default_ear_drag")]
    pub drag_force: f64,
    #[serde(default = "default_ear_gravity")]
    pub gravity_power: f64,
    #[serde(default = "default_ear_center")]
    pub center: String,
}

impl Default for EarSpringConfig {
    fn default() -> Self {
        Self {
            stiffness: default_ear_stiffness(),
            drag_force: default_ear_drag(),
            gravity_power: default_ear_gravity(),
            center: default_ear_center(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpritePackConfig {
    pub idle: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub left_paw: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub right_paw: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub both_paws: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blink: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub happy: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sleep: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anchor: Option<[f64; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slots: Option<BTreeMap<String, [f64; 2]>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionKeyframe {
    pub at_ms: f64,
    pub value: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub easing: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionEvent {
    pub at_ms: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub particle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sound: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub count: Option<u32>,
}

fn default_action_priority() -> i32 {
    10
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomActionDef {
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub duration_ms: u32,
    #[serde(default, rename = "loop")]
    pub loop_action: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_cycles: Option<u32>,
    #[serde(default = "default_action_priority")]
    pub priority: i32,
    pub tracks: BTreeMap<String, Vec<ActionKeyframe>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub events: Vec<ActionEvent>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccessoryPrimitive {
    pub kind: String,
    pub color: String,
    pub pos: [f64; 3],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rot: Option<[f64; 3]>,
    pub scale: [f64; 3],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccessoryDef {
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub slot: String,
    #[serde(default)]
    pub steam: bool,
    pub primitives: Vec<AccessoryPrimitive>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioKeySpecCheck {
    pub id: String,
    #[serde(default)]
    pub r: Option<f64>,
    #[serde(default)]
    pub rx: Option<f64>,
    #[serde(default)]
    pub ry: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioPack {
    #[serde(default)]
    pub custom_actions: Vec<CustomActionDef>,
    #[serde(default)]
    pub custom_accessories: Vec<AccessoryDef>,
    #[serde(default = "default_equipped_map")]
    pub equipped_accessories: BTreeMap<String, Option<String>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub key_rotations: Vec<StudioKeySpecCheck>,
}

impl Default for StudioPack {
    fn default() -> Self {
        Self {
            custom_actions: Vec::new(),
            custom_accessories: Vec::new(),
            equipped_accessories: default_equipped_map(),
            key_rotations: Vec::new(),
        }
    }
}

pub fn default_equipped_map() -> BTreeMap<String, Option<String>> {
    let mut map = BTreeMap::new();
    for slot in ACCESSORY_SLOTS {
        map.insert((*slot).to_string(), None);
    }
    map
}

pub fn default_keyboard_profile() -> String {
    "classic-mech".to_string()
}

pub fn normalize_keyboard_profile(raw: &str) -> String {
    let clean = raw.trim().to_ascii_lowercase();
    if KEYBOARD_PROFILES.contains(&clean.as_str()) {
        clean
    } else {
        default_keyboard_profile()
    }
}

pub fn default_keyboard_vfx() -> String {
    "none".to_string()
}

pub fn normalize_keyboard_vfx(raw: &str) -> String {
    let clean = raw.trim().to_ascii_lowercase();
    if KEYBOARD_VFX_IDS.contains(&clean.as_str()) {
        clean
    } else {
        default_keyboard_vfx()
    }
}

pub fn sanitize_studio_id(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    cleaned
        .trim_matches('-')
        .chars()
        .take(48)
        .collect::<String>()
}

pub fn studio_path() -> PathBuf {
    if let Ok(custom) = std::env::var("KUROCAT_STUDIO_PATH") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    crate::config::app_data_dir().join("studio.json")
}

pub fn validate_species_archetype(raw: &str) -> Result<String, String> {
    let clean = raw.trim().to_ascii_lowercase();
    if SPECIES_ARCHETYPES.contains(&clean.as_str()) {
        Ok(clean)
    } else {
        Err(format!(
            "Invalid speciesArchetype '{}'. Expected one of: {}.",
            raw,
            SPECIES_ARCHETYPES.join(", ")
        ))
    }
}

pub fn validate_ear_spring(cfg: &mut EarSpringConfig) -> Result<(), String> {
    if !cfg.stiffness.is_finite() || !(0.0..=4.0).contains(&cfg.stiffness) {
        return Err(format!(
            "earSpring.stiffness must be within 0.0..=4.0 (got {}).",
            cfg.stiffness
        ));
    }
    if !cfg.drag_force.is_finite() || !(0.0..=1.0).contains(&cfg.drag_force) {
        return Err(format!(
            "earSpring.dragForce must be within 0.0..=1.0 (got {}).",
            cfg.drag_force
        ));
    }
    if !cfg.gravity_power.is_finite() || !(0.0..=2.0).contains(&cfg.gravity_power) {
        return Err(format!(
            "earSpring.gravityPower must be within 0.0..=2.0 (got {}).",
            cfg.gravity_power
        ));
    }
    let c = cfg.center.trim().to_ascii_lowercase();
    if c != "head" && c != "world" {
        return Err(format!(
            "earSpring.center must be 'head' or 'world' (got '{}').",
            cfg.center
        ));
    }
    cfg.center = c;
    Ok(())
}

fn is_safe_sprite_uri(raw: &str) -> bool {
    let s = raw.trim();
    if s.is_empty() || s.len() > 262_144 {
        return false;
    }
    let lower = s.to_ascii_lowercase();
    if let Some(rest) = lower.strip_prefix("data:image/") {
        if let Some((mime_sub, b64_idx)) = rest.split_once(";base64,") {
            let valid_mime = matches!(mime_sub, "png" | "webp" | "jpeg" | "gif" | "svg+xml");
            let offset = s.len() - b64_idx.len();
            let payload = &s[offset..];
            return valid_mime
                && !payload.is_empty()
                && payload
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'=' | b' ' | b'\n' | b'\r'));
        }
        return false;
    }
    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("http:")
        || lower.starts_with("https:")
        || lower.starts_with("file:")
        || lower.starts_with("ftp:")
    {
        return false;
    }
    if s.contains("..") || s.contains('\\') || s.chars().any(|c| c.is_control()) {
        return false;
    }
    lower.ends_with(".png")
        || lower.ends_with(".webp")
        || lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".gif")
        || lower.ends_with(".svg")
        || lower.starts_with("assets/")
        || lower.starts_with("/assets/")
}

pub fn validate_sprite_pack(pack: &mut SpritePackConfig) -> Result<(), String> {
    pack.idle = pack.idle.trim().to_string();
    if !is_safe_sprite_uri(&pack.idle) {
        return Err("spritePack.idle must be a safe data:image/...;base64 URI or local asset path.".to_string());
    }
    for (field_name, opt_val) in [
        ("leftPaw", &mut pack.left_paw),
        ("rightPaw", &mut pack.right_paw),
        ("bothPaws", &mut pack.both_paws),
        ("blink", &mut pack.blink),
        ("happy", &mut pack.happy),
        ("sleep", &mut pack.sleep),
    ] {
        if let Some(val) = opt_val.as_mut() {
            let trimmed = val.trim().to_string();
            if trimmed.is_empty() {
                *opt_val = None;
            } else if !is_safe_sprite_uri(&trimmed) {
                return Err(format!("spritePack.{} has an unsafe or invalid URI.", field_name));
            } else {
                *val = trimmed;
            }
        }
    }
    if let Some([ax, ay]) = pack.anchor {
        if !ax.is_finite() || !ay.is_finite() || !(0.0..=1.0).contains(&ax) || !(0.0..=1.0).contains(&ay) {
            return Err("spritePack.anchor must be [x, y] within 0.0..=1.0.".to_string());
        }
    }
    if let Some(slots) = &pack.slots {
        for (slot_key, [sx, sy]) in slots {
            if !ACCESSORY_SLOTS.contains(&slot_key.as_str()) {
                return Err(format!("Invalid spritePack slot '{}'.", slot_key));
            }
            if !sx.is_finite() || !sy.is_finite() || !(-2.0..=2.0).contains(sx) || !(-2.0..=2.0).contains(sy) {
                return Err(format!("spritePack.slots.{} coordinates must be finite within -2.0..=2.0.", slot_key));
            }
        }
    }
    Ok(())
}

pub fn channel_bounds(channel: &str) -> Option<(f64, f64)> {
    match channel {
        "bodyPosX" => Some((-0.85, 0.85)),
        "bodyPosY" => Some((-0.35, 1.10)),
        "bodyPosZ" => Some((-0.65, 0.65)),
        "bodyRotX" | "bodyRotY" | "bodyRotZ" => Some((-0.75, 0.75)),
        "headRotX" | "headRotY" | "headRotZ" => Some((-0.85, 0.85)),
        "earLRotZ" | "earRRotZ" => Some((-0.95, 0.95)),
        "pawLPress" | "pawRPress" => Some((0.0, 1.0)),
        "tailWag" => Some((-1.0, 1.0)),
        "eyeSquint" => Some((0.0, 1.0)),
        _ => None,
    }
}

fn is_valid_studio_color(raw: &str) -> bool {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix('#') {
        return (hex.len() == 3 || hex.len() == 6) && hex.bytes().all(|b| b.is_ascii_hexdigit());
    }
    let lower = s.to_ascii_lowercase();
    let (is_rgba, inner_opt) = if let Some(rest) = lower.strip_prefix("rgba(") {
        (true, rest.strip_suffix(')'))
    } else if let Some(rest) = lower.strip_prefix("rgb(") {
        (false, rest.strip_suffix(')'))
    } else {
        return false;
    };
    let Some(inner) = inner_opt else {
        return false;
    };
    if s.len() > 48 {
        return false;
    }
    let parts: Vec<&str> = inner.split(',').map(|p| p.trim()).collect();
    if parts.len() != if is_rgba { 4 } else { 3 } {
        return false;
    }
    for p in &parts[0..3] {
        if p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit()) {
            return false;
        }
        let Ok(v) = p.parse::<u16>() else {
            return false;
        };
        if v > 255 {
            return false;
        }
    }
    if is_rgba {
        let Ok(a) = parts[3].parse::<f64>() else {
            return false;
        };
        if !a.is_finite() || !(0.0..=1.0).contains(&a) {
            return false;
        }
    }
    true
}

pub fn validate_custom_action(def: &mut CustomActionDef) -> Result<(), String> {
    def.id = sanitize_studio_id(&def.id);
    if def.id.is_empty() {
        return Err("Custom action id must be non-empty.".to_string());
    }
    if RESERVED_BUILTIN_EMOTIONS.contains(&def.id.as_str()) {
        return Err(format!(
            "Action id '{}' is reserved for built-in emotions.",
            def.id
        ));
    }
    if def.name.trim().is_empty() {
        def.name = def.id.clone();
    } else {
        def.name = def.name.trim().chars().take(48).collect();
    }
    if !(100..=30_000).contains(&def.duration_ms) {
        return Err(format!(
            "Action durationMs must be within 100..=30000 (got {}).",
            def.duration_ms
        ));
    }
    if def.loop_action {
        let Some(cycles) = def.max_cycles else {
            return Err("When loop is true, maxCycles (1..=60) is required.".to_string());
        };
        if !(1..=60).contains(&cycles) {
            return Err(format!(
                "maxCycles must be within 1..=60 when loop is true (got {}).",
                cycles
            ));
        }
    } else if let Some(cycles) = def.max_cycles {
        if !(1..=60).contains(&cycles) {
            return Err(format!("maxCycles must be within 1..=60 (got {}).", cycles));
        }
    }
    def.priority = def.priority.clamp(0, 100);

    if def.tracks.is_empty() {
        return Err("Action tracks must define at least one channel.".to_string());
    }
    let max_t = f64::from(def.duration_ms);
    for (ch, frames) in &mut def.tracks {
        let Some((lo, hi)) = channel_bounds(ch) else {
            return Err(format!("Unknown ActionChannel '{}'.", ch));
        };
        if frames.is_empty() || frames.len() > 64 {
            return Err(format!(
                "Track '{}' must contain between 1 and 64 keyframes.",
                ch
            ));
        }
        for kf in frames.iter_mut() {
            if !kf.at_ms.is_finite() || kf.at_ms < 0.0 || kf.at_ms > max_t {
                return Err(format!(
                    "Keyframe atMs in '{}' must be within 0..={}.",
                    ch, def.duration_ms
                ));
            }
            if !kf.value.is_finite() {
                return Err(format!("Keyframe value in '{}' must be finite.", ch));
            }
            kf.value = kf.value.clamp(lo, hi);
            if let Some(ease) = kf.easing.as_deref() {
                if !ACTION_EASINGS.contains(&ease) {
                    return Err(format!(
                        "Invalid easing '{}' in '{}'. Expected one of: {}.",
                        ease,
                        ch,
                        ACTION_EASINGS.join(", ")
                    ));
                }
            }
        }
        frames.sort_by(|a, b| a.at_ms.partial_cmp(&b.at_ms).unwrap_or(std::cmp::Ordering::Equal));
    }

    if def.events.len() > 32 {
        return Err("Action events cannot exceed 32 entries.".to_string());
    }
    for ev in &mut def.events {
        if !ev.at_ms.is_finite() || ev.at_ms < 0.0 || ev.at_ms > max_t {
            return Err(format!("Event atMs must be within 0..={}.", def.duration_ms));
        }
        if let Some(p) = ev.particle.as_deref() {
            if !ACTION_PARTICLES.contains(&p) {
                return Err(format!("Invalid action particle '{}'.", p));
            }
        }
        if let Some(s) = ev.sound.as_deref() {
            if !ACTION_SOUNDS.contains(&s) {
                return Err(format!("Invalid action sound '{}'.", s));
            }
        }
        if ev.particle.is_none() && ev.sound.is_none() {
            return Err("Action event must specify at least a particle or sound.".to_string());
        }
        if let Some(c) = ev.count.as_mut() {
            *c = (*c).clamp(1, 12);
        }
    }
    Ok(())
}

pub fn is_desk_slot(slot: &str) -> bool {
    slot == "desk_left" || slot == "desk_right"
}

pub fn can_equip_in_slot(def_slot: &str, target_slot: &str) -> bool {
    if def_slot == target_slot {
        return true;
    }
    is_desk_slot(def_slot) && is_desk_slot(target_slot)
}

pub fn validate_accessory_def(def: &mut AccessoryDef) -> Result<(), String> {
    def.id = sanitize_studio_id(&def.id);
    if def.id.is_empty() {
        return Err("Accessory id must be non-empty.".to_string());
    }
    if def.name.trim().is_empty() {
        def.name = def.id.clone();
    } else {
        def.name = def.name.trim().chars().take(48).collect();
    }
    if !ACCESSORY_SLOTS.contains(&def.slot.as_str()) {
        return Err(format!(
            "Invalid accessory slot '{}'. Expected one of: {}.",
            def.slot,
            ACCESSORY_SLOTS.join(", ")
        ));
    }
    if def.primitives.is_empty() || def.primitives.len() > MAX_ACCESSORY_PRIMITIVES {
        return Err(format!(
            "Accessory primitives count ({}) must be within 1..={}.",
            def.primitives.len(),
            MAX_ACCESSORY_PRIMITIVES
        ));
    }
    for (idx, prim) in def.primitives.iter_mut().enumerate() {
        if !PRIMITIVE_KINDS.contains(&prim.kind.as_str()) {
            return Err(format!("primitives[{}].kind '{}' is invalid.", idx, prim.kind));
        }
        prim.color = prim.color.trim().to_string();
        if !is_valid_studio_color(&prim.color) {
            return Err(format!("primitives[{}].color '{}' is invalid.", idx, prim.color));
        }
        if !prim.pos.iter().all(|v| v.is_finite() && (-2.5..=2.5).contains(v)) {
            return Err(format!("primitives[{}].pos must be within -2.5..=2.5.", idx));
        }
        if !prim.scale.iter().all(|v| v.is_finite() && (0.005..=2.5).contains(v)) {
            return Err(format!("primitives[{}].scale must be within 0.005..=2.5.", idx));
        }
        if let Some(rot) = prim.rot {
            let max_rad = std::f64::consts::PI * 2.0;
            if !rot.iter().all(|v| v.is_finite() && (-max_rad..=max_rad).contains(v)) {
                return Err(format!("primitives[{}].rot must be finite radians.", idx));
            }
        }
        if let Some(op) = prim.opacity {
            if !op.is_finite() || !(0.05..=1.0).contains(&op) {
                return Err(format!("primitives[{}].opacity must be within 0.05..=1.0.", idx));
            }
        }
    }
    Ok(())
}

pub fn validate_key_rotation(spec: &StudioKeySpecCheck) -> Result<(), String> {
    let Some(r) = spec.r else {
        return Ok(());
    };
    if r == 0.0 {
        return Ok(());
    }
    if !r.is_finite() || r.abs() > 75.0 {
        return Err(format!(
            "Key '{}' rotation r must be a finite angle within -75..=75 degrees.",
            spec.id
        ));
    }
    match (spec.rx, spec.ry) {
        (Some(rx), Some(ry)) if rx.is_finite() && ry.is_finite() => Ok(()),
        _ => Err(format!(
            "Key '{}' specifies non-zero rotation r={} without explicit finite rx and ry pivot coordinates.",
            spec.id, r
        )),
    }
}

pub fn lookup_accessory_slot<'a>(
    acc_id: &str,
    custom_accessories: &'a [AccessoryDef],
) -> Option<&'a str> {
    for (id, _, slot) in BUILTIN_ACCESSORY_PRESETS {
        if *id == acc_id {
            return Some(*slot);
        }
    }
    for custom in custom_accessories {
        if custom.id == acc_id {
            return Some(custom.slot.as_str());
        }
    }
    None
}

pub fn normalize_and_validate_equipped(
    raw: &BTreeMap<String, Option<String>>,
    custom_accessories: &[AccessoryDef],
) -> Result<BTreeMap<String, Option<String>>, String> {
    let mut out = default_equipped_map();
    for (slot, val_opt) in raw {
        if !ACCESSORY_SLOTS.contains(&slot.as_str()) {
            return Err(format!("Unknown accessory slot '{}'.", slot));
        }
        if let Some(raw_id) = val_opt {
            let trimmed = raw_id.trim();
            if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("none") {
                out.insert(slot.clone(), None);
                continue;
            }
            let clean_id = sanitize_studio_id(trimmed);
            let Some(def_slot) = lookup_accessory_slot(&clean_id, custom_accessories) else {
                return Err(format!("Unknown accessory '{}'.", clean_id));
            };
            if !can_equip_in_slot(def_slot, slot) {
                return Err(format!(
                    "Accessory '{}' belongs to slot '{}' and cannot be equipped in '{}'.",
                    clean_id, def_slot, slot
                ));
            }
            out.insert(slot.clone(), Some(clean_id));
        }
    }
    if out.get("desk_left").and_then(|v| v.as_ref()).is_some()
        && out.get("desk_left") == out.get("desk_right")
    {
        out.insert("desk_right".to_string(), None);
    }
    Ok(out)
}

pub fn validate_and_normalize_studio_pack(pack: &mut StudioPack) -> Result<(), String> {
    if pack.custom_actions.len() > 128 {
        return Err("customActions cannot exceed 128 entries.".to_string());
    }
    if pack.custom_accessories.len() > 128 {
        return Err("customAccessories cannot exceed 128 entries.".to_string());
    }
    for action in &mut pack.custom_actions {
        validate_custom_action(action)?;
    }
    for acc in &mut pack.custom_accessories {
        validate_accessory_def(acc)?;
    }
    for kr in &pack.key_rotations {
        validate_key_rotation(kr)?;
    }
    pack.equipped_accessories =
        normalize_and_validate_equipped(&pack.equipped_accessories, &pack.custom_accessories)?;
    Ok(())
}

pub fn validate_studio_pack_json_bytes(
    body: &[u8],
    max_bytes: usize,
) -> Result<Value, (u16, String)> {
    if body.len() > max_bytes {
        return Err((
            413,
            format!(
                "Studio pack payload ({} bytes) exceeds maximum {} bytes.",
                body.len(),
                max_bytes
            ),
        ));
    }
    let raw_val: Value = serde_json::from_slice(body)
        .map_err(|e| (400, format!("Invalid JSON in studio pack: {}", e)))?;

    if let Some(skin_val) = raw_val.get("skin") {
        let mut skin: crate::cats::CatSkinConfig = serde_json::from_value(skin_val.clone())
            .map_err(|e| (422, format!("Invalid skin object: {}", e)))?;
        crate::cats::sanitize_and_validate_cat(&mut skin).map_err(|e| (422, e))?;
    }

    let mut pack: StudioPack = serde_json::from_value(raw_val)
        .map_err(|e| (422, format!("Invalid StudioPack structure: {}", e)))?;
    validate_and_normalize_studio_pack(&mut pack).map_err(|e| (422, e))?;

    Ok(json!({
        "ok": true,
        "customActionCount": pack.custom_actions.len(),
        "customAccessoryCount": pack.custom_accessories.len(),
        "equippedAccessories": pack.equipped_accessories,
    }))
}

pub fn load_studio_pack() -> StudioPack {
    let path = studio_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if raw.len() <= MAX_STUDIO_PACK_BYTES * 4 {
            if let Ok(mut parsed) = serde_json::from_str::<StudioPack>(&raw) {
                if validate_and_normalize_studio_pack(&mut parsed).is_ok() {
                    return parsed;
                }
            }
        }
    }
    StudioPack::default()
}

pub fn save_studio_pack_staged(mut pack: StudioPack) -> Result<StudioPack, String> {
    // Staging validation BEFORE touching disk so invalid edits never corrupt studio.json!
    validate_and_normalize_studio_pack(&mut pack)?;
    static NEXT_STUDIO_WRITE: AtomicUsize = AtomicUsize::new(0);
    let path = studio_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let serialized = serde_json::to_string_pretty(&pack).map_err(|e| e.to_string())?;
    let write_id = NEXT_STUDIO_WRITE.fetch_add(1, Ordering::Relaxed);
    let tmp_path = path.with_extension(format!("json.{}.{write_id}.tmp", std::process::id()));
    fs::write(&tmp_path, serialized).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        e.to_string()
    })?;
    fs::rename(&tmp_path, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        e.to_string()
    })?;
    Ok(pack)
}

pub fn upsert_custom_action_entry(mut def: CustomActionDef) -> Result<(StudioPack, CustomActionDef), String> {
    validate_custom_action(&mut def)?;
    let mut pack = load_studio_pack();
    if let Some(existing) = pack.custom_actions.iter_mut().find(|a| a.id == def.id) {
        *existing = def.clone();
    } else {
        if pack.custom_actions.len() >= 128 {
            return Err("Maximum of 128 custom actions reached.".to_string());
        }
        pack.custom_actions.push(def.clone());
    }
    let saved = save_studio_pack_staged(pack)?;
    Ok((saved, def))
}

pub fn delete_custom_action_entry(id_raw: &str) -> Result<(StudioPack, bool), String> {
    let id = sanitize_studio_id(id_raw);
    if BUILTIN_ACTION_PRESETS.iter().any(|(bid, _, _)| *bid == id) {
        return Err(format!("Cannot delete built-in action preset '{}'.", id));
    }
    let mut pack = load_studio_pack();
    let before = pack.custom_actions.len();
    pack.custom_actions.retain(|a| a.id != id);
    let removed = pack.custom_actions.len() < before;
    let saved = save_studio_pack_staged(pack)?;
    Ok((saved, removed))
}

pub fn upsert_custom_accessory_entry(mut def: AccessoryDef) -> Result<(StudioPack, AccessoryDef), String> {
    validate_accessory_def(&mut def)?;
    if BUILTIN_ACCESSORY_PRESETS.iter().any(|(bid, _, _)| *bid == def.id) {
        return Err(format!(
            "Accessory id '{}' conflicts with a built-in preset; choose a custom id.",
            def.id
        ));
    }
    let mut pack = load_studio_pack();
    if let Some(existing) = pack.custom_accessories.iter_mut().find(|a| a.id == def.id) {
        *existing = def.clone();
    } else {
        if pack.custom_accessories.len() >= 128 {
            return Err("Maximum of 128 custom accessories reached.".to_string());
        }
        pack.custom_accessories.push(def.clone());
    }
    let saved = save_studio_pack_staged(pack)?;
    Ok((saved, def))
}

pub fn upsert_accessory_and_maybe_equip(
    def: AccessoryDef,
    equip: bool,
    target_slot: &str,
) -> Result<(StudioPack, AccessoryDef), String> {
    let (pack, saved) = upsert_custom_accessory_entry(def)?;
    if equip {
        let eq_pack = equip_studio_accessory(target_slot, Some(&saved.id))?;
        return Ok((eq_pack, saved));
    }
    Ok((pack, saved))
}

pub fn equip_studio_accessory(
    slot_raw: &str,
    accessory_id_opt: Option<&str>,
) -> Result<StudioPack, String> {
    let slot = slot_raw.trim();
    if !ACCESSORY_SLOTS.contains(&slot) {
        return Err(format!(
            "Invalid slot '{}'. Expected one of: {}.",
            slot,
            ACCESSORY_SLOTS.join(", ")
        ));
    }
    let mut pack = load_studio_pack();
    match accessory_id_opt {
        None => {
            pack.equipped_accessories.insert(slot.to_string(), None);
        }
        Some(raw) if raw.trim().is_empty() || raw.trim().eq_ignore_ascii_case("none") => {
            pack.equipped_accessories.insert(slot.to_string(), None);
        }
        Some(raw) => {
            let clean_id = sanitize_studio_id(raw);
            let Some(def_slot) = lookup_accessory_slot(&clean_id, &pack.custom_accessories) else {
                return Err(format!("Unknown accessory '{}'.", clean_id));
            };
            if !can_equip_in_slot(def_slot, slot) {
                return Err(format!(
                    "Accessory '{}' belongs to slot '{}' and cannot be equipped in '{}'.",
                    clean_id, def_slot, slot
                ));
            }
            if is_desk_slot(slot) {
                let other = if slot == "desk_left" { "desk_right" } else { "desk_left" };
                if pack.equipped_accessories.get(other).and_then(|v| v.as_deref()) == Some(clean_id.as_str()) {
                    pack.equipped_accessories.insert(other.to_string(), None);
                }
            }
            pack.equipped_accessories
                .insert(slot.to_string(), Some(clean_id));
        }
    }
    save_studio_pack_staged(pack)
}

pub fn is_known_studio_or_preset_action(raw_id: &str) -> Option<String> {
    let id = sanitize_studio_id(raw_id);
    if id.is_empty() {
        return None;
    }
    if BUILTIN_ACTION_PRESETS.iter().any(|(bid, _, _)| *bid == id) {
        return Some(id);
    }
    let pack = load_studio_pack();
    if pack.custom_actions.iter().any(|a| a.id == id) {
        return Some(id);
    }
    None
}

pub fn studio_schema_guide() -> Value {
    json!({
        "version": "1.0",
        "capabilities": {
            "characterArchetypes": {
                "speciesArchetypes": SPECIES_ARCHETYPES,
                "earSpring": {
                    "stiffness": "0.0..=4.0 (default 1.8)",
                    "dragForce": "0.0..=1.0 (default 0.45, VRM SpringBone strict bound)",
                    "gravityPower": "0.0..=2.0 (default 0.15)",
                    "center": "'head' (default, decouples whole-pet jump) | 'world'"
                },
                "spritePack": {
                    "required": ["idle"],
                    "optional": ["leftPaw", "rightPaw", "bothPaws", "blink", "happy", "sleep", "anchor", "slots"]
                }
            },
            "actionTimelines": {
                "durationMs": "100..=30000",
                "loopRule": "when loop=true, maxCycles (1..=60) is mandatory",
                "channels": ACTION_CHANNELS,
                "easings": ACTION_EASINGS,
                "particles": ACTION_PARTICLES,
                "sounds": ACTION_SOUNDS,
                "builtinPresets": BUILTIN_ACTION_PRESETS.iter().map(|(id, name, dur)| json!({"id": id, "name": name, "durationMs": dur})).collect::<Vec<_>>()
            },
            "accessories": {
                "slots": ACCESSORY_SLOTS,
                "characterBoundSlots": ["head_top", "eyes", "neck"],
                "deskBoundSlots": ["desk_left", "desk_right"],
                "primitiveKinds": PRIMITIVE_KINDS,
                "maxPrimitivesPerItem": MAX_ACCESSORY_PRIMITIVES,
                "builtinCount": BUILTIN_ACCESSORY_PRESETS.len()
            },
            "duoInteractions": {
                "modes": DUO_INTERACTION_MODES,
                "persistentBuddySetting": "companionSkinId"
            },
            "keyboardStudio": {
                "layouts": KEYBOARD_LAYOUT_IDS,
                "profiles": KEYBOARD_PROFILES,
                "vfx": KEYBOARD_VFX_IDS,
                "keyRotationRule": "any key with r != 0 must explicitly provide finite rx and ry pivot coordinates",
                "caps": {
                    "maxRippleWaves": MAX_RIPPLE_WAVES,
                    "maxVfxParticles": MAX_VFX_PARTICLES
                }
            }
        }
    })
}

pub fn list_studio_catalog_payload() -> Value {
    let pack = load_studio_pack();
    let settings = crate::config::load_settings();
    json!({
        "studioPath": studio_path().to_string_lossy(),
        "speciesArchetypes": SPECIES_ARCHETYPES,
        "builtinActions": BUILTIN_ACTION_PRESETS.iter().map(|(id, name, dur)| json!({
            "id": id,
            "name": name,
            "durationMs": dur,
            "builtin": true
        })).collect::<Vec<_>>(),
        "customActions": pack.custom_actions,
        "builtinAccessories": BUILTIN_ACCESSORY_PRESETS.iter().map(|(id, name, slot)| json!({
            "id": id,
            "name": name,
            "slot": slot,
            "builtin": true
        })).collect::<Vec<_>>(),
        "customAccessories": pack.custom_accessories,
        "equippedAccessories": settings.equipped_accessories,
        "companionSkinId": settings.companion_skin_id,
        "duoModes": DUO_INTERACTION_MODES,
        "keyboardLayouts": KEYBOARD_LAYOUT_IDS,
        "keyboardProfiles": KEYBOARD_PROFILES,
        "keyboardVfx": KEYBOARD_VFX_IDS,
        "activeKeyboard": {
            "layout": settings.keyboard_layout,
            "profile": settings.keyboard_profile,
            "vfx": settings.keyboard_vfx
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static ENV_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn validates_studio_pack_and_rejects_bad_bounds() {
        let _guard = ENV_LOCK.lock().unwrap();
        let tmp_dir = std::env::temp_dir().join(format!("kurocat-studio-test-{}", std::process::id()));
        let _ = fs::create_dir_all(&tmp_dir);
        let studio_file = tmp_dir.join("studio.json");
        let _ = fs::remove_file(&studio_file);
        std::env::set_var("KUROCAT_STUDIO_PATH", &studio_file);

        // 1. EarSpring bounds: dragForce strictly within 0.0..=1.0, stiffness 0.0..=4.0, default center "head"
        let mut ok_spring = EarSpringConfig::default();
        assert_eq!(ok_spring.center, "head");
        validate_ear_spring(&mut ok_spring).expect("default ear spring valid");

        let mut bad_drag = EarSpringConfig {
            drag_force: 1.35,
            ..EarSpringConfig::default()
        };
        assert!(validate_ear_spring(&mut bad_drag).is_err());

        let mut bad_stiff = EarSpringConfig {
            stiffness: 4.5,
            ..EarSpringConfig::default()
        };
        assert!(validate_ear_spring(&mut bad_stiff).is_err());

        // 2. ActionTimeline: loop=true without maxCycles MUST reject; valid custom action stages & persists
        let mut bad_loop = CustomActionDef {
            id: "infinite-spin".to_string(),
            name: "Spin".to_string(),
            duration_ms: 800,
            loop_action: true,
            max_cycles: None,
            priority: 10,
            tracks: BTreeMap::from([(
                "bodyRotY".to_string(),
                vec![ActionKeyframe {
                    at_ms: 0.0,
                    value: 0.2,
                    easing: Some("linear".to_string()),
                }],
            )]),
            events: vec![],
        };
        assert!(validate_custom_action(&mut bad_loop).is_err());

        let valid_action = CustomActionDef {
            id: "bunny-hop".to_string(),
            name: "兔兔连跳".to_string(),
            duration_ms: 900,
            loop_action: true,
            max_cycles: Some(3),
            priority: 18,
            tracks: BTreeMap::from([(
                "bodyPosY".to_string(),
                vec![
                    ActionKeyframe {
                        at_ms: 0.0,
                        value: 0.0,
                        easing: Some("easeOut".to_string()),
                    },
                    ActionKeyframe {
                        at_ms: 450.0,
                        value: 9.9, // clamped to 1.10
                        easing: Some("easeInOut".to_string()),
                    },
                ],
            )]),
            events: vec![ActionEvent {
                at_ms: 300.0,
                particle: Some("sparkle".to_string()),
                sound: Some("chirp".to_string()),
                count: Some(4),
            }],
        };
        let (_, saved_act) = upsert_custom_action_entry(valid_action).expect("save valid action");
        assert!((saved_act.tracks["bodyPosY"][1].value - 1.10).abs() < 1e-6);
        assert_eq!(is_known_studio_or_preset_action("bunny-hop").as_deref(), Some("bunny-hop"));
        assert_eq!(is_known_studio_or_preset_action("cheer-jump").as_deref(), Some("cheer-jump"));

        // 3. Accessories: >24 primitives rejected, wrong-slot equip rejected without corrupting staged file!
        assert!(BUILTIN_ACCESSORY_PRESETS.len() >= 19);
        let too_many = AccessoryDef {
            id: "overload-crown".to_string(),
            name: "Too Many".to_string(),
            slot: "head_top".to_string(),
            steam: false,
            primitives: (0..25)
                .map(|_| AccessoryPrimitive {
                    kind: "sphere".to_string(),
                    color: "#ffaa00".to_string(),
                    pos: [0.0, 0.1, 0.0],
                    rot: None,
                    scale: [0.1, 0.1, 0.1],
                    opacity: None,
                })
                .collect(),
        };
        assert!(upsert_custom_accessory_entry(too_many).is_err());

        assert!(equip_studio_accessory("head_top", Some("coffee-mug")).is_err());
        let eq1 = equip_studio_accessory("head_top", Some("top-hat")).expect("equip top-hat");
        assert_eq!(
            eq1.equipped_accessories.get("head_top").and_then(|v| v.as_deref()),
            Some("top-hat")
        );
        let eq2 = equip_studio_accessory("head_top", Some("wizard-hat")).expect("replace head_top");
        assert_eq!(
            eq2.equipped_accessories.get("head_top").and_then(|v| v.as_deref()),
            Some("wizard-hat")
        );

        // 4. Key rotation invariant: r != 0 without explicit rx & ry rejected
        assert!(validate_key_rotation(&StudioKeySpecCheck {
            id: "thumb_l".to_string(),
            r: Some(24.0),
            rx: None,
            ry: Some(3.5),
        })
        .is_err());
        assert!(validate_key_rotation(&StudioKeySpecCheck {
            id: "thumb_l".to_string(),
            r: Some(24.0),
            rx: Some(4.5),
            ry: Some(3.5),
        })
        .is_ok());

        std::env::remove_var("KUROCAT_STUDIO_PATH");
        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    fn validates_naiwa_studio_pack_json_end_to_end() {
        let pack_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("repo root")
            .join("naiwa-studio-pack.json");
        let bytes = fs::read(&pack_path).expect("naiwa-studio-pack.json exists");
        assert!(bytes.len() <= MAX_STUDIO_PACK_BYTES);
        let summary = validate_studio_pack_json_bytes(&bytes, MAX_STUDIO_PACK_BYTES)
            .expect("naiwa-studio-pack.json must pass full Rust skin + studio pack validation");
        assert_eq!(summary["ok"], json!(true));
        assert_eq!(summary["customActionCount"], json!(4));
        assert_eq!(summary["customAccessoryCount"], json!(6));
    }
}
