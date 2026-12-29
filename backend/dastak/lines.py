"""Every word that the agent says. The lines are fixed, so it can't promise something that nobody agreed to."""

import re
from datetime import date

from .config import tomorrow

SLOT = {
    "en": {"09-11": "9 to 11", "11-13": "11 to 1", "14-16": "2 to 4", "16-18": "4 to 6"},
    "hi": {"09-11": "9 से 11 बजे", "11-13": "11 से 1 बजे", "14-16": "2 से 4 बजे", "16-18": "4 से 6 बजे"},
}
APPLIANCE = {
    "geyser": ("geyser", "गीज़र"),
    "fridge": ("fridge", "फ़्रिज"),
    "washing_machine": ("washing machine", "वॉशिंग मशीन"),
    "microwave": ("microwave", "माइक्रोवेव"),
    "water_purifier": ("water purifier", "वॉटर प्यूरीफ़ायर"),
}
DAYS_HI = ("सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार")

LINES = {
    # Calling agent
    "hello": (
        "Hello {name}. This is an automated call from Dastak Repairs about your {appliance} visit tomorrow, {slot}.",
        "नमस्ते {name} जी। यह दस्तक रिपेयर्स की ऑटोमैटिक कॉल है, कल {slot} की आपकी {appliance} विज़िट के बारे में।",
    ),
    "menu": (
        "Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.",
        "कल की विज़िट पक्की करने के लिए 1 दबाएँ, रद्द करने के लिए 2, और समय बदलने के लिए 3 दबाएँ।",
    ),
    "hello_waiting": (
        "Hello {name}. This is an automated call from Dastak Repairs. You are on our waiting list for a {appliance} "
        "repair, and a visit has opened up tomorrow, {slot}.",
        "नमस्ते {name} जी। यह दस्तक रिपेयर्स की ऑटोमैटिक कॉल है। {appliance} रिपेयर के लिए आप हमारी वेटिंग लिस्ट में हैं, "
        "और कल {slot} का समय खाली हुआ है।",
    ),
    "menu_waiting": (
        "Press 1 to take it, 2 to say no, 3 for another time.",
        "यह समय लेने के लिए 1 दबाएँ, मना करने के लिए 2, और किसी और समय के लिए 3 दबाएँ।",
    ),
    "wrong_key": ("Sorry, {key} isn’t one of the choices.", "माफ़ कीजिए, {key} कोई विकल्प नहीं है।"),
    "heard_nothing": ("Sorry, I didn’t catch that.", "माफ़ कीजिए, मैं समझ नहीं पाई।"),
    "pressed_1": (
        "Thank you, I’ve noted that. A few quick questions, so the technician comes prepared.",
        "धन्यवाद, मैंने नोट कर लिया है। बस कुछ छोटे सवाल, ताकि टेक्नीशियन तैयारी से आए।",
    ),
    "pressed_3": ("Of course, let’s find a better time.", "ज़रूर, कोई और समय देखते हैं।"),
    # Detail agent
    "ask_problem": ("What is wrong with your {appliance}?", "{appliance} में क्या दिक्कत आ रही है?"),
    "ask_landmark": (
        "What should the technician look for near your house?",
        "आपके घर के पास कौन सी जगह है जिसे टेक्नीशियन पहचान सके?",
    ),
    "ask_suits": (
        "You are booked for {when}. Does that suit you, or is another time better?",
        "आपका समय {when} है। क्या यह ठीक है, या कोई और समय बेहतर रहेगा?",
    ),
    "ask_when": (
        "Which day and time would suit you? You can also say cancel.",
        "आपको कौन सा दिन और समय ठीक रहेगा? चाहें तो रद्द भी बोल सकते हैं।",
    ),
    "not_home": (
        "No problem, I won’t send anyone while you’re out.",
        "कोई बात नहीं, जब आप घर पर नहीं होंगे तब हम किसी को नहीं भेजेंगे।",
    ),
    "full": ("I’m sorry, {when} is full.", "माफ़ कीजिए, {when} का समय भर चुका है।"),
    "just_taken": ("I’m sorry, that time was taken a moment ago.", "माफ़ कीजिए, वह समय अभी-अभी किसी और ने ले लिया।"),
    "offer_one": ("I can do {a}. Shall I book it?", "{a} का समय मिल सकता है। क्या बुक कर दूँ?"),
    "offer_two": ("I can do {a}, or {b}. Which one?", "{a} या {b} का समय मिल सकता है। कौन सा ठीक है?"),
    "unknown": (
        "I don’t have the answer to that, and I won’t guess. Someone from our team will call you about it.",
        "इसका जवाब मेरे पास नहीं है, और मैं अंदाज़ा नहीं लगाऊँगी। हमारी टीम से कोई आपको इस बारे में फ़ोन करेगा।",
    ),
    "known_part": ("What I can tell you is this.", "इतना मैं बता सकती हूँ।"),
    # Decision agent
    "booked": (
        "You’re set. {technician} will come {when}. Goodbye.",
        "{when} की विज़िट पक्की है, {technician} जी के साथ। नमस्ते।",
    ),
    "cancelled": (
        "Your visit is cancelled, and there is nothing to pay. Goodbye.",
        "आपकी विज़िट रद्द कर दी गई है, और आपको कुछ नहीं देना है। नमस्ते।",
    ),
    "declined": (
        "No problem. You stay on the waiting list. Goodbye.",
        "कोई बात नहीं। आप वेटिंग लिस्ट में बने रहेंगे। नमस्ते।",
    ),
    "danger": (
        "Please switch it off at the wall now, if you can do that safely, and don’t use it again. If you see smoke or "
        "fire, go outside and call 112. This is marked urgent, and someone from our team will call you.",
        "अगर सुरक्षित हो तो इसे अभी दीवार के स्विच से बंद कर दीजिए, और दोबारा मत चलाइए। धुआँ या आग दिखे तो बाहर जाइए और "
        "112 पर फ़ोन कीजिए। इसे अर्जेंट मार्क कर दिया गया है, और हमारी टीम से कोई आपको फ़ोन करेगा।",
    ),
    "stop": (
        "Understood. We won’t call you again. Goodbye.",
        "ठीक है। हम आपको दोबारा फ़ोन नहीं करेंगे। नमस्ते।",
    ),
    "to_a_person": (
        "I want to get this right, so I’m passing you to our team. Your slot is held until someone calls you. Goodbye.",
        "मैं कोई गलती नहीं करना चाहती, इसलिए यह हमारी टीम को दे रही हूँ। किसी के फ़ोन करने तक आपका समय सुरक्षित है। नमस्ते।",
    ),
}

