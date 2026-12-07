# Brainstorm: ideas for the AZ Battlezone site

Grouped by effort. ⭐ = high value for the work.

## Quick wins (edit a JSON file or add a section)
- ⭐ **Player spotlight**: rotating "Player of the Month" on the home page.
- ⭐ **Season record / results**: W-L by event, finish placements, a trophy case.
- ⭐ **New player onboarding page**: what to buy first, how practices run, team expectations, code of conduct.
- **Parent FAQ**: costs, travel, what a tournament day looks like, safety rules.
- **Field maps**: upload each tournament's layout image with our breakout plan drawn on it.
- **Travel info** for away events: hotel block, carpool sign-up link, food nearby.
- **Sponsor wall**: logos + links for local shops/sponsors (good for recruiting sponsors too).
- **Merch / jersey order** link with size chart.
- **Team history & values** page.

## Medium (some code, still free on GitHub Pages)
- ⭐ **Subscribable calendar**: publish one `.ics` feed so the whole schedule syncs into phones automatically (or embed a shared Google Calendar).
- ⭐ **Video library**: embed YouTube game film tagged by event, player, and drill.
- **Player profile pages**: marker setup, years playing, favorite position, highlight clip.
- **Stats tracker**: eliminations, games played, wins per lineup, posted after each event.
- **Interactive field planner**: drag bunkers/players on a field diagram for breakout planning.
- **Drill cards**: each drill with purpose, setup diagram, timing, and a video.
- **Weather + "heat index" alert** on practice days (big deal in AZ summers).
- **Countdown + packing reminder** email/text the night before (via a free service like Buttondown or a Google Form list).

## Bigger (needs a form tool or backend)
- ⭐ **RSVP / availability** for each practice and event (Google Form or Microsoft Form embedded per event; coaches see who's coming).
- **Coaches-only area** with lineups and scouting notes (password-protected pages need something beyond GitHub Pages, e.g. a private repo + Cloudflare Access, or keep it in a shared drive).
- **Dues tracker** linked to a payment page.
- **Tryout / recruiting sign-up form**.
- **Scouting reports** on rival teams.

## Keeping it "living"
- Give each coach GitHub edit access; set a weekly owner for news/schedule.
- Keep the roster in one source of truth (your Excel sheet) and paste updates into `roster.json`. Later this could be automated with a GitHub Action.
- Add a "last updated" date to the footer.
