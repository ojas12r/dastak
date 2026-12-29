"""The fixed rules, the languages, the files."""

import json

import pytest
from dastak import rules
from dastak.config import BACKEND
from dastak.lines import LINES, language_of
from dastak.reading import Reading, correct


@pytest.mark.parametrize(
    "said",
    [
        "There's a burning smell coming from the microwave",
        "It smells like something is burning",
        "smoke is coming out",
        "it gave me a shock",
        "I saw sparks inside",
        "जलने की बदबू आ रही है",
        "गीज़र से धुआँ निकल रहा है",
        "पानी गरम नहीं हो रहा और जलने की बू आ रही है",
        "jalne ki badbu aa rahi hai",
        "usme se dhuan nikal raha hai",
        "machine chhune par current lagta hai",
        "there is a strange electrical smell",
        "छूने पर झनझनाहट होती है",
    ],
)
def test_danger(said):
    assert rules.is_danger(said)


@pytest.mark.parametrize(
    "said",
    [
        "It doesn't heat the food",
        "There is no burning smell, it just doesn't start",
        "jalne ki smell nahi aa rahi, bas thanda nahi karta",
        "जलने की बू नहीं है",
        "the light is on but it is cold",
        "current time slot is fine",
    ],
)
def test_not_danger(said):
    assert not rules.is_danger(said)


@pytest.mark.parametrize(
    "said",
    [
        "Do not call me again",
        "don't ever call me",
        "stop calling",
        "mujhe dobara call mat karna",
        "फिर कभी फ़ोन मत करना",
    ],
)
def test_stop(said):
    assert rules.is_stop(said)


@pytest.mark.parametrize("said", ["Don't call me now, I'm driving", "Please call before you come", "Do not cancel it"])
def test_not_stop(said):
    assert not rules.is_stop(said)


@pytest.mark.parametrize(
    ("said", "before", "expected"),
    [
        ("मशीन चल नहीं रही", "en", "hi"),
        ("fridge thanda nahi kar raha hai", "en", "hi"),
        ("It is not cooling at all", "hi", "en"),
        ("OK", "hi", "hi"),
        ("Yes", "en", "en"),
    ],
)
def test_language(said, before, expected):
    assert language_of(said, before) == expected


@pytest.mark.parametrize(
    ("said", "slot", "day"),
    [
        ("Come between 2 and 4 on Saturday", "14-16", "saturday"),
        ("सुबह ग्यारह से एक के बीच आ जाइए", "11-13", None),
        ("parso do se char", "14-16", "day_after_tomorrow"),
        ("सोमवार को चार से छह बजे", "16-18", "monday"),
        ("9-11 tomorrow", "09-11", "tomorrow"),
        ("Not tomorrow, Friday", None, "friday"),
        ("the day after tomorrow, eleven to one", "11-13", "day_after_tomorrow"),
        ("not 9 to 11, 2 to 4 is better", None, None),
        ("after lunch, maybe", None, None),
        ("I live at 42 to the left", None, None),
    ],
)
def test_exact_hours_and_days(said, slot, day):
    assert (rules.exact_slot(said), rules.exact_day(said)) == (slot, day)


def test_exact_words_beat_the_model():
    wrong = Reading(day="tomorrow", slots=["14-16"], sure=False)
    fixed = correct(wrong, "Saturday, 11 to 1")
    assert (fixed.day, fixed.slots, fixed.sure) == ("saturday", ["11-13"], True)
    assert correct(wrong, "Yes, that's fine").day is None  # nobody said tomorrow


def test_every_line_is_in_both_languages():
    for key, (english, hindi) in LINES.items():
        assert english and hindi, key
        fields = [{p.split("}")[0] for p in text.split("{")[1:]} for text in (english, hindi)]
        assert fields[0] == fields[1], key


def test_training_examples_fit_the_schema():
    rows = [json.loads(row) for row in (BACKEND / "data/training.jsonl").read_text().splitlines()]
    assert len(rows) == 10
    test_set = (BACKEND / "data/reading_test.jsonl").read_text()
    for row in rows:
        system, user, assistant = row["messages"]
        assert [system["role"], user["role"], assistant["role"]] == ["system", "user", "assistant"]
        Reading.model_validate_json(assistant["content"], strict=True)
        assert user["content"].split('"')[-2] not in test_set  # nothing is both taught and tested
