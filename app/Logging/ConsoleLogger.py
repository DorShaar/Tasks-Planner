import logging

from flask import g, has_app_context

LINE_FORMAT = '[%(asctime)s] %(levelname)s [%(correlation_id)s]: %(message)s'
NO_CORRELATION_ID = '-'


def create_logger(name: str, level: str) -> logging.Logger:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter(LINE_FORMAT))
    handler.addFilter(add_correlation_id)

    logger = logging.getLogger(name)
    logger.setLevel(level)
    logger.addHandler(handler)
    return logger


def add_correlation_id(record: logging.LogRecord) -> bool:
    """Puts the id of the request being answered on its line, so a refusal on the page is found in the log."""

    record.correlation_id = g.get("correlation_id", NO_CORRELATION_ID) if has_app_context() else NO_CORRELATION_ID
    return True
