# What the service runs: its packages and app/. Nothing of the type check or the tests.
FROM python:3.14-slim AS runtime

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app


# The type check and the tests, with mypy and pytest on top of the runtime packages - a stage of its own, so neither
# they nor their caches reach the image that runs. docker-compose.yaml's test service runs this stage.
FROM runtime AS check

COPY requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY mypy.ini .
RUN mypy app

# After the type check, which reads app/ alone, so a change to the tests does not repeat it.
COPY tests/ ./tests

ENV PYTHONPATH=/app

# The tests, at build time, so an image that fails them never exists. They need nothing but a temporary folder.
RUN pytest tests -q && touch /checked


FROM runtime

# Taken from the check stage so the build waits for it: BuildKit builds only the stages the image needs, and without
# this the type check and the tests would silently stop gating the build.
COPY --from=check /checked /checked

# /data/plans is where the plans folder is mounted.
ARG APP_UID=1654
RUN groupadd --gid $APP_UID app \
    && useradd --uid $APP_UID --gid $APP_UID --no-create-home app \
    && mkdir -p /data/plans \
    && chown -R app:app /app /data/plans
USER $APP_UID

EXPOSE 5008

# Healthy while a file written into the plans folder reads back. urlopen fails on any other answer than a 200.
HEALTHCHECK --interval=60s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5008/health', timeout=8)"]

CMD ["python", "-m", "app.main"]
