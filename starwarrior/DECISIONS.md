# DECISIONS.md — Star Warrior

ONTOLOGY.md describes what is. This file records what we decided, why, and how it changed:
each decision with the alternatives considered, the reasoning and evidence, and a dated
history of the code changes behind it, plus records of other changes and what was deliberately left out. Nobody needs this file or its IDs to understand or
implement the game; they are for reconstructing history. Decisions are `D-n`; the open questions
(`Q-n`) live in ONTOLOGY.md until a decision settles them. IDs are stable and never reused. History entries are dated.

Star Warrior was copied from the fantasy game Warrior on 2026-11-29 and ported to space
(D-34 to D-39). Everything dated before that day happened in Warrior. Those entries were
renamed along with the code, so they use Star Warrior's names for things that had fantasy
names at the time. Where an older entry mentions something the port removed (sprite sheets,
Water Skip and Mountain Skip, `md/` and `docs/` files), it is left as history.

---

## Decisions

### Progression

### D-1 Level-up stat points may stay unspent — *Decided*
Done closes the level-up dialog with points unspent; they stay on the Character panel.
- **Alternatives:** force all points to be spent before the dialog closes.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-6; confirmed shipped behaviour.

### D-42 Skill points have no ceiling; MAX_SP limits the points applied — *Decided*
The player goes on earning skill points without a maximum. MAX_SP is the most that can be
applied to skills: `freeSP() = min(sp, MAX_SP) − appliedSP()`, so Train cannot apply the
surplus. The datacore drop chance is measured over DATACORE_SP_SPAN (100) points owned
instead of over the old ceiling, clamped so it is zero from there on. The consolation for a
datacore or an empty Signal Trawl is always +1 SP. The Character panel and the Train dialog
show points applied out of MAX_SP and points owned. Surplus points have no use yet.
- **Alternatives:** keep the ceiling on points owned (a skill point reward would then be
  worth nothing to a late-game ship); keep the drop chance over MAX_SP and clamp it (no
  datacores from 50 points on); keep the consolation's XP branch for a player with MAX_SP
  applied; keep a `maxSP` field on the player with a changed meaning instead of reading
  the constant.
- **Why:** designer's call, made for the mission system, whose rewards always include
  skill points. The lower datacore chance early on is accepted. The build dropped the
  `maxSP` field because every player had the same value and the limit is a rule, not a
  piece of state.
- **Evidence:** Measured by: `node test/smoke.js` → with MAX_SP + 10 points owned, free SP
  is MAX_SP less the points applied, the Train dialog's arrows stop at MAX_SP applied with
  a latent skill left over, and the datacore chance is positive at 50 points and 0 at 100
  and 150. Modeled by: arithmetic on the hump, at 5 points owned the chance is about 0.05
  where it was 0.09 (unverified in play).
- **History:**
  - 2026-12-04: decided in the mission system's design and built. player.js: `gainSP` adds
    without a cap and returns nothing, `appliedSP()` is new, `freeSP()` takes the smaller
    of `sp` and MAX_SP, and the `maxSP` field is gone from the constructor and `toJSON`.
    index.js: `datacoreDropChance` uses the new DATACORE_SP_SPAN; `grantConsolation` only
    gives the point, and CONSOLATION_XP and the CONSOLATION_TEXT table are removed; a
    level-up and a first visit always log their point. text.js: `char_sp` and `train_sp`
    show applied, limit and owned; `log_datacore_xp` and `log_no_arts_xp` are removed.
    test/smoke.js gained the check above. A save from before the change still loads (its
    stray `maxSP` is copied onto the player, read by nothing and dropped at the next
    save), so SAVE_VERSION was not bumped. ONTOLOGY (player fields, invariants, skill
    model, datacore drop, Train, consolation, Numbers), DYNAMICS (datacore drops, Skill
    Points), CLAUDE.md's smoke description and the mission system's ONTOLOGY were updated.

### Missions

The mission system's rules are in `missions/ONTOLOGY.md`; `missions/MISSIONS.md` is the
design discussion these decisions came out of. The skill point change made for mission
rewards is D-42, under Progression. Every number in the system is a first guess, to be
playtested and then halved or doubled.

### D-43 One active mission at a time — *Decided*
A ship holds one mission or none. While one is active, a base's offers can still be read,
but Accept is disabled on every card and the card says why.
- **Alternatives:** several missions at once, kept in a journal.
- **Why:** designer's call for the first version ("for now"). The rest follows simply from
  it: the save holds one `active` mission or null, the mission panel shows one mission, and
  the map carries one marker.
- **Evidence:** Measured by: `node test/missions.js` → accept with a mission active is
  refused with `why_mission_active`; `node test/smoke.js` → Accept is disabled on every
  card while a mission is active.
- **History:**
  - 2026-12-04: decided in the design; built with the lifecycle and the offer panel.

### D-44 Offers stand in slots with a hidden expiry and two placeholders — *Decided*
Every starbase has 3 slots and every outpost 2, from new game on. A slot is 'none' (empty
for now), 'random' (a mission is here, not worked out yet) or a concrete offer, and each
state has an expiry turn the player is never shown. A 'random' slot becomes an offer, or
'none' when nothing can be offered, the first time the player opens that base's panel. An
offer never changes: it expires, is accepted, or is withdrawn when accept finds nothing
left to do, and its slot is then rolled to one of the two placeholders.
- **Alternatives:** build every offer afresh each time the panel opens (the earlier plan);
  work out concrete offers for every base at new game; show the player when an offer
  expires.
- **Why:** an offer's mission, level, target, rewards and windfall are rolled once, so
  opening the panel again shows the same offers and there is nothing to reroll or fish
  for. The 'random' placeholder keeps that without working out missions for bases the
  player may never visit, and it means the target is looked for in the world as it is when
  the ship arrives and the ship's reputation is read at that moment. The 'none' placeholder
  makes the number of offers vary from visit to visit. Durations are ranges so the slots
  drift apart.
- **Evidence:** Measured by: `node test/missions.js` → slots dealt at new game, rolled and
  expired; a base's 'random' slots resolved to offers or 'none' with the map unchanged; a
  save round trip keeps the slots. The slot count, the even odds and the durations are not
  playtested.
- **History:**
  - 2026-12-04: decided in the design; built with the mission core (slots, rolling,
    expiry, save) and the lifecycle (`offersAt`, `workOutOffer`). The build added one rule
    the design did not have: two offers at one base may not share a mission and an anchor.

### D-45 Offers are read only while docked — *Decided*
A base's offers are shown in a panel opened from its own dialog, with the ship on its hex.
There is no way to read or accept offers from a distance.
- **Alternatives:** a mission comms panel that lists some offers remotely; optional
  missions hailed from Star Central. Both are kept as later ideas.
- **Why:** designer's call for the first version. It is also what lets a 'random' slot
  wait until the ship is there to be worked out (D-44).
- **Evidence:** Measured by: `node test/missions.js` → accept away from the base is refused
  with `why_mission_not_docked`; `Missions.offersAt` throws when the ship is not on the
  base's hex.
- **History:**
  - 2026-12-04: decided in the design; built with the lifecycle and the offer panel.

### D-46 Mission level and reputation level are one scale; offers at the level and one either side — *Decided*
Missions have a level from 0 to 10, their own number and not the player's. Reputation is
one sector-wide count of points that makes a reputation level on the same scale. A ship at
reputation level R is offered missions of level R − 1, R and R + 1, clamped to 0..10. The
level above is shown but cannot be accepted until the ship's reputation reaches it; a
locked offer still in its slot when that happens becomes acceptable. Reputation points
never fall below −1, which reads as reputation level −1, and a ship there is still offered
level 0 missions and can accept them.
- **Alternatives:** tie mission level to the player's level; separate scales for
  reputation and missions; per-base or per-faction standing; offer every level the ship
  qualifies for; hide the level above, or let it be accepted; no floor on reputation, or a
  floor at 0.
- **Why:** with one scale a ship sees most of what is around its standing, and the locked
  level above is a reason to raise it. Reputation opens levels and levels open reach, so a
  ship earns its way from jobs within sight to jobs across the map. The floor means
  abandoning can cost a ship its standing but never leaves it with nothing to take, so it
  can always work its way back.
- **Evidence:** Measured by: `node test/missions.js` → `offerLevels` at −1, 0, mid and
  top; which of those can be accepted; `reputationLevel` against the thresholds and the
  floor. The thresholds (about three missions a level) are not playtested.
- **History:**
  - 2026-12-04: decided in the design, the lock and the floor settled as open questions
    the same day; built with the mission core. Reach at levels 0 and 1 is 6 hexes and
    bases are at least 10 apart, so a new ship is offered Clean, Relieve and Cull at its
    own base, and Deliver and Courier first appear at level 2.

### D-47 Goals are live conditions; luring completes a Relieve or Cull — *Decided*
A mission's goal is a condition on the world as it is now, checked after every player
action and on turn advance: no shattered hex, or no enemy that counts, within the radius
of the anchor; or the ship on the dropoff hex. The mission does not remember what its
setup made. Later arrivals count against it, and anything that empties the area completes
it, including drawing the enemies of a Relieve or Cull out past the radius.
- **Alternatives:** a list fixed at acceptance (the hexes setup shattered, the enemies it
  spawned), tracked to completion; requiring kills for Relieve and Cull so that luring
  does not count.
- **Why:** a mission that only watches a condition owns nothing on the map, which is why
  abandoning needs no cleanup (D-48) and why a target that was already there when the
  offer was worked out serves as well as one set up for it. Luring is a fair way to play:
  a clever player may finish one without a shot, in keeping with the game's room for
  exploits.
- **Evidence:** Measured by: `node test/missions.js` → `goalMet` for the three clear
  missions once the area is emptied by restoring, by killing and by moving the enemies
  out; for the haul missions only on the anchor hex.
- **History:**
  - 2026-12-04: decided in the design, luring settled as an open question the same day;
    built with the Clear and Haul templates and the goal check (`playerAct`,
    `advanceTurn`).

### D-48 Abandon and timeout are one outcome: reputation is lost and the map is left alone — *Decided*
A mission ends unmet in one way, whether the player abandons it (a button in the mission
panel, confirmed once) or its timeout passes. Reputation falls by the reputation reward of
the mission's real level, whatever a windfall added to its rewards, and never below the
floor. The mission and its marker go; whatever setup put on the map stays as an ordinary
problem. A lapse also shows a dialog. Every mission has a timeout, measured from the real
route: long for most, short for a Courier.
- **Alternatives:** no cost for abandoning; removing what setup made when a mission ends
  unmet; a lapse that costs more, or less, than an abandon; missions with no timeout.
- **Why:** the bases stay safe (D-49), so the reputation is the stake. Because goals are
  live (D-47) the mission never owned anything on the map, so there is nothing to take
  back. The long timeout is there to close out a mission the player has forgotten, not to
  press them.
- **Evidence:** Measured by: `node test/missions.js` → an abandon and a timeout each cost
  the real level's reputation, never past the floor, with the map unchanged;
  `node test/smoke.js` → a lapse on turn advance and its dialog, an abandon through the
  panel's button and confirmation.
- **History:**
  - 2026-12-04: decided in the design; built with the lifecycle (`abandon`,
    `checkTimeout`, both ending in `forfeit`) and the mission panel. The timeout is checked
    on turn advance only, after the goal, so a mission met on its last turn is paid.

### D-49 Starbases and outposts stay safe — *Decided*
A base cannot fall or be damaged, whatever happens to a mission about it. Clean's setup
shatters hexes around a base, never the base's own hex.
- **Alternatives:** a base that falls, closes or loses its services when a mission about
  it fails.
- **Why:** the stakes of a mission are in what the player gains or misses, not in what the
  map loses. It also keeps the map alive: no base is ever spent.
- **Evidence:** Measured by: `node test/missions.js` → Clean's setup and its shatter
  bookkeeping, through `GameWorld.shatterHex`, which refuses a base hex.
- **History:**
  - 2026-12-04: decided in the design; nothing to build beyond Clean's setup going through
    the game's own shatter routine.

### D-50 Windfall reward boosts — *Decided*
When an offer is worked out, one draw decides a boost to its reward level: +1 at 20%, +2
at 10%, +3 at 5%, +4 at 2%, +5 at 1%, none otherwise. Only the rewards use the boosted
level; reach, difficulty, timeout and the abandon cost stay those of the real level. The
reward curves carry on past level 10. The offer card shows the boosted rewards and does not
mark them.
- **Alternatives:** every mission pays at its own level; a boost that raises difficulty
  with the reward; a boost the player is not shown at all (the card showing the level's
  own rewards); a "Windfall" mark on the card (built first, removed); a boost rolled at
  completion.
- **Why:** a simple job that pays like a hard one is a windfall, one of the game's named
  qualities. The boosted amounts are shown so the player can spot the juicy offer and weigh
  it against the others, but the card does not name it: working out that a job pays more
  than its level usually does is the player's find. It is rolled once with the offer so it cannot be fished for (D-44).
- **Evidence:** Measured by: `node test/missions.js` → the windfall distribution over many
  draws; completion paying every reward at the reward level. The odds are not playtested.
