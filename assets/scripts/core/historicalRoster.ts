import { expandHeroTuple, ROSTER_PART_A } from './historicalRosterA';
import { ROSTER_PART_B } from './historicalRosterB';
import { ROSTER_PART_C } from './historicalRosterC';
import { HeroicTemplate } from './types';

/**
 * Unified 205-Figure Global Real Historical Roster (37 SS Eternal Legends + 168 S Historical Masters).
 * Every single figure has verified real birth-death years, accurate real lifespan, historical peak age window,
 * unique 6-stat profile, named characteristic trait, real-life biography, and iconic milestone.
 */
export const HISTORICAL_FIGURES: HeroicTemplate[] = [
  ...ROSTER_PART_A,
  ...ROSTER_PART_B,
  ...ROSTER_PART_C,
].map(expandHeroTuple);
