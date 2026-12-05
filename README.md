# JLPT N3 Offline Self-Learning Simulator (Non-Listening)

Interactive offline practice & self-study web app for **JLPT N3** (**July 2023**, **July 2024**, & **December 2024**), excluding the **聴解 (Choukai / Listening)** section. Designed for direct offline access via `file://`—just double-click `index.html`.

## Quick Start (100% Offline)
1. Double-click `index.html` to open it in any modern browser (Chrome, Edge, Firefox).
2. No internet connection or local web server is required—all styles, scripts, question data, answer keys, romaji, and Indonesian explanations are stored locally.
3. Use the **Exam Version** bar at the top of the homepage (`2023/07 · July 2023` / `2024/07 · July 2024` / `2024/12 · Dec 2024`) to switch exam sets; each exam's answers and bookmarks are saved independently in `localStorage`.
4. Toggle **Show Answers & Explanations** at the top right to switch between **Exam Mode** and **Practice Mode** with romaji, Indonesian translations, detailed explanations (including why the other options are wrong in `2023-07` and `2024-12`), and study notes.

## Folder Structure
```text
jlpt-n3-project/
├── index.html                        # Main offline entry point (Exam switcher + Vocabulary/Grammar/Reading/All)
├── README.md
├── assets/
│   ├── css/styles.css                # Self-contained offline UI stylesheet
│   └── js/app.js                     # Multi-exam state, OMR navigator, grading, romaji & Japanese TTS
├── data/
│   ├── manifest.json                 # Exam registry (2023-07, 2024-07, 2024-12, and future N3 exams)
│   ├── bundle.js                     # Offline file:// data bundle compiled from JSON files
│   └── exams/
│       ├── 2023-07/
│       │   ├── questions.json        # 73 non-listening questions + 9 shared passages (incl. Mondai 7 table)
│       │   └── answer_key.json       # Official answers, romaji, Indonesian translations & full distractor explanations
│       ├── 2024-07/
│       │   ├── questions.json        # 73 non-listening questions + 9 shared passages
│       │   └── answer_key.json       # Official answers, Indonesian translations & explanations
│       └── 2024-12/
│           ├── questions.json        # 73 non-listening questions + 9 shared passages (incl. Mondai 7 tables)
│           └── answer_key.json       # Official answers, romaji, Indonesian translations & full distractor explanations
├── scripts/
│   ├── build_bundle.py               # Compiles JSON files into data/bundle.js
│   └── validate_data.py              # Validates all exams (73 Qs each), answers, passages, romaji & bundle.js
├── jlpt-n3-2023-07.pdf               # Original July 2023 exam PDF (untouched, gitignored)
├── jlpt-n3-2024-07.pdf               # Original July 2024 exam PDF (untouched, gitignored)
├── jlpt-n3-2024-12.pdf               # Original Dec 2024 exam PDF (untouched, gitignored)
└── answer keys/                      # Original answer key PDFs (untouched, gitignored)
```

## Included Sections per Exam (73 Questions · Choukai Excluded)
- **Vocabulary (`文字・語彙`)** — 35 questions (`V01`–`V35`): Mondai 1–5
- **Grammar (`文法`)** — 22 questions (`G01`–`G22`): Mondai 1–3
- **Reading (`読解`)** — 16 questions (`R23`–`R38`): Mondai 4–7
- **Excluded**: Listening (`聴解`)

## Editing or Adding More Exams
After editing any JSON file or adding a new exam folder under `data/exams/<exam-id>/` and registering it in `data/manifest.json`, rebuild the offline bundle and validate:
```powershell
python scripts/build_bundle.py
python scripts/validate_data.py
```

## Answer Key Errata Notes (`2024-07`)
Two inconsistencies in the unofficial source PDF (`answer keys/jlpt-n3-2024-07 (ans).pdf`) were corrected and documented in `data/exams/2024-07/answer_key.json`:
1. **`G15` (Grammar Mondai 2, Q15)**: The source PDF placed `★` on the 4th word (`4 スピードを速くする`), whereas the question prints `＿　＿　★　＿` (`★` is the 3rd slot = `2 歩く`). Corrected to `2`.
2. **`R26` (Reading Mondai 4, Q26)**: The source PDF selected option `3` (`30分前に飲む`), whereas the passage states caffeine takes effect ~30 minutes *after* drinking (`飲んでから約30分後に出る`) so drinking right before a nap (`昼寝の直前`) wakes you naturally in ~30 minutes. Corrected to `4`.
