# Magical Effects

All magical effects found on equipment, classified by type.

## Name Patterns

| Pattern | Template | Examples |
|---------|----------|----------|
| Modifier Item | `<mode> <item>` | Flux Bow, Chaos Ward, Ember Blade |
| Verbing Item | `<verbing> <item>` | Burning Mail, Piercing Bolt, Rending Pick |
| Archetype's Item | `<archetype>'s <item>` | Warden's Blade, Seer's Lens, Scout's Cloak |
| Compound | `<mode><verber>` | Emberstrike, Soulreaver, Duskfang, Worldsplitter |
| Compound Item | `<mode><verb> <item>` | Starforged Sword, Bloodward Cuirass, Windrunner Boots |
| Item of the X | `<item> of the <mode/archetype>` | Aegis of the Breach, Shield of the Warden |

The first verb in each effect's pool is a unique signature word for that effect — if you see a "Slashing Sword," it's a charge weapon. The other two verbs in each pool are drawn from the shared cross-applicable pool.

## Word Banks

### Modes

| Mode |
|------|
| Aether |
| Arc |
| Astral |
| Blast |
| Blink |
| Blood |
| Chaos |
| Dusk |
| Ember |
| Flux |
| Gale |
| Hawk |
| Ley |
| Nova |
| Null |
| Phase |
| Pulse |
| Rift |
| Rune |
| Smoke |
| Soul |
| Star |
| Stasis |
| Storm |
| Thorn |
| Umbra |
| Void |
| Wrath |
| Wyrm |

### Verbing (general — cross-applicable, 50/50 with effect-specific)

| Verbing |
|---------|
| Blazing |
| Burning |
| Flickering |
| Searing |
| Shrieking |
| Withering |

### Verber

| Verber |
|--------|
| -breaker |
| -caster |
| -fang |
| -piercer |
| -reaver |
| -runner |
| -seeker |
| -splitter |
| -strike |
| -render |
| -singer |
| -ward |
| -weave |
| -wrath |
| -bane |

### Verb (for compounds)

| Verb |
|------|
| -blessed |
| -bound |
| -forged |
| -kissed |
| -sworn |
| -tempered |
| -touched |
| -ward |
| -wrought |
| -woven |
| -scarred |
| -claimed |

### Archetypes (general — cross-applicable, 50/50 with effect-specific)

| Archetype |
|-----------|
| Navigator |
| Operator |
| Pilot |
| Replicant |
| Starpilot |
| Technomancer |
| Wanderer |
| Witch |
| Wraith |
| Xenarch |

### Items — Melee Weapons

| Item |
|------|
| Axe |
| Blade |
| Cleaver |
| Edge |
| Mace |
| Pick |
| Spear |
| Spike |
| Sword |
| Thorn |
| Glaive |
| Hatchet |
| Flail |
| Scythe |
| Fist |
| Ripper |
| Shard |
| Vane |

### Items — Ranged Weapons

| Item |
|------|
| Bolt |
| Bow |
| Cannon |
| Caster |
| Lance |
| Launcher |
| Longbow |
| Repeater |
| Rifle |
| Rod |
| Sling |
| Arbalest |
| Javelin |
| Handcannon |
| Wand |
| Accelerator |
| Emitter |
| Coilgun |

### Items — Armor

| Item |
|------|
| Aegis |
| Cloak |
| Cuirass |
| Hide |
| Mail |
| Plate |
| Robe |
| Shield |
| Tunic |
| Vest |
| Weave |
| Mantle |
| Carapace |
| Hauberk |
| Wrap |
| Cowl |

### Items — Artifacts

| Item |
|------|
| Amulet |
| Anchor |
| Boots |
| Bracers |
| Circlet |
| Compass |
| Crown |
| Crystal |
| Gloves |
| Hood |
| Jewel |
| Lens |
| Ring |
| Shroud |
| Sigil |
| Signet |
| Stone |
| Talisman |
| Torc |
| Veil |
| Ward |
| Wraps |
| Lantern |
| Transponder |
| Injector |
| Capacitor |

## Melee Weapon Effects

Offensive effects that trigger when attacking in melee. Each row is one entry of `MELEE_EFFECTS` in magic_items.js; Item text is the stat line the item shows and Value is the entry's `value`.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `armor_pierce` | Pierce 2 def | 2 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `armor_pierce` | Pierce 4 def | 3 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `aether_siphon` | +1 AE/hit | 2 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `aether_siphon` | +2 AE/hit | 3 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `burn` | Burn 2/turn | 2 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 3/turn | 3 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 5/turn | 4 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `chain` | Chain 2 | 3 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 3 | 4 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 5 | 5 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chaos_bonus` | +2 vs chaos | 1 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +4 vs chaos | 2 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +6 vs chaos | 3 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `counter_mastery` | Counter-attack on enemy melee | 3 | Vigilant, Warding, Piercing | Warden, Sentinel, Slayer |
| `defense_shred` | -1 def/hit | 2 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `defense_shred` | -2 def/hit | 3 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `double_strike` | Double strike | 4 | Twinning, Flickering, Blazing | Replicant, Slayer, Pilot |
| `triple_strike` | Triple strike | 5 | Trebling, Flickering, Shrieking | Replicant, Slayer, Zealot |
| `ignore_defense` | Ignore def | 5 | Phasing, Piercing, Sundering | Xenarch, Surgeon, Technomancer |
| `knockback` | Knockback 1 | 2 | Hurling, Sundering, Shrieking | Warden, Sentinel, Slayer |
| `lifesteal` | +1 HP/hit | 2 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +2 HP/hit | 3 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +3 HP/hit | 4 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `charge` | +4 if moved | 2 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | +6 if moved | 3 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | +8 if moved | 4 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | x2 dmg if moved | 5 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `channel` | +3 dmg, 1 self-dmg | 1 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +5 dmg, 3 self-dmg | 2 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +8 dmg, 5 self-dmg | 3 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `reverberate` | Chain 3 +2/jump | 4 | Echoing, Shrieking, Sundering | Technomancer, Xenarch, Operator |
| `riposte` | +1 counter-attack | 2 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `riposte` | +2 counter-attack | 3 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `riposte` | +3 counter-attack | 4 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `sweep` | Sweep 2 adjacent to you | 2 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `sweep` | Sweep 3 adjacent to you | 3 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `sweep` | Sweep 5 adjacent to you | 4 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `stun` | +20% stun | 2 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `stun` | +30% stun | 3 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `stun` | +40% stun | 4 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `free_action` | 0 MP attack | 4 | Quickening, Flickering, Soaring | Wanderer, Wayfarer, Pilot |

