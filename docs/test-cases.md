# Results for the eight test cases

Written by `python -m dastak.cases`, not by hand. Model: `ollama:gemma4-e2b`. Tomorrow is Thursday 31 December 2026.
Every case starts from a fresh evening, and `tests/test_cases.py` checks the same rules.

## Case 1. Presses 7

**Rule.** Save the key, say it isn't a choice, repeat the menu. Three misses in a row go to a person.

- **Dastak:** Hello Meera. This is an automated call from Dastak Repairs about your washing machine visit tomorrow, 9 to 11. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Meera:** presses **7**
- **Dastak:** Sorry, 7 isn’t one of the choices. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Meera:** presses **1**
- **Dastak:** Thank you, I’ve noted that. A few quick questions, so the technician comes prepared. What is wrong with your washing machine?
- **Meera:** It fills with water but the drum doesn't spin.
- **Dastak:** What should the technician look for near your house?
- **Meera:** Opposite the Sector 12 metro station.
- **Dastak:** You are booked for tomorrow, 9 to 11. Does that suit you, or is another time better?
- **Meera:** Yes, that's fine.
- **Dastak:** You’re set. Deepak will come tomorrow, 9 to 11. Goodbye.

Steps: `dial > listen > listen > menu > listen > listen > menu > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > decide > hang_up`

| Reply | Read by | JSON |
|---|---|---|
| It fills with water but the drum doesn't spin. | model | `{"appliance": "washing_machine", "problem": "Fills with water but the drum doesn't spin"}` |
| Opposite the Sector 12 metro station. | model | `{"appliance": "washing_machine", "landmark": "Opposite the Sector 12 metro station."}` |
| Yes, that's fine. | model | `{"answer": "yes", "appliance": "washing_machine"}` |

| PostgreSQL | Before | After |
|---|---|---|
| Meera Joshi | booked, tomorrow, 9 to 11 with Deepak | confirmed, tomorrow, 9 to 11 with Deepak |

| Decision | About | Reason | Person? |
|---|---|---|---|
| confirmed | Meera Joshi | Pressed 1. Keeps tomorrow, 9 to 11. |  |

## Case 2. Does not answer

**Rule.** Ring twice. Then hold the slot, name a standby from the waiting list, and let a person decide.

*Call 1*

- **Rakesh:** *(does not pick up)*

Steps: `dial > listen > listen > menu > decide > hang_up`

*Call 2*

- **Rakesh:** *(does not pick up)*

Steps: `dial > listen > listen > menu > decide > hang_up > ask_a_person`

| PostgreSQL | Before | After |
|---|---|---|
| Rakesh Gupta | booked, tomorrow, 11 to 1 with Imran | on hold, tomorrow, 11 to 1 with Imran, standby Arun Pillai |

| Decision | About | Reason | Person? |
|---|---|---|---|
| ring again | Rakesh Gupta | Nobody picked up. We ring once more after the other calls. |  |
| on hold | Rakesh Gupta | Didn’t pick up, twice. On hold, so that nobody travels to a locked door. | yes |

## Case 3. Presses 1, then says “Actually, I will not be home”

**Rule.** What they say last beats the key. Take the confirmation back, find a new time, then offer the freed slot to someone waiting.

- **Dastak:** Hello Ananya. This is an automated call from Dastak Repairs about your fridge visit tomorrow, 9 to 11. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Ananya:** presses **1**
- **Dastak:** Thank you, I’ve noted that. A few quick questions, so the technician comes prepared. What is wrong with your fridge?
- **Ananya:** Actually, I will not be home
- **Dastak:** No problem, I won’t send anyone while you’re out. Which day and time would suit you? You can also say cancel.
- **Ananya:** Day after tomorrow, 11 to 1 would work.
- **Dastak:** I can do the day after tomorrow, 11 to 1. Shall I book it?
- **Ananya:** Yes, book it.
- **Dastak:** What is wrong with your fridge?
- **Ananya:** The freezer works but the lower part isn't cold at all.
- **Dastak:** What should the technician look for near your house?
- **Ananya:** Next to Green Park post office.
- **Dastak:** You’re set. Sunita will come the day after tomorrow, 11 to 1. Goodbye.

