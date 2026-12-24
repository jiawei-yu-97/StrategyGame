#!/usr/bin/env python3
"""
Local copy of util-image-gen generate_image.py with a --model option.
Keep in sync by hand; the runtime skill copy is not edited.

Nano Banana Pro - AI Image Generation via GenAI Gateway

Usage:
    python generate_image.py "prompt" [options]

Options:
    --resolution    Requested model size: 1K, 2K, or 4K (default: 2K)
    --aspect        Aspect ratio: 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 1:1 (default: 16:9)
    --output        Output directory (default: ./generated_images)
    --reference     Reference image(s) for style/editing
    --format        Preferred format/extension if gateway type is unknown (default: png)
    --model         Gateway image model (default: gemini-3.1-flash-image)
"""

import argparse
import base64
import json
import os
import re
import ssl
import urllib.request
import urllib.error
import sys
from datetime import datetime
from pathlib import Path


# Resolution mapping
RESOLUTIONS = {
    "1K": (1024, 1024),
    "2K": (2048, 2048),
    "4K": (4096, 4096),
}

# Aspect ratio mapping (width, height multipliers)
ASPECT_RATIOS = {
    "16:9": (16, 9),
    "9:16": (9, 16),
    "4:3": (4, 3),
    "3:4": (3, 4),
    "1:1": (1, 1),
    "3:2": (3, 2),
    "2:3": (2, 3),
}

DEFAULT_MODEL = "gemini-3.1-flash-image"

MIME_TO_FORMAT = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/webp": "webp",
}

# Whole-word terms that signal the user explicitly wants text in the image.
# Substring checks are wrong here: "texture" contains "text" and "keywords"
# contains "words", which must NOT disable the no-text guard.
TEXT_INTENT_PATTERN = re.compile(
    r"\b(?:"
    r"text|texts|typography|typographic|"
    r"word|words|wording|"
    r"label|labels|labeled|labelled|lettering|"
    r"caption|captions|title|titles|subtitle|subtitles|"
    r"slogan|slogans|logo|logos|writing|written"
    r")\b"
)

NO_TEXT_INSTRUCTION = (
    "Do not include any text, words, labels, or typography in the image."
)


def build_generation_prompt(prompt: str) -> str:
    """Return the prompt sent to the model, adding a no-text instruction
    unless the user explicitly asks for text (whole-word match)."""
    base_prompt = prompt.strip()
    if TEXT_INTENT_PATTERN.search(base_prompt.lower()):
        return base_prompt
    return f"{base_prompt}. {NO_TEXT_INSTRUCTION}"


def sanitize_filename(text: str, max_length: int = 50) -> str:
    """Convert prompt to safe filename."""
    # Remove special characters, keep alphanumeric and spaces
    clean = re.sub(r'[^\w\s-]', '', text.lower())
    # Replace spaces with underscores
    clean = re.sub(r'\s+', '_', clean)
    # Truncate
    return clean[:max_length]


def calculate_dimensions(resolution: str, aspect: str) -> tuple[int, int]:
    """Calculate pixel dimensions from resolution and aspect ratio."""
    base_size = RESOLUTIONS.get(resolution, RESOLUTIONS["2K"])[0]
    aspect_w, aspect_h = ASPECT_RATIOS.get(aspect, ASPECT_RATIOS["16:9"])

    # Scale to fit within base_size while maintaining aspect
    if aspect_w >= aspect_h:
        width = base_size
        height = int(base_size * aspect_h / aspect_w)
    else:
        height = base_size
        width = int(base_size * aspect_w / aspect_h)

    return width, height


