export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  completed: boolean;
}

const ACHIEVEMENTS_KEY = 'orbit_chaos_achievements_v1';

const INITIAL_ACHIEVEMENTS: Omit<Achievement, 'unlocked'>[] = [
  { id: 'first-launch', title: 'Liftoff!', description: 'Slingshot your first celestial body', icon: '🚀' },
  { id: 'first-merge', title: 'Planetary Accretion', description: 'Witness two bodies merge together', icon: '🪐' },
  { id: 'event-horizon', title: 'Event Horizon', description: 'Feed matter to a black hole', icon: '🕳️' },
  { id: 'supernova', title: 'Star Killer', description: 'Trigger a Supernova explosion', icon: '💥' },
  { id: 'chaos-button', title: 'Agent of Chaos', description: 'Press the big red Cause Chaos button', icon: '🔴' },
  { id: 'easter-egg', title: 'Hidden Frequency', description: 'Discover a secret Easter egg', icon: '🥚' },
  { id: 'first-score', title: 'Scoreboard Debut', description: 'Reach 1,000 Chaos Score in a ranked run', icon: '🏁' },
  { id: 'combo-max', title: 'Combo Maniac', description: 'Reach the x6 combo multiplier', icon: '🔥' },
  { id: 'big-bang', title: 'Big Bang', description: 'Cause a single impact of 10 megatons or more', icon: '☄️' },
  { id: 'chain-10', title: 'Chain Reaction', description: 'Set off a collision chain of 10 or more', icon: '⛓️' },
  { id: 'rank-gold', title: 'Gold Rank', description: 'Finish a ranked run at Gold or above', icon: '🥇' },
  { id: 'rank-cosmic', title: 'Cosmic Rank', description: 'Finish a ranked run at Cosmic rank', icon: '🌌' },
  { id: 'daily-done', title: 'Daily Destroyer', description: 'Finish a daily challenge run', icon: '📅' },
];

export class ProgressTracker {
  public achievements: Achievement[] = [];
  public challenges: Challenge[] = [
    {
      id: 'feed-bh',
      title: 'Singularity Feast',
      description: 'Let a Black Hole consume 3 bodies in Orbit Lab',
      completed: false,
    },
    {
      id: 'stable-trio',
      title: 'Orbital Harmony',
      description: 'Keep 3+ bodies in Stable state for 10 seconds',
      completed: false,
    },
  ];
  public eventLog: Array<{ time: string; text: string; kind: 'info' | 'warn' | 'epic' }> = [];
  private listeners: Array<(toast: Achievement) => void> = [];
  public bhConsumedCount = 0;
  public stableTimer = 0;

  constructor() {
    let unlockedIds: string[] = [];
    try {
      const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
      if (raw) unlockedIds = JSON.parse(raw);
    } catch {
      // ignore
    }
    const set = new Set(unlockedIds);
    this.achievements = INITIAL_ACHIEVEMENTS.map((a) => ({
      ...a,
      unlocked: set.has(a.id),
    }));
  }

  public onUnlock(cb: (a: Achievement) => void): void {
    this.listeners.push(cb);
  }

  public unlock(id: string): void {
    const found = this.achievements.find((a) => a.id === id);
    if (!found || found.unlocked) return;
    found.unlocked = true;
    try {
      const unlocked = this.achievements.filter((a) => a.unlocked).map((a) => a.id);
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(unlocked));
    } catch {
      // ignore
    }
    this.log(`Achievement unlocked: ${found.icon} ${found.title}`, 'epic');
    this.listeners.forEach((cb) => cb(found));
  }

  public completeChallenge(id: string): void {
    const ch = this.challenges.find((c) => c.id === id);
    if (ch && !ch.completed) {
      ch.completed = true;
      this.log(`Challenge complete: ${ch.title}!`, 'epic');
    }
  }

  public log(text: string, kind: 'info' | 'warn' | 'epic' = 'info'): void {
    const d = new Date();
    const time = d.toTimeString().slice(0, 8);
    this.eventLog.unshift({ time, text, kind });
    if (this.eventLog.length > 30) {
      this.eventLog.length = 30;
    }
  }
}
