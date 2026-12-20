"""MCP server exposing GroundedRAG retrieval as a tool.

Any MCP client (Claude Desktop, an agent framework, etc.) can call `groundedrag_search`.
It uses the same hybrid retriever and corpus as the API, so the eval's retrieval numbers
describe what MCP clients get too.
Run: python -m backend.mcp_server
"""
from __future__ import annotations
from mcp.server.fastmcp import FastMCP

from .pii import redact
from .retrieval import HybridRetriever, load_corpus

mcp = FastMCP("groundedrag")
_retriever = HybridRetriever()
_retriever.add(load_corpus("data/corpus"))


@mcp.tool()
def groundedrag_search(query: str, top_k: int = 5) -> list[dict]:
    """Search the regulated-document corpus and return grounded snippets with doc ids."""
    hits = _retriever.search(query, k=top_k)
    return [{"doc_id": h.chunk.doc_id, "text": redact(h.chunk.text)[0], "score": round(h.score, 4)}
            for h in hits]


if __name__ == "__main__":
    mcp.run()