- **History:**
  - 2026-12-04: decided in the design; built with the mission core (`windfallBoost`) and
    the offer card. The card's mark does not say by how many levels.
  - 2026-12-04: the card's "Windfall" mark removed; the boost and the amounts shown are
    unchanged.

### D-51 Rewards are paid on the spot — *Decided*
A mission pays the moment its goal is met, wherever the ship is: credits, reputation and
skill points always, a xenotech item by chance. A dialog shows what was gained. There is no
trip back to the base that offered it.
- **Alternatives:** pay on return to the giver.
- **Why:** a mission often ends far from where it was offered, and paying there leaves the
  ship free for its next mission. A haul ends at its dropoff anyway.
- **Evidence:** Measured by: `node test/missions.js` → completion paying every row of the
  curve table; `node test/smoke.js` → a delivery completed by a move and its reward
  dialog.
- **History:**
  - 2026-12-04: decided in the design; built with the lifecycle (`complete`) and the
    reward dialog. The dialog is owed, not opened on the spot, when a mission ends where a
    dialog cannot show (under another dialog, or on turn advance).

### D-52 The settlement reward stays, so a mission near a base may pay twice — *Decided*
The game's own settlement reward (credits offered for restoring terrain or killing a
monster near a starbase or outpost) still fires while a mission is active. A Clean,
Relieve or Cull near a base can therefore pay twice.
- **Alternatives:** fold the settlement reward into missions; switch it off while a
  mission covers that base.
- **Why:** designer's call. No rule was added to stop the two rewards meeting.
- **Evidence:** not measured; no code changed for it.
- **History:**
  - 2026-12-04: decided in the design.

### Rifts, the Maw and victory

### D-2 Rifts and the Maw are sealed by a Restore cast, with a chance — *Decided*
Once a rift's guardian is dead (and, for the Maw, the Unraveler gone and every rift
sealed), each Restore cast in range seals it with RIFT_SEAL_CHANCE or MAW_SEAL_CHANCE.
- **Alternatives:** seal by killing the guardian while adjacent, or by stepping onto the rift.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-7; confirmed shipped behaviour.

### D-3 The run is won by invoking RETURN after sealing the Maw — *Decided*
Sealing the Maw drops the RETURN beacon; invoking it (with a confirm) wins.
- **Alternatives:** win on killing the Unraveler; challenge the Maw after two sealed rifts
  by stepping onto it.
- **Why:** designer's call; to be filled in. Serves G-1 ("Seal the Maw and fly home").
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-8; confirmed shipped behaviour.

### Skills and gear

### D-4 Five skill slots — *Decided*
SKILL_SLOTS is 5 (keys 1-5).
- **Alternatives:** four slots.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-9; confirmed shipped behaviour.

### D-5 The weapon slot may be emptied — *Decided*
The player may unequip the weapon and fight with no gun mounted (damage 1).
- **Alternatives:** the weapon slot can only be swapped, never emptied.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-11; confirmed shipped behaviour. ONTOLOGY's Inventory equip row
    moved from [P] to [D]. A stale code comment ("Can't unequip weapon to nothing") that
    contradicted it was removed.

### D-6 Evade uses gear-boosted Hull — *Superseded by D-26*
Evade reads effective Hull (base plus hull_bonus gear), as defense and max HP already do.
- **Alternatives:** keep evade on base Hull.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-13, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    (evade on base Hull) and tagged the change [D, unbuilt].
  - 2026-11-26: built — `Player.evade()` in player.js reads `effectiveHull()`. ONTOLOGY
    dropped the [D, unbuilt] tag.
  - 2026-11-27: superseded by D-26; evade left Hull for Tracking.

### D-7 Hermitage Leave does not end the turn — *Decided*
Leaving a hermitage is free, as Leave is at starbases and outposts; Learn and Rest end the turn's movement.
- **Alternatives:** keep hermitage Leave ending the turn's movement.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-16, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — hermitage Leave no longer sets MP to 0. ONTOLOGY dropped the
    [D, unbuilt] tag.
  - 2026-11-27: the statement formerly read "only Learn ends the turn's movement"; hermitage Rest
    (D-19) ends it too. Leave is unchanged.

### D-8 Long-range skills need a visible target — *Decided*
Long-range-skill targets need the enemy to be visible as well as in LOS, like weapon shots.
- **Alternatives:** keep LOS-only targeting for skills.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-12, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — `getSkillTargets`' long-range case uses `visibleLongrangeTargets`, the
    target set long-range weapon shots use, so a skill can no longer target an enemy hidden in
    fog. The other long-range target kinds already required visible hexes. ONTOLOGY dropped the
    [D, unbuilt] tag.

### D-9 Gear changes only in the player phase — *Decided*
Equipping and unequipping from the Inventory panel is allowed only while phase is 'player'
and the game is not over; outside it the buttons render disabled. Equipping costs no MP.
- **Alternatives:** allow gear changes at any time, including the enemy phase.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-18, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — the Inventory panel's equip/unequip handler returns early outside
    the player turn, and its buttons render disabled. `changePhase` now calls
    `refreshOpenPanels`, since entering the enemy phase or opening a dialog had not redrawn
    open panels. The repeated `phase === 'player' && !gameOver` test became one
    `isPlayerTurn()` predicate, used by the inventory panel and the existing player-action
    guards. ONTOLOGY dropped the [D, unbuilt] tag.

### D-10 Item effects with no carrier are removed — *Decided*
An item effect that no item in config.js carries has no code; the five such effects are
removed.
- **Alternatives:** tie them back to new xenotech-item effects.
- **Why:** newer effects cover each one: high_def_mp_penalty's MP loss, energy_bonus,
  wall_of_steel, heal plus energy_regen, and broadside/chain. Broadside, hitting enemies around the
  player, is how the designer wants a cleaving hit to work.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: raised as Q-2 by the SPEC.md → ONTOLOGY.md conversion; left open at the
    rulings, covered by an existing tracker idea on tying the dead effects back to items or
    dropping them.
  - 2026-11-26: settled Q-2 and built — mp_penalty, armor_energy_bonus, wall_crown,
    regen_combo and cleave were deleted from player.js (maxEnergy, maxMP, pointblankDamage),
    enemy_ai.js (the player regen step), actions.js (pointblankAffixTargets, POINTBLANK_AFFIX_LABEL)
    and text.js (src_cleave). No save shape changed.

### D-11 The player's gain floats show as a turn total — *Decided*
During the player phase the player's HP and EN rises are summed per stat and float once each,
"+N" in the stat's colour, when the player ends the turn. Only rises count. Rises outside the
player phase, and every enemy's, float as they happen.
- **Alternatives:** float every rise as it lands (one "+1" per step of a stepped gain).
- **Why:** one number per stat for the turn reads at a glance (G-6); a string of small floats
  is noise.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: built — `floatGain` in index.js adds the player's player-phase rises to
    `turnGains` (next to GAIN_FLOATS, reset in `startPlayerTurn`) instead of floating them;
    `floatTurnGains`, called in `gameLoop` where the player phase hands off to the enemy
    phase, floats each non-zero total and resets. Formerly every rise between drawn frames
    floated on its own, so a gain arriving in steps showed one "+1" per step. Restore adds
    its EN in one step, so actions.js was unchanged. ONTOLOGY's gain-float event row was
    updated. No save shape changed.

### D-12 Evade bonuses stack — *Decided*
Every equipped item's evade_bonus adds to evade, as hull_bonus and other bonuses do. The
total stays capped at MAX_EVADE (90%), so there is always at least a 10% chance to be hit.
- **Alternatives:** count only the first equipped evade_bonus item, which made evade a
  single-slot choice.
- **Why:** designer's call; stacking lets evade be a build across several slots, and the cap
  keeps a floor on being hit.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: built — `Player.evade()` in player.js adds
    `sumEquipped('evade_bonus', 'evadeBonus')` in place of the first equipped evade_bonus
    item's bonus. No item values or MAX_EVADE changed; the character panel already read
    `player.evade()`. ONTOLOGY's player-damage rule and DYNAMICS's evade lines were updated.
    No save shape changed.
  - 2026-11-27: devices roll evade_bonus too. Only armor carried it and there is one
    armor slot, so nothing ever stacked. `EVADE_BONUS_EFFECTS` in config.js holds the three
    rows (10 / 20 / 30 at values 2 / 3 / 4), spread into `ARMOR_EFFECTS` and into the new
    `DEVICE_EFFECTS` pool that `rollXenotechItem` draws devices from. Weapons do not get
    it. ONTOLOGY's xenotech-item rule and DYNAMICS's effect lists were updated. Existing items
    are untouched and no save shape changed.

### D-26 Evade comes from Tracking, not Hull — *Decided*
Evade = EVADE_PER_TRACKING × the Tracking stat + every equipped evade_bonus item's bonus, capped
at MAX_EVADE. Hull and hull_bonus gear no longer affect evade; they still give max HP and
defense. Supersedes D-6; D-12 (evade bonuses stack) stands.
- **Alternatives:** keep evade on gear-boosted Hull (D-6); split evade between the two
  stats.
- **Why:** designer's call. Hull was the whole survival stat (max HP, defense and evade),
  while Tracking had no defensive side at all; moving evade gives Tracking one and makes
  survival a choice between soaking hits and avoiding them.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: built — `Player.evade()` in player.js reads `stats.tracking` in place of
    `effectiveHull()`; there is no Tracking gear, so it reads the stat directly. The
    per-point rate, formerly an inline 2 (the "evade per hull" row), became
    `EVADE_PER_TRACKING` in config.js at the same value; MAX_EVADE is unchanged. ONTOLOGY's
    player-damage rule and Numbers table and DYNAMICS's evade lines were updated. No
    player-facing text named the stat. No save shape changed.

### D-27 The Evade skill trades half your current MP for evade — *Decided*
Evade is an optional skill (minLevel 2, 0 Energy, self, usable any time). Casting it spends
half the player's current MP, rounded down, and adds 20 / 30 / 40 / 50 / 60 percent (by
rank) to evade, inside MAX_EVADE, until the player's next turn starts. It cannot be cast
again while the bonus is up. It shares its name with the Evade number on the Character
panel on purpose.
- **Alternatives:** charge half of maximum MP, so an engaged player (whose MP is already
  halved) could not also attack; a flat +50 at every rank; round the cost up; name it Evade.
- **Why:** designer's call. A defensive choice that costs no Energy is always available;
  paying in current MP trades mobility for safety, leaving enough MP to attack but making
  it hard to run. Rounding down keeps it castable on 1 MP.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `SKILLS.evade` in config.js carries the bonus in its
    tiers and the new MP cost value `'half'` (`EVADE_MP_DIVISOR`), which `Action.spendMP`
    and `mpLabel` in actions.js understand. `executeEvade` sets `player.evadeSkillBonus`;
    `Player.evade()` adds it; `advanceTurn` clears it; `checkSkillUsage` blocks a second
    cast. The turn-end save runs before the enemy phase, while the bonus is up, but the
    field is transient: it stays out of `Player.toJSON`, starts at 0 in the constructor,
    and SAVE_VERSION stays 4, so saves from before this change still load. A loaded game
    has no bonus up and Evade can be cast again; that is harmless because a load resumes
    in the player phase and skips that turn's enemy phase. The optional skills
    went from 36 to 37, so 19 appear in a run and one of the 13 hermitage/Signal Trawl skills has
    no hermitage of its own. ONTOLOGY (player fields, skill costs and usage, advance turn,
    player-damage rule, Numbers) and DYNAMICS (evade lines, skill groups, skill table) were
    updated.

### D-53 Stealth gear: a threat shroud deep enough to pass unnoticed — *Decided*
A threat shroud lowers every enemy's aggro range against the wearer. It comes in three
tiers, 4, 5 and 6 hexes (`THREAT_SHROUD_EFFECTS`, at item values 3, 4 and 5), and can roll
on armor and on devices. Worn on both, the two do not stack: the larger applies
(`Player.threatShroud()`). The reduced range floors at 0 and nothing caps the reduction,
so at 0 an enemy never notices the ship, even adjacent: it does not move on the ship,
raise the alarm or attack. Star glare adds on top, a further STAR_STEALTH (2) for a ship
on a star hex, with the same floor. A Phase Wraith still sees the ship: its aggro range
of 30 leaves 24 under the deepest shroud, and only star glare hides the ship from it.
- **Alternatives:** keep the source game's shroud (one device passive, −2, floor 1); let
  armor and device add up; a floor of 1, so an adjacent enemy always notices; a cap on
  the total reduction; a shroud that hides the ship from Phase Wraiths too.
- **Why:** the user's calls. Stealth is meant to be a build of its own, far stronger than
  in Warrior, and slipping past almost anything is a way of breaking the game that the
  design wants. With the larger applying, one shroud is the whole of it and a second adds
  nothing, so the other slot stays free. The wraith is the one enemy a shroud does not
  answer.
