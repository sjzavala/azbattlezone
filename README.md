# AZ Battlezone: Team Site

One-stop front door for players, parents and coaches. A plain static site (no build step) built to run on **GitHub Pages**.

## Updating the site (no coding needed)

All content lives in the `data/` folder. On GitHub, open a file, click the ✏️ pencil, edit, and **Commit changes**. The live site updates in about a minute.

| File | What it controls |
|---|---|
| `data/team.json` | Team name, tagline, about, home field, contact, socials, coaches |
| `data/events.json` | Schedule (practices, tournaments, meetings). Past events move to the "Past" tab automatically |
| `data/announcements.json` | News posts. `"pinned": true` keeps one on top |
| `data/roster.json` | Players: name, number, position, captain, photo |
| `data/resources.json` | Playbook entries, gear checklist, forms & links |

**Event format:** `{ "date": "2027-01-23", "endDate": "2027-01-24", "time": "7:00 AM", "title": "...", "type": "tournament", "location": "...", "notes": "..." }`
`type` can be `practice`, `tournament`, or `meeting`. `endDate` is optional.

**Lines:** the four lines (Gold D5, Royal D5, Red D4, Black D4) are set in `data/team.json` under `lines`. To put a player on a line, set `"line": "Red"` (etc.) on them in `data/roster.json`. The line cards fill in automatically.

**Photos:** upload to `img/` and set `"photo": "img/player-name.jpg"`.

**Colors:** change `--accent` and `--accent-2` at the top of `css/style.css`.

JSON tip: every item but the last in a list needs a trailing comma, and text goes in "double quotes". If a section disappears, check the file for a typo.

## Publishing on GitHub Pages

1. Create a repo on GitHub (e.g. `azbattlezone`) and upload these files.
2. Repo **Settings → Pages → Source: Deploy from a branch → `main` / root**.
3. The site goes live at `https://<your-username>.github.io/azbattlezone/`.
4. Optional: add a custom domain like `azbattlezone.com` in the same Pages settings.

Add coaches as repo **collaborators** so they can edit too.

## Running locally

```
python -m http.server 8080
```
Then open http://localhost:8080. Opening `index.html` directly won't load the data files.

## Privacy
The site is public. Use first name + last initial for youth players, never post home addresses, phone numbers or birthdays, and get parent OK before posting photos of minors.

## Layouts & plays board

The **Layouts** section lets anyone draw plays on a field layout: free draw, arrows, numbered player markers, 5 colors, undo/redo, full screen, and save or share the picture. Drawings save on each person's own device.

- **Players:** tap **Upload layout** and pick a top-down screenshot of the layout (for example from GunzUp). It stays on that device.
- **Coaches: add a layout everyone sees.** Upload the image to `img/layouts/` on GitHub, then add an entry to `data/layouts.json`:

```json
[
  { "id": "nxl-2027-e1", "title": "NXL 2027 Event 1", "event": "Jan 23–24", "image": "img/layouts/nxl-2027-e1.jpg", "gunzup": "https://gunzup.com/..." }
]
```
`gunzup` is optional. It adds a "View 3D on GunzUp" link. The first layout in the list opens by default.

**Cache tip:** after changing CSS or JS files, bump the `?v=` number on their links in `index.html` so phones load the new version right away. (Edits to the `data/` files don't need this.)
