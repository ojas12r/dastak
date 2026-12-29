"""What is never left to a model: danger, "stop calling me", and hours and days that were said outright.

They are plain patterns, so they work when the model is slow, wrong or down. Danger leans towards a
false alarm, because a false alarm costs one person a minute.
"""

import re

_DANGER = re.compile(
    r"""
    burn(?:ing|t)?\s+(?:\w+\s+)?(?:smell|odou?r|plastic|wire|wiring)
    | smell(?:s|ing)?\s+(?:\w+\s+){0,3}burn
    | \b(?:smoke|smoking|sparks?|sparking|flames?|electric\s+shock|short\s+circuit|gas\s+leak)\b
    | \b(?:on|caught|catching)\s+fire\b
    | \b(?:gives?|gave|giving|got|getting)\s+(?:\w+\s+){0,2}shocks?\b
    | \belectrical\s+(?:smell|odou?r|burning)\b | \b(?:tingl|melt)(?:e|es|ing|ed|s)?\b
    | \bjal(?:ne|i|a)\s+(?:ki|hui)?\s*(?:\w+\s+)?(?:smell|badbu|boo|bu|gandh|mehek)\b
    | \b(?:dhu[ay]?an|dhua|chingari|aag\s+lag|current\s+(?:lag|maar)|jhatka|jhanjhan|bijli\s+(?:aa|lag|maar))
    | जल(?:ने|ी|ा)\s*(?:की|हुई)?\s*(?:सी\s*)?(?:बू|बदबू|गंध|महक|स्मेल)
    | धु[आएँ]+|चिंगारी|आग\s*लग|(?:करंट|बिजली)\s*(?:लग|मार|आ\s*रह)|झनझना|झटका|पिघल|शॉर्ट\s*सर्किट|गैस\s*लीक
    """,
    re.IGNORECASE | re.VERBOSE,
)
_NOT_BEFORE = re.compile(r"\b(?:no|not|any|without|isn't|never|bina|koi)\s+(?:\w+\s+){0,2}$", re.IGNORECASE)
_NOT_AFTER = re.compile(r"^\s*(?:\w+\s+)?(?:nahi+n?|nahin|नहीं|नही)(?:\s|$)", re.IGNORECASE)
_CLAUSES = re.compile(r"[.,;!?।]|\b(?:and|but|aur|lekin|par)\b|और|लेकिन|मगर", re.IGNORECASE)

_STOP = re.compile(
    r"""
    \b(?:do\s*not|don'?t|dont|never|stop)\s+(?:ever\s+)?(?:call(?:ing)?|phon(?:e|ing)|ring(?:ing)?)\b
        (?!\s+(?:me\s+|us\s+)?(?:now|today|before|after|at|until|till|in\s+the))
    | \b(?:remove|delete|take)\s+(?:my|this)\s+(?:number|name)
    | \b(?:dobara|phir|wapas|aage)\s*(?:se\s+)?(?:kabhi\s+)?(?:call|phone)\s+(?:mat|na|nahi)
    | \b(?:call|phone)\s+(?:karna\s+)?(?:mat\s+kar|band\s+kar)
    | (?:दोबारा|दुबारा|फिर|आगे)\s*(?:से\s*)?(?:कभी\s*)?(?:कॉल|फ़ोन|फोन)\s*(?:मत|न)
    | (?:कॉल|फ़ोन|फोन)\s*(?:करना\s*)?(?:मत\s*कर|बंद\s*कर)
    """,
    re.IGNORECASE | re.VERBOSE,
)


def is_danger(text: str) -> bool:
    """True for a burning smell, smoke, sparks, fire, a shock or a gas leak, unless it is denied."""
    for clause in _CLAUSES.split(text):
        for hit in _DANGER.finditer(clause):
            denied = _NOT_BEFORE.search(clause[: hit.start()]) or _NOT_AFTER.search(clause[hit.end() :])
            if not denied:
                return True
    return False


def is_stop(text: str) -> bool:
    """True when the customer asks never to be called again. "Don't call me now" is not that."""
    return bool(_STOP.search(text))


_HOURS = {
    9: "9|nine|nau|नौ",
    11: "11|eleven|gyarah|gyaarah|ग्यारह",
    1: "1|one|ek|एक",
    2: "2|two|do|दो",
    4: "4|four|char|chaar|चार",
    6: "6|six|chhe|chhah|cheh|छह|छः|छे|छै",
}
_SLOTS = {"09-11": (9, 11), "11-13": (11, 1), "14-16": (2, 4), "16-18": (4, 6)}
_EXACT = {
    slot: re.compile(
        rf"(?<!\w)(?:{_HOURS[a]})\s*(?:बजे\s*|baje\s*)?(?:to|till|and|se|से|-|–)\s*(?:{_HOURS[b]})(?!\w)", re.I
    )
    for slot, (a, b) in _SLOTS.items()
}
_DAYS = {
    "day_after_tomorrow": r"day\s+after|\bparso(?:n|on)?\b|परसों",
    "monday": r"\bmonday|\bsomva+r|सोमवार",
    "tuesday": r"\btuesday|\bmangalva+r|मंगलवार",
    "wednesday": r"\bwednesday|\bbudhva+r|बुधवार",
    "thursday": r"\bthursday|\bguruva+r|गुरुवार|बृहस्पतिवार|वीरवार",
    "friday": r"\bfriday|\bshukrava+r|शुक्रवार",
    "saturday": r"\bsaturday|\bshaniva+r|शनिवार",
    "sunday": r"\bsunday|\b(?:ravi|it)va+r|रविवार|इतवार",
    "tomorrow": r"(?<!after )\btomorrow|\bkal\b|कल(?!\w)",
}


def exact_slot(text: str) -> str | None:
    """The slot in "come between 2 and 4" or "ग्यारह से एक". None if they named none, or more than one."""
    named = [slot for slot, pattern in _EXACT.items() if pattern.search(text)]
    return named[0] if len(named) == 1 else None


def exact_day(text: str) -> str | None:
    """The day in "Saturday" or "परसों". The last one named counts, as in "not tomorrow, Friday"."""
    found = [(m.start(), day) for day, pattern in _DAYS.items() for m in re.finditer(pattern, text, re.IGNORECASE)]
    return max(found)[1] if found else None