- **The build's own rules:** three things followed from a range of 0 and were settled
  while building, not by the user. The first two are still open to change; the user has
  since confirmed the third.
  - Opening fire cancels the shroud nearby. While combatAlerted (any attack or skill this
    turn), an enemy within ALERT_RADIUS (5) uses its full range, with neither shroud nor
    glare (`EnemyAI.seesThroughStealth`). The rule already cancelled glare; without it a
    shrouded ship could shoot at long range and never be answered.
  - Chaos enemies attack only inside their aggro range. ChaosAI used to attack whenever
    it had a shot, so an unnoticed ship beside a chaos enemy would still have been hit;
    its attack is now gated on aggro, as the fauna chase always was. Star glare therefore
    also stops shots from chaos enemies whose reduced range the ship is outside. Return
    fire to the player's point-blank shot is not an aggro check and still lands.
  - A hunt already under way goes on. An enemy already hunting a target hex keeps
    marching to it and goes cold there as before (`tryHuntTarget` does not read aggro),
    so a shroud put on after the alarm does not call the hunters off: they come to where
    the ship was. Confirmed by the user on 2026-12-04.
- **Evidence:** Measured by: `node test/stealth.js` → the tiers in both pools, the floor
  of 0, the larger of armor and device, glare on top, an unnoticed adjacent ship not
  attacked (four chaos types and a fauna), full range for an alerted enemy within ALERT_RADIUS and not
  one hex beyond, and a wraith finding and striking a ship under the deepest shroud. The
  tier sizes and item values are not playtested.
- **History:**
  - 2026-12-04: decided and built; see the record "Stealth gear: threat_shroud in tiers
    of 4, 5 and 6, on armor and devices" for the code changes. SAVE_VERSION 7 to 8.
  - 2026-12-04: the shroud and the glare no longer shrink the radius from which a monster
    heads for a settlement or a warden for its derelict (`EnemyAI.huntRadius`); see the
    record of that day.
  - 2026-12-04: ChaosAI takes star glare through `EnemyAI.starModifiedAggro`, as the
    other three AI classes do, in place of its own copy. `EnemyAI.starGlare(def)` gives
    what glare takes off: STAR_STEALTH, and everything from a teleporter, so a Phase
    Wraith still loses a ship in a star entirely. No rule changed.
  - 2026-12-04: given this number; it had been a record only.

### D-13 All randomness goes through Rando — *Decided*
Every random draw in the files index.html loads goes through a `Rando` method: percent rolls
use `Rando.bool(p / 100)`, fixed chances `Rando.bool(c)`, continuous values `Rando.float`,
and the creature palette's RNG function is `() => Rando.float(0, 1)`. Only rando.js calls
`Math.random`. `Rando.bool` takes its probability explicitly.
- **Alternatives:** leave the scattered `Math.random` calls (gameplay rolls, map noise,
  palette, sound noise) as they were.
- **Why:** the random functions live in one place in the code. Seeding is not a goal. Odds
  are unchanged.
- **Evidence:** `grep -n Math.random` over the loaded files finds only rando.js and a
  comment in colortheory.js.
- **History:**
  - 2026-11-26: built — the remaining direct `Math.random()` calls moved to Rando: the stun
    and evade percent rolls in index.js, the Phase Wraith teleport (keeping its 0.3
    fallback), guardian respawn and rift chaos spawn in enemy_ai.js, the diamond-square
    noise in world.js and the noise buffer in sound.js, and the creature palette RNG in
    enemies.js. `Rando.bool` lost its 0.5 default. Q-14 stayed open. ONTOLOGY gained a
    matching invariant. No save shape changed.
  - 2026-11-27: Q-14 (no seeded randomness) closed. Seeded runs are a non-goal; Rando exists
    only to centralize the functions.

### Map and enemies

### D-14 A map that fails validation on every attempt is kept — *Decided*
Map generation retries up to MAP_ATTEMPTS times; if every attempt fails `_validate()`, the
last map is used anyway.
- **Alternatives:** keep retrying until valid; relax the check on later attempts.
- **Why:** every attempt failing is not going to happen in practice (the designer: a
  civilization-ending comet will hit first), so it is not worth code.
- **Evidence:** none measured; the designer's judgment of the odds.
- **History:**
  - 2026-11-27: settled Q-4; no code change.

### D-15 Enemies sense the player by distance alone — *Decided*
Aggro is a hex-distance check with no fog or line-of-sight test. Firing still needs LOS.
- **Alternatives:** require LOS, or star glare rules, before an enemy notices.
- **Why:** the player already has an overwhelming advantage.
- **Evidence:** none measured.
- **History:**
  - 2026-11-27: settled Q-10; no code change.

### D-16 Crawlers and guardians may drop items the player already owns — *Decided*
Chaos drops are random standard items, owned or not.
- **Alternatives:** prefer unowned items, as rift loot does.
- **Why:** as intended: crawlers and guardians just drop stuff.
- **Evidence:** none needed.
- **History:**
  - 2026-11-27: settled Q-15; no code change.

### D-19 Hermitages offer a small rest, in one vertical menu — *Decided*
A hermitage's Rest restores HERMITAGE_REST_HP_FRACTION of max HP, rounded down but at least 1, and
HERMITAGE_REST_EN_FRACTION of max Energy, rounded up, then ends the turn's movement as outpost Rest
does. It is always offered and unlimited, rolls no outpost pod chance, and leaves an offered
lesson in place for the next visit. The hermitage dialog is one vertical menu: Learn (only when a
lesson is offered), Rest, Train, Leave.
- **Alternatives:** keep the hermitage as it was: no Rest, and a row of buttons built separately by
  each of the three outcomes (nothing to teach, the gift, a lesson).
- **Why:** designer's call: the hermitage should read like the outpost menu, and be a useful stop
  even when the sage has nothing to teach. Unlimited because hermitages are never spent ("Living
  map").
- **Evidence:** not measured. The fractions (0.25 HP, 0.5 EN) are first values.
- **History:**
  - 2026-11-27: decided and built — `showHermitageMenu` in index.js is the one place the hermitage
    dialog opens (via `showVerticalDialog`); `showHermitageDialog`, `giveHermitageGift` and
    `offerHermitageLesson` pass it a body and an optional Learn button, replacing three separate
    `showDialog` calls and the `hermitageTrainButton`/`hermitageLeaveButton` helpers. `restHeal` now
    takes the HP and EN amounts already computed, so each caller owns its rounding:
    `restByFraction` (outpost Rest, Field Repairs; amounts unchanged) and `hermitageRest`. ONTOLOGY's
    Hermitage visit rule, POI table, Numbers table and command row were updated. No save shape
    changed.

### D-20 Hermitage gift and reroll chances roll once per turn, at 2% — *Decided*
A hermitage rolls HERMITAGE_GIFT_CHANCE and HERMITAGE_REROLL_CHANCE at most once per turn; re-entering the hermitage
on the same turn (after Leave) shows the menu without rolling again. Both chances are 0.02.
- **Alternatives:** roll on every opening of the dialog, at 0.05 each (the previous behaviour).
- **Why:** designer's call: it was too easy to camp a hermitage and get good stuff. Leave is free, so
  every re-entry was another try within one turn; now a try costs a turn (Rest ends it).
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. The hermitage POI carries `rolledTurn`; `showHermitageDialog` rolls
    only when it differs from the current turn. Both constants moved from 0.05 to 0.02. Old
    saves load unchanged (a hermitage without the field simply rolls on its next visit), so
    SAVE_VERSION was not bumped.

### D-21 Field Repairs needs clean ground: not shattered, not distressed — *Decided*
Field Repairs aborts (with refund) on a distressed hex, on top of the Pristine rule that already
keeps it off shattered hexes. The other Pristine skills still work on distressed terrain.
- **Alternatives:** leave distressed hexes allowed; make every Pristine skill refuse them.
- **Why:** designer's call: a rest in the wilds should need unspoiled ground.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built, as a check in `executeFieldRepairs` beside the no-POI one.

### D-22 A chaos spawn at a crowded source lands on the nearest free hex — *Decided*
Every chaos spawn (from a rift, the Maw or the Unraveler) lands on the nearest free
passable hex to its source, found by searching outward over passable hexes; ties at the same distance are broken
at random, the source hex is never used, and nothing spawns only when no free hex can be
reached. Spawn chances, the threat cap, the pool and homes are unchanged.
- **Alternatives:** skip the spawn when the adjacent hexes are all taken (the previous
  behaviour); draw only from sources that still have room.
- **Why:** designer's call: a crowded source keeps growing outward, so an army can pile up
  around it.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `nearestFreeHex` in enemy_ai.js is the one placement
    helper, called by `spawnChaosAtRifts` and `ChaosAI.tryBossSpawn` in place of their
    own adjacent-hex filters; it widens a `bfsHexes` search one step at a time. ONTOLOGY's
    chaos-spawning and Unraveler-minion rules were updated. No save shape changed.
  - 2026-11-27: D-24 made the Maw a source and moved every spawn into `spawnChaos`, now
    the helper's one caller; the statement was widened from rift and Unraveler spawns.

### D-23 Chaos spawning is one flat roll a turn at a random source — *Decided*
The spawn step makes one CHAOS_SPAWN_CHANCE roll each turn; on a success one source is
drawn uniformly and one enemy from the chaos pool spawns there. Which sources are in the
draw, and which of them obey the threat cap, is D-24. With no source nothing spawns.
Guardian respawn, fauna, the pool and WRAITH_CAP are unchanged.
- **Alternatives:** every open rift rolls its own chance each turn (the previous
  behaviour, RIFT_SPAWN_CHANCE 0.075 per rift), so the total rate falls as rifts
  close.
- **Why:** designer's call: a steady spawn rate that lands on fewer and fewer sources, so
  chaos scatters early and concentrates as rifts close.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `spawnChaosAtRifts` in enemy_ai.js collects its
    sources (`chaosSpawnSources`, the open rifts), rolls once and draws one;
    CHAOS_SPAWN_CHANCE (0.5) replaced RIFT_SPAWN_CHANCE in config.js. ONTOLOGY's
    chaos-spawning rule and Numbers row, and DYNAMICS, were updated. No save shape changed.
    As decided, the sources were the open rifts only, the threat cap stopped the roll
    outright, and the Unraveler kept its own per-turn roll.
  - 2026-11-27: D-24 widened the sources to the Maw and the original Unraveler and moved
    the threat-cap check to after the draw; the title and statement were rewritten from
    "Rift spawning is one flat roll a turn at a random open rift".

### D-24 The Maw and the Unraveler join the chaos spawn draw — *Decided*
The one CHAOS_SPAWN_CHANCE roll a turn draws from every open rift, the Maw until it is
sealed (whatever has happened to the Unraveler) and the original Unraveler until its first
death, each with equal weight, so the Maw side holds two entries while both are up. The
Unraveler no longer rolls on its own turn, and the re-formed Unraveler is still not a
source. Every source uses the same pool and nearest-free-hex placement; an Unraveler spawn
searches from where it stands. A rift spawn is homed on its rift and silent; a Maw
spawn has no home and is silent; an Unraveler spawn has no home and logs its line. The
Unraveler ignores CHAOS_THREAT_CAP; rifts and the Maw obey it but stay in the draw, so a
draw that lands on one at the cap spawns nothing that turn. Guardian respawn, fauna, the
pool and WRAITH_CAP are unchanged.
- **Alternatives:** the Unraveler rolling its own spawnChance each turn, apart from the
  shared roll (the previous behaviour, 0.16 per turn, with the Maw spawning nothing); the
  Maw as the only Maw-side source; the Unraveler as the only Maw-side source; one cap for
  all sources; the Maw exempt from the cap too; a heavier Maw weight.
- **Why:** designer's call: one steady rate shared by every source ends at the Maw as
  rifts close, so the player arrives to find an army of chaos there, which the designer
  recalls as a fun endgame; killing the Unraveler the first time starts the wind-down.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `chaosSpawnSources` in enemy_ai.js returns each source
    as data (where to search from, its home or none, whether it obeys the cap, its log line
    or none) and `spawnChaos` (renamed from `spawnChaosAtRifts`) rolls, draws and
    spawns on one code path. `ChaosAI.tryBossSpawn`, the Unraveler def's spawnChance and
    its 0.16 fallback were removed. The `noSpawn` flag on the re-formed Unraveler is kept
    as saved, so SAVE_VERSION was not bumped. ONTOLOGY's chaos-spawning rule (which absorbed
    the Unraveler-minions rule), entity tables and Numbers table, DYNAMICS and CLAUDE.md
    were updated.

### D-32 Two of seven chaos spawns shoot; the Void Stalker is point-blank only — *Superseded by D-41*
The Void Stalker has no long-range attack: it is the fast point-blank unit (speed 2) and nothing
else about it changed. Two slow point-blank units join the chaos pool, the Drudge (weak) and the
Brute (strong), both plain chasers with no long-range attack and no special drops.
CHAOS_SPAWN_POOL is two slots of Flux Lancer and one each of Void Stalker, Rift Crawler,
Phase Wraith, Drudge and Brute, so two spawns in seven shoot and the Stalker is one in
seven. Each spawn roll still makes one enemy; the Drudge does not come in groups. The
opening scatter, the crawlers around rifts and WRAITH_CAP are unchanged. The Drudge and
the Brute each have their own silhouette in `CHAOS_GLYPHS`, like every chaos type.
- **Alternatives:** reweighting the old pool only, which leaves the Stalker shooting and
  has too few point-blank types to fill the slots; capping the number of lancers on the map;
  softening the lancer (shorter range or a weaker shot).
