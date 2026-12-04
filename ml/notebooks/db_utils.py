"""Shared Supabase query helpers for training and inference scripts."""

from typing import Callable


def fetch_all_rows(
    sb,
    table: str,
    columns: str = "*",
    configure_query: Callable | None = None,
    page_size: int = 1000,
) -> list[dict]:
    """Fetch all matching rows from Supabase PostgREST by paginating in chunks."""
    rows: list[dict] = []
    offset = 0
    while True:
        query = sb.table(table).select(columns)
        if configure_query is not None:
            query = configure_query(query)
        batch = query.range(offset, offset + page_size - 1).execute().data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows
