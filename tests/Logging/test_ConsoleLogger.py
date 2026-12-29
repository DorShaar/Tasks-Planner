import logging

import pytest
from flask import Flask, g

from app.Logging.ConsoleLogger import create_logger

LOGGER_NAME = 'console-logger-tests'


@pytest.fixture
def logger():
    logger = create_logger(LOGGER_NAME, 'INFO')
    yield logger
    logger.handlers.clear()


def line_of(logger: logging.Logger, message: str) -> str:
    [handler] = logger.handlers
    record = logger.makeRecord(logger.name, logging.INFO, __file__, 1, message, (), None)
    handler.filter(record)
    return handler.format(record)


def test_createLogger_insideARequest_putsItsCorrelationIdOnTheLine(logger):
    with Flask(__name__).test_request_context('/'):
        g.correlation_id = 'abc'

        assert line_of(logger, 'Made it').endswith('] INFO [abc]: Made it')


def test_createLogger_outsideARequest_putsADash(logger):
    assert line_of(logger, 'Serving').endswith('] INFO [-]: Serving')


def test_createLogger_requestWithNoIdYet_putsADash(logger):
    with Flask(__name__).test_request_context('/'):
        assert line_of(logger, 'Early').endswith('] INFO [-]: Early')


def test_createLogger_level_dropsWhatIsBelowIt(logger):
    assert logger.isEnabledFor(logging.INFO)
    assert not logger.isEnabledFor(logging.DEBUG)