- **Why:** five of the seven slots (Stalker ×3, Lancer ×2) were enemies that shoot, far
  above the 20 to 30 percent long-range share fauna gets, and play felt long-range-heavy. The
  Stalker was only ever meant to be fast, not long-range. A fast point-blank unit cannot be
  disengaged from, so it should be uncommon, with ordinary ground units filling the pool.
- **Evidence:** play felt long-range-heavy (designer's playtest); the new mix is not measured.
- **History:**
  - 2026-11-27: decided and built. In config.js the Void Stalker def lost `range` and
    `longrangeAttack`, ENEMY_TYPE and ENEMY_DEFS gained the Drudge and the Brute, and
    CHAOS_SPAWN_POOL was rewritten. index.js gained `FIXED_ENEMY_SPRITES` (the two fixed
    cells), which the token draw reads before `enemySprites` and `assignSprites` leaves
    out, and two token colours in `enemyColor`. `enemySprites` keeps its saved shape and
    nothing else saved changed, so SAVE_VERSION was not bumped; a game in progress draws
    from the new pool, and its Stalkers stop shooting. The Stalker was the only long-range
    chaser, so ChaosAI's prefer-long-range roll and CHASER_LONGRANGE_PREFERENCE (0.5) had no user
    left and were removed; only guards and the boss fire outside kiting. ONTOLOGY's enemy lists,
    chaos-spawning rule, ChaosAI rule and Numbers rows, DYNAMICS's enemy table, spawn mix
    and dual-attack section, and CLAUDE.md's rendering notes were updated.
  - 2026-11-29: the sprite sheets were replaced by procedural glyphs (D-38), so the fixed
    sprite cells are gone and the Drudge and the Brute got glyphs of their own.
  - 2026-11-30: superseded by D-41 for Star Warrior; the Stalker and the Brute shoot. The
    pool and its slot counts stand.

### D-33 Hovering a long-range enemy shows its shot strength and range — *Decided*
The context bar reads "name (HP hp/max)" for a point-blank enemy, as before, and
"name (HP hp/max, Long-range atk at range)" for an enemy that `enemyIsLongrange`. The strength is
what `enemyLongrangeAttack(enemy, def)` returns, the same call the shot makes, so it includes
the Maw-proximity and corrupted-ground bonuses where the enemy stands; the range is the
def's `range`. The two forms are two text entries, `hud_enemy` and `hud_enemy_longrange`.
- **Alternatives:** reading `longrangeAttack` straight from the def, which understates the
  shot near the Maw or on corrupted ground; changing the bar for every enemy.
- **Why:** a long-range token carries the arrow badge and its point-blank attack, but nothing showed
  how far it shoots or how hard, and the shot's strength differs from the point-blank attack.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `updateHUD` in index.js picks the text key by
    `enemyIsLongrange(def)`; text.js gained `hud_enemy_longrange`. Display only: nothing saved
    changed and SAVE_VERSION was not bumped. ONTOLOGY's read-only queries row for the
    context bar and DYNAMICS's readability paragraph were updated.

### D-25 Every enemy point-blank attack draws the player's replies — *Decided*
Every point-blank attack an enemy makes on its own turn goes through one function, which deals
the hit and then runs the player's reply effects, so counter_mastery answers fauna,
monsters and derelict-wardens as well as chaos. Enemy long-range attacks draw no reply. The
enemy's return fire to the player's own point-blank shot is not an enemy attack and draws none. A
reply runs only while both the enemy and the player are alive, and runs whether the hit
landed or was avoided. counter_mastery's own roll is unchanged.
- **Alternatives:** keep it chaos-only and say so in the item's text.
- **Why:** the item's text promises a counter-attack on enemy point-blank, with no exception;
  one shared attack function keeps any later reply effect from being chaos-only by
  accident.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled Q-3; decided and built. `EnemyAI.doEnemyPointblank` in enemy_ai.js
    (moved up from ChaosAI) is the one place enemy-phase point-blank damage reaches the player; `tryAggroChase`
    now calls it instead of `dealDamageToPlayer`. The replies are the `POINTBLANK_REPLIES`
    table (item special + what it does), so a second reply is a new entry. The player-alive
    check is new. ONTOLOGY's shared moves gained the enemy point-blank rule and Q-3 left its
    open questions; DYNAMICS and CLAUDE.md were updated.

### D-28 Riposte is a half-strength reply to enemy point-blank — *Decided*
A riposte weapon answers every point-blank attack an enemy makes on its own turn, like
counter_mastery but lighter: the same roll of weapon damage plus Assault, halved rounding
down, plus the weapon's riposteDamage, less the enemy's defense, and never below 1 damage.
It follows the same reply rules as counter_mastery (both sides alive; fires whether the hit
landed or was avoided; none for long-range attacks or for the enemy's return fire to the
player's own shot). A player with both effects gets both replies, counter_mastery first and
riposte only if the enemy is still alive. A riposte weapon does not halve the enemy's
return fire to the player's own point-blank shot.
- **Alternatives:** keep the halved enemy counter and drop riposteDamage; remove the
  effect.
- **Why:** this is what riposte was designed to be; the halved counter was a misreading of
  the design, and it left riposteDamage, the number printed on the item, unread.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled the riposte part of Q-1; decided and built. `POINTBLANK_REPLIES` in
    enemy_ai.js gained a riposte entry; each entry now gives only its strength and its log
    line, and `runPointblankReply` holds the roll, defense, minimum and kill for both.
    `RIPOSTE_DIVISOR` is new in config.js. The halving line left `PointblankAction.execute`.
    text.js gained `log_riposte` and `spec_riposte` now reads "+N counter-attack". No item field changed, so SAVE_VERSION was not bumped. ONTOLOGY's point-blank
    strike rule, enemy point-blank rule, Numbers table and Q-1, DYNAMICS, md/XENOTECH_ITEMS.md and
    CLAUDE.md were updated.

### D-29 Reactor does not reduce damage the player takes — *Decided*
Damage to the player is the roll less the player's defense, whatever its source. Reactor
raises Energy and the skills that scale with it; it gives no defense. The unused
skill-damage branch in `dealDamageToPlayer`, which raised defense by Reactor percent of
the roll, is removed along with the flag that selected it.
- **Alternatives:** wire it up by giving enemies attacks marked as skill damage; leave the
  dead branch in place.
- **Why:** enemies have no skills, so every caller passed false and the branch never ran;
  nothing the player reads mentions it and no save holds it. A parameter that is always
  false misleads whoever reads the function next.
- **Evidence:** not measured; behaviour is unchanged, since no caller ever set the flag.
- **History:**
  - 2026-11-27: settled the Reactor part of Q-1; decided and built. `dealDamageToPlayer`
    in index.js lost its `isSkillDamage` parameter and the line that read it, so it takes
    (damage, source, opts); its three callers (the enemy counter in actions.js, enemy
    long-range and point-blank in enemy_ai.js) dropped the argument. No saved field changed, so
    SAVE_VERSION was not bumped. ONTOLOGY's damage-to-the-player rule and Q-1 no longer
    mention the reduction.

### D-30 longrange_defense adds to defense against long-range attacks — *Decided*
An enemy long-range attack is reduced by the player's defense plus the longrangeDefenseBonus of
every equipped longrange_defense item. The bonus counts for that hit only: point-blank attacks and
the Character panel's defense figure do not include it, and the item's own text ("+N def
vs long-range") is the only place it shows. The order of checks is unchanged (longrange_immune,
Warp Shield, then evade, before any damage is rolled) and a hit that lands still does at
least 1 damage. The bonus sizes stay 2 and 4.
- **Alternatives:** a percent reduction of long-range damage, which would need new numbers and
  new item text; removing the effect; counting only the best equipped item.
- **Why:** the item already says "+N def vs long-range", so a flat addition to defense is what
  the player has been promised, with the numbers already on the items. Summing over items
  matches how evade and the other gear bonuses stack.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled the longrange_defense part of Q-1; decided and built.
    `dealDamageToPlayer` in index.js adds
    `player.sumEquipped('longrange_defense', 'longrangeDefenseBonus')` to `playerDefense()`
    when `opts.isLongrange` is set. Before this nothing read longrangeDefenseBonus, so the item
    did nothing. No item field or value changed, so SAVE_VERSION was not bumped. ONTOLOGY's
    damage-to-the-player rule, effect-pool notes and Q-1, and DYNAMICS's armor effect list
    and defensive mechanics, were updated. md/XENOTECH_ITEMS.md listed the two longrange_defense
    rows under longrange_immune's name and verbs; they now carry their own.

### D-31 Dimensional Rend never takes the player below 1 HP — *Decided*
Dimensional Rend's HP cost is effectStrength − REND_HP_COST_OFFSET. A player with more HP
than the cost pays it and strikes at full strength, as before. A player whose HP is no
higher than the cost pays all but 1 HP and the
whole strike, weapon part and Hull part together, is scaled by paid / cost and rounded;
the usual minimum of 1 damage still applies, and a log line says the strike was weakened.
Flat equipment bonus damage (Rift Jewel, Energy Signet, Chaos Attune) is not part of the
formula amount and is added unscaled.
At 1 HP the skill cannot be cast: its button is disabled with a reason, like any other
unusable skill, so no MP or turn is spent. The preview keeps showing the full cost and the
full-strength numbers whatever the player's HP.
- **Alternatives:** fizzle with no cost when HP is too low; scale only the weapon part and
  keep the Hull part whole; a preview that follows current HP.
- **Why:** the old rule took the full cost from a player who could not afford it and then
  did nothing, so the skill could kill its caster for no effect. Paying what you have for a
  proportional strike keeps the skill usable at low HP without making the last HP free
  damage. Scaling the whole strike keeps one rule (the share paid is the share dealt). A
  fixed preview matches every other skill's preview, which describes the skill and not the
  moment.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `executeDimensionalRend` in actions.js pays
    min(cost, HP − 1) and scales `baseAmount()` when short; `SKILL_FORMULAS.dimensional_rend`
    stays the full-strength formula. `checkSkillUsage` in index.js blocks the skill at
    1 HP or less; the handler also returns false there, spending nothing, should a caller
    skip that check. text.js gained `why_rend_hp` and `log_rend_weakened` and lost
    `log_rend_fizzle` with the fizzle branch. Nothing saved changed, so SAVE_VERSION was
    not bumped. ONTOLOGY's skill usage and cost rules and DYNAMICS's Dimensional Rend row
    were updated. `node test/rend.js` casts the skill at every rank and HP from 1 to past
    the cost.
  - 2026-11-27: design-doc review. The cost's inline 4, written once in the handler and
    once in the preview, became REND_HP_COST_OFFSET in config.js, read through
    `rendHpCost` in actions.js by the handler, the preview and the test; no value or
    behaviour change. ONTOLOGY gained the constant's Numbers row, the handler's rule under
    Skill use and a never-below-1-HP invariant.

### The port to space

Star Warrior was copied from Warrior on 2026-11-29 and ported to a space theme. The
decisions below are the choices that port made. None of them has been playtested yet.

### D-34 Guns only, in two reaches: point-blank and long-range — *Decided*
Nobody fights hand to hand; every attack is a shot. Warrior's melee system stays, as the
point-blank reach (code `pointblank`): the gun hits the next hex, adds Assault, and draws
return fire from a target that survives and is not stunned. Warrior's ranged system is the
long-range reach (code `longrange`): any weapon with a range, adds Tracking, and is never
answered. The rules, numbers, effect pools and skills of the two reaches are Warrior's,
under the new names.
- **Alternatives:** delete the point-blank system and make every weapon a ranged gun; make
  return fire depend on range instead of adjacency (a surviving target answers any shot
  taken from inside its own range).
- **Why:** it keeps Warrior's balance and builds. The Assault and Tracking builds, the
  point-blank effect pool, engagement, the reply effects (counter_mastery, riposte) and
  nine of the combat skills all rest on the adjacent attack; deleting it would drop them
  and need a new balance pass before the game could be played at all. Range-based return
  fire would fold the two reaches into one rule and make outranging the enemy the core
  skill, but it weakens long-range builds against shooters and also needs a balance pass,
  so it is filed as a tracker idea to weigh after playtest.
- **Evidence:** not measured. `node test/smoke.js` plays a seeded game through both reaches.
- **History:**
  - 2026-11-29: decided and built with the port. Identifiers `melee` and `ranged` became
    `pointblank` and `longrange` throughout (`PointblankAction`, `LongrangeAction`,
    `POINTBLANK_EFFECTS`, `LONGRANGE_EFFECTS`, `enemyIsLongrange`, and so on); the
    standard weapons were renamed as guns. DYNAMICS's theme paragraph and Combat section
    state the rule; the enemy's reply to a point-blank shot is called return fire in the
    docs and the text.

### D-35 No water or mountains; a Sector Edge rim; hasLOS is an always-clear hook — *Decided*
Interior terrain is open space below the SPACE_PCT density percentile and nebula above,
with star hexes (asteroid fields until D-40) and debris fields carved out as before. The outer ring of the map is
`TERRAIN.EDGE`, "Sector Edge", which no one can enter. Inside the map only rifts and the
Maw are impassable, and nothing blocks a line of fire. `hasLOS` stays as the one function
every shot, long-range skill and enemy shot calls; it answers yes for any two hexes on the
map.
- **Alternatives:** reskin water and mountains as impassable space features (a star, a
  planet, a dense rock wall) and keep the chokepoints and the fire-blocking; remove
  `hasLOS` and its call sites.
- **Why:** open space has no natural coastline or mountain range, and bands of impassable
  hexes that need a special skill to cross were the least space-like part of the map.
  Keeping `hasLOS` costs nothing and gives a later fire-blocking terrain one place to live;
  that terrain is filed as a tracker idea.
- **Evidence:** not measured. About a third more of the map is passable than in Warrior
  while FAUNA_THREAT_CAP, CHAOS_THREAT_CAP and the POI counts are unchanged, so encounters
  are likely thinner; retuning for the open map is filed as a tracker idea, to follow a
  playtest.
- **History:**
  - 2026-11-29: decided and built with the port. `TERRAIN` lost WATER and MOUNTAIN and
    gained EDGE; WATER_PCT and the upper band constant were removed, leaving SPACE_PCT;
    `_assignTerrain` assigns two bands; `isPassable` tests the edge, rifts and the Maw;
    `hasLOS` lost its line walk. ONTOLOGY's terrain table, map generation steps, line of
    sight rule and Numbers row were rewritten to match.

### D-36 The skip skills are removed; four core beacon skills remain — *Decided*
Water Skip and Mountain Skip are gone. The core group is Reroute Power, Jump Drive,
Reconfigure and Retrain, each on its one beacon near the start.
- **Alternatives:** keep the two skills as crossing skills for some new obstacle; replace
  them with two new core skills.
- **Why:** with no water or mountains (D-35) there is nothing for them to cross. Jump Drive
  and Phase Step already cover reach. If a blocking terrain is added later, a skill that
  crosses it can be designed with it.
- **Evidence:** not measured.
- **History:**
  - 2026-11-29: decided and built with the port. `SKILLS` went from 47 entries to 45;
    `SKILL_TARGET` lost its two skip kinds and `getSkillTargets` their cases; the core
    beacons placed at new game went from six to four. `node test/skilllibrary.js` passes
    with the smaller core group.

### D-37 Identifiers are renamed to the space vocabulary, not only the display text — *Decided*
Code, data keys, constants, test names and docs all use the space names: the stats are
assault, tracking, reactor and hull (Warrior: might, reflex, warding, vigor); credits
(gold); starbase, outpost, hermitage, derelict, rift, beacon and platform (haven, village,
hut, ruin, breach, scroll, garrison); space, nebula, star and debris (plains, hills,
forest, quarry; the forest slot was asteroids until D-40); xenotech and standard gear; fauna (wildlife); and the two reaches of D-34.
- **Alternatives:** a display-only reskin that keeps Warrior's identifiers and changes only
  `text.js` and the name fields in `config.js`.
- **Why:** no translation tax. With a display-only reskin every reader of the code or the
  docs would have to map `might` to Assault and `haven` to starbase on every line, and the
  docs would need two vocabularies. The two games are not meant to merge back, so keeping
  the code diff small against Warrior buys nothing.
- **Evidence:** the node checks pass on the renamed code. The cost is that a fix made in
  Warrior no longer applies here as a patch.
- **History:**
  - 2026-11-29: decided and built with the port, as one uniform rename over the code, the
    tests and the docs. Entries in this file dated before the port were renamed with
    everything else, so they describe Warrior's changes in Star Warrior's words.

### D-38 Procedural glyphs replace the sprite sheets — *Decided*
Every token and terrain mark is drawn by code in `glyphs.js`: the player's ship, one
silhouette per chaos type, a creature per fauna def built from its tier and reach, the
changing forms of the Rift Guardian and the Unraveler, and the starfield, suns, haze,
wreckage and fractures over each hex's base colour. There are no image files. Nothing is
random at draw time and no art is saved.
- **Alternatives:** draw or commission a space sprite sheet; keep Warrior's fantasy
  sprites, tinted; plain letter labels on the counters.
- **Why:** the fantasy sprites do not fit ships and space creatures, and there is no art
  pipeline for a new sheet. Glyphs are code, so they load from `file://` with nothing to
  fetch, can be checked in Node, and can be made distinct per fauna tier by rule. Because
  they derive from data the save already holds, the save no longer carries art choices.
- **Evidence:** `node test/glyphs.js` checks that every enemy and terrain has a glyph, that
  each stays in its bounds, is the same between redraws and differs per fauna tier. How
  the art reads in play is for the designer's playtest.
- **History:**
  - 2026-11-29: decided and built with the port. `sprite_sheet.js` and the two PNG sheets
    were not copied; `glyphs.js` was added to `index.html`. index.js lost `assignSprites`,
    `playerSprite`, `enemySprites` and `FIXED_ENEMY_SPRITES`, and the save record lost the
    two sprite fields, so SAVE_VERSION went from 4 to 5. The save key is
    `starwarrior_save`, so the two games do not overwrite each other's saves.

### D-39 A point-blank shot does not advance the ship onto a killed target's hex — *Decided*
After a point-blank kill the ship stays on the hex it fired from, whether it was already
adjacent, flew in to fire, or jumped in with a blink_ring.
- **Alternatives:** keep Warrior's advance (step onto the dead target's hex when MP
  allows, free after a blink).
- **Why:** the advance was a hand-to-hand habit: a blow carries the fighter forward, a
  shot does not. Without it a kill no longer gives a hex entry, so pickups and POIs on the
  target's hex are reached by an ordinary move.
- **Evidence:** not measured.
- **History:**
  - 2026-11-29: decided and built with the port. `MoveAndAttackAction` lost both advance
    branches. ONTOLOGY's move-and-attack rule and command row, and DYNAMICS's point-blank
    paragraph, say the ship holds its hex.

### D-40 The cover terrain is a star, not an asteroid field — *Decided*
The terrain in Warrior's forest slot (move cost 2, +1 defense, lowers enemy aggro) is a
star: `TERRAIN.STAR`, with its special, shattered and distressed forms, `STAR_SHARE` and
`STAR_STEALTH`. Each is a single hex scattered through open space, drawn as one bright disc
with a plain corona, its tint and size taken from a hash of the hex. The rules are
unchanged; the reason given for them is the glare.
- **Alternatives:** keep the asteroid field the port first used (three rocks per hex).
- **Why:** the user asked for it. Because the slot is scattered one hex at a time, single
  suns read better than one-hex "fields", and they are the brightest thing on a dark map.
- **Evidence:** not measured.
- **History:**
  - 2026-11-30: decided and built. Identifiers renamed (ASTEROIDS to STAR, the aggro helper
    to `starModifiedAggro`, `playerInStar`); `markSun` replaces the rock mark and the
    background starfield mark is `markStarfield`. No save version bump: terrain ids are
    numbers and did not change.

### D-41 Most enemies shoot: three quarters of fauna, and every chaos type but three — *Decided*
Fauna spawn weights are flipped: a tier's long-range creature weighs 1 and its point-blank
one POINTBLANK_CREATURE_SPAWN_WEIGHT (0.4), so about three quarters of fauna on the map
shoot. Among chaos, the Void Stalker (shot 4, range 3) and the Brute (shot 6, range 3) gain
a long-range attack; only the Rift Crawler, the Phase Wraith and the Drudge are point-blank
only. The two keep their chase behaviour: they close every turn, strike point-blank when
they end their move adjacent, and otherwise fire if the player is within their range. CHAOS_SPAWN_POOL is
unchanged, so four slots in seven shoot. Supersedes D-32's point-blank-only Stalker.
- **Alternatives:** keep Warrior's mix (a fifth of fauna and two chaos slots in seven
  shooting); arm the chasers but have them hold and fire like long-range fauna.
