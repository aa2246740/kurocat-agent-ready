package com.kurocat.pet

private fun expectTrue(cond: Boolean, message: String) {
    if (!cond) {
        throw AssertionError(message)
    }
}

private fun expectFalse(cond: Boolean, message: String) {
    if (cond) {
        throw AssertionError(message)
    }
}

private fun expectEquals(expected: Any?, actual: Any?, message: String) {
    if (expected != actual) {
        throw AssertionError("$message (expected=$expected, actual=$actual)")
    }
}

fun testCorePasswordLabelsAndCamelCase() {
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("密码"), "Chinese password label")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("请输入交易密码"), "Financial password label")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("请输入登录口令"), "Passphrase label")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Account Password"), "Combined account password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("loginPassword"), "camelCase loginPassword")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("trade_pwd"), "snake_case trade_pwd")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("PIN"), "PIN token")
}

fun testSearchAndEditorDenylistPreventsFalsePositives() {
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel(""), "Empty label")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel(null), "Null label")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("搜索密码管理器"), "Chinese search password manager")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("Search password"), "English search password")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("请输入验证码"), "OTP code field")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("Shipping address"), "Address field")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("spinner"), "Substring pin inside spinner")
    expectFalse(
        KuroPrivacyRules.looksLikePasswordFieldLabel(
            "这是一段超过六十四个字符的非常长的普通文档内容哪怕里面提到了密码两个字也绝对不能被误判为密码输入框以免正文编辑闭眼测试文本"
        ),
        "Over-64-codepoint prose should not match"
    )
}

fun testCustomPasswordClassAndWindowMatchers() {
    expectTrue(KuroPrivacyRules.isCustomPasswordClass("com.alipay.mobile.SafeEditText"), "SafeEditText class")
    expectTrue(KuroPrivacyRules.isCustomPasswordClass("com.bank.ui.PinInputView"), "PinInputView class")
    expectFalse(KuroPrivacyRules.isCustomPasswordClass("androidx.recyclerview.widget.RecyclerView"), "RecyclerView excluded")
    expectFalse(KuroPrivacyRules.isCustomPasswordClass("com.travel.PassengerCardView"), "Passenger excluded")

    expectTrue(KuroPrivacyRules.matchesPasswordWindowToken("请输入支付密码", checkDeny = true), "Payment password window")
    expectTrue(KuroPrivacyRules.matchesPasswordWindowToken("com.bank.PayPwdDialog", checkDeny = false), "PayPwdDialog class")
    expectFalse(KuroPrivacyRules.matchesPasswordWindowToken("搜索支付密码设置", checkDeny = true), "Search window denied")
}

fun testImePackageClassifierExcludesNonImeWords() {
    expectTrue(
        KuroPrivacyRules.isImePackageCandidate("com.google.android.inputmethod.latin", "com.kurocat.pet"),
        "Gboard package"
    )
    expectTrue(
        KuroPrivacyRules.isImePackageCandidate("com.sohu.inputmethod.sogou", "com.kurocat.pet"),
        "Sogou IME package"
    )
    expectTrue(
        KuroPrivacyRules.isImePackageCandidate("com.vendor.kylinime", "com.kurocat.pet"),
        "Custom *ime segment"
    )
    expectFalse(
        KuroPrivacyRules.isImePackageCandidate("com.bilibili.anime", "com.kurocat.pet"),
        "Anime app must not match *ime"
    )
    expectFalse(
        KuroPrivacyRules.isImePackageCandidate("com.amazon.prime", "com.kurocat.pet"),
        "Prime app must not match *ime"
    )
    expectFalse(
        KuroPrivacyRules.isImePackageCandidate("com.kurocat.pet", "com.kurocat.pet"),
        "Own package excluded from IME candidate"
    )
}

fun testCatNameTagUnicodeCodePointTruncation() {
    expectEquals("小黑猫 Kuro", KuroPrivacyRules.normalizeTagName("  小黑猫   Kuro12345 "), "Whitespace + 8-cp limit")
    expectEquals("🐱🐾🌸🍊🐄🤎🐳✨", KuroPrivacyRules.normalizeTagName("🐱🐾🌸🍊🐄🤎🐳✨EXTRA"), "Surrogate-pair emoji 8-cp limit")
    expectEquals("", KuroPrivacyRules.normalizeTagName("   "), "Blank tag name")
    expectEquals("gold", KuroPrivacyRules.normalizeTagMaterial(" GOLD "), "Uppercase gold")
    expectEquals("crimson", KuroPrivacyRules.normalizeTagMaterial("crimson"), "Valid crimson")
    expectEquals("silver", KuroPrivacyRules.normalizeTagMaterial("wood"), "Fallback silver")
}

