import { INVULNERABILITY_SECONDS } from "../../common/constants";
import { distance } from "../../common/math";
import type { DamageEvent, Player, Strike } from "../../common/types";

// Snapshot the targets, then give everyone time to step clear. Count from the
// actual warning tick so a slow server frame cannot shorten a new telegraph.
export class StrikeClock {
  private next = 5;
  private active?: Strike;

  update(players: Player[], wave: number, elapsed: number, boss: boolean) {
    const hits: DamageEvent[] = [];
    if (!this.active && elapsed >= this.next) {
      const centers = players
        .filter((p) => p.alive)
        .map(({ x, y }) => ({ x, y }));
      this.active = { centers, radius: boss ? 46 : 36, progress: 0 };
      this.next = elapsed + (boss ? 5 : wave >= 6 ? 7.5 : 15);
      this.startedAt = elapsed;
    }
    const strike = this.active;
    if (!strike) return { strike, hits };
    const progress = (elapsed - this.startedAt) / 1.4;
    if (strike.progress < 1 && progress >= 1) {
      // Even if several circles overlap, a player can only take one hit.
      for (const p of players) {
        if (
          !p.alive ||
          p.invulnerabilityFrames > 0 ||
          !strike.centers.some((center) => distance(p, center) <= strike.radius)
        )
          continue;
        const amount = 14 + 3 * wave;
        hits.push({ playerId: p.id, amount, damageType: "fire" });
        p.hp -= amount;
        p.alive = p.hp > 0;
        p.invulnerabilityFrames = INVULNERABILITY_SECONDS;
      }
    }
    // Leave the impact visible briefly after damage resolves.
    if (progress >= 1.2) this.active = undefined;
    else this.active = { ...strike, progress };
    return { strike: this.active, hits };
  }
  private startedAt = 0;
}
