"""Convert the numbered Q&A PDF and authored test options into the app's bank."""
import argparse
import hashlib
import json
import random
import re
from pathlib import Path

import pdfplumber
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent
QUIZ_FILES = ("quiz-001-067.jsonl", "quiz-068-135.jsonl", "quiz-136-202.jsonl")
TOPICS = {
    "platform": "Платформа и BSL",
    "forms": "Управляемые формы",
    "data": "Запросы и данные",
    "admin": "Блокировки и производительность",
    "reports": "СКД и отчёты",
    "exchange": "Обмены и интеграции",
    "projects": "БСП и командная разработка",
    "accounting": "Учёт и склад",
    "interview": "Опыт и собеседование",
}
GROUPS = {
    "forms": {7, 13, 16, 18, 20, 24, 29, 33, 35, 36, 37, 41, 60, 61, 70, 71, 201, 202},
    "data": {6, 8, 34, 46, 50, 51, 74, *range(82, 121), 137, 143, 146, 151, 154},
    "admin": {1, 14, 17, 21, 26, 27, 30, 38, 57, 63, 65, 67, 69, 76, *range(138, 143), *range(144, 146), 147, 149, 150, 152},
    "reports": set(range(77, 82)),
    "exchange": set(range(121, 137)),
    "projects": {19, 22, 28, 32, 39, 40, 42, 55, 56, 64, 73, *range(155, 163)},
    "accounting": set(range(163, 172)),
    "interview": {68, *range(172, 201)},
}
PERSONAL = {
    17, 36, 64, 68, 126, 131, 156, 157, 160, 162,
    172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186,
    187, 188, 189, 190, 191, 192, 193, 194, 197, 198, 199, 200,
}
SOURCES = {
    "roadmap": ["Банк собеседований 1C-Roadmap", "https://github.com/Kelll31/1C-Roadmap/blob/main/08_Interview.md"],
    "kuzyara": ["Подборка вопросов kuzyara", "https://github.com/kuzyara/answers-to-interview-for-1c-programmer"],
    "transactions": ["Материалы о транзакциях и блокировках", "https://github.com/kuzyara/answers-to-interview-for-1c-programmer/blob/main/transactions/readme.md"],
    "index": ["1С · Структура индексов", "https://1c-dn.com/library/database_index_structure/"],
    "moment": ["ИТС · Периоды и моменты времени", "https://its.1c.ru/db/content/metod8dev/src/developers/platform/metod/types/i8102610.htm"],
    "posting": ["ИТС · Проведение документов", "https://its.1c.ru/db/content/v8std/src/200/300/i8100603.htm"],
    "pvh": ["1С · План видов характеристик", "https://v8.1c.ru/platforma/plan-vidov-harakteristik/"],
    "query": ["1С · Язык запросов", "https://v8.1c.ru/obuchenie-programmistov/primery-razrabotki/yazyk_zaprosov/about.php"],
    "skd": ["1С · Система компоновки данных", "https://v8.1c.ru/platforma/sistema-komponovki-dannykh/"],
    "totals": ["1С · Итоги для срезов регистра сведений", "https://downloads.v8.1c.ru/content/Platform/8_3_1_531/1cv8upd.htm"],
    "http": ["1С · HTTP-сервисы", "https://v8.1c.ru/platforma/http-servisy/"],
    "soap": ["1С · Web-сервис", "https://v8.1c.ru/platforma/web-servis/"],
    "accounting": ["1С · Бухгалтерский учёт", "https://v8.1c.ru/platforma/buhgalterskiy-uchet/"],
}
COVERAGE = {
    "roadmap": {4, 6, 7, 8, 13, 14, 17, 21, 24, 26, 31, 35, 37, 41, 44, 46, 49, 50, 51, 57, 61, 63, 65, 66, 67, 69, *range(77, 84), 85, 88, 89, 93, 98, 99, 101, 109, 118, 121, 124, 129, 135, 137, 143, 146, 147, 150, 151, 158, 159},
    "kuzyara": {6, 8, 14, 17, 24, 26, 31, 35, 37, 41, 46, 50, 57, 61, 63, 65, 66, 67, 83, 84, 85, 86, 90, 92, 102, 113, 114, 117, 137, 143, 146, 147, 150, 161, 162},
    "transactions": {14, 27, 30, 57, 63, 65, 138, 150, 152},
    "index": {83, 88, 90, 101, 113, 117},
    "moment": {74, 109},
    "posting": {44, 49, 59, 109, 138},
    "pvh": {2},
    "query": {6, 8, 26, 46, 51, 84, 91, 94, 107, 120, 137, 143, 146, 151},
    "skd": set(range(77, 82)),
    "totals": {99, 108},
    "http": {121, 125, 130, 136},
    "soap": {121, 124, 125, 127, 132, 136},
    "accounting": {97, 106, 164, 167},
}


