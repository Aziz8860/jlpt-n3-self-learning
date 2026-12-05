"""Validate all JLPT N3 JSON datasets in data/manifest.json, official answers, romaji, and bundle.js."""

import json
import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

EXPECTED_ANSWERS_BY_EXAM = {
    "2023-07": {
        # Vocabulary (35)
        "V01": 3, "V02": 3, "V03": 4, "V04": 4, "V05": 1, "V06": 2, "V07": 2, "V08": 1,
        "V09": 3, "V10": 2, "V11": 1, "V12": 3, "V13": 4, "V14": 1,
        "V15": 1, "V16": 2, "V17": 4, "V18": 2, "V19": 3, "V20": 4, "V21": 3, "V22": 3, "V23": 1, "V24": 1, "V25": 4,
        "V26": 4, "V27": 3, "V28": 4, "V29": 2, "V30": 1,
        "V31": 2, "V32": 1, "V33": 3, "V34": 2, "V35": 4,
        # Grammar (22)
        "G01": 4, "G02": 3, "G03": 4, "G04": 1, "G05": 2, "G06": 4, "G07": 4, "G08": 2, "G09": 3, "G10": 3, "G11": 2, "G12": 1, "G13": 3,
        "G14": 2, "G15": 1, "G16": 1, "G17": 3, "G18": 4,
        "G19": 1, "G20": 3, "G21": 2, "G22": 2,
        # Reading (16)
        "R23": 3, "R24": 2, "R25": 1, "R26": 2,
        "R27": 2, "R28": 4, "R29": 3, "R30": 3, "R31": 4, "R32": 1,
        "R33": 3, "R34": 4, "R35": 4, "R36": 1,
        "R37": 4, "R38": 2,
    },
    "2024-07": {
        # Vocabulary (35)
        "V01": 3, "V02": 3, "V03": 1, "V04": 1, "V05": 4, "V06": 2, "V07": 2, "V08": 4,
        "V09": 3, "V10": 4, "V11": 1, "V12": 3, "V13": 1, "V14": 2,
        "V15": 3, "V16": 3, "V17": 1, "V18": 2, "V19": 2, "V20": 4, "V21": 2, "V22": 1, "V23": 4, "V24": 3, "V25": 1,
        "V26": 2, "V27": 2, "V28": 1, "V29": 4, "V30": 3,
        "V31": 4, "V32": 3, "V33": 4, "V34": 2, "V35": 1,
        # Grammar (22)
        "G01": 4, "G02": 2, "G03": 1, "G04": 2, "G05": 2, "G06": 1, "G07": 1, "G08": 4, "G09": 3, "G10": 1, "G11": 3, "G12": 2, "G13": 3,
        "G14": 4, "G15": 2, "G16": 3, "G17": 4, "G18": 1,
        "G19": 3, "G20": 4, "G21": 2, "G22": 1,
        # Reading (16)
        "R23": 4, "R24": 3, "R25": 1, "R26": 4,
        "R27": 1, "R28": 2, "R29": 4, "R30": 2, "R31": 2, "R32": 2,
        "R33": 3, "R34": 4, "R35": 3, "R36": 1,
        "R37": 3, "R38": 4,
    },
    "2024-12": {
        # Vocabulary (35)
        "V01": 2, "V02": 3, "V03": 2, "V04": 4, "V05": 1, "V06": 1, "V07": 3, "V08": 4,
        "V09": 1, "V10": 1, "V11": 4, "V12": 2, "V13": 3, "V14": 3,
        "V15": 4, "V16": 3, "V17": 4, "V18": 2, "V19": 1, "V20": 3, "V21": 1, "V22": 3, "V23": 1, "V24": 2, "V25": 2,
        "V26": 1, "V27": 2, "V28": 2, "V29": 4, "V30": 3,
        "V31": 4, "V32": 1, "V33": 4, "V34": 3, "V35": 2,
        # Grammar (22)
        "G01": 2, "G02": 3, "G03": 4, "G04": 3, "G05": 1, "G06": 2, "G07": 3, "G08": 3, "G09": 4, "G10": 1, "G11": 4, "G12": 4, "G13": 2,
        "G14": 2, "G15": 3, "G16": 4, "G17": 2, "G18": 1,
        "G19": 1, "G20": 2, "G21": 3, "G22": 4,
        # Reading (16)
        "R23": 3, "R24": 4, "R25": 2, "R26": 2,
        "R27": 3, "R28": 1, "R29": 1, "R30": 4, "R31": 2, "R32": 2,
        "R33": 4, "R34": 4, "R35": 4, "R36": 3,
        "R37": 1, "R38": 3,
    },
}


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def validate_exam(exam_entry: dict) -> dict:
    exam_id = exam_entry["id"]
    require_romaji = bool(exam_entry.get("has_romaji", False))
    expected_answers = EXPECTED_ANSWERS_BY_EXAM[exam_id]

    q_data = load_json(ROOT_DIR / exam_entry["questions_path"])
    a_data = load_json(ROOT_DIR / exam_entry["answer_key_path"])

    questions = q_data.get("questions", [])
    passages = q_data.get("passages", {})
    answers = a_data.get("answers", {})
    passage_translations = a_data.get("passage_translations", {})

    assert len(questions) == 73, f"[{exam_id}] Expected 73 questions, got {len(questions)}"
    section_counts = {"vocabulary": 0, "grammar": 0, "reading": 0}
    for q in questions:
        sec = q.get("section")
        assert sec in section_counts, f"[{exam_id}] Unexpected section {sec} on {q.get('id')}"
        section_counts[sec] += 1

    assert section_counts == {"vocabulary": 35, "grammar": 22, "reading": 16}, (
        f"[{exam_id}] Unexpected section counts: {section_counts}"
    )

    q_ids = [q["id"] for q in questions]
    assert len(q_ids) == len(set(q_ids)), f"[{exam_id}] Duplicate question IDs"
    assert set(q_ids) == set(expected_answers.keys()), f"[{exam_id}] Question IDs mismatch"
    assert set(answers.keys()) == set(q_ids), f"[{exam_id}] Answer key IDs mismatch"

    for q in questions:
        qid = q["id"]
        ans = answers[qid]
        assert isinstance(q.get("options"), list) and len(q["options"]) == 4, f"[{exam_id}] {qid}: options len != 4"
        assert all(isinstance(o, str) and o.strip() for o in q["options"]), f"[{exam_id}] {qid}: empty option"

        expected_ans = expected_answers[qid]
        assert ans.get("answer") == expected_ans, (
            f"[{exam_id}] {qid}: answer {ans.get('answer')} != expected {expected_ans}"
        )
        assert ans.get("answer_text") == q["options"][expected_ans - 1], (
            f"[{exam_id}] {qid}: answer_text '{ans.get('answer_text')}' != option '{q['options'][expected_ans - 1]}'"
        )
        assert isinstance(ans.get("options_id"), list) and len(ans["options_id"]) == 4, (
            f"[{exam_id}] {qid}: options_id len != 4"
        )
        assert all(isinstance(o, str) and o.strip() for o in ans["options_id"]), (
            f"[{exam_id}] {qid}: empty options_id"
        )
        assert isinstance(ans.get("prompt_id"), str) and ans["prompt_id"].strip(), (
            f"[{exam_id}] {qid}: missing prompt_id"
        )
        assert isinstance(ans.get("explanation_id"), str) and ans["explanation_id"].strip(), (
            f"[{exam_id}] {qid}: missing explanation_id"
        )

        if require_romaji:
            assert isinstance(ans.get("prompt_romaji"), str) and ans["prompt_romaji"].strip(), (
                f"[{exam_id}] {qid}: missing prompt_romaji"
            )
            assert isinstance(ans.get("options_romaji"), list) and len(ans["options_romaji"]) == 4, (
                f"[{exam_id}] {qid}: options_romaji len != 4"
            )
            assert all(isinstance(r, str) and r.strip() for r in ans["options_romaji"]), (
                f"[{exam_id}] {qid}: empty options_romaji"
            )
            bullet_count = ans["explanation_id"].count("•")
            assert bullet_count >= 3, (
                f"[{exam_id}] {qid}: expected >= 3 distractor bullets ('•'), found {bullet_count}"
            )

        pref = q.get("passage_ref")
        if pref:
            assert pref in passages, f"[{exam_id}] {qid}: passage_ref {pref} not in passages"
            assert pref in passage_translations and passage_translations[pref].strip(), (
                f"[{exam_id}] {qid}: passage_ref {pref} missing translation"
            )

        if q["section"] == "grammar" and q["mondai"] == 2:
            seq = ans.get("order_sequence")
            assert isinstance(seq, list) and sorted(seq) == [1, 2, 3, 4], f"[{exam_id}] {qid}: invalid order_sequence"
            slots = re.findall(r"__|★", q.get("star_template", ""))
            assert len(slots) == 4 and slots.count("★") == 1, (
                f"[{exam_id}] {qid}: star_template must contain 4 slots with 1 ★, got {slots}"
            )
            star_idx = slots.index("★")
            assert seq[star_idx] == expected_ans, (
                f"[{exam_id}] {qid}: slot {star_idx + 1} (★) item {seq[star_idx]} != expected {expected_ans}"
            )
            assert isinstance(ans.get("ordered_sentence"), str) and ans["ordered_sentence"].strip(), (
                f"[{exam_id}] {qid}: missing ordered_sentence"
            )
            if require_romaji:
                assert isinstance(ans.get("ordered_sentence_romaji"), str) and ans["ordered_sentence_romaji"].strip(), (
                    f"[{exam_id}] {qid}: missing ordered_sentence_romaji"
                )

    return {"id": exam_id, "questions": len(questions), "passages": len(passages), "romaji": require_romaji}