- **Why:** designer's call for the space theme: ships and creatures here fight with guns,
  so shooting is the norm and a point-blank attacker the exception. The exact fauna ratio
  is not important.
- **Evidence:** Measured by: `node test/creatures.js` → long-range fauna hold 0.71 of the
  spawn weight at every peak tier (the check accepts 0.65 to 0.8). Modeled by: a one-off
  simulation of the pack picker, not committed, which gave 71 to 78 percent long-range
  fauna by head count across player attack and spawn tier (unverified in play). The
  Stalker's and Brute's shot numbers are first values, not playtested.
- **History:**
  - 2026-11-30: decided and built. enemies.js swaps LONGRANGE_CREATURE_SPAWN_WEIGHT for
    POINTBLANK_CREATURE_SPAWN_WEIGHT; config.js gives the Stalker and the Brute `range` and
    `longrangeAttack`; `ChaosAI.enemyAttacks` lets any long-range chaos enemy fire when not
    adjacent instead of only guards and the boss. test/creatures.js expects the new share.
    Fauna defs are saved with the run, so a game in progress keeps its old fauna weights,
    while its Stalkers and Brutes start shooting (chaos defs are read from config.js); no
    save version bump. ONTOLOGY's enemy types, ChaosAI rule and Numbers row, DYNAMICS's
    spawn mix, enemy table, dual-attack and fauna sections, and CLAUDE.md's module graph
    were updated.

### Code structure

### D-17 Inline tunables get constant names — *Decided*
A tunable number is a named top-level constant in config.js, under the name ONTOLOGY's
Numbers table uses for it, and the code reads it by that name. Per-entry fields of the
content tables (skills, enemies, items) stay in their tables.
- **Alternatives:** leave them inline.
- **Why:** one named source per number, so tuning is one edit and the docs and code share
  a name.
- **Evidence:** none needed; no value changes.
- **History:**
  - 2026-11-27: settled Q-5; unbuilt, filed as a task.
  - 2026-11-27: built: the inline literals became constants in a "Tunable numbers" block in
    config.js (ranges as [min, max] pairs), and world.js, player.js, enemies.js,
    enemy_ai.js, actions.js and index.js read them by name; the HERMITAGE_* constants moved there
    from index.js. No value, behaviour or save-shape change. ONTOLOGY dropped its marks for
    unnamed literals. A few Numbers rows stay literals or formulas in place and are named
    in lower case there: the xenotech item price formulas, evade per hull, opportunist credits,
    the POI loot standard count, the Prospect, Salvage and Threat Scan numbers, the
    teleportChance and spawnChance fallbacks, and the enemy animation delays.
  - 2026-11-27: the teleportChance fallback row left the Numbers table. ChaosAI rolls the
    Phase Wraith def's `teleportChance` directly, with no inline 0.3 behind it, so the def
    is the chance's only source. The chance stays a per-entry field of ENEMY_DEFS. No value,
    behaviour or save-shape change.

### D-18 Skill previews call the same formulas as the skills — *Decided*
Each skill's damage or heal formula is one shared function that both the skill's handler and
its SKILL_POWER preview call.
- **Alternatives:** keep the preview as a hand-kept mirror of the handlers' math.
- **Why:** the preview is then the rule and cannot drift from it.
- **Evidence:** none needed; no value changes.
- **History:**
  - 2026-11-27: settled Q-17; unbuilt, filed as a task.
  - 2026-11-27: built: `SKILL_FORMULAS` in actions.js holds one function per skill with a
    damage or heal number (21 skills; the four weapon-plus-Assault skills share one), giving
    the pre-roll amount of a single hit on one target. Each handler takes its base amount
    from it through `SkillAction.baseAmount()`, and `skillSummary` in index.js takes the
    preview score from the same entry, so SKILL_POWER keeps only the factors text. Restore
    has factors text and no formula. The old previews and handlers agreed on every skill,
    so no number changed; no save-shape change. `node test/skillformulas.js` checks that
    the two tables cover the same skills.

---

## Records

Dated changes that are history but not a single decision, newest first.

### 2026-12-04 — Stealth gear numbered D-53; MISSIONS.md brought into line with the build

Documents only. Stealth gear was a record and is now also D-53, which separates the user's
calls (the tiers, armor and devices, the larger applies, a floor of 0 with no cap, glare
on top, the Phase Wraith exception) from the two rules the build settled, which stay open
to change (opening fire within ALERT_RADIUS cancels the shroud; chaos enemies attack only
inside their aggro range).

`missions/MISSIONS.md`, the design discussion, said several things about the first version
that the build did otherwise. It now says what was built: the reward and a lapse are shown
in a dialog owed to the player, not a panel or a hail; Clean's setup scales with level;
Deliver's dropoff is a starbase or outpost, with no cargo item and no progress record; Cull
is a live check in which one matching creature is a target; two offers at one base may not
share a mission and an anchor; the card does not mark a windfall, and shows a xenotech
item as included or not at all; the HUD has no skill point readout; the field is
`missionId`. Its sections on later missions, channels and modifiers are unchanged, and its
"Still to decide" lists are kept as they stood.

ONTOLOGY's information limits name `EnemyAI.starModifiedAggro` and `starGlare`, the one
place star glare is applied since ChaosAI gave up its own copy.