## Ranged Weapon Effects

Each row is one entry of `RANGED_EFFECTS`.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `armor_pierce` | Pierce 2 def | 2 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `armor_pierce` | Pierce 4 def | 3 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `aether_siphon` | +1 AE/hit | 2 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `aether_siphon` | +2 AE/hit | 3 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `burn` | Burn 2/turn | 2 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 3/turn | 3 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 5/turn | 4 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `chain` | Chain 2 | 3 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 3 | 4 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 5 | 5 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chaos_bonus` | +2 vs chaos | 1 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +4 vs chaos | 2 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +6 vs chaos | 3 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `defense_shred` | -1 def/hit | 2 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `defense_shred` | -2 def/hit | 3 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `double_shot` | Double shot | 4 | Volleying, Flickering, Blazing | Replicant, Ranger, Starpilot |
| `triple_shot` | Triple shot | 5 | Storming, Shrieking, Blazing | Replicant, Starpilot, Zealot |
| `free_ranged` | Free ranged | 5 | Loosing, Flickering, Warding | Navigator, Seer, Wanderer |
| `ignore_defense` | Ignore def | 5 | Phasing, Piercing, Sundering | Xenarch, Surgeon, Technomancer |
| `knockback` | Knockback 1 | 2 | Hurling, Sundering, Shrieking | Warden, Sentinel, Slayer |
| `lifesteal` | +1 HP/hit | 2 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +2 HP/hit | 3 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +3 HP/hit | 4 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `piercing` | Pierce-through | 4 | Piercing, Rending, Sundering | Ranger, Scout, Slayer |
| `channel` | +5 dmg, 1 self-dmg | 1 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +8 dmg, 3 self-dmg | 2 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +13 dmg, 5 self-dmg | 3 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `sniper` | +2 at max range | 2 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `sniper` | +4 at max range | 3 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `sniper` | +8 at max range | 4 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `splash` | Splash 2 | 4 | Bursting, Blazing, Shrieking | Operator, Technomancer, Xenarch |
| `free_action` | 0 MP attack | 5 | Quickening, Flickering, Soaring | Wanderer, Wayfarer, Pilot |

## Armor Effects

Defensive effects with a combat component -- reactive damage, evasion, or combat-conditional bonuses. Each row is one entry of `ARMOR_EFFECTS`. Artifacts roll `dodge_bonus` too, at the same three sizes, alongside the passive effects below.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `burning_aura` | Burn adjacent 2/turn | 2 | Smouldering, Blazing, Burning | Zealot, Witch, Xenarch |
| `burning_aura` | Burn adjacent 5/turn | 4 | Smouldering, Blazing, Burning | Zealot, Witch, Xenarch |
| `counter_deflect` | -50% counter-attack dmg | 2 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `counter_deflect` | -70% counter-attack dmg | 3 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `counter_deflect` | -90% counter-attack dmg | 4 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `dodge_bonus` | +10% dodge | 2 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `dodge_bonus` | +20% dodge | 3 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `dodge_bonus` | +30% dodge | 4 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `heal_on_kill` | +5 HP/kill | 3 | Devouring, Thirsting, Rending | Slayer, Wraith, Surgeon |
| `heal_on_kill` | +8 HP/kill | 4 | Devouring, Thirsting, Rending | Slayer, Wraith, Surgeon |
| `high_def_mp_penalty` | +5 def -1 MP | 3 | Lumbering, Warding, Sundering | Sentinel, Warden, Xenarch |
| `last_stand` | +4 def <50% HP | 3 | Defiant, Warding, Shrieking | Sentinel, Zealot, Warden |
| `last_stand` | +6 def <50% HP | 4 | Defiant, Warding, Shrieking | Sentinel, Zealot, Warden |
| `momentum` | +1 def/hex moved | 2 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `momentum` | +2 def/hex moved | 3 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `momentum` | +3 def/hex moved | 4 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `ranged_defense` | +2 def vs ranged | 2 | Deflecting, Warding, Flickering | Sentinel, Warden, Technomancer |
| `ranged_defense` | +4 def vs ranged | 3 | Deflecting, Warding, Flickering | Sentinel, Warden, Technomancer |
| `ranged_immune` | Ranged immune | 5 | Mirrored, Warding, Flickering | Sentinel, Warden, Technomancer |
| `thorns` | 50% reflect | 3 | Bristling, Piercing, Rending | Sentinel, Warden, Xenarch |
| `thorns` | 100% reflect | 4 | Bristling, Piercing, Rending | Sentinel, Warden, Xenarch |
| `wall_of_steel` | +2 melee if stationary | 2 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |
| `wall_of_steel` | +4 melee if stationary | 3 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |
| `wall_of_steel` | +6 melee if stationary | 4 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |

## Passive Effects

Utility and stat effects that are always active or non-combat. Each row is one entry of `PASSIVE_EFFECTS`; artifacts roll from these plus `dodge_bonus` (`ARTIFACT_EFFECTS`).

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `aether_bonus` | +10 max AE | 2 | Brimming, Flickering, Glowing | Seer, Technomancer, Witch |
| `aether_bonus` | +20 max AE | 3 | Brimming, Flickering, Glowing | Seer, Technomancer, Witch |
| `aether_regen` | +1 AE/turn | 2 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_regen` | +2 AE/turn | 3 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_regen` | +3 AE/turn | 4 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -1 AE skill cost | 2 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -2 AE skill cost | 3 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -3 AE skill cost | 4 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_signet` | +3 dmg when AE full (costs 3 AE) | 2 | Anointing, Blazing, Searing | Technomancer, Xenarch, Zealot |
| `aether_signet` | +5 dmg when AE full (costs 5 AE) | 3 | Anointing, Blazing, Searing | Technomancer, Xenarch, Zealot |
| `blink_ring` | Blink 4 hex melee +2 | 4 | Blinking, Flickering, Shifting | Navigator, Pilot, Wraith |
| `breach_jewel` | +4 might near breach | 2 | Sealing, Blazing, Warding | Sentinel, Warden, Zealot |
| `breach_jewel` | +6 might near breach | 3 | Sealing, Blazing, Warding | Sentinel, Warden, Zealot |
| `chaos_attune` | +2 might +2 def on corrupted | 2 | Resonant, Withering, Warping | Witch, Xenarch, Wanderer |
| `chaos_attune` | +4 might +3 def on corrupted | 3 | Resonant, Withering, Warping | Witch, Xenarch, Wanderer |
| `chaos_circlet` | +1 AE/turn on corrupted | 3 | Twisting, Withering, Flickering | Witch, Xenarch, Wanderer |
| `chaos_defense` | +2 def on shattered/distressed | 1 | Sheltering, Warding, Withering | Sentinel, Warden, Zealot |
| `chaos_defense` | +4 def on shattered/distressed | 2 | Sheltering, Warding, Withering | Sentinel, Warden, Zealot |
| `disengage` | No engagement MP penalty | 3 | Stepping, Flickering, Drifting | Scout, Wanderer, Ranger |
| `heal` | +1 HP/turn | 2 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `heal` | +2 HP/turn | 3 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `heal` | +3 HP/turn | 4 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `hp_bonus` | +10 HP | 2 | Hardy, Warding, Blazing | Warden, Sentinel, Zealot |
| `hp_bonus` | +20 HP | 3 | Hardy, Warding, Blazing | Warden, Sentinel, Zealot |
| `mp_bonus` | +2 MP | 3 | Striding, Flickering, Blazing | Wanderer, Wayfarer, Scout |
| `mp_bonus` | +4 MP | 4 | Striding, Flickering, Blazing | Wanderer, Wayfarer, Scout |
| `opportunist` | 25% gold on kill | 3 | Stalking, Flickering, Thirsting | Scout, Ranger, Operator |
| `ranger_defense` | +1 def on forest/hills | 2 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `ranger_defense` | +2 def on forest/hills | 3 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `ranger_defense` | +4 def on forest/hills | 4 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `reveal_maw` | Reveals chaos | 2 | Scrying, Piercing, Flickering | Seer, Navigator, Scout |
| `revive` | +1 HP +1 AE/turn | 4 | Resurrecting, Renewing, Warding | Surgeon, Seer, Wanderer |
| `revive` | +2 HP +2 AE/turn | 5 | Resurrecting, Renewing, Warding | Surgeon, Seer, Wanderer |
| `soul_harvest` | +2 XP/kill | 2 | Reaping, Thirsting, Withering | Wraith, Witch, Slayer |
| `soul_harvest` | +4 XP/kill | 3 | Reaping, Thirsting, Withering | Wraith, Witch, Slayer |
| `strider` | Rough terrain 1 MP | 3 | Coursing, Flickering, Blazing | Wanderer, Wayfarer, Ranger |
| `threat_shroud` | -2 enemy detect range | 3 | Cloaking, Veiling, Flickering | Scout, Wraith, Wanderer |
| `vigor_bonus` | +3 vigor | 2 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vigor_bonus` | +6 vigor | 3 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vigor_bonus` | +12 vigor | 4 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vision_bonus` | +2 vision | 2 | Watching, Piercing, Flickering | Seer, Scout, Navigator |
| `vision_bonus` | +4 vision | 3 | Watching, Piercing, Flickering | Seer, Scout, Navigator |
| `wraith_immune` | Wraith immune | 3 | Hallowed, Warding, Blazing | Sentinel, Warden, Technomancer |## Melee Weapon Effects

Offensive effects that trigger when attacking in melee. Each row is one entry of `MELEE_EFFECTS` in magic_items.js; Item text is the stat line the item shows and Value is the entry's `value`.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `armor_pierce` | Pierce 2 def | 2 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `armor_pierce` | Pierce 4 def | 3 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `aether_siphon` | +1 AE/hit | 2 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `aether_siphon` | +2 AE/hit | 3 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `burn` | Burn 2/turn | 2 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 3/turn | 3 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 5/turn | 4 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `chain` | Chain 2 | 3 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 3 | 4 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 5 | 5 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chaos_bonus` | +2 vs chaos | 1 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +4 vs chaos | 2 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +6 vs chaos | 3 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `counter_mastery` | Counter-attack on enemy melee | 3 | Vigilant, Warding, Piercing | Warden, Sentinel, Slayer |
| `defense_shred` | -1 def/hit | 2 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `defense_shred` | -2 def/hit | 3 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `double_strike` | Double strike | 4 | Twinning, Flickering, Blazing | Replicant, Slayer, Pilot |
| `triple_strike` | Triple strike | 5 | Trebling, Flickering, Shrieking | Replicant, Slayer, Zealot |
| `ignore_defense` | Ignore def | 5 | Phasing, Piercing, Sundering | Xenarch, Surgeon, Technomancer |
| `knockback` | Knockback 1 | 2 | Hurling, Sundering, Shrieking | Warden, Sentinel, Slayer |
| `lifesteal` | +1 HP/hit | 2 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +2 HP/hit | 3 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +3 HP/hit | 4 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `charge` | +4 if moved | 2 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | +6 if moved | 3 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | +8 if moved | 4 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `charge` | x2 dmg if moved | 5 | Slashing, Sundering, Shrieking | Slayer, Pilot, Wayfarer |
| `channel` | +3 dmg, 1 self-dmg | 1 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +5 dmg, 3 self-dmg | 2 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +8 dmg, 5 self-dmg | 3 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `reverberate` | Chain 3 +2/jump | 4 | Echoing, Shrieking, Sundering | Technomancer, Xenarch, Operator |
| `riposte` | +1 counter-attack | 2 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `riposte` | +2 counter-attack | 3 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `riposte` | +3 counter-attack | 4 | Riposting, Warding, Piercing | Warden, Sentinel, Slayer |
| `sweep` | Sweep 2 adjacent to you | 2 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `sweep` | Sweep 3 adjacent to you | 3 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `sweep` | Sweep 5 adjacent to you | 4 | Sweeping, Crashing, Reaping | Slayer, Warden, Sentinel |
| `stun` | +20% stun | 2 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `stun` | +30% stun | 3 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `stun` | +40% stun | 4 | Concussing, Stunning, Crushing | Sentinel, Slayer, Warden |
| `free_action` | 0 MP attack | 4 | Quickening, Flickering, Soaring | Wanderer, Wayfarer, Pilot |

