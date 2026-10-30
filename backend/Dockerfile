FROM python:3.13.15-slim-bookworm AS build

COPY --from=ghcr.io/astral-sh/uv:0.10.9 /uv /uvx /bin/

WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
COPY backend/src ./src
RUN uv sync --locked --no-dev

FROM python:3.13.15-slim-bookworm AS runtime

ARG VCS_REF
LABEL org.opencontainers.image.revision=$VCS_REF

ENV PATH=/app/.venv/bin:$PATH
ENV PYTHONPATH=/app/src
ENV PYTHONDONTWRITEBYTECODE=1

WORKDIR /app
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get purge -y libsqlite3-0 libncursesw6 \
    && rm -rf /var/lib/apt/lists/* \
    # the app runs from /app/.venv; the base image's own pip (with its vendored certifi, msgpack,
    # urllib3) is never used at runtime and only adds scanner findings
    && python -m pip uninstall -y pip

COPY --from=build /app/.venv /app/.venv
COPY --from=build /app/src /app/src

USER nobody
EXPOSE 8000
CMD ["uvicorn", "pubg_insight.api.app:app", "--host", "0.0.0.0", "--port", "8000"]