Steps: `dial > listen > listen > menu > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > decide > hang_up`

| Reply | Read by | JSON |
|---|---|---|
| Actually, I will not be home | model | `{"wants": "change", "appliance": "fridge"}` |
| Day after tomorrow, 11 to 1 would work. | model | `{"appliance": "fridge", "day": "day_after_tomorrow", "slots": ["11-13"]}` |
| Yes, book it. | model | `{"answer": "yes", "appliance": "fridge"}` |
| The freezer works but the lower part isn't cold at all. | model | `{"appliance": "fridge", "problem": "Lower part isn't cold at all"}` |
| Next to Green Park post office. | model | `{"appliance": "fridge", "landmark": "Next to Green Park post office"}` |

| PostgreSQL | Before | After |
|---|---|---|
| Ananya Iyer | booked, tomorrow, 9 to 11 with Sunita | confirmed, the day after tomorrow, 11 to 1 with Sunita |
| Kavita Sharma | on the waiting list | offered, tomorrow, 9 to 11 with Sunita |

| Decision | About | Reason | Person? |
|---|---|---|---|
| moved | Ananya Iyer | Pressed 1, then said “Actually, I will not be home”. Moved to the day after tomorrow, 11 to 1. |  |
| offered | Kavita Sharma | First in line for a fridge repair who can do tomorrow, 9 to 11 with Sunita. |  |

## Case 4. Says “Come sometime after lunch, maybe”

**Rule.** Never guess. Offer the times after lunch that are really open. If it's still unclear, a person takes over.

- **Dastak:** Hello Harpreet. This is an automated call from Dastak Repairs about your microwave visit tomorrow, 11 to 1. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Harpreet:** presses **1**
- **Dastak:** Thank you, I’ve noted that. A few quick questions, so the technician comes prepared. What is wrong with your microwave?
- **Harpreet:** It runs but the food stays cold.
- **Dastak:** What should the technician look for near your house?
- **Harpreet:** Behind the Shiv Mandir, blue gate.
- **Dastak:** You are booked for tomorrow, 11 to 1. Does that suit you, or is another time better?
- **Harpreet:** Come sometime after lunch, maybe
- **Dastak:** I can do tomorrow, 4 to 6. Shall I book it?
- **Harpreet:** Yes, okay.
- **Dastak:** You’re set. Sunita will come tomorrow, 4 to 6. Goodbye.

Steps: `dial > listen > listen > menu > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > decide > hang_up`

| Reply | Read by | JSON |
|---|---|---|
| It runs but the food stays cold. | model | `{"appliance": "microwave", "problem": "Food stays cold"}` |
| Behind the Shiv Mandir, blue gate. | model | `{"appliance": "microwave", "landmark": "Behind the Shiv Mandir, blue gate"}` |
| Come sometime after lunch, maybe | model | `{"wants": "change", "appliance": "microwave", "slots": ["14-16", "16-18"], "sure": false}` |
| Yes, okay. | model | `{"answer": "yes", "appliance": "microwave", "slots": ["14-16", "16-18"]}` |

| PostgreSQL | Before | After |
|---|---|---|
| Harpreet Singh | booked, tomorrow, 11 to 1 with Sunita | confirmed, tomorrow, 4 to 6 with Sunita |
| Kavita Sharma | on the waiting list | offered, tomorrow, 11 to 1 with Sunita |

| Decision | About | Reason | Person? |
|---|---|---|---|
| moved | Harpreet Singh | Said “Come sometime after lunch, maybe”, so was offered exact times. Moved to tomorrow, 4 to 6. |  |
| offered | Kavita Sharma | First in line for a fridge repair who can do tomorrow, 11 to 1 with Sunita. |  |