## Ranged Weapon Effects

Each row is one entry of `RANGED_EFFECTS`.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `armor_pierce` | Pierce 2 def | 2 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `armor_pierce` | Pierce 4 def | 3 | Cleaving, Rending, Piercing | Slayer, Warden, Operator |
| `aether_siphon` | +1 AE/hit | 2 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `aether_siphon` | +2 AE/hit | 3 | Draining, Weeping, Withering | Witch, Technomancer, Seer |
| `burn` | Burn 2/turn | 2 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 3/turn | 3 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `burn` | Burn 5/turn | 4 | Igniting, Searing, Burning | Zealot, Witch, Xenarch |
| `chain` | Chain 2 | 3 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 3 | 4 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chain` | Chain 5 | 5 | Arcing, Shrieking, Flickering | Technomancer, Operator, Starpilot |
| `chaos_bonus` | +2 vs chaos | 1 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +4 vs chaos | 2 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `chaos_bonus` | +6 vs chaos | 3 | Maddening, Warding, Sundering | Sentinel, Warden, Zealot |
| `defense_shred` | -1 def/hit | 2 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `defense_shred` | -2 def/hit | 3 | Shredding, Sundering, Rending | Surgeon, Operator, Slayer |
| `double_shot` | Double shot | 4 | Volleying, Flickering, Blazing | Replicant, Ranger, Starpilot |
| `triple_shot` | Triple shot | 5 | Storming, Shrieking, Blazing | Replicant, Starpilot, Zealot |
| `free_ranged` | Free ranged | 5 | Loosing, Flickering, Warding | Navigator, Seer, Wanderer |
| `ignore_defense` | Ignore def | 5 | Phasing, Piercing, Sundering | Xenarch, Surgeon, Technomancer |
| `knockback` | Knockback 1 | 2 | Hurling, Sundering, Shrieking | Warden, Sentinel, Slayer |
| `lifesteal` | +1 HP/hit | 2 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +2 HP/hit | 3 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `lifesteal` | +3 HP/hit | 4 | Transfusioning, Thirsting, Weeping | Wraith, Witch, Surgeon |
| `piercing` | Pierce-through | 4 | Piercing, Rending, Sundering | Ranger, Scout, Slayer |
| `channel` | +5 dmg, 1 self-dmg | 1 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +8 dmg, 3 self-dmg | 2 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `channel` | +13 dmg, 5 self-dmg | 3 | Kicking, Shrieking, Searing | Zealot, Slayer, Xenarch |
| `sniper` | +2 at max range | 2 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `sniper` | +4 at max range | 3 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `sniper` | +8 at max range | 4 | Sniping, Warding, Searing | Ranger, Scout, Starpilot |
| `splash` | Splash 2 | 4 | Bursting, Blazing, Shrieking | Operator, Technomancer, Xenarch |
| `free_action` | 0 MP attack | 5 | Quickening, Flickering, Soaring | Wanderer, Wayfarer, Pilot |

## Armor Effects

Defensive effects with a combat component -- reactive damage, evasion, or combat-conditional bonuses. Each row is one entry of `ARMOR_EFFECTS`. Artifacts roll `dodge_bonus` too, at the same three sizes, alongside the passive effects below.

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `burning_aura` | Burn adjacent 2/turn | 2 | Smouldering, Blazing, Burning | Zealot, Witch, Xenarch |
| `burning_aura` | Burn adjacent 5/turn | 4 | Smouldering, Blazing, Burning | Zealot, Witch, Xenarch |
| `counter_deflect` | -50% counter-attack dmg | 2 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `counter_deflect` | -70% counter-attack dmg | 3 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `counter_deflect` | -90% counter-attack dmg | 4 | Parrying, Deflecting, Warding | Sentinel, Warden, Slayer |
| `dodge_bonus` | +10% dodge | 2 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `dodge_bonus` | +20% dodge | 3 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `dodge_bonus` | +30% dodge | 4 | Slipping, Flickering, Vanishing | Scout, Wanderer, Wraith |
| `heal_on_kill` | +5 HP/kill | 3 | Devouring, Thirsting, Rending | Slayer, Wraith, Surgeon |
| `heal_on_kill` | +8 HP/kill | 4 | Devouring, Thirsting, Rending | Slayer, Wraith, Surgeon |
| `high_def_mp_penalty` | +5 def -1 MP | 3 | Lumbering, Warding, Sundering | Sentinel, Warden, Xenarch |
| `last_stand` | +4 def <50% HP | 3 | Defiant, Warding, Shrieking | Sentinel, Zealot, Warden |
| `last_stand` | +6 def <50% HP | 4 | Defiant, Warding, Shrieking | Sentinel, Zealot, Warden |
| `momentum` | +1 def/hex moved | 2 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `momentum` | +2 def/hex moved | 3 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `momentum` | +3 def/hex moved | 4 | Crushing, Streaming, Overbearing | Wraith, Navigator, Wayfarer |
| `ranged_defense` | +2 def vs ranged | 2 | Deflecting, Warding, Flickering | Sentinel, Warden, Technomancer |
| `ranged_defense` | +4 def vs ranged | 3 | Deflecting, Warding, Flickering | Sentinel, Warden, Technomancer |
| `ranged_immune` | Ranged immune | 5 | Mirrored, Warding, Flickering | Sentinel, Warden, Technomancer |
| `thorns` | 50% reflect | 3 | Bristling, Piercing, Rending | Sentinel, Warden, Xenarch |
| `thorns` | 100% reflect | 4 | Bristling, Piercing, Rending | Sentinel, Warden, Xenarch |
| `wall_of_steel` | +2 melee if stationary | 2 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |
| `wall_of_steel` | +4 melee if stationary | 3 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |
| `wall_of_steel` | +6 melee if stationary | 4 | Stalwart, Warding, Sundering | Sentinel, Warden, Slayer |

## Passive Effects

Utility and stat effects that are always active or non-combat. Each row is one entry of `PASSIVE_EFFECTS`; artifacts roll from these plus `dodge_bonus` (`ARTIFACT_EFFECTS`).

| Effect | Item text | Value | Verbings | Archetypes |
|---|---|---|---|---|
| `aether_bonus` | +10 max AE | 2 | Brimming, Flickering, Glowing | Seer, Technomancer, Witch |
| `aether_bonus` | +20 max AE | 3 | Brimming, Flickering, Glowing | Seer, Technomancer, Witch |
| `aether_regen` | +1 AE/turn | 2 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_regen` | +2 AE/turn | 3 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_regen` | +3 AE/turn | 4 | Welling, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -1 AE skill cost | 2 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -2 AE skill cost | 3 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_discount` | -3 AE skill cost | 4 | Sparing, Whispering, Flickering | Seer, Witch, Navigator |
| `aether_signet` | +3 dmg when AE full (costs 3 AE) | 2 | Anointing, Blazing, Searing | Technomancer, Xenarch, Zealot |
| `aether_signet` | +5 dmg when AE full (costs 5 AE) | 3 | Anointing, Blazing, Searing | Technomancer, Xenarch, Zealot |
| `blink_ring` | Blink 4 hex melee +2 | 4 | Blinking, Flickering, Shifting | Navigator, Pilot, Wraith |
| `breach_jewel` | +4 might near breach | 2 | Sealing, Blazing, Warding | Sentinel, Warden, Zealot |
| `breach_jewel` | +6 might near breach | 3 | Sealing, Blazing, Warding | Sentinel, Warden, Zealot |
| `chaos_attune` | +2 might +2 def on corrupted | 2 | Resonant, Withering, Warping | Witch, Xenarch, Wanderer |
| `chaos_attune` | +4 might +3 def on corrupted | 3 | Resonant, Withering, Warping | Witch, Xenarch, Wanderer |
| `chaos_circlet` | +1 AE/turn on corrupted | 3 | Twisting, Withering, Flickering | Witch, Xenarch, Wanderer |
| `chaos_defense` | +2 def on shattered/distressed | 1 | Sheltering, Warding, Withering | Sentinel, Warden, Zealot |
| `chaos_defense` | +4 def on shattered/distressed | 2 | Sheltering, Warding, Withering | Sentinel, Warden, Zealot |
| `disengage` | No engagement MP penalty | 3 | Stepping, Flickering, Drifting | Scout, Wanderer, Ranger |
| `heal` | +1 HP/turn | 2 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `heal` | +2 HP/turn | 3 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `heal` | +3 HP/turn | 4 | Mending, Soothing, Warding | Surgeon, Seer, Wanderer |
| `hp_bonus` | +10 HP | 2 | Hardy, Warding, Blazing | Warden, Sentinel, Zealot |
| `hp_bonus` | +20 HP | 3 | Hardy, Warding, Blazing | Warden, Sentinel, Zealot |
| `mp_bonus` | +2 MP | 3 | Striding, Flickering, Blazing | Wanderer, Wayfarer, Scout |
| `mp_bonus` | +4 MP | 4 | Striding, Flickering, Blazing | Wanderer, Wayfarer, Scout |
| `opportunist` | 25% gold on kill | 3 | Stalking, Flickering, Thirsting | Scout, Ranger, Operator |
| `ranger_defense` | +1 def on forest/hills | 2 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `ranger_defense` | +2 def on forest/hills | 3 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `ranger_defense` | +4 def on forest/hills | 4 | Camouflaged, Warding, Flickering | Ranger, Scout, Wanderer |
| `reveal_maw` | Reveals chaos | 2 | Scrying, Piercing, Flickering | Seer, Navigator, Scout |
| `revive` | +1 HP +1 AE/turn | 4 | Resurrecting, Renewing, Warding | Surgeon, Seer, Wanderer |
| `revive` | +2 HP +2 AE/turn | 5 | Resurrecting, Renewing, Warding | Surgeon, Seer, Wanderer |
| `soul_harvest` | +2 XP/kill | 2 | Reaping, Thirsting, Withering | Wraith, Witch, Slayer |
| `soul_harvest` | +4 XP/kill | 3 | Reaping, Thirsting, Withering | Wraith, Witch, Slayer |
| `strider` | Rough terrain 1 MP | 3 | Coursing, Flickering, Blazing | Wanderer, Wayfarer, Ranger |
| `threat_shroud` | -2 enemy detect range | 3 | Cloaking, Veiling, Flickering | Scout, Wraith, Wanderer |
| `vigor_bonus` | +3 vigor | 2 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vigor_bonus` | +6 vigor | 3 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vigor_bonus` | +12 vigor | 4 | Thriving, Hardy, Warding | Warden, Sentinel, Surgeon |
| `vision_bonus` | +2 vision | 2 | Watching, Piercing, Flickering | Seer, Scout, Navigator |
| `vision_bonus` | +4 vision | 3 | Watching, Piercing, Flickering | Seer, Scout, Navigator |
| `wraith_immune` | Wraith immune | 3 | Hallowed, Warding, Blazing | Sentinel, Warden, Technomancer |
