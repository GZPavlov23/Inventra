"""Makes assets/fonts/InventraSerifBG-*.ttf from Lora (pip install fonttools, then run from apps/mobile).

Lora holds Bulgarian letterforms, which a browser picks by the page's language (lang="bg"). A
phone app can't name the language of a text, so here those forms simply become the letters.
The name is changed because Lora's licence (assets/fonts/OFL.txt) reserves its own.
"""

import shutil
from pathlib import Path

from fontTools.ttLib import TTFont

LORA = Path("node_modules/@expo-google-fonts/lora")
OUT = Path("assets/fonts")
WEIGHTS = {500: "Medium", 600: "SemiBold", 700: "Bold"}


def bulgarian_forms(font: TTFont) -> dict[str, str]:
    gsub = font["GSUB"].table
    forms: dict[str, str] = {}
    for script in gsub.ScriptList.ScriptRecord:
        for language in script.Script.LangSysRecord:
            if script.ScriptTag != "cyrl" or language.LangSysTag.strip() != "BGR":
                continue
            for index in language.LangSys.FeatureIndex:
                record = gsub.FeatureList.FeatureRecord[index]
                if record.FeatureTag != "locl":
                    continue
                for lookup in record.Feature.LookupListIndex:
                    for subtable in gsub.LookupList.Lookup[lookup].SubTable:
                        forms.update(getattr(subtable, "ExtSubTable", subtable).mapping)
    return forms


for weight, style in WEIGHTS.items():
    font = TTFont(LORA / f"{weight}{style}" / f"Lora_{weight}{style}.ttf")
    forms = bulgarian_forms(font)
    for table in font["cmap"].tables:
        table.cmap = {code: forms.get(glyph, glyph) for code, glyph in table.cmap.items()}
    for name in font["name"].names:
        if name.nameID in (1, 3, 4, 6, 16, 25):
            text = name.toUnicode().replace("Lora", "InventraSerifBG")
            font["name"].setName(text, name.nameID, name.platformID, name.platEncID, name.langID)
    font.save(OUT / f"InventraSerifBG-{weight}.ttf")
    print(style, len(forms), "letters")

shutil.copy(LORA / "LICENSE_FONT", OUT / "OFL.txt")
