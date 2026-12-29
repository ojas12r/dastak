/** The paint on each door, in the order of the visits. The desk and the 3D street share it. */
export const PAINT = [
  { wall: '#7f9fd6', door: '#e7a62c' },
  { wall: '#e58fa0', door: '#1f6f78' },
  { wall: '#a9cfa4', door: '#b5443c' },
  { wall: '#f0c46a', door: '#2d4a9a' },
  { wall: '#6fb3b8', door: '#f2efe6' },
  { wall: '#d9785f', door: '#2f7d5b' },
  { wall: '#b9a3d8', door: '#f0c23b' },
  { wall: '#8fb7e8', door: '#a8323e' },
  { wall: '#efe3c8', door: '#2b8f98' },
  { wall: '#88bf9a', door: '#364c9c' },
  { wall: '#f1a98c', door: '#1e5f66' },
  { wall: '#94a8dc', door: '#dc6b3f' },
  { wall: '#e9d27c', door: '#7a3b78' },
  { wall: '#d68fb0', door: '#2c6b4f' },
] as const;

export const paintOf = (name: string, names: string[]) =>
  PAINT[Math.max(0, names.indexOf(name)) % PAINT.length];

/** Everyone in the evening, in one fixed order, so that a person keeps their door when they move. */
export const EVERYONE = [
  'Meera Joshi',
  'Rakesh Gupta',
  'Ananya Iyer',
  'Harpreet Singh',
  'Farhan Ali',
  'Lakshmi Nair',
  'Vikram Mehta',
  'Pooja Bansal',
  'Suresh Yadav',
  'Neha Kapoor',
  'Kavita Sharma',
  'Arun Pillai',
  'Salma Sheikh',
  "Joseph D'Souza",
];