_ROMAN_HINDI = re.compile(
    r"\b(?:hai|hain|nahi|nahin|haan|ji|theek|thik|kar|raha|rahi|rahe|ho|hota|hoti|mein|ka|ki|ke|ko|se|paas|saamne|"
    r"peeche|kal|parso|subah|dopahar|shaam|baje|chahiye|kitna|kya|aap|mera|meri|bahut|thoda|wala|wali|aa|jao|aana)\b",
    re.IGNORECASE,
)


def language_of(text: str, before: str) -> str:
    """Hindi or English. Short replies such as "OK" don't change the language of the call."""
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    words = re.findall(r"[a-z']+", text.lower())
    hindi = len(_ROMAN_HINDI.findall(text))
    if len(words) >= 2 and hindi / len(words) >= 0.3:
        return "hi"
    return "en" if len(words) >= 4 and hindi == 0 else before


def when(day: date, slot: str, language: str) -> str:
    """A day and slot as people say them, such as "tomorrow, 2 to 4"."""
    ahead = (day - tomorrow()).days
    if language == "hi":
        name = {0: "कल", 1: "परसों"}.get(ahead) or f"{DAYS_HI[day.weekday()]}, {day.day} तारीख़"
        return f"{name} {SLOT['hi'][slot]}"
    name = {0: "tomorrow", 1: "the day after tomorrow"}.get(ahead) or f"{day:%A} {day.day} {day:%B}"
    return f"{name}, {SLOT['en'][slot]}"


def line(key: str, language: str, /, **values: str) -> str:
    """One line in the customer's language. Appliances and slots are put into words here."""
    hindi = language == "hi"
    if "appliance" in values:
        values["appliance"] = APPLIANCE[values["appliance"]][hindi]
    if "slot" in values:
        values["slot"] = SLOT[language][values["slot"]]
    text = LINES[key][hindi].format(**values)
    return text[0].upper() + text[1:]


def quote(said: str) -> str:
    """The customer's own words, for a reason or a log line."""
    return f"“{said.strip().rstrip('.।!')}”"


def offer_line(places: list[dict], language: str) -> str:
    """Offers one or two times: "I can do tomorrow, 2 to 4. Shall I book it?"."""
    names = [when(date.fromisoformat(p["day"]), p["slot"], language) for p in places]
    return line("offer_one" if len(names) == 1 else "offer_two", language, **dict(zip("ab", names, strict=False)))
