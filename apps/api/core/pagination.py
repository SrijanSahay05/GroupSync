"""
FORGE — Core Pagination
Standard cursor and page-based pagination classes.
"""
from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Standard page number pagination with configurable page size."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class SmallPagination(PageNumberPagination):
    """Small pagination for lightweight endpoints."""

    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50


class LargePagination(PageNumberPagination):
    """Large pagination for bulk endpoints."""

    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 200