def read_options():
    rows = {}
    for filename in QUIZ_FILES:
        for line in (ROOT / filename).read_text(encoding="utf-8-sig").splitlines():
            if not line.strip():
                continue
            number, correct, wrong, *prompt = json.loads(line)
            options = correct + wrong
            assert number not in rows, f"Duplicate quiz #{number}"
            assert 1 <= len(correct) <= 3 and len(wrong) >= 2 and 4 <= len(options) <= 6, number
            assert len({text.strip().casefold() for text in options}) == len(options), number
            assert not prompt or (len(prompt) == 1 and prompt[0].strip()), number
            ordering = list(range(len(options)))
            random.Random(number).shuffle(ordering)
            rows[number] = {
                "options": [options[index] for index in ordering],
                "correct": [index for index, option in enumerate(ordering) if option < len(correct)],
            }
            if prompt:
                rows[number]["quizQuestion"] = prompt[0]
    assert set(rows) == set(range(1, 203)), "Expected exactly 202 test items"
    return rows


def reflow(lines):
    answer = []
    previous = None
    fenced = False
    for line in lines:
        text = line["text"]
        new_item = re.match(r"^(?:[-–•]|\d+[.)])\s", text)
        if previous is not None:
            gap = line["top"] - previous["bottom"]
            if gap >= 10:
                answer.append("\n\n")
            elif fenced or new_item or text.startswith(chr(96) * 3):
                answer.append("\n")
            else:
                answer.append(" ")
        answer.append(text)
        if (chr(96) * 3) in text:
            fenced = not fenced
        previous = line
    return "".join(answer)


def normalized(text):
    return re.sub(r"\s+", "", text)


def generate(source):
    quiz = read_options()
    cards = []
    second_reader = PdfReader(source)
    mismatches = []
    with pdfplumber.open(source) as edition:
        assert len(edition.pages) == len(second_reader.pages) == 204
        for number, page in enumerate(edition.pages[2:], start=1):
            lines = page.extract_text_lines(return_chars=False)
            text = [line["text"] for line in lines]
            assert text[0].startswith("Телеграм канал:"), number
            assert text[1] == f"{number:03d}" and text[-1] == str(number + 2), number
            divider = next(index for index, value in enumerate(text) if value.startswith("Таймкод"))
            question = " ".join(text[2:divider])
            answer = reflow(lines[divider + 1:-1])
            assert question and answer and normalized(answer) == normalized("".join(text[divider + 1:-1])), number
            other_lines = second_reader.pages[number + 1].extract_text().splitlines()
            start = other_lines.index(text[1])
            other_content = other_lines[start + 1:]
            if other_content[-1] == text[-1]:
                other_content.pop()
            if normalized("".join(other_content)) != normalized(question + text[divider] + answer):
                mismatches.append(number)
            topic = next((name for name, ids in GROUPS.items() if number in ids), "platform")
            cards.append({
                "id": number, "page": number + 2, "topic": topic, "question": question,
                "timecode": text[divider], "answer": answer, **quiz[number],
                **({"personal": True} if number in PERSONAL else {}),
                "refs": [source_id for source_id, ids in COVERAGE.items() if number in ids],
            })
    if mismatches:
        raise ValueError(f"PDF text reader differences to review: {mismatches}")
    return {
        "title": "Собеседование 1С программиста. 200 типичных вопросов и ответов.",
        "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "topics": TOPICS, "sources": SOURCES, "cards": cards,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, default=ROOT / "source.pdf")
    args = parser.parse_args()
    bank = generate(args.source)
    (ROOT / "bank.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(bank['cards'])} cards, {sum(len(card['correct']) > 1 for card in bank['cards'])} with multiple correct choices")
