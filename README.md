# JLPT N3 Offline Self-Learning Simulator (Non-Listening)

Interactive offline practice & self-study web app for **JLPT N3** (July 2024), excluding the **聴解 (Choukai / Listening)** section. Designed for direct offline access via `file://`—just double-click `index.html`.

## Quick Start (100% Offline)
1. Double-click `index.html` to open it in any modern browser (Chrome, Edge, Firefox).
2. No internet connection or local web server is required—all styles, scripts, question data, answer keys, and Indonesian explanations are stored locally.
3. Toggle **Show Answers & Explanations** at the top right to switch between **Exam Mode** and **Practice Mode** with Indonesian translations, detailed explanations, and study notes.

## Folder Structure
```text
jlpt-n3-project/
├── index.html                        # Main offline entry point (Vocabulary, Grammar, Reading, All)
├── README.md
├── assets/
│   ├── css/styles.css                # Self-contained offline UI stylesheet
│   └── js/app.js                     # Exam state, OMR navigator, grading & Japanese TTS
├── data/
│   ├── manifest.json                 # Exam registry (add future N3 exams here)
│   ├── bundle.js                     # Offline file:// data bundle compiled from JSON files
│   └── exams/
│       └── 2024-07/
│           ├── questions.json        # 73 non-listening questions + 9 shared passages
│           └── answer_key.json       # Official answers, Indonesian translations & explanations
├── scripts/
│   ├── build_bundle.py               # Compiles JSON files into data/bundle.js
│   └── validate_data.py              # Validates all 73 questions, answers, passages & bundle.js
├── jlpt-n3-2024-07.pdf               # Original exam PDF (untouched)
└── answer keys/
    └── jlpt-n3-2024-07 (ans).pdf     # Original answer key PDF (untouched)
```

## Included Sections (73 Questions · Pages 1–19)
- **Vocabulary (`文字・語彙`)** — 35 questions (`V01`–`V35`, Pages 1–4): Mondai 1–5
- **Grammar (`文法`)** — 22 questions (`G01`–`G22`, Pages 5–9): Mondai 1–3
- **Reading (`読解`)** — 16 questions (`R23`–`R38`, Pages 10–19): Mondai 4–7
- **Excluded**: Listening (`聴解`, Pages 20–25)

## JSON Data Format & Editing Explanations
- **`data/exams/<exam-id>/questions.json`**:
  - `passages`: shared reading/cloze passages keyed by ID (e.g. `G_M3`, `R_M5_1`).
  - `questions`: array of question objects (`id`, `number`, `section`, `mondai`, `group`, `group_title`, `type`, `page`, `points`, `prompt`, `options`, optional `passage_ref`, `target_word`, `star_template`, `table`).
- **`data/exams/<exam-id>/answer_key.json`**:
  - `passage_translations`: Indonesian translations keyed by passage ID.
  - `answers`: keyed by question ID (`V01`..`R38`) with `answer` (`1`–`4`), `answer_text`, `prompt_id`, `options_id`, `explanation_id`, `key_notes`, and for Grammar Mondai 2 (`G14`–`G18`) `order_sequence` + `ordered_sentence`.

After editing any JSON file or adding a new exam folder under `data/exams/<exam-id>/` and registering it in `data/manifest.json`, rebuild the offline bundle and validate:
```powershell
python scripts/build_bundle.py
python scripts/validate_data.py
```

## Answer Key Errata Notes (`2024-07`)
Two inconsistencies in the unofficial source PDF (`answer keys/jlpt-n3-2024-07 (ans).pdf`) were corrected and documented in `answer_key.json`:
1. **`G15` (Grammar Mondai 2, Q15)**: The source PDF placed `★` on the 4th word (`4 スピードを速くする`), whereas the question prints `＿　＿　★　＿` (`★` is the 3rd slot = `2 歩く`). Corrected to `2`.
2. **`R26` (Reading Mondai 4, Q26)**: The source PDF selected option `3` (`30分前に飲む`), whereas the passage states caffeine takes effect ~30 minutes *after* drinking (`飲んでから約30分後に出る`) so drinking right before a nap (`昼寝の直前`) wakes you naturally in ~30 minutes. Corrected to `4`.
