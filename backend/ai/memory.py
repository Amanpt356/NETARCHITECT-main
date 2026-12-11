import os
import logging
from dotenv import load_dotenv
from typing import Optional
from langgraph.checkpoint.memory import MemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from psycopg_pool import ConnectionPool

load_dotenv()

logger = logging.getLogger("netarchitect.memory")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://netarchitect:netarchitect_dev@localhost:5434/netarchitect"
)

# Global pool & checkpointer references
_pool: Optional[ConnectionPool] = None
_checkpointer: Optional[PostgresSaver] = None

def init_postgres_memory() -> PostgresSaver:
    """
    Initialize PostgreSQL checkpointer for LangGraph short-term project memory.
    Creates checkpoints, writes, and blobs tables if they do not exist.
    """
    global _pool, _checkpointer
    try:
        # Create connection pool for PostgreSQL
        _pool = ConnectionPool(
            conninfo=DATABASE_URL,
            max_size=10,
            kwargs={"autocommit": True}
        )
        
        _checkpointer = PostgresSaver(_pool)
        _checkpointer.setup()
        print(f"[NetArchitect Memory] Connected to PostgreSQL on port {os.getenv('POSTGRES_PORT', '5434')} for short-term project memory.")
        return _checkpointer
    except Exception as e:
        print(f"[NetArchitect Memory Warning] Could not connect to PostgreSQL ({e}). Falling back to in-memory MemorySaver.")
        return MemorySaver()

def get_checkpointer():
    """
    Get the active LangGraph checkpointer instance for stateful agents.
    """
    global _checkpointer
    if _checkpointer is None:
        _checkpointer = init_postgres_memory()
    return _checkpointer