def main() -> None:
    manifest = load_json(DATA_DIR / "manifest.json")
    exams = manifest.get("exams", [])
    assert exams, "manifest.exams must not be empty"
    exam_ids = [e["id"] for e in exams]
    assert manifest.get("default_exam") in exam_ids, "default_exam must exist in manifest.exams"

    summaries = [validate_exam(entry) for entry in exams]

    bundle_path = DATA_DIR / "bundle.js"
    assert bundle_path.exists(), "Missing data/bundle.js"
    bundle_text = bundle_path.read_text(encoding="utf-8")
    marker = "window.JLPT_OFFLINE_DATA = "
    idx = bundle_text.find(marker)
    assert idx != -1, "bundle.js missing window.JLPT_OFFLINE_DATA assignment"
    json_part = bundle_text[idx + len(marker) :].strip()
    if json_part.endswith(";"):
        json_part = json_part[:-1]
    parsed_bundle = json.loads(json_part)
    for eid in exam_ids:
        assert eid in parsed_bundle.get("exams", {}), f"bundle.js missing exam {eid}"

    print("ALL VALIDATIONS PASSED:")
    for s in summaries:
        print(f"  - [{s['id']}] {s['questions']} Qs, {s['passages']} passages, romaji={s['romaji']}")
    print(f"  - Offline bundle: {bundle_path.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
