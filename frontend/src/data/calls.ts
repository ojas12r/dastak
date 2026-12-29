/** What the page says about each recorded call, in order. A test checks every quote against the recording. */
export type Told = { name: string; quote?: string; key?: string; missed?: true; told: string };

export const TOLD: Told[] = [
  { name: 'Meera Joshi', key: '7', told: '7 isn’t a choice, so Dastak says so and asks again. She presses 1, and her lamp comes on.' },
  { name: 'Rakesh Gupta', missed: true, told: 'It will ring him once more, after everyone else.' },
  { name: 'Ananya Iyer', quote: 'Actually, I will not be home.', told: 'She had already pressed 1, but the last thing she says is what counts. Her visit moves to the day after, up on the roof.' },
  { name: 'Kavita Sharma', quote: 'haan theek hai', told: 'She was on the waiting list for a fridge repair. The slot that Ananya left is hers.' },
  { name: 'Harpreet Singh', quote: 'Come sometime after lunch, maybe.', told: '2 to 4 is taken, so Dastak offers 4 to 6. Nothing moves until he says yes.' },
  { name: 'Farhan Ali', quote: 'सुबह ग्यारह से एक के बीच आ जाइए।', told: 'He wants 11 to 1, which is full. He hears the nearest open times and takes 2 to 4.' },
  { name: 'Arun Pillai', key: '2', told: '4 to 6 doesn’t suit him. He stays on the list, and the next person is rung.' },
  { name: 'Salma Sheikh', quote: 'जी, चार से छह ठीक रहेगा।', told: 'The time that Arun turned down is right for her.' },
  { name: 'Lakshmi Nair', quote: "There's a burning smell coming from it when I switch it on.", told: 'A fixed rule catches this before any AI reads it. She is told to switch it off, and a person takes over.' },
  { name: 'Vikram Mehta', quote: 'How much will the repair cost?', told: 'That isn’t in the price list. Dastak says so instead of guessing, and a person will call him back. The visit stays on.' },
  { name: 'Pooja Bansal', quote: 'Do not call me again.', told: 'It never will. She didn’t cancel, though, so a person decides about the visit.' },
  { name: 'Suresh Yadav', quote: 'गीज़र चालू होता है लेकिन पानी गरम नहीं होता।', told: 'The whole call is in Hindi. The technician reads it in English: “Water is not heating”.' },
  { name: 'Neha Kapoor', key: '2', told: 'She cancels, and her slot is free for someone who is waiting.' },
  { name: "Joseph D'Souza", quote: 'Yes please.', told: 'He is next in line for a geyser, so he moves up from the street.' },
  { name: 'Rakesh Gupta', missed: true, told: 'Still nothing. His slot is on hold with Arun as standby, so nobody travels to a locked door.' },
];
