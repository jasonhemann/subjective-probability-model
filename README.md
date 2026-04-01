# Subjective Probability Model

Static GitHub Pages app for the connected semiorder construction described in Ken Ganning's deck, *Developing a Subjective Probability Model*.

## What it does

- Accepts ranked outcomes in Column A.
- Accepts the first lower-ranked outcome in Column B that Column A is judged at least `alpha` times more likely than.
- Validates the connected semiorder input shape before calculation.
- Computes `R`, `R^T`, `I`, `t`, `E`, `M`, `m*`, `f+`, `f-`, `alpha^f+`, `alpha^f-`.
- Computes probability bounds and midpoint estimates:
  - `Inf p`
  - `Sup p`
  - `NAM` (normalized arithmetic midpoint)
  - `NGM` (normalized geometric midpoint)

The default page content is the 2016 election example from slides 23 through 29, and the computed values match the deck.

## Files

- `index.html`: page structure
- `styles.css`: minimal layout and table styling
- `model.js`: pure matrix and probability logic
- `app.js`: DOM wiring and rendering

## Tooling note

This repo is intentionally a static HTML/CSS/JS site, not a Python project.
I reviewed the Python conventions in `~/Code/verified-experiments` and did not
add `uv`, `pytest`, `ruff`, `basedpyright`, or Python packaging files here,
because that would add unnecessary machinery to a repo that does not contain
Python application code.

## Local use

Because this is a static site, there is no build step and no required runtime
toolchain. Any simple local static file server is fine.

One minimal option from the repo root is:

```bash
python3 -m http.server 8000
```

Python is only being used there as a built-in convenience to serve static
files; it is not part of the project's implementation.

Then open `http://localhost:8000`.

## GitHub Pages

1. Push these files to a GitHub repository.
2. In the repository settings, enable GitHub Pages from the repository root on your default branch.
3. The site will publish without any extra build configuration.

## Input format

Use one row per line:

```text
Team A<TAB>Team C
Team B<TAB>Team E
Team C
```

Notes:

- Leave Column B blank to mean `None`.
- Column A values must be unique.
- Column B must name a lower-ranked team from Column A.
- The immediately following row is disallowed in Column B.
- The final row must leave Column B blank.
- Duplicate Column B values are allowed by default because the slide-deck example uses them. The page includes a stricter checkbox if you want to disallow them.