### 2026-12-04 — The xenotech reward is rolled with the offer and shown, not its odds

The offer card used to read "{chance}% xenotech chance" and the roll was made on completion. Now `workOutOffer` rolls once, `Rando.bool(rewardXenotechChance(rewardLevel))`, and the offer keeps `xenotech` (true / false); the accepted mission carries it. The card and the mission panel end the rewards line with "and a xenotech item" when it is true (`mission_card_rewards_item`) and say nothing of xenotech when it is false. On completion the ship gets a rolled item exactly when the mission carries one; which item is still rolled at completion. The curve and its numbers are unchanged, and a windfall still raises the odds, since the roll uses the reward level.

Why: the user's call. A percentage is a number to weigh; "this job pays an item" is a thing to want, and it lets a player pick the offers that carry one.

Alternative not taken: keep the roll at completion and hide the odds. That would leave the player with nothing to see or choose on.

The offer is saved, so `SAVE_VERSION` went 10 to 11 (no migration). `test/missions.js` checks the boolean on every offer, the share of offers carrying an item against their own chances, and completion paying an item exactly when the mission carries one; `test/smoke.js` checks no card shows a percentage and each card agrees with its offer.

This change was made directly, without the build and review agents, at the user's request to wrap up.

### 2026-12-04 — The offer card no longer says "Windfall"

An offer whose reward level was above its level carried a "Windfall" mark after its rewards,
on the offer card and on the mission panel (both draw the line through
`missionRewardsHtml`). The mark is gone, with its text key `mission_card_windfall` and its
CSS rule `.mc-windfall`: the player is to work a windfall out from rewards larger than the
level usually pays (D-50). The boost itself, the amounts on the card and the pay on
completion are unchanged, and nothing in the save changed. The reward dialog and the log
never named a windfall. `test/smoke.js` now checks that a card's rewards line is the plain
rewards and nothing more, and still reads the mission panel of a level 0 mission paying at
reward level 2.

### 2026-12-04 — An offer carries its own wording; the hash is gone

An offer card's brief took its variant from `missionWordingIndex(offer)`, a hash of the
mission, level and anchor, so every level 0 Clean at one base read identically and a ship
working from a home base saw few of a brief's 20 variants. The offer now carries
`wording`, an integer drawn once through Rando (`Rando.int(0, WORDING_RANGE - 1)`,
`WORDING_RANGE` 1000 in missions/missions.js) when `Missions.workOutOffer` builds it, and
keeps it for its life. The range is wider than a brief's 20 variants on purpose: missions.js
loads before text.js and does not know a brief's count, so the draw is a plain number and
`sayVariant` wraps it, and 1000 is a multiple of 20, so every variant is equally likely.
The accepted mission keeps it too, since accept copies the offer's fields. The card passes `offer.wording` to `sayVariant`, which wraps it to the brief's
count. `missionWordingIndex` and its hash are removed. A card still reads the same on every
redraw and after a load, and two successive offers of the same mission at the same base
usually read differently. The mission panel does not show the brief, so nothing there
changed. A saved offer and a saved active mission gained the field, so SAVE_VERSION went
from 9 to 10. `test/missions.js` checks that a worked-out offer has an integer wording,
that it survives a save round trip on an offer and on the active mission, that accept
carries it on, and that repeated offers of one mission, level and anchor do not all read
as the same brief. `missions/ONTOLOGY.md` (Offer, Mission, working out an offer, Wiring, the
numbers, the test list), the main ONTOLOGY (the Missions entity's `active`, the `sayVariant`
note, SAVE_VERSION) and CLAUDE.md's line on `test/missions.js` were updated.

The extra Rando draw shifted the seeded smoke runs, and seed 3 then reached the Maw step
with the Unraveler gone and a Rift Guardian holding the Maw: the Unraveler had roamed past
UNRAVELER_LEASH, the Maw respawned a guardian as the guardian respawn rule allows, and the
test's own clean-up helper had removed the Unraveler without a kill. That state is legal,
so the step's assertion in `test/smoke.js` now accepts a Maw that is either open to sealing
or held by a live guardian (which the sealing helper then kills). No game code changed for
it.

### 2026-12-04 — Mission defs carry their timeout, credits factor and tag; tight is gone

Each `MISSION_DEFS` entry had a boolean `tight`, tested in three places: `missionTimeout`,
`missionRewards` and the card title in index.js. Each def now carries the values
themselves: `timeout` (`{ travelFactor, base }`, one of the two shared pairs
`NORMAL_TIMEOUT` and `TIGHT_TIMEOUT`, built from the existing constants), `creditsFactor`
(1, or `TIGHT_CREDITS_FACTOR`) and `tagKey` (the text key of the tag beside the name,
`'mission_card_tight'` for Courier and null for the rest). The three readers take the def's
values with no branch, so a later mission with its own timeout or pay is a def, not a new
condition. The tag's CSS class `mc-tight` became `mc-tag`. Numbers, wording and what the
player sees are unchanged, and defs are not saved, so SAVE_VERSION stays. `test/missions.js`
checks each def's three values and that a set `tagKey` is a real text key, which
`test/text.js` cannot find since it is not a literal `say()` key.

### 2026-12-04 — The active mission no longer carries acceptedTurn

`Missions.accept` wrote `acceptedTurn` onto the active mission and nothing read it: the
timeout is `timeoutTurn`, set on accept. The field is removed from `accept`, from the
missions built by hand in `test/missions.js` and `test/smoke.js`, and from the Mission
entity in `missions/ONTOLOGY.md` and `missions/MISSIONS.md` (the main ONTOLOGY never
listed it). A saved active mission no longer has it, so SAVE_VERSION went from 8 to 9.

### 2026-12-04 — The shroud and star glare hide the ship, not settlements and derelicts

MonsterAI and DerelictWardenAI computed one aggro value (own range, less the threat
shroud, less star glare) and used it twice: to notice the ship, and as the radius
(× SETTLEMENT_HUNT_FACTOR) for heading to a settlement or back to a derelict. With the
shroud now reaching 6 and a floor of 0, a shrouded ship anywhere on the map stopped most
monsters marching on settlements and wardens returning to their derelicts; a ship parked
in a star shrank the radius the same way.

The radius now comes from the enemy's own range. `EnemyAI.ownRange(def)` is the one
lookup of aggroRange or detectRange; `baseAggro` starts from it and `huntRadius(def)`
multiplies it by SETTLEMENT_HUNT_FACTOR with no shroud and no glare. Noticing the ship is
unchanged. No save change. `node test/stealth.js` checks a monster and a warden at their
hunt radius, and one hex beyond it, against a tier 6 shroud, a ship in a star and both.

### 2026-12-04 — Stealth gear: threat_shroud in tiers of 4, 5 and 6, on armor and devices

The decision is D-53; this record holds the code changes.

threat_shroud was one device passive lowering enemy aggro range by 2, floor 1. It is now
`THREAT_SHROUD_EFFECTS`, three rows carrying `shroudReduction` 4 / 5 / 6 at values
3 / 4 / 5, spread into both `ARMOR_EFFECTS` and `PASSIVE_EFFECTS`. `Player.threatShroud()`
returns the largest among equipped items (armor and device do not stack), and
`EnemyAI.baseAggro` subtracts it with a floor of 0; `THREAT_SHROUD_REDUCTION` is gone.
Star glare still adds on top and its floor is 0 too. At 0 an enemy never notices the ship,
even adjacent; this is intended and has no cap. Phase Wraiths (aggroRange 30) still find a
shrouded ship.

Three things followed from a range of 0 and were settled while building:
- ChaosAI attacked whenever it had a shot, whatever its aggro range, so an unnoticed ship
  next to a chaos enemy would still have been hit. Its attack is now gated on aggro, as
  the fauna chase always was. This also means star glare now stops shots from chaos
  enemies whose reduced range the ship is outside, and an adjacent Phase Wraith does not
  strike a ship in a star.
- A shrouded ship that opens fire would have left enemies unable to respond to long-range
  shots at all. The alerted-combat rule that cancels glare now cancels the shroud too:
  while combatAlerted, an enemy within ALERT_RADIUS uses its full range
  (`EnemyAI.seesThroughStealth`). Return fire to a point-blank shot never read aggro.
- An enemy already hunting a target hex keeps marching to it (`tryHuntTarget` does not
  read aggro) and goes cold as before.

A saved threat_shroud item has no `shroudReduction`, so SAVE_VERSION went from 7 to 8.
`spec_threat_shroud` fills from the item's field. `node test/stealth.js` checks the tiers,
the floor, the no-stack rule, glare on top, the alerted rule and the wraith exception.

### 2026-12-04 — Mission system folded into the main documents

With the first version of the mission system built, the documents were brought in line with
the code. `missions/ONTOLOGY.md` lost its "built so far" preamble: it now says the first
version is built and names what is not (the missions listed under "Not in the first
version", and one smoke check). Its list of the three questions settled on 2026-12-04
(luring, the locked level above, reach at levels 0 and 1) was removed, since D-46 and D-47
carry them; its slot invariant and slot lifecycle now name the withdrawal on accept, its
offer rule shows the no-shared-mission-and-anchor test in the pseudocode, and "reward
panel" and "notice" became the reward and lapse dialogs the code has. ONTOLOGY gained a Missions entity that points there for the
rules, the shape of `missions` in the save record, mission rewards among the skill point
sources, the settlement reward's note that it fires during a mission, and a pointer from
the Numbers table to the mission numbers. The mission decisions were written up as D-43 to
D-52. DYNAMICS gained a Missions section. README and CLAUDE.md mention missions in their
overviews. `missions/MISSIONS.md` no longer says that nothing is implemented. No code
changed.

### 2026-12-04 — Mission briefs carry 20 variants; an offer keeps its wording

The five mission briefs in text.js went from one placeholder variant each to 20, shared by
starbase and outpost offers, and the lapse dialog gained a line of prose
(`mission_lapse_prose`, 20 variants) above the mission and the reputation lost; the reward
dialog has no prose. text.js gained `sayVariant(key, index, vars)`: `say()` with the
variant picked by the caller, the index wrapped to the entry's count. An offer card's brief
goes through it with `missionWordingIndex(offer)` (index.js), a hash (`hexHash`, glyphs.js)
of the offer's anchor POI id, its level and its mission's place in `MISSION_DEFS`, so a card
reads the same each time the list is drawn (a withdrawn offer, the panel opened again) and
nothing new is saved; SAVE_VERSION stays. The lapse line is shown once and uses `say()`.
`test/text.js` checks that the six entries carry 20 distinct variants, that `sayVariant`
returns the variant asked for, wraps and fails fast, and that `{anchor}` never opens a
sentence; `test/smoke.js` draws an offer list twice and compares the briefs.

One thing follows from the hash: the wording belongs to the mission, level and anchor, not
to the one offer, so a later offer of the same mission at the same level on the same base
reads the same as the earlier one did. The mission system's ONTOLOGY (the MissionDef table,
Wiring, the lapse dialog) and CLAUDE.md were updated.

Later the same day the hash was replaced: the offer now carries a saved `wording` of its
own and SAVE_VERSION went to 10 (see "An offer carries its own wording; the hash is gone").

### 2026-12-04 — Mission panel, anchor marker, reward and lapse dialogs built

