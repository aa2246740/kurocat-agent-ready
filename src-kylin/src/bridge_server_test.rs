use super::*;

#[test]
fn parses_http_byte_ranges_for_audio() {
    assert_eq!(parse_range_header("bytes=0-99", 500), Some((0, 99)));
    assert_eq!(parse_range_header("bytes=100-", 500), Some((100, 499)));
    assert_eq!(parse_range_header("bytes=-50", 500), Some((450, 499)));
    assert_eq!(parse_range_header("bytes=600-700", 500), None);
}

#[test]
fn sanitizes_paths_and_blocks_traversal() {
    assert_eq!(sanitize_path("/"), Some("index.html".to_string()));
    assert_eq!(sanitize_path("/menu.html?v=1"), Some("menu.html".to_string()));
    assert_eq!(sanitize_path("/../etc/passwd"), None);
    assert_eq!(sanitize_path("/assets\\foo"), None);
    assert_eq!(sanitize_path("/%2e%2e/etc/passwd"), None);
    assert_eq!(sanitize_path("/C:/Windows/win.ini"), None);
    assert_eq!(sanitize_path("/./index.html"), None);
    assert_eq!(sanitize_path("/assets/./a.js"), None);
    assert_eq!(sanitize_path("/foo\nbar"), None);
}

#[test]
fn parses_query_params_past_valueless_flags() {
    assert_eq!(parse_query_param("/__kuro_events?foo&token=bar", "token"), Some("bar"));
    assert_eq!(
        parse_query_param("/__kuro_events?label=main&debug&token=abc123", "token"),
        Some("abc123")
    );
    assert_eq!(parse_query_param("/__kuro_events?foo&bar", "token"), None);
}

#[test]
fn generates_valid_init_script_with_label_and_token() {
    let js = build_tauri_shim_js("menu", "deadbeef");
    assert!(js.contains("window.__TAURI_INTERNALS__"));
    assert!(js.contains("window.__TAURI_EVENT_PLUGIN_INTERNALS__"));
    assert!(js.contains("CanvasRenderingContext2D.prototype.roundRect"));
    assert!(js.contains("\"menu\""));
    assert!(js.contains("\"deadbeef\""));
}

#[test]
fn generates_32_char_hex_csprng_token() {
    let tok = generate_session_token().expect("OS entropy available");
    assert_eq!(tok.len(), 32);
    assert!(tok.bytes().all(|b| b.is_ascii_hexdigit()));
}

#[test]
fn rejects_zero_length_suffix_byte_range() {
    assert_eq!(parse_range_header("bytes=-0", 500), None);
    assert_eq!(parse_range_header("bytes=-1", 500), Some((499, 499)));
    assert_eq!(parse_range_header("bytes=-9999", 500), Some((0, 499)));
}

#[test]
fn validates_studio_pack_payload_and_size_cap() {
    let tok = "0123456789abcdef0123456789abcdef";
    let valid = r##"{
        "skin": {
            "id": "kylin-bunny",
            "name": "麒麟兔",
            "furColor": "#ffffff",
            "eyeColorTop": "#2563eb",
            "speciesArchetype": "bunny",
            "earSpring": { "stiffness": 1.6, "dragForce": 0.4, "gravityPower": 0.2, "center": "head" }
        },
        "customActions": [{
            "id": "kylin-nod",
            "name": "点头",
            "durationMs": 800,
            "loop": true,
            "maxCycles": 2,
            "tracks": { "headRotX": [{ "atMs": 0, "value": 0.0 }, { "atMs": 400, "value": 0.25 }] }
        }],
        "equippedAccessories": { "head_top": "party-crown", "desk_left": "coffee-mug" },
        "keyRotations": [{ "id": "thumb_l", "r": 18.0, "rx": 4.2, "ry": 3.5 }]
    }"##.as_bytes();

    let ok_json = validate_studio_pack_http_payload(tok, tok, valid.len(), valid)
        .expect("valid studio pack should pass");
    assert!(ok_json.contains("\"ok\":true"));

    // Token mismatch -> 403
    let bad_tok = validate_studio_pack_http_payload("wrong-token", tok, valid.len(), valid);
    assert_eq!(bad_tok.unwrap_err().0, 403);

    // Oversized > 65536 bytes -> 413
    let huge = vec![b' '; MAX_STUDIO_PACK_BYTES + 1];
    let too_big = validate_studio_pack_http_payload(tok, tok, huge.len(), &huge);
    assert_eq!(too_big.unwrap_err().0, 413);

    // Out-of-bounds earSpring.dragForce > 1.0 -> 422
    let bad_drag = r##"{"skin":{"id":"x","name":"x","furColor":"#111111","eyeColorTop":"#ffffff","earSpring":{"dragForce":1.5}}}"##.as_bytes();
    assert_eq!(
        validate_studio_pack_http_payload(tok, tok, bad_drag.len(), bad_drag)
            .unwrap_err()
            .0,
        422
    );

    // Rotated key missing rx/ry -> 422
    let bad_rot = br#"{"keyRotations":[{"id":"thumb","r":15.0}]}"#;
    assert_eq!(
        validate_studio_pack_http_payload(tok, tok, bad_rot.len(), bad_rot)
            .unwrap_err()
            .0,
        422
    );
}

#[test]
fn validates_studio_pack_rejects_mismatched_content_length() {
    let tok = "0123456789abcdef0123456789abcdef";
    let body = br#"{"equippedAccessories":{"head_top":"top-hat"}}"#;
    assert_eq!(
        validate_studio_pack_http_payload(tok, tok, body.len() + 8, body)
            .unwrap_err()
            .0,
        400
    );
    assert_eq!(
        validate_studio_pack_http_payload(tok, tok, 0, b"")
            .unwrap_err()
            .0,
        400
    );
}