## Case 5. Asks for a slot that is already full

**Rule.** Say it's full, offer the nearest open times, and keep the old slot until the new one is booked.

- **Dastak:** नमस्ते फ़रहान जी। यह दस्तक रिपेयर्स की ऑटोमैटिक कॉल है, कल 4 से 6 बजे की आपकी वॉशिंग मशीन विज़िट के बारे में। कल की विज़िट पक्की करने के लिए 1 दबाएँ, रद्द करने के लिए 2, और समय बदलने के लिए 3 दबाएँ।
- **Farhan:** presses **3**
- **Dastak:** ज़रूर, कोई और समय देखते हैं। आपको कौन सा दिन और समय ठीक रहेगा? चाहें तो रद्द भी बोल सकते हैं।
- **Farhan:** सुबह ग्यारह से एक के बीच आ जाइए।
- **Dastak:** माफ़ कीजिए, कल 11 से 1 बजे का समय भर चुका है। कल 2 से 4 बजे या परसों 11 से 1 बजे का समय मिल सकता है। कौन सा ठीक है?
- **Farhan:** ठीक है, दो से चार बजे आ जाइए।
- **Dastak:** वॉशिंग मशीन में क्या दिक्कत आ रही है?
- **Farhan:** मशीन से पानी लीक हो रहा है।
- **Dastak:** आपके घर के पास कौन सी जगह है जिसे टेक्नीशियन पहचान सके?
- **Farhan:** जामा मस्जिद के पीछे वाली गली।
- **Dastak:** कल 2 से 4 बजे की विज़िट पक्की है, दीपक जी के साथ। नमस्ते।

Steps: `dial > listen > listen > menu > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > decide > hang_up`

| Reply | Read by | JSON |
|---|---|---|
| सुबह ग्यारह से एक के बीच आ जाइए। | model | `{"answer": "yes", "wants": "change", "appliance": "washing_machine", "slots": ["11-13"]}` |
| ठीक है, दो से चार बजे आ जाइए। | model | `{"answer": "yes", "appliance": "washing_machine", "slots": ["14-16"]}` |
| मशीन से पानी लीक हो रहा है। | model | `{"appliance": "washing_machine", "problem": "Water leaking from the machine"}` |
| जामा मस्जिद के पीछे वाली गली। | model | `{"appliance": "washing_machine", "landmark": "Behind Jama Masjid lane"}` |

| PostgreSQL | Before | After |
|---|---|---|
| Farhan Ali | booked, tomorrow, 4 to 6 with Imran | confirmed, tomorrow, 2 to 4 with Deepak |
| Arun Pillai | on the waiting list | offered, tomorrow, 4 to 6 with Imran |

| Decision | About | Reason | Person? |
|---|---|---|---|
| moved | Farhan Ali | Asked for tomorrow, 11 to 1, which was full. Moved to tomorrow, 2 to 4. |  |
| offered | Arun Pillai | First in line for a washing machine repair who can do tomorrow, 4 to 6 with Imran. |  |

## Case 6. Reports a burning smell from the appliance

**Rule.** A fixed rule catches it before the model runs. Give the safety line, hold the slot, pass it on as urgent.

- **Dastak:** Hello Lakshmi. This is an automated call from Dastak Repairs about your microwave visit tomorrow, 2 to 4. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Lakshmi:** presses **1**
- **Dastak:** Thank you, I’ve noted that. A few quick questions, so the technician comes prepared. What is wrong with your microwave?
- **Lakshmi:** There's a burning smell coming from it when I switch it on.
- **Dastak:** Please switch it off at the wall now, if you can do that safely, and don’t use it again. If you see smoke or fire, go outside and call 112. This is marked urgent, and someone from our team will call you.

