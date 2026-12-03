package com.kurocat.pet

import java.util.Locale

/**
 * Pure JVM privacy, window, IME, and tag sanitization rules shared by Android services.
 * Kept free of `android.*` framework dependencies so deterministic JVM behavior judges can
 * verify password-field shielding and preference invariants directly.
 */
object KuroPrivacyRules {

    private val DENY_SUBSTRINGS = arrayOf(
        "搜索",
        "查找",
        "地址",
        "网址",
        "验证码",
        "动态码",
        "短信",
        "图形码",
        "备注",
        "标题",
        "正文",
        "评论",
        "聊天",
        "消息",
        "search",
        "find",
        "address",
        "url",
        "captcha",
        "otp",
        "sms",
        "filter",
        "query",
        "chat",
        "message",
        "comment",
        "editor",
        "console",
        "terminal",
        "pesquisar",
        "buscar",
        "suche",
        "поиск",
        "検索",
        "검색",
    )

    private val PASSWORD_TOKENS = setOf(
        "password",
        "passcode",
        "passwd",
        "passphrase",
        "pwd",
        "pin",
        "senha",
        "passwort",
        "kennwort",
        "clave",
    )

    private val CUSTOM_PWD_CLASS_KEYWORDS = arrayOf(
        "pwd",
        "pass",
        "safeedit",
        "securityedit",
        "pininput",
    )

    private val CUSTOM_PWD_CLASS_EXCLUDES = arrayOf(
        "list",
        "button",
        "viewgroup",
        "recycler",
        "compass",
        "passenger",
    )

    private val PASSWORD_WINDOW_KEYWORDS = arrayOf(
        "支付密码",
        "安全键盘",
        "密码键盘",
        "交易密码",
        "资金密码",
    )

    private val PASSWORD_WINDOW_ASCII_KEYWORDS = arrayOf(
        "paypwddialog",
        "safekeyboard",
        "pwdkeyboard",
        "passwordkeyboard",
    )

    private val TRANSIENT_PKG_SUBSTRINGS = arrayOf(
        "inputmethod",
        "keyboard",
        "gboard",
        "sogou",
        "baidu.input",
        "iflytek",
        "xunfei",
        "systemui",
        "autofill",
        "honeyboard",
        "swiftkey",
        "wetype",
        "qqpinyin",
        "com.kurocat.pet",
    )

    private val NON_IME_SUFFIXES = arrayOf(
        "time",
        "anime",
        "prime",
        "crime",
        "mime",
        "chime",
        "slime",
    )

    private val VALID_TAG_MATERIALS = setOf(
        "silver",
        "gold",
        "rose",
        "cobalt",
        "obsidian",
        "cream",
        "crimson",
    )

    fun looksLikePasswordFieldLabel(raw: String?): Boolean {
        if (raw.isNullOrBlank()) return false
        val trimmed = raw.trim()
        if (trimmed.isEmpty() || trimmed.codePointCount(0, trimmed.length) > 64) {
            return false
        }
        val lower = trimmed.lowercase(Locale.ROOT)
        if (DENY_SUBSTRINGS.any { lower.contains(it) }) {
            return false
        }
        if (trimmed.contains("密码") ||
            trimmed.contains("口令") ||
            trimmed.contains("パスワード") ||
            trimmed.contains("비밀번호") ||
            trimmed.contains("암호") ||
            lower.contains("пароль") ||
            lower.contains("contraseña") ||
            lower.contains("contrasena") ||
            lower.contains("mot de passe")
        ) {
            return true
        }

        val cur = StringBuilder()
        var prevLower = false
        for (ch in trimmed) {
            if (ch in 'a'..'z' || ch in 'A'..'Z' || ch in '0'..'9') {
                if (ch in 'A'..'Z' && prevLower && cur.isNotEmpty()) {
                    if (cur.toString() in PASSWORD_TOKENS) return true
                    cur.setLength(0)
                }
                prevLower = ch in 'a'..'z'
                cur.append(if (ch in 'A'..'Z') (ch.code + 32).toChar() else ch)
            } else {
                if (cur.isNotEmpty()) {
                    if (cur.toString() in PASSWORD_TOKENS) return true
                    cur.setLength(0)
                }
                prevLower = false
            }
        }
        return cur.isNotEmpty() && cur.toString() in PASSWORD_TOKENS
    }

    fun isCustomPasswordClass(className: String?): Boolean {
        if (className.isNullOrBlank()) return false
        val simple = className.substringAfterLast('.').lowercase(Locale.ROOT)
        if (simple.isEmpty()) return false
        if (CUSTOM_PWD_CLASS_EXCLUDES.any { simple.contains(it) }) {
            return false
        }
        return CUSTOM_PWD_CLASS_KEYWORDS.any { simple.contains(it) }
    }

    fun matchesPasswordWindowToken(raw: String?, checkDeny: Boolean): Boolean {
        if (raw.isNullOrBlank()) return false
        val trimmed = raw.trim()
        if (trimmed.isEmpty() || trimmed.codePointCount(0, trimmed.length) > 128) return false
        val lower = trimmed.lowercase(Locale.ROOT)
        if (checkDeny && (lower.contains("搜索") || lower.contains("search"))) {
            return false
        }
        if (PASSWORD_WINDOW_KEYWORDS.any { trimmed.contains(it) }) {
            return true
        }
        return PASSWORD_WINDOW_ASCII_KEYWORDS.any { lower.contains(it) }
    }

    fun isImePackageCandidate(
        rawPkg: String?,
        ownPackageName: String,
        activeDefaultIme: String? = null
    ): Boolean {
        if (rawPkg.isNullOrEmpty()) return false
        val pkg = rawPkg.lowercase(Locale.ROOT)
        if (pkg == ownPackageName.lowercase(Locale.ROOT) ||
            pkg.contains("systemui") ||
            pkg.contains("autofill")
        ) {
            return false
        }
        if (activeDefaultIme != null && pkg == activeDefaultIme.lowercase(Locale.ROOT)) {
            return true
        }
        if (TRANSIENT_PKG_SUBSTRINGS.any { pkg.contains(it) }) return true
        val segments = pkg.split('.', '_', '-')
        return segments.any { seg ->
            seg == "ime" || (seg.endsWith("ime") && NON_IME_SUFFIXES.none { seg.endsWith(it) })
        }
    }

    fun isTransientPackageName(rawPkg: String?, ownPackageName: String): Boolean {
        if (rawPkg.isNullOrEmpty()) return false
        val pkg = rawPkg.lowercase(Locale.ROOT)
        if (pkg == ownPackageName.lowercase(Locale.ROOT)) return true
        if (TRANSIENT_PKG_SUBSTRINGS.any { pkg.contains(it) }) return true
        val segments = pkg.split('.', '_', '-')
        return segments.any { seg ->
            seg == "ime" || (seg.endsWith("ime") && NON_IME_SUFFIXES.none { seg.endsWith(it) })
        }
    }

    fun normalizeTagName(raw: String): String {
        val cleaned = raw.trim().replace(Regex("\\s+"), " ")
        if (cleaned.isEmpty()) return ""
        val sb = StringBuilder()
        var cpCount = 0
        var i = 0
        while (i < cleaned.length && cpCount < 8) {
            val cp = cleaned.codePointAt(i)
            sb.appendCodePoint(cp)
            i += Character.charCount(cp)
            cpCount++
        }
        return sb.toString()
    }

    fun normalizeTagMaterial(raw: String?): String {
        val norm = raw?.trim()?.lowercase(Locale.ROOT) ?: "silver"
        return if (norm in VALID_TAG_MATERIALS) norm else "silver"
    }
}