fun testMultilingualPasswordFieldLabels() {
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("パスワード"), "Japanese password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("비밀번호"), "Korean password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Пароль"), "Russian password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Contraseña"), "Spanish password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Digite sua senha"), "Portuguese password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Passwort"), "German password")
    expectTrue(KuroPrivacyRules.looksLikePasswordFieldLabel("Mot de passe"), "French password")

    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("パスワードを検索"), "Japanese search denied")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("Pesquisar senha"), "Portuguese search denied")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("Buscar contraseña"), "Spanish search denied")
    expectFalse(KuroPrivacyRules.looksLikePasswordFieldLabel("Поиск пароля"), "Russian search denied")
}


fun testStudioSchemaNormalizationAndSlotExclusivity() {
    expectEquals("bunny", KuroStudioSchema.normalizeSpeciesArchetype(" BUNNY "), "Species bunny")
    expectEquals("cat", KuroStudioSchema.normalizeSpeciesArchetype("dragon"), "Fallback species cat")
    expectEquals("split-ergo", KuroStudioSchema.normalizeKeyboardLayout("split-ergo"), "Split ergo layout")
    expectEquals("compact-40", KuroStudioSchema.normalizeKeyboardLayout("compact-40"), "Compact 40 layout")
    expectEquals("65", KuroStudioSchema.normalizeKeyboardLayout("unknown"), "Fallback layout 65")
    expectEquals("retro-typewriter", KuroStudioSchema.normalizeKeyboardProfile(" RETRO-TYPEWRITER "), "Typewriter profile")
    expectEquals("combo-heatmap", KuroStudioSchema.normalizeKeyboardVfx("combo-heatmap"), "Heatmap vfx")

    expectTrue(KuroStudioSchema.validateEarSpringBounds(1.8, 0.45, 0.15, "head"), "Valid ear spring")
    expectFalse(KuroStudioSchema.validateEarSpringBounds(1.8, 1.25, 0.15, "head"), "DragForce > 1.0 rejected")
    expectFalse(KuroStudioSchema.validateActionLoopBounds(800, loop = true, maxCycles = null), "Loop missing maxCycles rejected")
    expectTrue(KuroStudioSchema.validateActionLoopBounds(800, loop = true, maxCycles = 5), "Loop with maxCycles accepted")
    expectFalse(KuroStudioSchema.validateKeyRotation(18.0, null, 3.5), "Rotated key without rx rejected")
    expectTrue(KuroStudioSchema.validateKeyRotation(18.0, 4.2, 3.5), "Rotated key with explicit pivot accepted")

    expectTrue(KuroStudioSchema.BUILTIN_ACCESSORY_SLOTS.size >= 19, "At least 19 built-in accessories")
    var eq = KuroStudioSchema.emptyEquippedMap()
    eq = KuroStudioSchema.equipSlotExclusive(eq, "head_top", "top-hat") ?: error("top-hat")
    expectEquals("top-hat", eq["head_top"], "Equipped top-hat")
    eq = KuroStudioSchema.equipSlotExclusive(eq, "head_top", "party-crown") ?: error("party-crown")
    expectEquals("party-crown", eq["head_top"], "Slot exclusivity replaced top-hat with party-crown")
    expectEquals(null, KuroStudioSchema.equipSlotExclusive(eq, "head_top", "coffee-mug"), "Desk prop rejected in head_top")
}


fun testStudioIdSanitizerRejectsPunctuationOnlyIds() {
    expectEquals("", KuroStudioSchema.sanitizeStudioId("___"), "Underscore-only id rejected")
    expectEquals("", KuroStudioSchema.sanitizeStudioId("--__--"), "Hyphen-underscore id rejected")
    expectEquals("miffy-2", KuroStudioSchema.sanitizeStudioId(" _Miffy 2_ "), "Leading/trailing underscores trimmed")
    expectEquals(
        null,
        KuroStudioSchema.equipSlotExclusive(KuroStudioSchema.emptyEquippedMap(), "head_top", "___", mapOf("" to "head_top")),
        "Empty sanitized id cannot equip"
    )
}


fun testStudioRejectsCustomAccessoryWithInvalidDefSlot() {
    val badCustom = mapOf("phantom-cape" to "back_cape")
    expectEquals(
        null,
        KuroStudioSchema.equipSlotExclusive(KuroStudioSchema.emptyEquippedMap(), "desk_left", "phantom-cape", badCustom),
        "Custom accessory with invalid declared slot must be rejected"
    )
    val goodCustom = mapOf("jade-cup" to "desk_right")
    val eq = KuroStudioSchema.equipSlotExclusive(KuroStudioSchema.emptyEquippedMap(), "desk_left", "jade-cup", goodCustom)
    expectEquals("jade-cup", eq?.get("desk_left"), "Valid desk custom accessory equips cleanly")
}