index.html gained a fourth side panel (`mission-panel`) with a HUD button (`btn-mission`)
and index.js the J key; `updateMissionPanel` is one of `SIDE_PANELS` and is redrawn by
`refreshOpenPanels`. With a mission active it shows the name and level, the source base,
the goal with its live count, distance and direction to the anchor, the turns left, the
rewards and an Abandon button with its cost; always the reputation points, the level and
the points to the next level. Abandon (`confirmAbandonMission`, behind `isPlayerTurn()`)
asks once in a dialog that states the cost. `drawMissionMarker` draws a double ring on the
anchor hex in `drawScene` and `renderWorldMap`. `advanceTurn` and `playerAct` now call
`checkMissionGoal()` and `checkMissionTimeout()`, which wrap the two `Missions` calls and
owe a mission notice (`missionNotices`) for what they return: the reward dialog or the
lapse dialog. `missions/missions.js` gained a `goalKey` on every MissionDef, `goalFacts`
on both templates (the Clear template's `remaining` now serves it and `goalMet`) and
`missionSourcePoi`. In index.js `missionAnchorText` became a call to `baseWhereText(from,
poi)`, and the card's title and rewards lines became `missionTitleHtml` and
`missionRewardsHtml`, shared by the offer card, the panel and the reward dialog. text.js
gained the goal lines, the panel lines, the abandon confirmation and the two dialogs;
index.css their styles. No save shape changed, so SAVE_VERSION stays. `test/smoke.js`
opens the panel with and without a mission, watches the count fall, abandons through the
button and its confirmation, counts the marker on both maps, and closes the reward and
lapse dialogs.

Calls the build made where the mission system's ONTOLOGY was silent: the reward and lapse
dialogs are owed, not opened on the spot, because a mission can end where a dialog cannot
show (under a base's own menu on a delivery, or on turn advance outside the player phase);
an owed notice opens as soon as it is the player phase with no dialog up, and stays owed
until it is closed while on display, so a level-up dialog that opens over a reward does
not lose it; notices are not saved, since the turn is saved before the enemy phase, so a
load resumes before the turn advance that would owe one; the source base and the anchor are both told from where
the ship is now, not from the source; turns left is `timeoutTurn − turn`; the goal count
is whatever the template's filter finds now, so later arrivals raise it; at the top
reputation level the next-level line says there is none, and at −1 it counts to level 0;
the Abandon button renders disabled outside the player phase and abandoning costs no MP,
with the mission-keeping button first ("Keep it"); the marker is drawn under the tokens,
shows on the anchor whether or not the hex has been seen, and is twice as large on the
world map with a floor in pixels so it stays visible; and the lapse dialog names the
mission with its level, as the card title does. The mission system's ONTOLOGY marks all of
this built; the main ONTOLOGY (GameState, the turn loop, advance turn, the commands and
events tables) and CLAUDE.md were updated.

### 2026-12-04 — Mission offer panel built: the Missions button of a starbase or outpost

`showStarbaseDialog` and `showOutpostDialog` in index.js gained a Missions button, which
opens `showMissionsDialog(poi, notice)`: a wide dialog listing the base's offers as cards
(`missionCardHtml`), each with an Accept button, and one Done button. Opening it calls
`missions.offersAt(poi)`, so the base's 'random' slots are worked out there. Accept calls
`missions.accept(poi, slot)`; an accepted mission closes the panel and is logged, a
withdrawn offer draws the panel again with the reason above the list. With this a mission
can be taken in play for the first time. `missions/missions.js` gained
`missionRewards(offer)` and `missionAbandonCost(offer)`, which the card shares with
`complete()` and `forfeit`, `missionAnchorPoi`, `missionRefusalText(why, offer)` and a
`briefKey` on every MissionDef. index.js gained `closeDialog()` (taken out of
`showDialog` and the skill choice dialog with no change in behaviour), `compassDirection`
and `missionAnchorText`, and a `nameKey` on each `SETTLEMENTS` entry. text.js gained the
button, the panel title, the card lines, five briefs, the eight compass points and the
words for the two base types; `why_mission_locked` changed from "Above your reputation
level." to naming the level needed. index.css gained the card styles. No save shape
changed, so SAVE_VERSION stays. `test/smoke.js` opens the panel through the Missions
button of a starbase and of an outpost, reads the cards, accepts one, finds Accept disabled
on the rest and on a locked offer, and forces a withdrawn offer.

Calls the build made where the mission system's ONTOLOGY was silent: opening the panel,
Done and Accept cost no MP, unlike Done on a shop or on Train; the Accept buttons sit on
the cards and the dialog's own row holds only Done; distance is the straight hex distance
from the base the ship is docked at, not the route the timeout is measured over, and
direction is one of eight compass points taken from the angle on the drawn map; an anchor
at the source reads "At this base" and is named "this starbase" in the brief, any other
"the outpost to the north-east"; the timeout on a card is worked out when the card is
drawn and not kept on the offer, so accept, which measures after setup, can give a Clean
more turns than its card showed; the rewards shown are the boosted ones, with a "Windfall"
mark that does not say by how many levels, and the xenotech chance as a whole percentage;
a card that cannot be accepted for both reasons shows both, the active mission first, so a
locked offer names the level it needs whatever else holds; the briefs are one placeholder variant
each, of the narration kind, with `{anchor}` as their only placeholder; and a withdrawn
offer is said twice, on the panel and in the log. The mission system's ONTOLOGY marks the
offer panel built and the mission panel, the reward panel, the lapse notice and the
markers unbuilt; the main ONTOLOGY (the POI table, the starbase and outpost visits, the
commands table), DYNAMICS.md (the POI table) and CLAUDE.md were updated.

### 2026-12-04 — Mission lifecycle built: offers, accept, goal check, complete, abandon, timeout

The `Missions` class in `missions/missions.js` gained `isDocked`, `offersAt(poi)` and
`workOutOffer(poi)`, `whyNotAccept` and `accept(poi, slot)`, `checkMission()`,
`complete()`, `abandon()` and `checkTimeout()`. Both templates gained
`identifyAt(ctx, def, base, level)`, and every MissionDef a `nameKey`. `missionCtx` in
index.js gained `victory` and `logCombat`. Every player action in index.js now runs through
`playerAct(action)`, which checks the goal after it, and `advanceTurn` calls
`checkMission()` and then `checkTimeout()` after `expireSlots()`. text.js gained the
mission names, the reasons an offer cannot be accepted and the four log lines. There are no
panels yet, so nothing in play offers or accepts a mission; completion, abandon and lapse
report through log lines. The save shape did not change (a slot could already carry an
offer and the record already carried `active`), so SAVE_VERSION stays. `test/missions.js`
gained the lifecycle checks, and `test/smoke.js` completes a delivery by a real move, lets
one lapse on turn advance, saves and loads with one active and abandons it.

Calls the build made where the mission system's ONTOLOGY was silent: a mission whose
identify lands on an anchor a standing offer of the same mission already has is passed over
for the next mission in the shuffle, not identified again for another anchor, so a slot
can come out 'none' where a second look might have found a different base; an offer's
expiry is drawn when the slot becomes an offer, and one `SLOT_TURNS` table gives every
state its range; accept identifies again through `identifyAt`, which looks at the one
anchor base, so the anchor never moves, a target that has appeared since clears needsSetup
and a haul is never withdrawn; accept checks legality before identifying, so trying a
locked offer never withdraws it, and runs setup before measuring the timeout; accept
answers `{ accepted, why }` with `why` a text key, while a slot that is not the base's or
not an offer, `offersAt` away from the base and `abandon` with no mission throw as caller
mistakes; a withdrawn offer is a log line as well as a reason; the tight credits are
rounded to a whole number; mission credits count toward the score's credits collected, as
the settlement reward's do; the xenotech reward is any xenotech item, announced by the
existing found-item line; the abandon and lapse lines and return values give the
reputation actually lost, which is less than the cost at the floor; and the timeout is
checked only on turn advance, after the goal, so a mission met on its last turn is paid.
The mission system's ONTOLOGY marks the lifecycle built and the panels, markers and notices
unbuilt; the main ONTOLOGY (advance turn, the commands preamble) and CLAUDE.md were updated.

### 2026-12-04 — Haul template and the timeout function built: Deliver and Courier

`missions/missions.js` gained `MISSION_TEMPLATES.haul` (`identify`, an empty `setup`,
`goalMet`), the `MISSION_DEFS` entries deliver and courier (Courier is Deliver's def with
`tight: true`) and `missionTimeout(ctx, mission, source)`, the timeout of every mission.
`missionCtx` in index.js gained `pathCost(from, to)`. Nothing offers or accepts a mission
yet, so nothing in play calls them. The two templates share `basesInReach` and
`anchoredOn`, taken out of the Clear template's identify with no change in behaviour. No
save shape changed, so SAVE_VERSION stays. `test/missions.js` gained the Haul and timeout
checks and `test/smoke.js` checks `missionCtx.pathCost` against the ship's move cost.

Calls the build made where the mission system's ONTOLOGY was silent: `pathCost` is a
Dijkstra over `playerMoveCost`, the ship's own cost at the moment of asking, so a starbase
or outpost hex on the route costs SETTLEMENT_MOVE_COST and equipment that cheapens movement
shortens the timeout; enemies on the route are ignored; it returns `undefined` when no
route joins the two hexes, and `missionTimeout` then throws instead of returning a number;
the timeout is not kept on the offer but worked out by whoever asks (the offer card and
Accept, when they are built); and the haul MissionDefs carry empty `params`. The mission
system's ONTOLOGY marks the template and the timeout built; the main ONTOLOGY (the player
move cost, the client contract) and CLAUDE.md were updated.

### 2026-12-04 — Clear template built: Clean, Relieve and Cull

`missions/missions.js` gained `MISSION_TEMPLATES.clear` (`identify`, `setup`, `goalMet`),
the `CLEAR_FILTERS` table (`shattered`, `enemies`, `peakFauna`, each giving `matches`,
`hasRoom` and `setup` for one kind of target) and the `MISSION_DEFS` entries clean, relieve
and cull. Nothing offers or accepts a mission yet, so nothing in play calls them. Two
routines moved so that the template shares them with the game instead of copying them, with
no change in behaviour: the shattering in `ChaosAI.tryTerrainShatter` became
`GameWorld.shatterHex` / `canShatter` (world.js), and the fill loop of
`spawnDerelictCreatures` became `spawnToThreat` / `freeHexesAround` (enemies.js). No save
shape changed, so SAVE_VERSION stays. `test/missions.js` gained the Clear checks against a
generated world.

Calls the build made where the mission system's ONTOLOGY was silent or said otherwise:
`missionCtx` gained nothing (the earlier record expected the templates to add shatter and
spawn routines to it), because shatter and the hex lookups are methods of the world it
already exposes, spawn and the enemy list are on the enemy manager, and `spawnToThreat`
takes the ctx as it is; a MissionDef's `params` carry `anchors`, the POI types it may be
anchored on, so Cull's outposts-only rule is data and not a test on the mission id; the
three missions differ only in their `CLEAR_FILTERS` entry, Relieve and Cull sharing one
enemy filter built from a "does this def count" function; Cull has room wherever one hex is
free, the same test as Relieve; a free hex is passable, without an enemy and not under the
ship, so a base's own hex can take a spawn when the ship is elsewhere, as a derelict's can;
setup stops where the free hexes run out, short of the budget; Clean's chaos is drawn
uniformly from CHAOS_SPAWN_POOL without WRAITH_CAP, which belongs to the per-turn chaos
spawn; and the MissionDefs have no `nameKey` / `briefKey` until the panels bring their
text. The mission system's ONTOLOGY marks the template built; the main ONTOLOGY (Enemy
shattering, Derelict search, the SHATTER numbers row) and CLAUDE.md were updated.

### 2026-12-04 — POI ids come from a counter and are never reused

A new POI took `id: world.pois.length`, in three places (world generation, `_makeBeacon`,
the platform build in actions.js), and `removePoi` shrinks the list, so a beacon or
platform made after a removal could share an id with a POI still on the map. The mission
system keys its slots by POI id and names a mission's anchor and source base by it, so ids
have to be unique for the life of a game. `GameWorld` now keeps `nextPoiId`, which only
goes up, and `GameWorld.addPoi(hex, type)` is the one place a POI is created; the three
sites call it. `world.toJSON` / `fromJSON` carry the counter, so SAVE_VERSION went from 6
to 7. `test/world.js` is new: ids stay distinct through removals and a save round trip,
and no other script adds to `world.pois`. The main ONTOLOGY (GameWorld fields, the POI id,
SAVE_VERSION), CLAUDE.md and README.md were updated. `GameWorld.poiById(id)` was added
afterwards for the mission system's two lookups by id.

### 2026-12-04 — Mission core built; no mission playable yet

`missions/missions.js` is new, listed in `index.html` after `enemies.js`: the `Missions`
class (reputation, the offer slots of every starbase and outpost, the active mission), the
mission constants, the level curves (`MISSION_CURVES`), `offerLevels`, `offerAcceptable`,
`windfallBoost`, and the empty `MISSION_DEFS` and `MISSION_TEMPLATES` tables with their
dispatch `missionTemplate`. index.js builds `missionCtx` (getters for the player, world,
enemy manager and turn), makes a `Missions` and deals its slots in `initGame`, restores it
in `loadGame`, and calls `missions.expireSlots()` in `advanceTurn` right after the turn
number rises. The save record gained `missions`, so SAVE_VERSION went from 5 to 6.
`test/missions.js` is new and `test/smoke.js` compares `missions` across save and load.

Calls the build made where the mission system's ONTOLOGY was silent: slots are a Map keyed
by POI id and saved as a list of pairs; reputation changes only through `addReputation`,
which applies the floor in one place; the windfall table carries the +0 outcome as its own
weighted entry so the weights sum to 100; `reach` returns Infinity for the whole map; and
`missionCtx` holds only what the core reads, the shatter, spawn and path-cost routines
being left for the template tasks to add. The mission system's ONTOLOGY marks what is
built; the main ONTOLOGY (world state, save record, advance turn, new game, SAVE_VERSION),
CLAUDE.md and README.md were updated.

### 2026-11-30 — HP bars, prize sparkles and shatter cracks drawn twice as large

The designer asked for three marks to be doubled: the HP bar under a counter
is 6px tall (was 3, `drawCounter` in index.js), the prize sparkle is drawn at HEX_SIZE × 1.2
(was 0.6, index.js), and the cracks on a shattered hex are 2.8 wide (was 1.4,
`markFractures` in glyphs.js). The single slash on a distressed hex (`markSlash`) deliberately stays
at 1.4. Display only; no rule, number or
save shape changed.

### 2026-11-29 — Docs reconciled with the ported code

