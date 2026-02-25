"""
FORGE — Celery Tasks for Agent Invocation
Async tasks that invoke agents from the Django API.
"""
# Example task scaffold:
#
# These tasks are registered in the Django API's Celery instance.
# They call the agents service via HTTP.
#
# # In apps/api, create a tasks.py:
# from celery import shared_task
# import requests
# import os
#
# @shared_task(bind=True, max_retries=3)
# def invoke_agent_async(self, message: str, conversation_id: str = None):
#     agents_url = os.environ.get("AGENTS_BASE_URL", "http://agents:8001")
#     try:
#         response = requests.post(
#             f"{agents_url}/api/agents/invoke",
#             json={"message": message, "conversation_id": conversation_id},
#             timeout=300,
#         )
#         response.raise_for_status()
#         return response.json()
#     except Exception as exc:
#         self.retry(exc=exc, countdown=5)
