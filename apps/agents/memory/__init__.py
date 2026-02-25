"""
GROUPSYNC OS — Vector Store Memory Helpers
pgvector-backed VectorStoreRetriever for long-term memory / RAG.
"""
# Example memory scaffold:
#
# from langchain_postgres.vectorstores import PGVector
# from config import get_embeddings
# import os
#
# def get_vector_store(collection_name: str = "groupsync-os_memory"):
#     connection_string = (
#         f"postgresql://{os.environ['POSTGRES_USER']}:{os.environ['POSTGRES_PASSWORD']}"
#         f"@{os.environ['POSTGRES_HOST']}:{os.environ['POSTGRES_PORT']}"
#         f"/{os.environ['POSTGRES_DB']}"
#     )
#     embeddings = get_embeddings()
#     return PGVector(
#         connection=connection_string,
#         embeddings=embeddings,
#         collection_name=collection_name,
#     )
#
# def get_retriever(collection_name: str = "groupsync-os_memory", k: int = 4):
#     store = get_vector_store(collection_name)
#     return store.as_retriever(search_kwargs={"k": k})
