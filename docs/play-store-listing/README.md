# Google Play listing bundle

This directory is the upload-ready source of truth for the Calorie Tracker Google Play listing.

## Files

- `short-description.txt` — Google Play short description (76 characters, excluding the final newline).
- `full-description.txt` — Google Play full description.
- `app-icon-512.png` — 512×512 RGB PNG listing icon with no transparent pixels.
- `feature-graphic-1024x500.png` — 1024×500 RGB PNG feature graphic.
- `screenshot-plan.md` — ordered phone screenshot capture plan and captions.

## Upload notes

- Upload the icon and feature graphic without further scaling or rounded-corner treatment. Google Play applies the icon mask and shadow.
- Use the screenshots in the order documented in `screenshot-plan.md`.
- Keep captions in the Play listing language. The initial bundle is English (United States).
- Re-check the Google Play dimensions, file-size limits, opacity, and copy character limits after replacing any asset or copy.

## Visual direction and provenance

The listing uses the app's existing emerald `#10B981` accent. The icon combines a bowl and flame to represent calorie intake and burn. The feature graphic adds a progress ring and shield to communicate tracking and local-first privacy.

The raster artwork was generated with OpenAI's built-in image generation tool and then resized/cropped to the required Google Play dimensions. Final prompts are recorded in `prompts.md`.
