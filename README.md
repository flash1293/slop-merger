# 🫠 Slop Merger

A chaotic merge-drop game where you combine AI-generated slop creatures into ever more magnificent abominations.

**[▶ Play now](https://flash1293.github.io/slop-merger/)**

![Merge Drop Gameplay](https://img.shields.io/badge/genre-merge%20puzzle-blueviolet?style=flat-square)
![Made with](https://img.shields.io/badge/made%20with-TypeScript%20%2B%20Vite-blue?style=flat-square)
![Physics](https://img.shields.io/badge/physics-Matter.js-orange?style=flat-square)

## How to Play

1. **Drop** creatures into the container by clicking or tapping
2. **Match** two creatures of the same tier — they merge into the next tier up
3. **Climb** through 18 tiers of increasingly bizarre slop creatures
4. **Don't overflow** — if items pile above the danger line for too long, it's game over
5. **Earn bombs** every 10 drops to blast away problem pieces
6. **Unlock songs** — each new tier comes with its own banger

## Creature Gallery

| Tier | Name |
|------|------|
| 1 | Strawberry Kitten |
| 2 | Banana Rabbit Plan |
| 3 | Mango Flamingo |
| 4 | Poison Frog |
| 5 | Friendly Smiley Man |
| 6 | Croco Airplane |
| 7 | Banana Lion |
| 8 | Cutlery Ballerina |
| 9 | Melon Stallion |
| 10 | Flower Sahur |
| 11 | Brezel Man |
| 12 | Fridge Camel |
| 13 | Car Dog |
| 14 | Syrup Jellyfish |
| 15 | Couch Pelikan |
| 16 | Fluffy Fish |
| 17 | Pineapple Frog |
| 18 | Evil Speck |

## Features

- 🎮 **Physics-based gameplay** powered by Matter.js with realistic collisions and custom convex hulls
- 🎨 **18 unique AI-generated creatures** with automatic background removal and outline extraction
- 💥 **Particle effects** and screen flashes on merges
- 🎵 **Original soundtrack** — each tier unlocks a new track
- 💣 **Bomb mechanic** — earn bombs to strategically remove pieces
- 📱 **Mobile friendly** — touch controls with responsive canvas scaling
- 💾 **Auto-save** — your progress persists between sessions
- 🏆 **Score tracking** with merge combos

## Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Tech Stack

- **TypeScript** — fully typed, strict mode
- **Vite** — lightning-fast builds
- **Matter.js** — 2D physics engine
- **Canvas API** — custom rendering pipeline
- **poly-decomp-es** — convex decomposition for complex shapes

## License

All creature artwork was AI-generated. Code is MIT licensed.

---

*Every creature is beautiful in its own way. Even Evil Speck.*
