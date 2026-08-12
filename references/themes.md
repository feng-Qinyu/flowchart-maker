# Theme reference

Read this file only when selecting or customizing the visual theme. All themes use the same graph model, runtime, layout, persistence, and exporters.

| Theme | Best for | Visual direction | Avoid |
|---|---|---|---|
| `sketch` | concepts, teaching, whiteboard explanation | friendly blue linework, light irregularity, restrained hand-drawn feel | enterprise frames, heavy title bars, decoration without meaning |
| `mono` | README, engineering docs, neutral process diagrams | black/white/gray, single borders, no shadow | grids, playful color, glass or presentation effects |
| `glass` | AI platforms, consoles, polished technical demos | dark translucent panels, cyan/light edges, subtle depth | heavy blur, low contrast, glow that obscures text |
| `formal` | reports, architecture, PPT-ready delivery | restrained enterprise palette, precise cards, strong hierarchy | cartoon looseness or unnecessary ornament |
| `blueprint` | system architecture, data flow, technical design | navy field, crisp cyan lines, technical drawing feel | noisy grids, duplicate borders, neon overload |
| `neon` | AI/MCP/automation communication | dark canvas with controlled cyan/magenta accents | excessive glow, scanlines, low legibility |
| `editorial` | methodology, report openings, explanatory graphics | warm paper, editorial typography, ink-like lines | dashboard effects or decorative circles |
| `pastel` | product walkthroughs, training, approachable internal material | soft low-saturation colors with strong text contrast | childish colors, huge radii, low-contrast copy |
| `brutal` | bold conclusions, comparisons, shareable diagrams | flat high-contrast field, thick borders, hard shadow | corner ornaments, thin lines, dense copy |
| `dark` | restrained professional technical presentation | near-black/gray, off-white text, one or two accents | cyberpunk glow, rails, low-contrast text |

General rules:

- Theme CSS may set colors, typefaces, borders, radius, and shadow only.
- Keep normal text at WCAG AA 4.5:1 and important graphics at 3:1.
- Keep the page background clean by default.
- Use one standalone HTML per requested theme unless the user explicitly asks for a comparison gallery.
- Do not add user-unrequested titles, legends, frames, hero text, icons, or background shapes.
