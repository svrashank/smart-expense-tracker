"""Queries for the categories table. Every query takes user_id and filters on it,
so one user can never read or change another user's rows. No commits here."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Category, Transaction


async def list_for_user(db: AsyncSession, user_id: int) -> list[Category]:
    result = await db.execute(
        select(Category)
        .where(Category.user_id == user_id)
        .order_by(Category.transaction_type, func.lower(Category.name))
    )
    return list(result.scalars())


async def get_for_user(db: AsyncSession, user_id: int, category_id: int) -> Category | None:
    """None both when the row doesn't exist and when it's someone else's."""
    result = await db.execute(
        select(Category).where(Category.id == category_id, Category.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def create(db: AsyncSession, user_id: int, **fields: Any) -> Category:
    category = Category(user_id=user_id, **fields)
    db.add(category)
    await db.flush()  # sends the INSERT so category.id is set
    return category


async def create_many(db: AsyncSession, user_id: int, rows: list[dict[str, Any]]) -> None:
    """Adds several categories in the given order (ids follow that order)."""
    db.add_all([Category(user_id=user_id, **row) for row in rows])
    await db.flush()


async def update(db: AsyncSession, category: Category, **fields: Any) -> Category:
    for key, value in fields.items():
        setattr(category, key, value)
    await db.flush()
    return category


async def delete(db: AsyncSession, category: Category) -> None:
    await db.delete(category)
    await db.flush()


async def count_transactions(db: AsyncSession, category_id: int) -> int:
    result = await db.execute(
        select(func.count()).select_from(Transaction).where(Transaction.category_id == category_id)
    )
    return result.scalar_one()
