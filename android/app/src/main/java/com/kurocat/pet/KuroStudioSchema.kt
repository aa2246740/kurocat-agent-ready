package com.kurocat.pet

/**
 * Pure Kotlin Customization Studio schema & bounds validator shared across Android Preferences
 * and offline JVM behavior tests (zero `android.*` framework imports).
 */
object KuroStudioSchema {
    val SPECIES_ARCHETYPES: Set<String> = setOf(
        "cat", "bunny", "bear", "shiba", "frog", "penguin", "robot"
    )

    val ACCESSORY_SLOTS: List<String> = listOf(
        "head_top", "eyes", "neck", "desk_left", "desk_right"
    )

    val BUILTIN_ACCESSORY_SLOTS: Map<String, String> = mapOf(
        "top-hat" to "head_top",
        "wizard-hat" to "head_top",
        "party-crown" to "head_top",
        "beret" to "head_top",
        "propeller-cap" to "head_top",
        "straw-hat" to "head_top",
        "round-glasses" to "eyes",
        "pixel-shades" to "eyes",
        "cyber-visor" to "eyes",
        "monocle" to "eyes",
        "heart-glasses" to "eyes",
        "bow-tie" to "neck",
        "cozy-scarf" to "neck",
        "pearl-collar" to "neck",
        "coffee-mug" to "desk_left",
        "boba-tea" to "desk_right",
        "succulent-plant" to "desk_left",
        "mini-bongo" to "desk_right",
        "rubber-duck" to "desk_right",
    )

    val KEYBOARD_LAYOUTS: Set<String> = setOf(
        "65", "98", "108", "macbook", "split-ergo", "compact-40"
    )

    val KEYBOARD_PROFILES: Set<String> = setOf(
        "classic-mech", "low-chiclet", "retro-typewriter", "crystal-pudding", "split-ergo"
    )

    val KEYBOARD_VFX: Set<String> = setOf(
        "none", "ripple-shockwave", "sparkle-burst", "combo-heatmap"
    )

    val DUO_MODES: Set<String> = setOf(
        "confrontation", "high-five", "sync-dance", "whisper", "buddy"
    )

    const val MAX_ACCESSORY_PRIMITIVES: Int = 24
    const val MAX_VFX_PARTICLES: Int = 128

    fun sanitizeStudioId(raw: String?): String {
        if (raw == null) return ""
        val sb = StringBuilder()
        for (ch in raw.trim().lowercase()) {
            if (ch in 'a'..'z' || ch in '0'..'9' || ch == '-' || ch == '_') {
                sb.append(ch)
            } else {
                sb.append('-')
            }
        }
        val trimmed = sb.toString().trim { it == '-' || it == '_' }.take(48)
        return if (trimmed.any { it in 'a'..'z' || it in '0'..'9' }) trimmed else ""
    }

    fun normalizeSpeciesArchetype(raw: String?): String {
        val clean = raw?.trim()?.lowercase() ?: return "cat"
        return if (clean in SPECIES_ARCHETYPES) clean else "cat"
    }

    fun normalizeKeyboardLayout(raw: String?): String {
        val clean = raw?.trim() ?: return "65"
        return if (clean in KEYBOARD_LAYOUTS) clean else "65"
    }

    fun normalizeKeyboardProfile(raw: String?): String {
        val clean = raw?.trim()?.lowercase() ?: return "classic-mech"
        return if (clean in KEYBOARD_PROFILES) clean else "classic-mech"
    }

    fun normalizeKeyboardVfx(raw: String?): String {
        val clean = raw?.trim()?.lowercase() ?: return "none"
        return if (clean in KEYBOARD_VFX) clean else "none"
    }

    fun validateEarSpringBounds(
        stiffness: Double,
        dragForce: Double,
        gravityPower: Double,
        center: String? = "head"
    ): Boolean {
        if (!stiffness.isFinite() || stiffness < 0.0 || stiffness > 4.0) return false
        if (!dragForce.isFinite() || dragForce < 0.0 || dragForce > 1.0) return false
        if (!gravityPower.isFinite() || gravityPower < 0.0 || gravityPower > 2.0) return false
        val c = center?.trim()?.lowercase() ?: "head"
        return c == "head" || c == "world"
    }

    fun validateActionLoopBounds(durationMs: Int, loop: Boolean, maxCycles: Int?): Boolean {
        if (durationMs < 100 || durationMs > 30_000) return false
        if (loop) {
            if (maxCycles == null || maxCycles < 1 || maxCycles > 60) return false
        } else if (maxCycles != null && (maxCycles < 1 || maxCycles > 60)) {
            return false
        }
        return true
    }

    fun validateKeyRotation(r: Double?, rx: Double?, ry: Double?): Boolean {
        if (r == null || r == 0.0) return true
        if (!r.isFinite() || kotlin.math.abs(r) > 75.0) return false
        return rx != null && rx.isFinite() && ry != null && ry.isFinite()
    }

    fun isDeskSlot(slot: String): Boolean = slot == "desk_left" || slot == "desk_right"

    fun canEquipInSlot(defSlot: String, targetSlot: String): Boolean {
        if (targetSlot !in ACCESSORY_SLOTS) return false
        if (defSlot == targetSlot) return true
        return isDeskSlot(defSlot) && isDeskSlot(targetSlot)
    }

    fun emptyEquippedMap(): Map<String, String?> =
        ACCESSORY_SLOTS.associateWith { null }

    fun equipSlotExclusive(
        current: Map<String, String?>,
        slot: String,
        accessoryId: String?,
        customAccessorySlots: Map<String, String> = emptyMap()
    ): Map<String, String?>? {
        if (slot !in ACCESSORY_SLOTS) return null
        val next = LinkedHashMap<String, String?>()
        for (s in ACCESSORY_SLOTS) {
            next[s] = current[s]
        }
        val trimmed = accessoryId?.trim()
        if (trimmed.isNullOrEmpty() || trimmed.equals("none", ignoreCase = true)) {
            next[slot] = null
            return next
        }
        val cleanId = sanitizeStudioId(trimmed)
        val defSlot = BUILTIN_ACCESSORY_SLOTS[cleanId] ?: customAccessorySlots[cleanId] ?: return null
        if (defSlot !in ACCESSORY_SLOTS) return null
        if (!canEquipInSlot(defSlot, slot)) return null
        if (isDeskSlot(slot)) {
            val other = if (slot == "desk_left") "desk_right" else "desk_left"
            if (next[other] == cleanId) {
                next[other] = null
            }
        }
        if (cleanId.isEmpty()) return null
        next[slot] = cleanId
        return next
    }
}