fun testNaiwaEditionStudioCompatibility() {
    expectEquals("frog", KuroStudioSchema.normalizeSpeciesArchetype(" FROG "), "Frog archetype normalized")
    expectTrue(KuroStudioSchema.validateEarSpringBounds(2.8, 0.65, 0.08, "head"), "Naiwa head-space ear spring")
    expectTrue(KuroStudioSchema.validateActionLoopBounds(760, loop = true, maxCycles = 5), "Naiwa belly-laugh loop bounds")
    expectTrue(KuroStudioSchema.validateKeyRotation(30.0, 6.2, 3.88), "Split-ergo thumb key pivot")

    val naiwaSlots = mapOf(
        "naiwa-beret-gold" to "head_top",
        "naiwa-goggle-shades" to "eyes",
        "naiwa-sea-salt-bib" to "neck",
        "naiwa-lemon-tea" to "desk_left",
        "naiwa-sea-salt-cap" to "desk_right",
        "naiwa-big-enter" to "desk_right",
    )
    var eq = KuroStudioSchema.emptyEquippedMap()
    eq = KuroStudioSchema.equipSlotExclusive(eq, "head_top", "naiwa-beret-gold", naiwaSlots) ?: error("beret")
    eq = KuroStudioSchema.equipSlotExclusive(eq, "eyes", "naiwa-goggle-shades", naiwaSlots) ?: error("shades")
    eq = KuroStudioSchema.equipSlotExclusive(eq, "neck", "naiwa-sea-salt-bib", naiwaSlots) ?: error("bib")
    eq = KuroStudioSchema.equipSlotExclusive(eq, "desk_left", "naiwa-lemon-tea", naiwaSlots) ?: error("lemon-tea")
    eq = KuroStudioSchema.equipSlotExclusive(eq, "desk_right", "naiwa-sea-salt-cap", naiwaSlots) ?: error("sea-salt-cap")
    expectEquals("naiwa-beret-gold", eq["head_top"], "Equipped Naiwa beret")
    expectEquals("naiwa-lemon-tea", eq["desk_left"], "Equipped lemon tea left")
    expectEquals("naiwa-sea-salt-cap", eq["desk_right"], "Equipped sea salt cap right")
}

private val ALL_CASES: List<Pair<String, () -> Unit>> = listOf(
    "testCorePasswordLabelsAndCamelCase" to ::testCorePasswordLabelsAndCamelCase,
    "testSearchAndEditorDenylistPreventsFalsePositives" to ::testSearchAndEditorDenylistPreventsFalsePositives,
    "testCustomPasswordClassAndWindowMatchers" to ::testCustomPasswordClassAndWindowMatchers,
    "testImePackageClassifierExcludesNonImeWords" to ::testImePackageClassifierExcludesNonImeWords,
    "testCatNameTagUnicodeCodePointTruncation" to ::testCatNameTagUnicodeCodePointTruncation,
    "testMultilingualPasswordFieldLabels" to ::testMultilingualPasswordFieldLabels,
    "testStudioSchemaNormalizationAndSlotExclusivity" to ::testStudioSchemaNormalizationAndSlotExclusivity,
    "testStudioIdSanitizerRejectsPunctuationOnlyIds" to ::testStudioIdSanitizerRejectsPunctuationOnlyIds,
    "testStudioRejectsCustomAccessoryWithInvalidDefSlot" to ::testStudioRejectsCustomAccessoryWithInvalidDefSlot,
    "testNaiwaEditionStudioCompatibility" to ::testNaiwaEditionStudioCompatibility,
)

fun main(args: Array<String>) {
    if (args.isNotEmpty() && args[0] == "--list") {
        for ((name, _) in ALL_CASES) {
            println(name)
        }
        return
    }
    val selected = if (args.size >= 2 && args[0] == "--case") {
        ALL_CASES.filter { it.first == args[1] }
    } else {
        ALL_CASES
    }
    if (selected.isEmpty()) {
        println("RESULT\tERROR\t${args.getOrNull(1) ?: "unknown"}\tcase not found")
        kotlin.system.exitProcess(1)
    }
    var failed = false
    for ((name, fn) in selected) {
        try {
            fn()
            println("RESULT\tPASS\t$name\t")
        } catch (err: AssertionError) {
            failed = true
            val msg = (err.message ?: "assertion failed").replace(Regex("\\s+"), " ").take(200)
            println("RESULT\tFAIL\t$name\t$msg")
        } catch (err: Throwable) {
            failed = true
            val msg = "${err.javaClass.simpleName}: ${err.message ?: ""}".replace(Regex("\\s+"), " ").take(200)
            println("RESULT\tERROR\t$name\t$msg")
        }
    }
    if (failed) {
        kotlin.system.exitProcess(1)
    }
}