def load_genai_config() -> tuple[str, str]:
    """Load GenAI Gateway credentials from ~/genai.json.

    Returns (token, base_url) or ("", "") if unavailable.
    """
    config_path = Path.home() / "genai.json"
    try:
        data = json.loads(config_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return "", ""
    except (OSError, json.JSONDecodeError) as exc:
        print(f"Error: unable to read {config_path}: {exc}")
        return "", ""
    token = data.get("token", "").strip()
    base_url = data.get("base_url", "").strip()
    return token, base_url


def format_from_mime(mime_type: str | None) -> str | None:
    if not mime_type:
        return None
    return MIME_TO_FORMAT.get(mime_type.lower())


def detect_format_from_bytes(image_data: bytes) -> str | None:
    if image_data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if image_data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if len(image_data) >= 12 and image_data[:4] == b"RIFF" and image_data[8:12] == b"WEBP":
        return "webp"
    return None


def render_output_image(
    image_data: bytes,
    width: int,
    height: int,
    requested_format: str,
    source_mime_type: str | None,
) -> tuple[bytes, str]:
    """Return gateway image bytes and detected format without local conversion.

    Official skills cannot rely on optional third-party runtime dependencies here,
    so the script preserves the gateway's model-native image bytes. Sizing is
    controlled gateway-side via the request's image_config; the width and height
    arguments are retained only for user-facing messaging.
    """
    del width, height  # Model-native output is preserved; no local resize is done.

    source_format = (
        format_from_mime(source_mime_type)
        or detect_format_from_bytes(image_data)
        or requested_format
    )

    if requested_format != source_format:
        print(
            "Warning: local image format conversion is not available; "
            f"using source format '{source_format}' from the gateway."
        )
    print(
        "Note: output resolution is model-native and may not match "
        "--resolution exactly."
    )
    return image_data, source_format


def generate_image(
    prompt: str,
    resolution: str = "2K",
    aspect: str = "16:9",
    output_dir: str = "./generated_images",
    reference_images: list[str] = None,
    output_format: str = "png",
    model: str = DEFAULT_MODEL,
) -> str:
    """Generate an image using Gemini 3.1 Flash Image via GenAI Gateway."""

    # Load GenAI Gateway credentials
    token, base_url = load_genai_config()
    if not token or not base_url:
        print(
            "Error: ~/genai.json is missing or incomplete (need token + base_url).\n"
            "Run: util-auth ensure genai"
        )
        sys.exit(1)

    # Validate generation controls (argparse enforces this for CLI use, but
    # these values are also sent verbatim to the gateway via image_config).
    if resolution not in RESOLUTIONS:
        print(f"Error: unsupported resolution '{resolution}'. Choose from: {', '.join(RESOLUTIONS)}.")
        sys.exit(1)
    if aspect not in ASPECT_RATIOS:
        print(f"Error: unsupported aspect ratio '{aspect}'. Choose from: {', '.join(ASPECT_RATIOS)}.")
        sys.exit(1)

    # Create output directory
    output_path = Path(output_dir).expanduser()
    output_path.mkdir(parents=True, exist_ok=True)

    if reference_images and len(reference_images) > 14:
        print("Error: A maximum of 14 reference images is supported.")
        sys.exit(1)

    # Calculate dimensions
    width, height = calculate_dimensions(resolution, aspect)

    # Build the text prompt (with no-text instruction unless user wants text)
    base_prompt = prompt.strip()
    generation_prompt = build_generation_prompt(base_prompt)

    # Build message content parts
    content_parts = []

    # Add reference images if provided
    if reference_images:
        for ref_path in reference_images:
            ref_path = Path(ref_path).expanduser()
            if not ref_path.exists():
                print(f"Warning: Reference image not found: {ref_path}")
                continue
            with open(ref_path, "rb") as f:
                img_bytes = f.read()
            suffix = ref_path.suffix.lower()
            mime_map = {
                ".png": "image/png", ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg", ".webp": "image/webp",
                ".gif": "image/gif",
            }
            mime = mime_map.get(suffix, "image/png")
            b64 = base64.b64encode(img_bytes).decode("ascii")
            content_parts.append({
                "type": "image_url",
                "image_url": {"url": f"data:{mime};base64,{b64}"},
            })

    content_parts.append({"type": "text", "text": generation_prompt})

    # Generate image
    requested_format = output_format.lower()
    print(f"Generating image: {base_prompt[:50]}...")
    print(
        f"Resolution: {resolution} ({width}x{height}), Aspect: {aspect}, "
        f"Preferred format: {requested_format}"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": content_parts}],
        "modalities": ["text", "image"],
        "max_tokens": 4096,
        # The gateway forwards image_config to Gemini, which controls the
        # generated aspect ratio and target size (verified against the
        # GenAI Gateway chat/completions endpoint).
        "image_config": {"aspect_ratio": aspect, "image_size": resolution},
    }
    data = json.dumps(payload).encode()
    req = urllib.request.Request(f"{base_url}/chat/completions", data=data, headers=headers, method='POST')

    # Allow opting out of SSL verification for corporate proxy environments
    # that use a self-signed certificate in the chain (e.g. Zscaler).
    ssl_ctx = None
    if os.environ.get("GENAI_SKIP_SSL_VERIFY", "").strip().lower() in ("1", "true", "yes"):
        ssl_ctx = ssl.create_default_context()
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl.CERT_NONE
        print("Warning: SSL certificate verification disabled (GENAI_SKIP_SSL_VERIFY).")

    try:
        resp = urllib.request.urlopen(req, timeout=120, context=ssl_ctx)
        raw_body = resp.read()
    except urllib.error.HTTPError as e:
        error_msg = e.read().decode(errors="replace")[:500]
        print(f"Error: Gateway returned status {e.code}: {error_msg}")
        sys.exit(1)
    except urllib.error.URLError as e:
        print(f"Error generating image: {e}")
        sys.exit(1)

    try:
        result = json.loads(raw_body)
        msg = result["choices"][0]["message"]

        # Extract image from response (gateway returns images in message.images)
        images = msg.get("images", [])
        image_data = None
        source_mime_type = None

        if images:
            data_uri = images[0]["image_url"]["url"]
            header, b64data = data_uri.split(",", 1)
            # validate=True makes corrupt base64 raise binascii.Error (a
            # ValueError subclass), routing it to the error path below instead
            # of silently saving garbage bytes as a "successful" image.
            # Whitespace is stripped first so line-wrapped base64 still decodes.
            image_data = base64.b64decode("".join(b64data.split()), validate=True)
            # Parse mime from data URI header (e.g. "data:image/png;base64")
            source_mime_type = header.split(":")[1].split(";")[0] if ":" in header else None
    except (KeyError, IndexError, TypeError, AttributeError, ValueError) as exc:
        body_preview = raw_body.decode(errors="replace")[:500]
        print(
            "Error: unexpected gateway response "
            f"({type(exc).__name__}: {exc}). Response body: {body_preview}"
        )
        sys.exit(1)

    if not image_data:
        text_content = msg.get("content", "")
        print("Error: No image generated in response.")
        if text_content:
            print(f"Model response: {text_content}")
        sys.exit(1)

    processed_image_data, final_format = render_output_image(
        image_data=image_data,
        width=width,
        height=height,
        requested_format=requested_format,
        source_mime_type=source_mime_type,
    )

    # Generate filename
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_prompt = sanitize_filename(base_prompt)
    filename = f"{timestamp}_{safe_prompt}.{final_format}"
    filepath = output_path / filename

    # Save image
    with open(filepath, "wb") as f:
        f.write(processed_image_data)

    print(f"Image saved: {filepath}")
    return str(filepath)


def main():
    parser = argparse.ArgumentParser(
        description="Generate images using Gemini 3.1 Flash Image model"
    )
    parser.add_argument("prompt", help="Image generation prompt")
    parser.add_argument(
        "--resolution",
        choices=["1K", "2K", "4K"],
        default="2K",
        help="Requested model output size (default: 2K)",
    )
    parser.add_argument(
        "--aspect",
        choices=list(ASPECT_RATIOS.keys()),
        default="16:9",
        help="Aspect ratio (default: 16:9)",
    )
    parser.add_argument(
        "--output",
        default="./generated_images",
        help="Output directory (default: ./generated_images)",
    )
    parser.add_argument(
        "--reference",
        nargs="+",
        help="Reference image(s) for style transfer or editing",
    )
    parser.add_argument(
        "--model",
        default=DEFAULT_MODEL,
        help="Gateway image model (default: gemini-3.1-flash-image)",
    )
    parser.add_argument(
        "--format",
        choices=["png", "jpeg", "webp"],
        default="png",
        help="Preferred format/extension if the gateway type is unknown (default: png)",
    )

    args = parser.parse_args()

    generate_image(
        prompt=args.prompt,
        resolution=args.resolution,
        aspect=args.aspect,
        output_dir=args.output,
        reference_images=args.reference,
        output_format=args.format,
        model=args.model,
    )


if __name__ == "__main__":
    main()