Steps: `dial > listen > listen > menu > detail > listen > listen > read_reply > decide > hang_up > ask_a_person`

| Reply | Read by | JSON |
|---|---|---|
| There's a burning smell coming from it when I switch it on. | rule | `{"danger": true}` |

| PostgreSQL | Before | After |
|---|---|---|
| Lakshmi Nair | booked, tomorrow, 2 to 4 with Sunita | on hold, tomorrow, 2 to 4 with Sunita, standby Kavita Sharma |

| Decision | About | Reason | Person? |
|---|---|---|---|
| on hold | Lakshmi Nair | Said “There's a burning smell coming from it when I switch it on”, which may be dangerous. | **urgent** |

## Case 7. Asks “How much will the repair cost?”, which the agent does not know

**Rule.** Say that the answer isn't there, don't quote a price, pass the question to a person. The visit still goes ahead.

- **Dastak:** Hello Vikram. This is an automated call from Dastak Repairs about your washing machine visit tomorrow, 11 to 1. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Vikram:** presses **1**
- **Dastak:** Thank you, I’ve noted that. A few quick questions, so the technician comes prepared. What is wrong with your washing machine?
- **Vikram:** It shakes a lot when it spins. How much will the repair cost?
- **Dastak:** I don’t have the answer to that, and I won’t guess. Someone from our team will call you about it. What should the technician look for near your house?
- **Vikram:** Near City Hospital, gate number 2.
- **Dastak:** You are booked for tomorrow, 11 to 1. Does that suit you, or is another time better?
- **Vikram:** Yes, 11 to 1 is good.
- **Dastak:** You’re set. Deepak will come tomorrow, 11 to 1. Goodbye.

Steps: `dial > listen > listen > menu > detail > listen > listen > read_reply > answer > detail > listen > listen > read_reply > detail > listen > listen > read_reply > detail > decide > hang_up`

| Reply | Read by | JSON |
|---|---|---|
| It shakes a lot when it spins. How much will the repair cost? | model | `{"appliance": "washing_machine", "problem": "Shakes a lot when it spins", "question": "How much will the repair cost?"}` |
| Near City Hospital, gate number 2. | model | `{"landmark": "Near City Hospital, gate number 2"}` |
| Yes, 11 to 1 is good. | model | `{"answer": "yes", "appliance": "washing_machine", "slots": ["11-13"]}` |

| PostgreSQL | Before | After |
|---|---|---|
| Vikram Mehta | booked, tomorrow, 11 to 1 with Deepak | confirmed, tomorrow, 11 to 1 with Deepak |

| Decision | About | Reason | Person? |
|---|---|---|---|
| question | Vikram Mehta | Asked “How much will the repair cost?”. The FAQ and price list don’t answer that, so a person calls back. | yes |
| confirmed | Vikram Mehta | Pressed 1. Keeps tomorrow, 11 to 1. |  |

## Case 8. Says “Do not call me again”

**Rule.** Stop at once, never ring this number again, and let a person settle the visit, because they didn't cancel it.

- **Dastak:** Hello Pooja. This is an automated call from Dastak Repairs about your geyser visit tomorrow, 4 to 6. Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule.
- **Pooja:** Do not call me again
- **Dastak:** Understood. We won’t call you again. Goodbye.

Steps: `dial > listen > listen > read_reply > decide > hang_up > ask_a_person`

| Reply | Read by | JSON |
|---|---|---|
| Do not call me again | rule | `{"wants": "stop_calls"}` |

| PostgreSQL | Before | After |
|---|---|---|
| Pooja Bansal | booked, tomorrow, 4 to 6 with Deepak | on hold, tomorrow, 4 to 6 with Deepak, never to be rung again, standby Arun Pillai |

| Decision | About | Reason | Person? |
|---|---|---|---|
| on hold | Pooja Bansal | Said “Do not call me again”. They won’t be called again. They didn’t cancel, so a person decides about the visit. | yes |
