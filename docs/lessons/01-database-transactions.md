# Lesson 1: Database transactions (all or nothing)

_One session, about 2 hours. Stuck? Say "hint". Every result below was checked on 25 Dec against a real Postgres._

## 1. The concept

### The problem

Signup is about to do 13 INSERTs: one user and twelve default categories. Say the user row is saved and then the category inserts fail, because the database hiccups or one row in the list is invalid. Now you have:

- a user with **no categories**, whose "add transaction" form has an empty dropdown
- and when they try to sign up again, they get "User already exists". The account is broken and they can't fix it.

You want **all 13 rows saved, or none of them**.

### The tool

A **transaction** is a group of SQL statements that the database treats as one unit. It ends in one of two ways:

- **COMMIT:** everything becomes permanent, and everyone can see it.
- **ROLLBACK:** everything is thrown away, as if it never happened.

This is the A in ACID, **atomicity**. The classic example is a bank transfer: take ₹500 from one account and add ₹500 to another. If only the first half happens, money has vanished.

In Frappe you had this without seeing it. The framework commits at the end of a successful request and rolls back if the request fails. Here you choose where the transaction ends.

### How SQLAlchemy does it

The session you get from `SessionDep` manages one transaction at a time:

```
request starts       get_db opens a session. No transaction yet
first SQL statement  a transaction BEGINs by itself
db.flush()           your SQL is sent to Postgres, inside the open transaction.
                     You get ids back, but nothing is permanent, and other
                     connections can't see the rows
db.commit()          COMMIT. Permanent and visible
db.rollback()        ROLLBACK. Everything since BEGIN is gone
request ends         the session closes. Anything not committed is rolled back
```

So **flush isn't save**. Flush means "send it, so I get the id". Commit means "keep it".

### Why only services commit

You've followed that rule since the start. This is the reason for it. CRUD functions only flush, so a service can call several of them and turn them into **one transaction** with a single `commit()` at the end. If `users_crud.create` committed on its own, the user would be permanent before the categories were even attempted, and all-or-nothing would be impossible.

### A complete example: placing an order

```python
async def place_order(db, user_id, items):
    order = await orders_crud.create(db, user_id=user_id)    # INSERT, flushed, so order.id is known
    await order_lines_crud.create_many(db, order.id, items)  # INSERTs in the same transaction
    await db.commit()                                         # all the rows, or none
    return order
```

- **Everything works:** `commit()` saves the order and its lines together.
- **`create_many` fails:** `commit()` never runs. The exception leaves the function, the session closes, and Postgres rolls back. The order row disappears too.

And the version with the bug:

```python
    order = await orders_crud.create(db, user_id=user_id)
    await db.commit()                                         # the order is now permanent
    await order_lines_crud.create_many(db, order.id, items)   # if this fails, the order has no lines
    await db.commit()
```

Two commits make two transactions, so they can no longer succeed or fail together.

## 2. Your task

Edit `signup` in `backend/app/services/users.py` so a new user gets the 12 default categories in the **same transaction**.

1. Import `categories as categories_crud` from `app.crud`, and `DEFAULT_CATEGORIES` from `app.services.categories`. Both are already written.
2. Right after `users_crud.create(...)` returns the user, call `await categories_crud.create_many(db, user.id, DEFAULT_CATEGORIES)`. The user has been flushed, so `user.id` is set.
3. Keep the single `commit()` where it is. It now covers all 13 rows.

It's about three lines. The code is small on purpose, because the point is knowing why there's only one commit.

## 3. Prove it

Start Docker Desktop, then run `docker compose up` from `docker/`. Use the database name and user from your `.env` in the commands below.

**It works.** Open `http://localhost:8000/docs`, sign up `a@test.com`, and check that there are 12 rows:

```bash
docker compose exec db psql -U <user> -d <db> -c \
  "select c.id, c.name from categories c join users u on u.id = c.user_id where u.email = 'a@test.com';"
```

**Now break it.** In `DEFAULT_CATEGORIES`, change `"Interest"` to any name longer than 30 characters. The column is `String(30)`, so Postgres will refuse that row. Sign up `b@test.com` and you'll get a 500. Then look for the user:

```bash
docker compose exec db psql -U <user> -d <db> -c "select id, email from users where email = 'b@test.com';"
```

**0 rows.** The user's INSERT ran, and was undone together with the failing category.

**See the bug on purpose.** Add an extra `await db.commit()` straight after `users_crud.create(...)` and sign up `c@test.com`. This time the user **is** there, with no categories. That's the broken account from the start of the lesson.

Put `"Interest"` back and remove the extra commit.

## 4. Explain it back

1. What's the difference between `flush()` and `commit()`?
2. Why does "only services commit" make this possible?
3. In the 0-rows check, who ran the ROLLBACK? You never called it.

Then write three lines in `docs/INTERVIEW_STORIES.md`.

**The interview question this answers:** "What does ACID mean, and where have you needed it?"

**Read:** [PostgreSQL: transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html) (10 minutes) and [SQLAlchemy: session basics](https://docs.sqlalchemy.org/en/20/orm/session_basics.html), only the parts on flushing and committing.

---

**A correction from Claude.** The first version of this lesson said your `signup` already handles two people signing up with the same email at the same moment. It doesn't. The `try` wraps `commit()`, but the INSERT is sent earlier, by the `flush()` inside `users_crud.create`, so the error is raised outside the `try`. With 8 simultaneous signups for one email, one succeeded, four got a clean 409 and three crashed with a 500. Leave it for now: it's the opening of lesson 2, and it's a real bug you'll fix yourself.
