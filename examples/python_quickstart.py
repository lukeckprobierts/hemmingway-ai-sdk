"""Official OpenAI Python SDK starter configured for Hemmingway Cloud.

pip install openai
export HEMMINGWAY_API_KEY="your_api_key"
python examples/python_quickstart.py
"""

import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["HEMMINGWAY_API_KEY"],
    base_url=os.environ.get("HEMMINGWAY_BASE_URL", "https://cloud.hemmingway.io/v1"),
)

# 1. Streaming chat completion
stream = client.chat.completions.create(
    model="qwen4-35b",
    messages=[{"role": "user", "content": "Give 3 tips for low-latency API design."}],
    stream=True,
)
for chunk in stream:
    delta = chunk.choices[0].delta.content
    if delta:
        print(delta, end="", flush=True)
print()

# 2. Structured JSON output
structured = client.chat.completions.create(
    model="qwen4-35b",
    messages=[{"role": "user", "content": "Extract city and country from: Zurich, Switzerland"}],
    response_format={
        "type": "json_schema",
        "json_schema": {
            "name": "location",
            "strict": True,
            "schema": {
                "type": "object",
                "properties": {
                    "city": {"type": "string"},
                    "country": {"type": "string"},
                },
                "required": ["city", "country"],
                "additionalProperties": False,
            },
        },
    },
)
print("Structured:", structured.choices[0].message.content)
