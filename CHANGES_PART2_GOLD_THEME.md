# Part 2 (50%) - Royal Gold theme (VIP only)

- src/index.css: old gold block replaced by a full black + gold glass theme (black page with diagonal gold sheen,
  glowing gold card outlines, gold top bar / bottom nav lines, all green/cyan/blue accents -> gold).
- It only applies when <html data-theme="gold">. Default theme is unchanged (old theme kept).
- Profile -> Themes and Language: "Cyber Emerald (Default)" / "Royal Gold (VIP)". Non-VIP gets a "VIP only" message;
  if VIP expires the app falls back to the default theme automatically.
- Label text renamed (ProfileView.tsx, AppContext.tsx).
Copy over project (same paths).
