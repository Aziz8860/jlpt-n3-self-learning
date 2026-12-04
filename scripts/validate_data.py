"""Validate JLPT N3 JSON datasets, official answers, and bundle.js."""

import json
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

EXPECTED_ANSWERS = {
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
}


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def main() -> None:
    manifest = load_json(DATA_DIR / "manifest.json")
    assert manifest.get("default_exam") == "2024-07", "default_exam must be 2024-07"
    assert len(manifest.get("exams", [])) >= 1, "manifest.exams must not be empty"

    exam_dir = DATA_DIR / "exams" / "2024-07"
    q_data = load_json(exam_dir / "questions.json")
    a_data = load_json(exam_dir / "answer_key.json")

    questions = q_data.get("questions", [])
    passages = q_data.get("passages", {})
    answers = a_data.get("answers", {})
    passage_translations = a_data.get("passage_translations", {})

    assert len(questions) == 73, f"Expected 73 questions, got {len(questions)}"
    section_counts = {"vocabulary": 0, "grammar": 0, "reading": 0}
    for q in questions:
        sec = q.get("section")
        assert sec in section_counts, f"Unexpected section {sec} on {q.get('id')}"
        section_counts[sec] += 1

    assert section_counts == {"vocabulary": 35, "grammar": 22, "reading": 16}, (
        f"Unexpected section counts: {section_counts}"
    )

    q_ids = [q["id"] for q in questions]
    assert len(q_ids) == len(set(q_ids)), "Duplicate question IDs in questions.json"
    assert set(q_ids) == set(EXPECTED_ANSWERS.keys()), "Question IDs mismatch expected IDs"
    assert set(answers.keys()) == set(q_ids), "Answer key IDs mismatch questions.json IDs"

    # Check every question and answer entry
    for q in questions:
        qid = q["id"]
        ans = answers[qid]
        assert isinstance(q.get("options"), list) and len(q["options"]) == 4, f"{qid}: options len != 4"
        assert all(isinstance(o, str) and o.strip() for o in q["options"]), f"{qid}: empty option"
        assert 1 <= q["page"] <= 19, f"{qid}: page {q['page']} outside 1..19"

        expected_ans = EXPECTED_ANSWERS[qid]
        assert ans.get("answer") == expected_ans, (
            f"{qid}: answer {ans.get('answer')} != expected {expected_ans}"
        )
        assert ans.get("answer_text") == q["options"][expected_ans - 1], (
            f"{qid}: answer_text '{ans.get('answer_text')}' != option '{q['options'][expected_ans - 1]}'"
        )
        assert isinstance(ans.get("options_id"), list) and len(ans["options_id"]) == 4, (
            f"{qid}: options_id len != 4"
        )
        assert all(isinstance(o, str) and o.strip() for o in ans["options_id"]), f"{qid}: empty options_id"
        assert isinstance(ans.get("prompt_id"), str) and ans["prompt_id"].strip(), f"{qid}: missing prompt_id"
        assert isinstance(ans.get("explanation_id"), str) and ans["explanation_id"].strip(), (
            f"{qid}: missing explanation_id"
        )

        pref = q.get("passage_ref")
        if pref:
            assert pref in passages, f"{qid}: passage_ref {pref} not in passages"
            assert pref in passage_translations and passage_translations[pref].strip(), (
                f"{qid}: passage_ref {pref} missing translation"
            )

        if q["section"] == "grammar" and q["mondai"] == 2:
            seq = ans.get("order_sequence")
            assert isinstance(seq, list) and sorted(seq) == [1, 2, 3, 4], f"{qid}: invalid order_sequence"
            assert seq[2] == expected_ans, f"{qid}: 3rd item in order_sequence must equal answer"
            assert isinstance(ans.get("ordered_sentence"), str) and ans["ordered_sentence"].strip(), (
                f"{qid}: missing ordered_sentence"
            )

    # Check bundle.js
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
    assert "2024-07" in parsed_bundle.get("exams", {}), "bundle.js missing 2024-07 exam"

    print("ALL VALIDATIONS PASSED:")
    print(f"  - Questions: {len(questions)} {section_counts}")
    print(f"  - Passages & translations: {len(passages)}")
    print(f"  - Offline bundle: {bundle_path.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
