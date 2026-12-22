"""Converts a Hugging Face Whisper model to the faster-whisper format (int8).

    python convert_model.py <hugging-face-model-id> <output-dir>

Run once on the server (setup.sh does it). Needs requirements-convert.txt.
"""

import os
import shutil
import sys

from ctranslate2.converters import TransformersConverter
from transformers import WhisperFeatureExtractor, WhisperTokenizerFast


def main(model_id: str, out: str) -> None:
    tmp = out + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    TransformersConverter(model_id).convert(tmp, quantization="int8", force=True)
    # Not every fine-tune ships tokenizer.json or preprocessor_config.json;
    # faster-whisper needs both next to the model.
    WhisperTokenizerFast.from_pretrained(model_id).save_pretrained(tmp)
    WhisperFeatureExtractor.from_pretrained(model_id).save_pretrained(tmp)
    with open(os.path.join(tmp, ".source"), "w", encoding="utf-8") as f:
        f.write(model_id)
    shutil.rmtree(out, ignore_errors=True)
    os.replace(tmp, out)
    print(f"Converted {model_id} to {out}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
