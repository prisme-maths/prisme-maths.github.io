#!/usr/bin/env python3
"""Script local de vérification avant commit pour PRISME (hors de public/).

Contrôle en une commande :
1. Existence de tous les PDF et fichiers JSON déclarés dans public/data/ressources.json
   (+ chemins relatifs uniquement).
2. Intégrité des banques de quiz (unicité des IDs de quiz, sous-thèmes et questions,
   validité des subthemeId, types et réponses).
3. Intégrité des banques de flashcards (unicité des IDs de paquets et de cartes,
   champs recto/verso non vides).
4. Cohérence du Service Worker (public/sw.js) : existence des CORE_ASSETS et présence
   de tous les fichiers public/css/*.css et public/js/*.js.
5. Alignement des paramètres ?v= dans public/index.html, les imports ES6 (public/js/*.js)
   et CACHE_NAME dans public/sw.js, ainsi que l'absence de tout CDN externe.

Usage :
    python3 scripts/check.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"

VALID_QUIZ_TYPES = {"qcm", "vrai-faux", "numerique", "fraction", "droite-graduee", "geometrie-outils"}
VALID_GEO_MODES = {"perpendiculaire", "parallele"}
VERSION_RE = re.compile(r"^(\d{8})-(\d+)$")


def parse_version_tuple(version_str: str) -> tuple[int, int] | None:
    match = VERSION_RE.match(version_str)
    if not match:
        return None
    return (int(match.group(1)), int(match.group(2)))


def resolve_public_rel(rel_path: str) -> Path | None:
    if not isinstance(rel_path, str) or not rel_path.startswith("./"):
        return None
    clean = rel_path.split("?", 1)[0].split("#", 1)[0]
    candidate = (PUBLIC / clean[2:]).resolve()
    try:
        candidate.relative_to(PUBLIC.resolve())
    except ValueError:
        return None
    return candidate


def check_ressources(errors: list[str], warnings: list[str]) -> tuple[set[Path], set[Path], dict]:
    ressources_path = PUBLIC / "data" / "ressources.json"
    if not ressources_path.is_file():
        errors.append("Fichier introuvable : public/data/ressources.json")
        return set(), set(), {}

    try:
        data = json.loads(ressources_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"JSON invalide dans public/data/ressources.json : {exc}")
        return set(), set(), {}

    referenced_quizzes: set[Path] = set()
    referenced_flashcards: set[Path] = set()
    pdf_count = 0
    chapter_count = 0
    method_count = 0

    for niveau in data.get("niveaux", []):
        niv_id = niveau.get("id", "?")
        seen_ch_nums: set[str] = set()
        for ch in niveau.get("chapitres", []):
            chapter_count += 1
            num = str(ch.get("numero", "?"))
            ch_label = f"{niv_id} CH.{num}"
            if num in seen_ch_nums:
                errors.append(f"Numéro de chapitre dupliqué dans ressources.json : {ch_label}")
            seen_ch_nums.add(num)

            for doc in ch.get("documents", []):
                fichier = doc.get("fichier", "")
                target = resolve_public_rel(fichier)
                if target is None:
                    errors.append(f"[{ch_label}] Chemin PDF non relatif ou invalide : {fichier!r}")
                elif not target.is_file():
                    errors.append(f"[{ch_label}] PDF manquant : {fichier}")
                else:
                    pdf_count += 1

            if ch.get("quiz"):
                quiz_rel = ch["quiz"]
                target = resolve_public_rel(quiz_rel)
                if target is None:
                    errors.append(f"[{ch_label}] Chemin quiz non relatif ou invalide : {quiz_rel!r}")
                elif not target.is_file():
                    errors.append(f"[{ch_label}] Fichier quiz manquant : {quiz_rel}")
                else:
                    referenced_quizzes.add(target)

            if ch.get("flashcards"):
                fc_rel = ch["flashcards"]
                target = resolve_public_rel(fc_rel)
                if target is None:
                    errors.append(f"[{ch_label}] Chemin flashcards non relatif ou invalide : {fc_rel!r}")
                elif not target.is_file():
                    errors.append(f"[{ch_label}] Fichier flashcards manquant : {fc_rel}")
                else:
                    referenced_flashcards.add(target)

            for method in ch.get("methods", []):
                url = method.get("url", "")
                if url:
                    method_count += 1
                    if not re.match(r"^https?://", url):
                        errors.append(f"[{ch_label}] URL méthode invalide : {url!r}")

    stats = {
        "chapters": chapter_count,
        "pdfs": pdf_count,
        "methods": method_count,
    }
    return referenced_quizzes, referenced_flashcards, stats


def check_quizzes(referenced_quizzes: set[Path], errors: list[str], warnings: list[str]) -> dict:
    quiz_dir = PUBLIC / "data" / "quizzes"
    quiz_files = sorted(quiz_dir.glob("*.json")) if quiz_dir.is_dir() else []

    seen_quiz_ids: dict[str, str] = {}
    total_questions = 0
    total_subthemes = 0

    for path in quiz_files:
        rel_name = path.relative_to(ROOT).as_posix()
        if path.resolve() not in {p.resolve() for p in referenced_quizzes}:
            warnings.append(f"Quiz présent sur disque mais non référencé dans ressources.json : {rel_name}")

        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"JSON invalide dans {rel_name} : {exc}")
            continue

        quiz_id = data.get("id")
        if not isinstance(quiz_id, str) or not quiz_id.strip():
            errors.append(f"[{rel_name}] Champ 'id' manquant ou vide")
        elif quiz_id in seen_quiz_ids:
            errors.append(f"[{rel_name}] ID de quiz dupliqué '{quiz_id}' (déjà dans {seen_quiz_ids[quiz_id]})")
        else:
            seen_quiz_ids[quiz_id] = rel_name

        subthemes = data.get("subthemes", [])
        declared_subthemes: set[str] = set()
        if not isinstance(subthemes, list) or not subthemes:
            errors.append(f"[{rel_name}] Liste 'subthemes' absente ou vide")
        else:
            for st in subthemes:
                st_id = st.get("id")
                if not isinstance(st_id, str) or not st_id.strip():
                    errors.append(f"[{rel_name}] Sous-thème sans 'id'")
                elif st_id in declared_subthemes:
                    errors.append(f"[{rel_name}] ID de sous-thème dupliqué : '{st_id}'")
                else:
                    declared_subthemes.add(st_id)
                    total_subthemes += 1

        questions = data.get("questions", [])
        seen_q_ids: set[str] = set()
        if not isinstance(questions, list) or not questions:
            errors.append(f"[{rel_name}] Liste 'questions' absente ou vide")
            continue

        for idx, q in enumerate(questions, start=1):
            total_questions += 1
            q_id = q.get("id")
            q_tag = f"{rel_name}#{q_id or idx}"

            if not isinstance(q_id, str) or not q_id.strip():
                errors.append(f"[{q_tag}] Question sans 'id'")
            elif q_id in seen_q_ids:
                errors.append(f"[{rel_name}] ID de question dupliqué : '{q_id}'")
            else:
                seen_q_ids.add(q_id)

            st_id = q.get("subthemeId")
            if declared_subthemes and st_id not in declared_subthemes:
                errors.append(
                    f"[{q_tag}] subthemeId '{st_id}' introuvable dans subthemes ({sorted(declared_subthemes)})"
                )

            q_type = q.get("type")
            if q_type not in VALID_QUIZ_TYPES:
                errors.append(f"[{q_tag}] Type de question inconnu : {q_type!r}")
                continue

            if "calculatrice" in q and not isinstance(q["calculatrice"], bool):
                errors.append(f"[{q_tag}] Champ 'calculatrice' non booléen : {q['calculatrice']!r}")

            if q_type == "qcm":
                choix = q.get("choix")
                if not isinstance(choix, list) or len(choix) < 2:
                    errors.append(f"[{q_tag}] QCM sans liste 'choix' valide")
                elif q.get("reponse") not in choix:
                    errors.append(f"[{q_tag}] Réponse QCM absente de 'choix' : {q.get('reponse')!r}")
            elif q_type == "vrai-faux":
                if not isinstance(q.get("reponse"), bool):
                    errors.append(f"[{q_tag}] Réponse vrai-faux non booléenne : {q.get('reponse')!r}")
            elif q_type == "numerique":
                rep = q.get("reponse")
                if isinstance(rep, bool) or not isinstance(rep, (int, float)):
                    errors.append(f"[{q_tag}] Réponse numérique invalide : {rep!r}")
            elif q_type == "fraction":
                rep = q.get("reponse")
                ok_frac = False
                if isinstance(rep, str) and re.match(r"^-?\d+\s*/\s*-?[1-9]\d*$", rep.strip()):
                    ok_frac = True
                elif (
                    isinstance(rep, dict)
                    and isinstance(rep.get("num"), int)
                    and not isinstance(rep.get("num"), bool)
                    and isinstance(rep.get("den"), int)
                    and not isinstance(rep.get("den"), bool)
                    and rep.get("den") != 0
                ):
                    ok_frac = True
                if not ok_frac:
                    errors.append(f"[{q_tag}] Réponse fraction invalide : {rep!r}")
                if "irreductible" in q and not isinstance(q["irreductible"], bool):
                    errors.append(f"[{q_tag}] Champ 'irreductible' non booléen : {q['irreductible']!r}")
            elif q_type == "droite-graduee":
                rep = q.get("reponse")
                droite = q.get("droite")
                if isinstance(rep, bool) or not isinstance(rep, (int, float)):
                    errors.append(f"[{q_tag}] Réponse droite-graduee invalide : {rep!r}")
                if not isinstance(droite, dict) or not {"min", "max", "pasSecondaire"}.issubset(droite):
                    errors.append(f"[{q_tag}] Configuration 'droite' incomplète")
            elif q_type == "geometrie-outils":
                if q.get("mode") not in VALID_GEO_MODES:
                    errors.append(f"[{q_tag}] Mode geometrie-outils inconnu : {q.get('mode')!r}")
                scene = q.get("scene")
                if not isinstance(scene, dict) or "droite" not in scene or "point" not in scene:
                    errors.append(f"[{q_tag}] Configuration 'scene' incomplète")

    return {
        "quiz_files": len(quiz_files),
        "subthemes": total_subthemes,
        "questions": total_questions,
    }


def check_flashcards(referenced_flashcards: set[Path], errors: list[str], warnings: list[str]) -> dict:
    fc_dir = PUBLIC / "data" / "flashcards"
    fc_files = sorted(fc_dir.glob("*.json")) if fc_dir.is_dir() else []

    seen_deck_ids: dict[str, str] = {}
    total_cards = 0

    for path in fc_files:
        rel_name = path.relative_to(ROOT).as_posix()
        if path.resolve() not in {p.resolve() for p in referenced_flashcards}:
            warnings.append(f"Flashcards présentes sur disque mais non référencées dans ressources.json : {rel_name}")

        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"JSON invalide dans {rel_name} : {exc}")
            continue

        deck_id = data.get("id")
        if not isinstance(deck_id, str) or not deck_id.strip():
            errors.append(f"[{rel_name}] Champ 'id' manquant ou vide")
        elif deck_id in seen_deck_ids:
            errors.append(f"[{rel_name}] ID de flashcards dupliqué '{deck_id}' (déjà dans {seen_deck_ids[deck_id]})")
        else:
            seen_deck_ids[deck_id] = rel_name

        cartes = data.get("cartes", [])
        seen_card_ids: set[str] = set()
        if not isinstance(cartes, list) or not cartes:
            errors.append(f"[{rel_name}] Liste 'cartes' absente ou vide")
            continue

        for idx, card in enumerate(cartes, start=1):
            total_cards += 1
            c_id = card.get("id")
            if not isinstance(c_id, str) or not c_id.strip():
                errors.append(f"[{rel_name}#{idx}] Carte sans 'id'")
            elif c_id in seen_card_ids:
                errors.append(f"[{rel_name}] ID de carte dupliqué : '{c_id}'")
            else:
                seen_card_ids.add(c_id)

            if not isinstance(card.get("recto"), str) or not card["recto"].strip():
                errors.append(f"[{rel_name}#{c_id or idx}] Champ 'recto' vide")
            if not isinstance(card.get("verso"), str) or not card["verso"].strip():
                errors.append(f"[{rel_name}#{c_id or idx}] Champ 'verso' vide")

    return {
        "fc_files": len(fc_files),
        "cards": total_cards,
    }


def check_sw_and_versions(errors: list[str], warnings: list[str]) -> dict:
    sw_path = PUBLIC / "sw.js"
    index_path = PUBLIC / "index.html"
    js_dir = PUBLIC / "js"
    css_dir = PUBLIC / "css"

    if not sw_path.is_file():
        errors.append("Fichier introuvable : public/sw.js")
        return {}
    if not index_path.is_file():
        errors.append("Fichier introuvable : public/index.html")
        return {}

    sw_text = sw_path.read_text(encoding="utf-8")
    cache_match = re.search(r"const\s+CACHE_NAME\s*=\s*['\"]prisme-offline-v([^'\"]+)['\"]", sw_text)
    if not cache_match:
        errors.append("CACHE_NAME introuvable ou mal formaté dans public/sw.js")
        sw_version = None
    else:
        sw_version = cache_match.group(1)
        if parse_version_tuple(sw_version) is None:
            errors.append(f"Format de version CACHE_NAME invalide dans public/sw.js : {sw_version!r}")

    core_block = re.search(r"const\s+CORE_ASSETS\s*=\s*\[(.*?)\];", sw_text, re.DOTALL)
    core_assets: list[str] = []
    if not core_block:
        errors.append("Liste CORE_ASSETS introuvable dans public/sw.js")
    else:
        core_assets = re.findall(r"['\"]([^'\"]+)['\"]", core_block.group(1))
        seen_core: set[str] = set()
        for asset in core_assets:
            if asset in seen_core:
                errors.append(f"Doublon dans CORE_ASSETS (public/sw.js) : {asset}")
            seen_core.add(asset)
            if asset == "./":
                continue
            target = resolve_public_rel(asset)
            if target is None or not target.is_file():
                errors.append(f"Asset manquant référencé dans CORE_ASSETS (public/sw.js) : {asset}")

        for js_file in sorted(js_dir.glob("*.js")):
            expected = f"./js/{js_file.name}"
            if expected not in seen_core:
                errors.append(f"Module JS absent de CORE_ASSETS dans public/sw.js : {expected}")
        for css_file in sorted(css_dir.glob("*.css")):
            expected = f"./css/{css_file.name}"
            if expected not in seen_core:
                errors.append(f"Feuille CSS absente de CORE_ASSETS dans public/sw.js : {expected}")

    # Vérification de public/index.html : zéro CDN + validité des ?v=
    index_text = index_path.read_text(encoding="utf-8")
    all_versions: list[tuple[str, str, str]] = []  # (source, asset, version)
    module_versions: dict[str, dict[str, list[str]]] = {}  # module_rel -> {version: [importers]}

    for tag_match in re.finditer(r"<(?:link|script)\b[^>]*>", index_text):
        tag = tag_match.group(0)
        attr_match = re.search(r'\b(?:href|src)=["\']([^"\']+)["\']', tag)
        if not attr_match:
            continue
        url = attr_match.group(1)
        rel_match = re.search(r'\brel=["\']([^"\']+)["\']', tag)
        rel_val = rel_match.group(1) if rel_match else ""

        # Autorise uniquement les balises SEO/OG/canonical à référencer https://
        if url.startswith(("http://", "https://", "//")):
            if rel_val != "canonical":
                errors.append(f"Dépendance externe (CDN) détectée dans public/index.html : {url}")
            continue

        target = resolve_public_rel(url)
        if target is None or not target.is_file():
            errors.append(f"Asset introuvable référencé dans public/index.html : {url}")
            continue

        if "?v=" in url:
            base_url, ver = url.split("?v=", 1)
            if parse_version_tuple(ver) is None:
                errors.append(f"Paramètre ?v= invalide dans public/index.html : {url}")
            else:
                all_versions.append(("public/index.html", base_url, ver))
                if base_url.startswith("./js/"):
                    module_versions.setdefault(base_url, {}).setdefault(ver, []).append("public/index.html")
        elif target.suffix in {".css", ".js"}:
            errors.append(f"Paramètre ?v= manquant dans public/index.html pour : {url}")

    # Vérification des imports ES6 dans public/js/*.js
    import_re = re.compile(r"""(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\./[^'"]+\.js(?:\?v=[^'"]+)?)['"]""")
    for js_file in sorted(js_dir.glob("*.js")):
        rel_src = f"public/js/{js_file.name}"
        text = js_file.read_text(encoding="utf-8")
        for imp_match in import_re.finditer(text):
            imp_url = imp_match.group(1)
            if "?v=" not in imp_url:
                errors.append(f"Import ES6 sans ?v= dans {rel_src} : {imp_url}")
                continue
            base_imp, ver = imp_url.split("?v=", 1)
            canonical_module = f"./js/{base_imp[2:]}"
            target = resolve_public_rel(canonical_module)
            if target is None or not target.is_file():
                errors.append(f"Module importé introuvable dans {rel_src} : {imp_url}")
                continue
            if parse_version_tuple(ver) is None:
                errors.append(f"Paramètre ?v= invalide dans {rel_src} : {imp_url}")
                continue
            all_versions.append((rel_src, canonical_module, ver))
            module_versions.setdefault(canonical_module, {}).setdefault(ver, []).append(rel_src)

    # 1. Cohérence par module : un même module importé à plusieurs endroits doit avoir le même ?v=
    for mod_path, ver_map in sorted(module_versions.items()):
        if len(ver_map) > 1:
            details = ", ".join(f"v={v} ({', '.join(srcs)})" for v, srcs in sorted(ver_map.items()))
            errors.append(f"Désynchronisation ?v= pour {mod_path} : {details}")

    # 2. Alignement avec sw.js : CACHE_NAME doit être aligné sur la version ?v= la plus récente
    if sw_version and all_versions:
        sw_tuple = parse_version_tuple(sw_version)
        max_ver_entry = max(all_versions, key=lambda item: parse_version_tuple(item[2]) or (0, 0))
        max_tuple = parse_version_tuple(max_ver_entry[2])
        if sw_tuple and max_tuple:
            if sw_tuple < max_tuple:
                errors.append(
                    f"CACHE_NAME dans public/sw.js (v{sw_version}) est en retard par rapport à "
                    f"{max_ver_entry[1]}?v={max_ver_entry[2]} (dans {max_ver_entry[0]})"
                )
            elif sw_tuple > max_tuple:
                warnings.append(
                    f"CACHE_NAME dans public/sw.js (v{sw_version}) est plus récent que le dernier ?v= "
                    f"({max_ver_entry[2]})"
                )

        # Vérifie aussi que app.js dans index.html suit bien CACHE_NAME
        app_vers = list(module_versions.get("./js/app.js", {}).keys())
        if len(app_vers) == 1 and app_vers[0] != sw_version:
            errors.append(
                f"public/index.html charge app.js?v={app_vers[0]} alors que public/sw.js est en v{sw_version}"
            )

    return {
        "sw_version": sw_version or "?",
        "core_assets": len(core_assets),
        "es_modules": len(module_versions),
    }


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    ref_quizzes, ref_fc, res_stats = check_ressources(errors, warnings)
    quiz_stats = check_quizzes(ref_quizzes, errors, warnings)
    fc_stats = check_flashcards(ref_fc, errors, warnings)
    sw_stats = check_sw_and_versions(errors, warnings)

    print("=== Vérification PRISME ===")
    print(
        f"• ressources.json : {res_stats.get('chapters', 0)} chapitres, "
        f"{res_stats.get('pdfs', 0)} PDF, {res_stats.get('methods', 0)} vidéos Méthodes"
    )
    print(
        f"• Quiz            : {quiz_stats.get('quiz_files', 0)} fichiers, "
        f"{quiz_stats.get('subthemes', 0)} sous-thèmes, {quiz_stats.get('questions', 0)} questions"
    )
    print(
        f"• Flashcards      : {fc_stats.get('fc_files', 0)} fichiers, "
        f"{fc_stats.get('cards', 0)} cartes"
    )
    print(
        f"• Cache & modules : sw.js v{sw_stats.get('sw_version', '?')} "
        f"({sw_stats.get('core_assets', 0)} CORE_ASSETS, {sw_stats.get('es_modules', 0)} modules ES6 vérifiés)"
    )

    if warnings:
        print(f"\nAvertissements ({len(warnings)}) :")
        for w in warnings:
            print(f"  ! {w}")

    if errors:
        print(f"\nErreurs ({len(errors)}) :")
        for e in errors:
            print(f"  ✗ {e}")
        return 1

    print("\n✓ Tout est cohérent et prêt pour commit.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