ONTOLOGY.md and CLAUDE.md had been renamed mechanically with the code. They were read
through against the code and corrected: the purpose and goals wording, the terrain table,
map generation, line of sight, the point-blank and move-and-attack rules (D-34, D-39), the
skill target kinds and core group (D-36), the save record and SAVE_VERSION (D-38), the End
Turn rule, the module graph, the rendering notes and the repo path. README.md was replaced
with a description of Star Warrior. DYNAMICS.md had a handful of factual slips fixed (the
skill count, a function name that does not exist, leftover fantasy words). In this file,
the statements of D-5, D-25, D-28 and D-32 were reworded to the current vocabulary; their
histories were left as written.

### 2026-11-29 — End Turn on a POI hex with no dialog ends the turn

`hexAction` now opens a POI only when its type has an entry in the `POI_DIALOGS` table
(starbase, outpost, hermitage, derelict, beacon). On any other POI hex, such as a platform,
End Turn ends the turn. Before, End Turn on such a hex did nothing.

### 2026-11-29 — Whole-game smoke run and glyph check added

`test/smoke.js` boots every script in `index.html` against the DOM, canvas and timer stub
in `test/domstub.js` and plays a seeded game through the real input handlers.
`test/glyphs.js` checks the procedural art (D-38). Both run under Node with the older
checks.

### 2026-11-29 — Player-facing text rewritten for space; unused files not copied

Every line in `text.js` was rewritten for the space setting; the keys, kinds and
placeholders follow the same rules and `node test/text.js` passes. Warrior's
`origitems.js`, `terrain.js`, `renderer.js`, `docs/` and `md/` were not loaded by the
game and were not copied.

### 2026-11-27 — Core skills all carry minLevel 2

Reroute Power (3), Jump Drive (6), Reconfigure (4) and Retrain (4) had their minLevel set to 2,
matching Water Skip and Mountain Skip. The level is read only when Signal Trawl filters the
optional skills, and a core skill is taught only by its beacon, at any level, so the assorted
values were misleading data. No rule changed and nothing saved changed.

### 2026-11-27 — RATIONALE.md and ARCHITECTURE_LOG.md merged into DECISIONS.md

The decisions file (RATIONALE.md) and the dated log (ARCHITECTURE_LOG.md) became this one
file. Each log entry about a decision now sits in that decision's History; the rest are here.
ONTOLOGY.md no longer cites D IDs.

### 2026-11-27 — Open questions moved to ONTOLOGY.md

The open questions (Q-n) are unsettled current state, not history, so they moved to the end
of ONTOLOGY.md. A settled question leaves that list and becomes a decision here.

### 2026-11-26 — Conversion questions ruled on

The designer ruled on the open questions from the conversion entry below. The ones that
became decisions (D-1 to D-9) are recorded in each decision's History. Still open after the
rulings:
Q-1 and Q-3 (filed as tracker ideas for discussion; Q-3 later settled as D-25), Q-2 (covered
by an existing tracker idea; later settled as D-10), Q-4, Q-5, Q-10, Q-14, Q-15, Q-17.

### 2026-11-26 — ONTOLOGY.md replaces SPEC.md

ONTOLOGY.md is now the implementation reference. It was written from the code (code
wins), not from SPEC.md. SPEC.md stays in the tree until the back-reference sweep retires
it. No code changed. Below is every place SPEC.md disagreed with the code; ONTOLOGY.md
describes the code side. Constants are named as in ONTOLOGY's Numbers table.

**World and terrain**
1. SPEC lists a "Credits" terrain (lootable once for 10 credits). There is no credits terrain:
   credits are a per-hex `cargoCache`, set by prize hexes (PRIZE_CREDITS), pods, Salvage and
   Prospect.
2. SPEC's terrain table omits the special (prize), shattered and distressed families and
   the Derelicts, Rift and Maw terrains. Derelicts cost 2 and give +1 long-range range; Rift and
   Maw are impassable.
3. SPEC says the map regenerates until a starbase-to-Maw path exists. The code tries up to
   MAP_ATTEMPTS times with a stricter check (every starbase reaches the Maw, half the starbases
   are far from it) and keeps the last map if all attempts fail.
4. SPEC's error-handling items are unbuilt or moot: shops never switch to consumable
   healing items (there are no consumables); "if all rifts are closed when the player
   reaches the Rift" no longer describes anything.

**Points of interest**
5. Starbases offer Rest, Outfitter, Broker, Train and Leave (SPEC: Rest, Shop, Leave).
   Starbase Rest ends the turn's movement. The first visit to each starbase and hermitage grants +1 SP.
6. Outposts also have a OUTPOST_POD_CHANCE to sprout a pod next to them on each visit.
7. Rifts are not closed by defeating the guardian while adjacent or by stepping onto
   the rift (the hex is impassable). After its guardian dies, a rift is sealed by
   casting Restore within range, with RIFT_SEAL_CHANCE per cast. Guardians respawn
   (GUARDIAN_RESPAWN_CHANCE per turn when none is within GUARDIAN_PRESENCE_RADIUS),
   which un-readies the rift. A sealed rift becomes Nebula and gives loot.
8. Rift spawning: SPEC says 15% per open rift per turn, Void Stalker or Phase Wraith
   only, with a 20-enemy map cap. Code: RIFT_SPAWN_CHANCE per open rift, from
   CHAOS_SPAWN_POOL (stalker, lancer, crawler, wraith; wraith dropped at WRAITH_CAP),
   paused while chaos attack totals CHAOS_THREAT_CAP. There is no global enemy cap;
   fauna has its own FAUNA_THREAT_CAP.
9. SPEC's initial spawn omits the Unraveler on the Maw and the fauna fill (packs until
   FAUNA_THREAT_CAP).
10. The Maw: SPEC says it can be challenged after 2 closed rifts, by moving onto it, and
    the run is won by defeating the Unraveler. Code: the Maw is impassable; the Unraveler
    sits on it from the start; its first death re-forms it in place of a random chaos
    unit; sealing the Maw needs the Unraveler gone, its current guardian dead and **every**
    rift sealed, then a Restore cast with MAW_SEAL_CHANCE. Sealing drops the RETURN
    beacon; invoking RETURN wins the run.
11. The Unraveler does not spawn a Void Stalker every 3 turns. It rolls its spawnChance
    each turn (not its first) for a CHAOS_SPAWN_POOL enemy; the re-formed Unraveler does
    not spawn. It also joins chaos swarms.
12. Derelicts re-entered while enemies are near only log "clear them first" (no dialog).
13. Platforms (Commission Platform skill, build chance, chaos-slaying) are absent from SPEC.
14. Hermitage Leave ends the turn's movement (SPEC is silent).

**Player**
15. Reactor's "reduces incoming skill damage by Reactor%" is not in effect: the code path
    exists but no caller marks damage as skill damage.
16. Tracking gives no turn-order priority; there is no turn order.
17. Hull does not raise HP restored at rest. Assault also adds +1 defense per
    ASSAULT_PER_DEFENSE. Evade uses base Hull, not Hull raised by gear.
18. The player starts with SP (STARTING_SP of MAX_SP) and a Stick Bow in the inventory;
    SPEC omits both.

**Combat**
19. Point-blank into a kill moves onto the target hex only if the player still has the MP for
    it. Point-blank costs the weapon's MP (normal, fast 0, heavy all). Move-and-attack first
    walks to the cheapest adjacent reachable hex.
20. Long-range attacks: only xenotech long-range weapons cost Energy (1, heavy 2; free_longrange and
    channel cost 0); standard bows are free (SPEC: always 1). A long-range attack costs the
    weapon's MP (2 by default) rather than ending movement. Range adds the nebula/derelicts and
    platform bonuses; the target must be visible and in LOS.
21. All damage, player and enemy, is rolled with `Rando.bellCurve` before defense.
22. Enemy stats in SPEC differ from `ENEMY_DEFS` (e.g. Flux Lancer range, Phase Wraith
    speed and HP, Void Stalker and Rift Guardian also fire at range). The Phase Wraith
    teleports only when the player is within its aggro and not wearing wraith_immune.
23. Fauna behaviors monster and derelict-warden, the alarm/hunt/swarm system, star
    glare (forest stealth in Warrior), threat_shroud, the Maw proximity buff, the corrupted-terrain buff and heal,
    and enemy terrain shattering are absent from SPEC.
24. Enemy AI: SPEC says attacks happen after all enemy movement (and contradicts itself in
    Turn Structure). Code: each enemy moves then attacks, one enemy at a time. Enemies also
    may not enter starbases, outposts or platforms.
25. Turn structure: the enemy phase also runs player regen, burn ticks, warp/reflect
    countdown, guardian respawn, fauna spawning and platforms; the save happens when the
    player ends the turn. Engagement halves MP at turn start (not in SPEC).

**Skills**
26. Skill slots: SKILL_SLOTS is 5 (keys 1-5), not 4.
27. Not every skill costs Energy: several cost 0 EN, Commission Platform costs credits,
    Dimensional Rend costs HP.
28. SPEC's skill table (costs, levels, effects, Void Strike at start) is obsolete; the
    `SKILLS` table with per-rank tiers is the content.
29. Skills don't all end movement: each has its own MP cost (absent = all), and weapon-class
    skills pay the larger of their own and the weapon's MP.
30. Skills are not limited to once per turn; only Phase Step and Afterburner are.
31. The learned → active (trained) → equipped model, SP budget, ranks and Train dialog are
    absent from SPEC (it mentions Skill Points only at level-up). There are no skill
    cooldowns for the Skills panel to show.
32. Skill usage categories (anytime, non-combat, pristine) are absent from SPEC.

**Progression and equipment**
33. Level-up stat allocation does not block play: Done closes the dialog with points
    unspent; they stay on the Character panel. Levels cap at LEVEL_CAP.
34. SPEC's weapon, armor and device tables (Void Cleaver, Starplate, Seer's Lens, …) are
    retired. Gear is standard tiers 0-4 plus procedural xenotech items (four categories,
    effect pools, MP variants); there are no static devices.
35. Rift Guardians do not always drop an unowned rift-tier item: crawlers and
    guardians drop CHAOS_DROP_STANDARD random standard items (owned or not) and a
    CHAOS_DROP_XENOTECH_CHANCE xenotech item.
36. The Maw Compass is not a starbase item unlocked by a closed rift; reveal_maw is a xenotech
    item effect, and it also reveals chaos units and their neighbouring hexes.
37. The weapon slot can be unequipped to empty (unarmed damage 1).

**Economy**
38. Kill credits are KILL_CREDITS plus the def's credits (SPEC: 1-5). Credits also come from pods,
    Salvage, Loot, settlement rewards, Restore and opportunist.
39. Starbase stock is STARBASE_XENOTECH_STOCK xenotech + STARBASE_STANDARD_STOCK standard (SPEC 3-5);
    outposts stock standard gear; each shop open has SHOP_NEW_ITEM_CHANCE to add a xenotech
    item. Each smith buys back only its own kind; sell price has a floor of 1.

**HUD, input, end screen, style**
40. Space/E on a POI hex re-opens that POI's dialog instead of ending the turn. A, R and M
    are bound (point-blank targeting, long-range targeting, world map). N is not bound; New Game is
    the HUD button with a confirm.
41. The end screen shows turns, level, the 13-counter score breakdown and a total score
    (SPEC: turns, enemies, rifts, level).
42. Style: titles and prose use a serif font, numbers monospace (SPEC: monospace). Tokens
    are sprites from sprite sheets, not letter labels.

**Open questions raised by the conversion** (IDs are stable; the open ones now live in
ONTOLOGY.md under Open questions, and the 2026-11-26 rulings entry above records which
became decisions)
- Q-1 Inert or half-wired effects: longrange_defense, displacement_immune,
  high_def_mp_penalty's defBonus, riposte's riposteDamage, Reactor skill-damage reduction.
- Q-2 Dead special references from retired items: regen_combo, mp_penalty,
  armor_energy_bonus, wall_crown, cleave.
- Q-3 counter_mastery fires only against chaos point-blank, not fauna point-blank.
- Q-4 Map validation keeps an invalid map after MAP_ATTEMPTS.
- Q-5 Inline literals have no constant names.
- Q-6 Level-up stat points may stay unspent.
- Q-7 Rift and Maw sealing by Restore chance.
- Q-8 Victory by RETURN after sealing the Maw (DYNAMICS still describes 2 rifts and
  stepping on the Maw).
- Q-9 Five skill slots (DYNAMICS still says 4).
- Q-10 Enemies sense the player through fog by distance alone.
- Q-11 The weapon slot can be emptied.
- Q-12 Long-range skills need LOS but not enemy visibility.
- Q-13 Evade ignores hull_bonus.
- Q-14 No seeded randomness.
- Q-15 Chaos drops may duplicate owned standard items.
- Q-16 Hermitage Leave ends the turn; starbase and outpost Leave do not.
- Q-17 SKILL_POWER previews mirror the handlers' formulas instead of calling them.
- Q-18 The Inventory panel allows equipping during the enemy phase.

---

## Deliberately left out

- **Seeded or reproducible runs** [D]. Rando exists only to keep the random functions in one
  place.
- **Save migration or back-compat for old saves** [D]. A version mismatch shows "New Version"
  and the save is not loaded.
- **Multiplayer or a server; mobile/touch play** [P] (ONTOLOGY non-goals).
