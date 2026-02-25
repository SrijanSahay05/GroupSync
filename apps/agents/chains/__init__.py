"""
FORGE — LangChain LCEL Chains
Single-pass chains for summarization, classification, etc.
"""
# Example chain scaffold:
#
# from langchain_core.prompts import ChatPromptTemplate
# from langchain_core.output_parsers import StrOutputParser
# from config import get_llm
#
# def create_summarization_chain():
#     prompt = ChatPromptTemplate.from_messages([
#         ("system", "You are a helpful assistant that summarizes text concisely."),
#         ("human", "Summarize the following text:\n\n{text}"),
#     ])
#     llm = get_llm()
#     return prompt | llm | StrOutputParser()
