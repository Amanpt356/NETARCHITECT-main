import os
from dotenv import load_dotenv
from openai import OpenAI
from langchain_nvidia_ai_endpoints import ChatNVIDIA

load_dotenv()

NVIDIA_API_KEY = os.getenv(
    "NVIDIA_API_KEY",
    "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"
)

NVIDIA_BASE_URL = os.getenv(
    "NVIDIA_BASE_URL",
    "https://integrate.api.nvidia.com/v1"
)

NVIDIA_MODEL = os.getenv(
    "NVIDIA_MODEL",
    "nvidia/nemotron-3-super-120b-a12b"
)

# LangChain ChatNVIDIA Model Factory
def get_llm(temperature: float = 0.2, max_tokens: int = 4096, **kwargs) -> ChatNVIDIA:
    """Instantiate a LangChain ChatNVIDIA model for agents and graph nodes."""
    return ChatNVIDIA(
        model=NVIDIA_MODEL,
        api_key=NVIDIA_API_KEY,
        base_url=NVIDIA_BASE_URL,
        temperature=temperature,
        max_tokens=max_tokens,
        **kwargs
    )

# Default shared LangChain ChatNVIDIA instance
llm = get_llm()

# Legacy direct client (maintained for backward-compatibility during migration)
ai_client = OpenAI(
    base_url=NVIDIA_BASE_URL,
    api_key=NVIDIA_API_KEY
)

print(f"[NetArchitect AI] Initialized LangChain NVIDIA model: {NVIDIA_MODEL}")