# Backend architecture

This is the fixed layout of `backend/app`. New features add files inside it. They don't change the structure.

## Layout

```
app/
├── main.py              create app, lifespan (Redis ping on start, close on stop), CORS, error handlers, api_router + health
├── core/                bottom layer: imports nothing from the other app layers
│   ├── config.py        Settings (pydantic-settings), instantiated once
│   ├── database.py      async engine + session factory
│   ├── security.py      hash/verify password, create/decode JWT (pure functions)
│   ├── redis.py         the shared async Redis client, created once (B-15)
│   └── exceptions.py    domain errors (AppError subclasses)
├── api/                 everything HTTP
│   ├── deps.py          get_db, get_current_user, get_redis; SessionDep / CurrentUser / RedisDep aliases
│   ├── cookies.py       auth cookie name + flags; set / clear / read
│   ├── errors.py        domain error → HTTP status + {"code", "detail"} body
│   ├── health.py        GET /health (unversioned)
│   └── v1/
│       ├── router.py    api_router: every v1 router with its prefix
│       └── <entity>.py  one router per resource (auth.py, users.py, ...)
├── services/            business rules, one module per area (auth.py, users.py, ...)
├── crud/                queries, one module per entity (users.py, ...)
├── models/              SQLAlchemy models (every model imported in models/__init__.py)
├── schemas/             Pydantic schemas, one module per entity: <Entity>Create / Update / Out
└── alembic/             migrations
```

## Rules

1. **Imports only point down:** `api → services → crud → models`. Every layer may import `core` and `schemas`. `core` imports nothing from `api`, `services` or `crud`.
2. **Only `api/` (and `main.py`) import FastAPI.** That covers `Depends`, `HTTPException`, `Request`, `Response`, cookies and status codes.
3. **Only `crud/` builds queries** (`select`, `delete`, `db.get`, ...). Services receive the session and pass it on.
4. **Only services commit.** One service call is one transaction. crud may `flush()`, but never `commit()`.
5. **Services raise domain errors** from `core/exceptions.py`. `api/errors.py` maps each one to a status code. Every handled error response is `{"code": "UPPER_SNAKE", "detail": "Human sentence."}`.

Routes stay thin: they parse input, call one service, set cookies or status codes, and return a schema (`response_model=...Out`).

### Quick check
Each of these should print nothing:
```bash
grep -rln "^from fastapi" app --include=*.py | grep -v "^app/api/\|^app/main.py"   # rule 2
grep -rn "from app.api" app/services app/crud app/core                            # rule 1
grep -rn "from app.services" app/crud app/core                                    # rule 1
grep -rn "commit()" app | grep -v "^app/services"                                 # rule 4
grep -rn "select(\|execute(" app --include=*.py | grep -v "^app/crud\|alembic"    # rule 3
```

## Adding a feature (e.g. transactions)
1. Model in `models/` (+ `models/__init__.py`) and an Alembic migration
2. `schemas/transactions.py`: `TransactionCreate`, `TransactionUpdate`, `TransactionOut`
3. `crud/transactions.py`: queries, always filtered by `user_id`
4. `services/transactions.py`: rules plus commit; raise domain errors (add new ones to `core/exceptions.py` and map them in `api/errors.py`)
5. `api/v1/transactions.py`: router using `CurrentUser` and `SessionDep`; register it in `api/v1/router.py`
